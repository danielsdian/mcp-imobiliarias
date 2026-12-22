# Caso de Segurança

Este documento explica por que os conectores Node (`superlogica-erp` e `google-contatos`) são seguros para o uso a que se destinam: dar ao Claude acesso de **leitura** aos dados de uma imobiliária, e de **escrita** só com a confirmação de uma pessoa, sem expor credenciais nem dados pessoais além do necessário. O WhatsApp tem a seção [WhatsApp](#whatsapp). A escrita tem argumentos próprios nas seções [Escrita no ERP](#escrita-no-erp) e [Google Contatos: escrita opcional](#google-contatos-escrita-opcional).

## Arquitetura, atores e fluxos de dados

| Ator | Papel | Confiança |
| :---- | :---- | :---- |
| Usuário da imobiliária | Pergunta ao Claude e aprova cada escrita | Confiável (decide) |
| Claude (cliente MCP) | Chama as ferramentas | Não confiável: pode ser induzido por texto de terceiros |
| Servidor MCP (`superlogica-erp`, `google-contatos`, `whatsapp`, `scaza`) | Valida, chama a API em rotas fixas, mascara | Confiável |
| Provedor OAuth (remoto) | Emite o JWT do usuário | Confiável quanto à assinatura |
| APIs Superlógica, Google e Scaza, ponte do WhatsApp | Fonte dos dados | Autenticação confiável; conteúdo não |
| Mantenedor | Revisa e publica código e imagens | Confiável |

| Fluxo | Caminho | Proteção |
| :---- | :---- | :---- |
| Leitura | Claude → MCP (stdio ou HTTPS + OAuth) → GET em rota fixa (na Scaza, também os três `POST` de leitura da [ADR 0005](docs/adr/0005-scaza-post-de-leitura-em-rotas-fixas.md)) → máscara → Claude | zod, rotas fixas, máscara LGPD, corte da resposta |
| Escrita | Claude → prévia (só leitura) → usuário aprova → `confirmar` + `idPrevia` → POST/PUT/PATCH fixo → auditoria | HMAC de uso único, anotações MCP, auditoria |
| WhatsApp | Ponte grava mensagens no volume local → MCP lê o SQLite só para leitura | Banco montado `ro`, sem envio |
| Credenciais | Variáveis de ambiente ou cofre do SO (`.mcpb`) → processo do conector | Nunca no repositório, logs ou respostas |
| Publicação | PR → CI → merge → release → imagens e `.mcpb` com SBOM, `SHA256SUMS.txt` e atestado Sigstore | Revisão, Actions fixadas por SHA |

Detalhes dos componentes em [docs/ARQUITETURA.md](docs/ARQUITETURA.md); interfaces em [docs/INTERFACES.md](docs/INTERFACES.md).

## Modelo de ameaças

| Ativo | Ameaça | Exemplo |
| :---- | :---- | :---- |
| Dados do ERP | Alteração ou exclusão indevida | Um prompt malicioso num campo de observação induz o modelo a "cancelar um contrato" |
| Dados do ERP (escrita ligada) | Gravação sem aprovação humana, ou diferente da aprovada | O modelo confirma por conta própria, ou troca o texto entre a prévia e a confirmação |
| Dados pessoais (CPF, RG, conta bancária) | Exposição desnecessária ao modelo | Uma lista de contratos traz o CPF de todos os inquilinos |
| Tokens das APIs | Vazamento | Um erro da API ecoa os headers numa mensagem de erro |
| Servidor | Uso como proxy para outros hosts | Um argumento com `../` ou uma URL redireciona a chamada |
| Servidor remoto (fase 2) | Acesso por terceiros | Alguém descobre a URL do conector (que contém o segredo) ou forja um token e consulta os dados |

## Fronteiras de confiança

```mermaid
flowchart LR
  C["Cliente/LLM Claude"]
  O["Provedor OAuth/JWKS"]
  M["Conectores MCP"]
  E["APIs ERP, Google e Scaza"]
  W["Ponte WhatsApp"]
  DB[("SQLite local")]
  C -->|"1 argumentos Zod; stdio ou HTTPS"| M
  C -. "2 autenticação Bearer/OIDC" .-> O
  M -->|"GET em rotas fixas (POST de leitura fixo só na Scaza; POST/PUT/PATCH de escrita só com confirmação)"| E
  W -->|"Grava mensagens"| DB
  M <-->|"Somente leitura; volume :ro"| DB
  M -->|"Mascaramento LGPD"| C
```

Tudo o que vem do modelo e das respostas das APIs é tratado como dado, nunca como instrução ou rota.

### Fluxo de escrita em duas etapas

```mermaid
sequenceDiagram
  participant L as Claude
  participant M as Conector MCP
  participant U as Usuário
  participant A as API externa
  L->>M: Solicita prévia
  M->>M: Valida entrada e cria token HMAC-SHA256 de uso único
  M-->>L: Prévia sem efeito + idPrevia
  L->>U: Mostra exatamente o que será alterado
  U-->>L: Aprovação humana explícita
  L->>M: confirmar=true + idPrevia
  M->>M: Recalcula, valida validade e consumo único
  M->>A: Executa método e rota fixos
  M->>M: Registra IDs, códigos e hash na auditoria
  M-->>L: Resultado mascarado
```

## Argumentos de segurança

1. **Não há como escrever com a configuração padrão.** O cliente de leitura não tem método diferente de GET (`getJson()` em `packages/core/src/http.ts`). As ferramentas de escrita só são registradas com `SUPERLOGICA_ESCRITA`; sem ela, mesmo um token com permissão de escrita não consegue alterar nada por este servidor. Teste: `client.test.ts` verifica que `SuperlogicaClient` só expõe `get`; `server.test.ts` verifica que toda chamada é GET; `escrita.test.ts` verifica que, sem a variável, todas as ferramentas são somente leitura. No Google, o único POST de leitura é a troca do refresh token numa URL fixa do OAuth; `google.test.ts` e `comparacao.test.ts` verificam que as chamadas de dados são GET. Na Scaza ([ADR 0005](docs/adr/0005-scaza-post-de-leitura-em-rotas-fixas.md)), login, débitos e inconsistências só existem por POST: o cliente aceita só essas três rotas fixas, sem redirecionamento, e não tem PUT, PATCH nem DELETE; `arquitetura.test.ts` e `scaza.test.ts` verificam isso, e os logins dos portais (`login1` a `login4`) são mascarados.
2. **Não há como escolher a rota.** As rotas do ERP vêm de listas fixas (`READ_ONLY_PATHS` e `FINANCEIRO_PATHS`). Identificadores que entram no caminho são validados por expressão regular; o resto vai na query string, codificado. Teste: ids como `../leads` são recusados sem chamar a rede.
3. **Dados sensíveis são mascarados antes de sair.** `maskSensitive()` age por nome de campo (CPF, CNPJ, RG, agência, conta, PIX, linha digitável, senha, token) e por conteúdo (CPF/CNPJ em texto livre, com dígito verificador para não esconder telefones). Teste: `mask.test.ts`.
4. **Tokens não vazam.** Mensagens de erro incluem só o status e um trecho do corpo da resposta, nunca os headers enviados. Teste: `client.test.ts` confere que o token não aparece no erro.
5. **Nada é armazenado.** Não há banco, cache em disco nem log de respostas. A única gravação em disco possível é o arquivo opcional de auditoria da escrita, com IDs, códigos e hashes, sem texto livre. O único estado em memória são os tokens temporários do Google (access token) e da Scaza (token do login, refeito uma vez em 401/403); a comparação com o ERP lê a agenda a cada chamada e descarta tudo ao responder.
6. **Entradas limitadas.** Todos os argumentos têm esquema zod com tipos e limites (tamanho de texto, `perPage` máximo, formatos de data), e respostas grandes são truncadas (o texto e, nas ferramentas com `outputSchema`, o `structuredContent`, cortado nos mesmos registros).
7. **Menor privilégio nas credenciais.** A documentação orienta usuários dedicados e só de leitura no ERP, o escopo `contacts.readonly` no Google e um usuário dedicado à integração na Scaza.
8. **Isolamento entre sistemas.** Cada servidor roda em processo (ou container) próprio e recebe só as credenciais do seu sistema. Um problema num deles não expõe os tokens dos outros.
9. **Cadeia de suprimentos.** Poucas dependências de produção (`@modelcontextprotocol/server`, `zod` e `jose`), lockfile versionado, GitHub Actions fixadas por SHA, Dependabot semanal e imagem Docker com usuário sem privilégios.

## Fraquezas tratadas (CWE)

| CWE | Tratamento |
| :---- | :---- |
| CWE-22 / CWE-918: travessia de caminho e SSRF | Rotas fixas, ids validados, hosts definidos por configuração com HTTPS obrigatório |
| CWE-200 / CWE-359: exposição de informação pessoal | Máscara LGPD em todas as respostas e erros |
| CWE-532: dados sensíveis em logs | Logs só em stderr, sem conteúdo de respostas nem tokens |
| CWE-798: credenciais no código | Credenciais só por variáveis de ambiente; `.env` no `.gitignore` |
| CWE-20: validação de entrada | Esquemas zod com limites em todas as ferramentas |
| CWE-352 / CWE-345: ação não autorizada pelo usuário | Escrita em duas etapas com `idPrevia` assinado (HMAC), de uso único e com validade |
| CWE-778: registro insuficiente | Auditoria de toda prévia, tentativa e resultado de escrita; sem registro, sem envio |

## Contramedidas OWASP

| Categoria (OWASP Top 10 2021 / API Security 2023) | Contramedida |
| :---- | :---- |
| A01 Controle de acesso / API1, API5 autorização | OAuth com lista de usuários; escrita desligada por padrão e por operação; ids validados |
| A02 Falhas criptográficas | HTTPS obrigatório para as APIs; JWT assimétrico; HMAC-SHA256 nas prévias; segredos fora do código |
| A03 Injeção | Rotas fixas, query codificada, zod; SQL parametrizado no WhatsApp |
| A04 Design inseguro | Leitura e escrita separadas, prévia + confirmação humana, modelo de ameaças acima |
| A05 Configuração | Padrões seguros (escrita off, máscara on), containers sem root, imagens por digest |
| A06 Componentes vulneráveis | Dependabot, dependency review, lockfiles com hash, `apt-get`/`apk upgrade` no build |
| A07 Autenticação / API2 | JWT com emissor, audiência e validade conferidos; limite por minuto (API4) |
| A08 Integridade | Actions por SHA, SBOM e atestado Sigstore nas releases, DCO |
| A09 Registro e monitoramento | Auditoria da escrita; logs sem conteúdo nem segredos |
| A10 SSRF / API7 | Hosts definidos por configuração; nenhuma ferramenta recebe URL |

## Conformidade SLSA Build Level 3

Os workflows [release.yml](.github/workflows/release.yml) e [docker.yml](.github/workflows/docker.yml) separam quem compila de quem assina. Os jobs de build rodam em runners GitHub efêmeros, com checkout sem persistência de credenciais e só `contents: read` (mais `packages: write` e `security-events: write` no build das imagens): sem `id-token: write` nem `attestations: write`, não conseguem emitir nem alterar proveniência. Eles entregam apenas os arquivos e os hashes; a proveniência SLSA v1 vem dos geradores oficiais e isolados do [slsa-github-generator](https://github.com/slsa-framework/slsa-github-generator), workflows reutilizáveis cuja identidade (workflow e tag) fica no certificado Sigstore:

| Artefato | Gerador | Proveniência |
| :---- | :---- | :---- |
| `.mcpb`, SBOMs, `openvex.json`, `SHA256SUMS.txt` e binários da ponte | `generator_generic_slsa3` | `<tag>.intoto.jsonl` na release |
| Imagens Docker | `generator_container_slsa3` | No registro, ligada ao digest |

Antes de anexar à release, o job `anexar-*` confere que os arquivos são exatamente os que o gerador assinou (`sha256sum -c` dos sujeitos) e só então emite, também fora do build, o atestado do GitHub (`actions/attest-build-provenance`, pacote em `<tag>.sigstore.json`). O build confere que a tag da release aponta para o commit do evento, que é o que a proveniência descreve. Os geradores são referenciados por tag (`@vX.Y.Z`), não por SHA, porque eles conferem a própria ref para emitir a identidade do builder; é a exceção que o OpenSSF Scorecard (Pinned-Dependencies) aceita. As demais Actions continuam fixadas por SHA completo.

Os artefatos não são mutáveis após a publicação da release; podem ser conferidos com:

```bash
slsa-verifier verify-artifact superlogica-erp-<versão>.mcpb \
  --provenance-path superlogica-erp-v<versão>.intoto.jsonl \
  --source-uri github.com/danielsdian/mcp-superlogica-imobiliarias --source-branch main
gh attestation verify superlogica-erp-<versão>.mcpb \
  --repo danielsdian/mcp-superlogica-imobiliarias \
  --signer-workflow danielsdian/mcp-superlogica-imobiliarias/.github/workflows/release.yml
```

As propriedades do nível 3 (build isolado e proveniência não adulterável pelo build) dependem ainda da integridade do GitHub Actions e do Sigstore, das regras de branch e da revisão humana da publicação. `packages/core/test/arquitetura.test.ts` confere que nenhum job de build recebe permissão de assinatura.

## Matriz Privacy by Design (LGPD)

| Princípio | Mecânismo no código | Evidência de teste |
| :---- | :---- | :---- |
| Minimização | Projetos e campos principais; lista de contatos limitada; resposta mascarada e cortada | Testes de ferramentas, comparação e limites de resposta |
| Finalidade limitada | Rotas fixas; operações separadas de leitura e escrita; WhatsApp sem envio | Testes de cliente, arquitetura e ausência de chamadas de envio |
| Mascaramento antes do modelo | `packages/core/src/mask.ts`; `connectors/whatsapp/mcp/mascara.py` | `packages/core/test/mask.test.ts`; testes Python de máscara |
| Retenção zero | Sem cache/banco/log de respostas; escrita audita só IDs, códigos e hashes | Testes de arquitetura e auditoria |
| Limitação de acesso | OAuth 2.1/PKCE, lista de usuários, credenciais por ambiente ou cofre | Testes OAuth e configuração |

## Cadeia de suprimentos

O núcleo Node mantém como dependências de produção somente `@modelcontextprotocol/server`, `zod` e `jose`, declarados em [packages/core/package.json](packages/core/package.json). Lockfiles são versionados e conferidos pelo CI; GitHub Actions são fixadas por SHA; o Dependabot atualiza npm, Actions, Docker, Go e Python. A política [socket.yml](socket.yml) ignora apenas `dist`, `dist-mcpb`, `.venv` e `coverage`, concentrando a análise no código de dependência real.

A avaliação TDQS ([`tdqs.yml`](.github/workflows/tdqs.yml) e `scripts/exportar-tools.mjs --tdqs`) é a única chamada externa com segredo fora dos conectores. O `mcp-tdqs` é `devDependency` em versão exata (não entra nas imagens nem nas `.mcpb`) e roda como `node node_modules/mcp-tdqs/bin/tdqs.js` por `execFile`, sem shell. O processo filho recebe um ambiente mínimo, e o site (`https://tdqs.dev`) é fixo no código. A chave `TDQS_API_KEY` chega só pelo ambiente do step, e o workflow não roda em `pull_request`. Erros são redigidos antes de ir para logs e relatórios. Só as definições públicas das ferramentas saem do repositório; nenhum dado de cliente.

## Riscos conhecidos

- **Nomes, endereços, telefones, e-mails e valores continuam visíveis**, porque são necessários para o trabalho. Quem implanta decide se isso é adequado ao seu caso.
- **O modelo vê o que as ferramentas devolvem.** Respostas podem conter texto escrito por terceiros (observações, descrições de leads). O servidor não executa nada com base nisso, mas o cliente (Claude) deve continuar pedindo confirmação ao usuário para ações em outras ferramentas.
- **No servidor remoto**, a segurança depende da camada na frente (TLS, autenticação). Nos conectores Node, o OAuth 2.1 (`MCP_OAUTH_EMISSOR`) exige JWT de chave assimétrica do provedor, com emissor, audiência e validade conferidos, e usuário na lista `MCP_OAUTH_USUARIOS`; `packages/core/test/http-server.test.ts` cobre token ausente, vencido, de outro emissor, para outra URL, adulterado, HS256 e usuário fora da lista. Cada usuário tem um limite de chamadas por minuto (`MCP_LIMITE_POR_MINUTO`). O WhatsApp aceita o mesmo OAuth. Sem OAuth, o segredo no caminho da URL é uma proteção mínima (veja [docs/ARQUITETURA.md](docs/ARQUITETURA.md#fase-2-em-andamento-remoto-em-um-servidor)).

## Escrita no ERP

Com `SUPERLOGICA_ESCRITA` ligada, o servidor do ERP ganha as ferramentas de escrita habilitadas (até 44, em `connectors/superlogica-erp/src/escrita/`), cada uma com rota fixa. O modelo continua não confiável: ele pode ser induzido por texto de terceiros a tentar gravar. Os argumentos abaixo garantem que toda gravação seja a que uma pessoa viu e aprovou.

| Argumento | Como é garantido | Teste (`escrita.test.ts`) |
| :---- | :---- | :---- |
| Desligada por padrão | Sem a variável (ou com `0`/`false`), nenhuma ferramenta de escrita é registrada; nome de operação desconhecido impede o início | "fica desligada por padrão", "1 liga todas; uma lista liga só as citadas" |
| Só rotas declaradas, sem `DELETE` | `ROTAS_ESCRITA` lista os pares (método, rota) das operações; o cliente recusa qualquer outro sem chamar a rede e não segue redirecionamentos | "só tem as rotas declaradas", "recusa combinações fora da lista" |
| Dinheiro só com liberação dupla e teto | Operações financeiras não entram pelo `1`: precisam estar na lista e de `SUPERLOGICA_ESCRITA_FINANCEIRA=1`; valores (`VL_*`, `VALOR`) acima de `SUPERLOGICA_ESCRITA_VALOR_MAXIMO` são recusados antes da prévia | "financeiras exigem o nome na lista", "valida o teto de valor", "financeira: aviso na prévia, teto de valor" |
| Corpo limitado | Rotas documentadas só aceitam os campos da spec e conferem os obrigatórios; nas demais, nomes de campo seguem o padrão da Superlógica e valores têm tamanho limitado | "rota documentada: recusa campos fora da spec", "rota sem corpo documentado" |
| Nada é gravado sem prévia | A primeira chamada nunca envia nada: devolve o corpo exato e um `idPrevia` | "primeira chamada só devolve a prévia" |
| A confirmação vale só para o que foi mostrado | O `idPrevia` é um HMAC-SHA256 do corpo, da ferramenta e da validade, com chave que o modelo não conhece; o corpo é recalculado na confirmação | "recusa confirmar sem prévia, com argumentos diferentes ou com id inventado" |
| Sem repetição nem prévia velha | Uso único por processo e validade de 10 minutos (configurável até 60) | "aceita uma vez, recusa reutilização", "expira" |
| Atualização não apaga campos nem sobrescreve mudança alheia | `atualizar_manutencao`, `atualizar_contrato`, `atualizar_imovel` e `atualizar_vistoria` leem o registro, enviam todos os campos aplicando só as mudanças e recusam a gravação se o registro mudou depois da prévia | "envia o chamado inteiro", "recusa se o chamado mudou no ERP" |
| Toda tentativa é auditada | A tentativa é registrada antes do envio; se o arquivo falhar, nada é enviado. Textos livres viram tamanho e hash | "se a auditoria em arquivo falhar, nada é enviado", "textos livres viram tamanho e hash" |
| Erros da API não passam por sucesso | `status` de erro no corpo com HTTP 200 vira erro e é auditado como falha | "status de erro no corpo" |
| Anotações MCP corretas | `readOnlyHint: false` em todas; `destructiveHint` nas que substituem ou desfazem algo e em todas as financeiras; `idempotentHint` nas atualizações | "registra as ferramentas de escrita com as anotações certas" |

**Riscos próprios:**

- **A pessoa aprova o que não leu.** A prévia só protege se alguém a lê. As instruções do servidor mandam o Claude mostrar a prévia e esperar um "sim" explícito, e a documentação recomenda manter "Pedir permissão" no Claude, mas isso depende do cliente.
- **Token compartilhado.** Sem `SUPERLOGICA_ESCRITA_ACCESS_TOKEN`, a escrita usa o token de leitura. O log de inicialização avisa.
- **Chave das prévias por processo.** Sem `SUPERLOGICA_ESCRITA_SEGREDO`, a chave é aleatória a cada início, e o controle de uso único vale por processo. Com várias instâncias e a mesma chave, um `idPrevia` poderia ser usado uma vez em cada uma dentro da validade.
- **Timeout ambíguo.** Se a API não responder, não dá para saber se gravou; a mensagem pede para conferir no ERP antes de tentar de novo.
- **Corpo não documentado.** 29 rotas, entre elas `POST /contratos/historico`, não têm o corpo na especificação. Exigem teste de homologação.
- **Atualizações sem leitura prévia.** Em `PUT` de encargos e despesas, a API substitui o registro com o que for enviado; o conector não lê o registro antes, e a descrição pede todos os campos.
- **Teto por campo, não por operação.** O teto de valor vale para cada campo, não para a soma das parcelas.

## Google Contatos: escrita opcional

Por decisão do mantenedor, o `google-contatos` pode criar e corrigir contatos. O argumento 1 (não há como escrever) deixa de valer para esse conector **só** quando `GOOGLE_CONTATOS_ESCRITA=true` e o refresh token tem o escopo `contacts`. Nos demais casos, as ferramentas de escrita nem são registradas.

| Argumento | Como vale | Teste |
| :---- | :---- | :---- |
| Desligada por padrão | Sem a variável, as ferramentas de escrita não existem no servidor | `escrita.test.ts` ("sem GOOGLE_CONTATOS_ESCRITA...") e `config.test.ts` |
| Só duas rotas fixas, sem exclusão | `people:createContact` (POST) e `people/{id}:updateContact` (PATCH), id validado; só nome, telefones e e-mails, mais observação e marcador apenas acrescentados (o texto e as associações atuais vão inteiros no corpo); o marcador é lido por GET e precisa existir | `escrita.test.ts` |
| Nada é gravado sem confirmação | A prévia só lê; a gravação exige `confirmar: true` e o `idPrevia`, um HMAC do id, do etag e do corpo com segredo aleatório por processo, validade de 15 minutos e uso único | `escrita.test.ts` ("recusa código errado...", "expira") |
| O cliente pede aprovação | Ferramentas com `readOnlyHint: false` (atualizar também `destructiveHint: true`) | `escrita.test.ts` |
| Auditoria sem dados pessoais | Prévia, tentativa, sucesso, falha e recusa no stderr e, opcionalmente, em arquivo só de acréscimo: data, ferramenta, id, nomes dos campos e hash do corpo; sem o registro, nada é enviado | `escrita.test.ts` |

**Risco próprio:** o Claude pode ser induzido, por conteúdo de terceiros, a pedir uma alteração. A prévia, a aprovação do usuário no cliente e o `idPrevia` reduzem esse risco, mas a decisão final é de quem aprova: leia a prévia antes de confirmar.

## WhatsApp

O conector do WhatsApp (`connectors/whatsapp/`) é escrito em Go (ponte) e Python (MCP) e não usa o núcleo Node, então reimplementa as garantias acima. Ele difere dos outros em um ponto essencial: **guarda dados**.

| Argumento | Como vale no WhatsApp | Teste |
| :---- | :---- | :---- |
| Não há como escrever no sistema | A ponte não tem chamada de envio, leitura confirmada nem presença; o build da imagem falha se aparecer uma | `TestSemChamadasDeEnvio` (Go) e `grep` no `bridge/Dockerfile` |
| O MCP não altera dados | SQLite aberto com `mode=ro`, volume montado `:ro`, nenhuma ferramenta de envio (o servidor apenas prepara um link com o texto para envio manual pelo usuário) | `test_banco_aberto_somente_leitura`, `test_sem_ferramenta_de_envio` |
| Dados sensíveis mascarados | CPF e CNPJ no texto das mensagens, com dígito verificador para não esconder telefones (`mcp/mascara.py`, mesmas regras de `mask.ts`) | `test_mascara.py`, `test_ferramentas_mascaram_documentos` |
| Entradas limitadas | Limites de linhas por ferramenta, no máximo 50 telefones por busca, datas e telefones validados; SQL sempre parametrizado | `test_data_invalida`, `test_busca_por_telefone_limites`, `test_telefone.py` |
| Conteúdo de terceiros não é instrução | As instruções do servidor dizem ao Claude para tratar as mensagens como dado | Revisão |
| Áudios só saem para o serviço escolhido | A ponte baixa as mensagens de voz só com `-audios N` e apaga os arquivos mais velhos que N dias; só com `-transcricao URL` ela os envia ao serviço e grava o texto na tabela `transcricoes`, que segue a retenção das mensagens. O MCP envia um áudio ao `WA_TRANSCRICAO_URL` só quando o Claude pede e ainda não há texto, sem guardá-lo. Toda transcrição passa pela máscara | `audios_test.go`, `transcricao_test.go`, `test_audios.py` |

**Riscos próprios:**

- **Armazenamento local.** A ponte guarda a sessão do aparelho vinculado (que dá acesso à conta) e as mensagens (até 24 meses com o `backup.sh`). O volume deve ter permissão restrita, backup cifrado ou em local confiável, e o MCP o monta só para leitura, com a pasta da sessão escondida.
- **Termos de Serviço.** O uso de um aparelho conectado não oficial viola os Termos do WhatsApp e pode levar ao banimento do número.
- **Transcrição.** O áudio vai para o serviço configurado em `-transcricao` (ponte) ou `WA_TRANSCRICAO_URL` (MCP), e o texto feito pela ponte fica guardado como as mensagens. Prefira um serviço na mesma máquina (whisper.cpp); com um serviço de terceiros (OpenAI, Groq), a voz dos clientes sai do seu ambiente, o que precisa de base legal na LGPD.
- **Modo local.** Em stdio, o MCP roda no computador e lê uma cópia local do banco; proteja essa pasta como o volume da VPS.
- **Exposição.** Prefira OAuth (`MCP_OAUTH_EMISSOR`, `mcp/oauth.py`, testado em `test_oauth.py`): JWT de chave assimétrica do provedor, emissor, audiência e validade conferidos, e só usuários da lista. Sem ele, o segredo do caminho chega ao contêiner; o log do servidor fica em `WARNING` para não gravá-lo, e o log de acesso do proxy deve ser desligado para essa rota. Restrinja a origem aos IPs da Anthropic. O `GET /healthz` (HEALTHCHECK) fica fora do segredo e do OAuth, mas só responde `ok`, sem ler o banco (`test_saude.py`).

## Revisões

Registro da revisão humana de segurança: cada linha abaixo é revisada e aprovada pelo mantenedor ([@danielsdian](https://github.com/danielsdian)) no PR que a acrescenta; o PR aprovado é o registro.

| Data | Escopo | Resultado |
| :---- | :---- | :---- |
| 2026-12-13 | Versão 0.3.0 (três servidores: ERP, CRM, Google Contatos) | Argumentos acima verificados pelos testes automatizados; nenhuma pendência aberta |
| 2026-12-13 | Versão 0.4.0 (monorepo `mcp-imobiliarias`, uma imagem por conector) | Só mudou a organização do código; os conectores `superlogica-crm` e `google-contatos` foram retirados (o Google tem MCP oficial; o CRM fica para o futuro). O conector do WhatsApp terá revisão própria ao ser importado |
| 2026-12-13 | Volta do conector `google-contatos` (o MCP oficial só busca) com a comparação ERP x Google e escrita opcional | Mesmos argumentos dos conectores Node na leitura; a escrita é tratada na seção [Google Contatos: escrita opcional](#google-contatos-escrita-opcional) |
| 2026-12-13 | Importação do conector `whatsapp` (ponte Go + MCP Python) | Seção [WhatsApp](#whatsapp): argumentos cobertos por testes em Go e Python; riscos de armazenamento local e Termos de Serviço documentados |
| 2026-12-13 | Escrita opcional no ERP (histórico de contrato e chamados de manutenção) | Seção [Escrita no ERP](#escrita-no-erp): desligada por padrão, rotas fixas, prévia assinada, auditoria; riscos próprios documentados |
| 2026-12-14 | WhatsApp: modo local (stdio) e transcrição de áudios | Seção [WhatsApp](#whatsapp): download de áudios opcional com prazo, transcrição sob demanda sem armazenamento; riscos de transcrição externa e de cópia local documentados |
| 2026-12-14 | Escrita no ERP ampliada a todas as rotas `POST` e `PUT` da especificação (44 operações) | Seção [Escrita no ERP](#escrita-no-erp): cada operação desligada por padrão; financeiras com liberação própria e teto de valor |
| 2026-12-14 | Servidor HTTP nativo sem estado com OAuth 2.1 e extensões `.mcpb` | [Riscos conhecidos](#riscos-conhecidos): JWT de chave assimétrica com emissor, audiência e lista de usuários; sem emissor, sobe sem autenticação e avisa no log. A `.mcpb` guarda os tokens no cofre do sistema |
| 2026-12-14 | Alerta CodeQL #19 (emissor OAuth no log), escrita do Google (nome vazio, resposta não JSON, atualização parcial), telefones 0800 e varredura das imagens | Log sem dados de configuração; validações com testes; npm removido da imagem Node, `setuptools` 84 e `apt-get upgrade` no WhatsApp; releases com SBOM, `SHA256SUMS.txt` e atestado Sigstore |
| 2026-12-16 | Whisper: imagem oficial pré-compilada do whisper.cpp no lugar do build local | Imagem de terceiro fixada por tag de commit e digest, sem root (`user: 65534`), só leitura, sem capacidades e só na rede interna sem saída. O ffmpeg completo do Ubuntu 22.04 traz mais CVEs para os scanners que o build mínimo anterior; risco aceito pelo isolamento |
| 2026-12-18 | Base Node Alpine (`docker/node.Dockerfile`), limpeza de tags antigas e triagem Trivy na `main` | Digest de `node:26-alpine` atualizado para `sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33` (Alpine 3.25.1), com `ARG ALPINE_UPGRADE_REV` para invalidar o cache do `apk upgrade` e registro das versões de `busybox`/`ssl_client` no build. Em 2026-12-18, `v3.25/main/x86_64` já fornece `1.38.0-r13` (acima da correção `1.38.0-r12` da `CVE-2026-124747`), enquanto `v3.25/main/aarch64` ainda serve `1.38.0-r9` — rebuild `arm64` pendente após sincronização do espelho. Tags antigas removidas (mantidas as 4 tags do manifest e 3 releases publicadas com atestado). Alertas `#59` e `#60` (`shadow-utils` em `whatsapp-mcp`, `CVE-2026-150246`) diagnosticados como cache de camada do BuildKit: em `2026-12-18`, `trixie-security/main` (`arm64`) já servia `passwd` e `login.defs` `1:4.17.5-0+deb13u1` (contra `1:4.17.4-2` na base e `1:4.17.4-2+deb13u1` na imagem publicada); corrigido em `connectors/whatsapp/mcp/Dockerfile` com `ARG DEBIAN_UPGRADE_REV=2026-12-18` e registro de versões via `dpkg-query` no build. |
| 2026-12-19 | SLSA Build Level 3: proveniência pelos geradores isolados do `slsa-github-generator` (`generator_generic_slsa3`, `builder_go_slsa3`, `generator_container_slsa3`) | Jobs de build sem `id-token`/`attestations`; ponte Go compilada pelo builder oficial (com `go mod vendor`, mesmas flags); hashes conferidos antes de anexar; atestado do GitHub mantido em job separado. Geradores por tag (exigência do projeto, exceção do Scorecard). Validação real na primeira release após o merge |
| 2026-12-21 | Ponte Go do WhatsApp sem o `builder_go_slsa3` | O builder falhou na release `whatsapp-v0.7.4`: o checkout interno dele não busca commits de repositório SHA-256. A ponte volta a ser compilada no job `mcpb-whatsapp` (só `contents: read`, sem `id-token`, setup-go sem cache) com os mesmos parâmetros reproduzíveis, e os binários ficam cobertos pela proveniência do `generator_generic_slsa3` (`<tag>.intoto.jsonl`), como os demais arquivos. Quem compila continua sem poder assinar |
| 2026-12-19 | Whisper: imagem própria compilada no GitHub Actions no lugar da imagem oficial | `docker/whisper.Dockerfile` volta com ffmpeg mínimo e estático e `whisper-server` com todas as variantes de CPU, sem root; publicado em `ghcr.io/danielsdian/mcp-imobiliarias/whisper` (amd64 e arm64, runners nativos) pelo workflow `whisper.yml`, com teste de ponta a ponta, Trivy, SBOM e atestado Sigstore. Tags do upstream conferidas contra o commit resolvido no workflow; recompilação diária quando sai versão nova do whisper.cpp ou do FFmpeg e semanal para as correções do Debian. Substitui o risco aceito em 2026-12-16 |
| 2026-12-21 | Avaliação TDQS no `exportar-tools.mjs` (`--tdqs`) e workflow `tdqs.yml` com o secret `TDQS_API_KEY` | Seção [Cadeia de suprimentos](#cadeia-de-suprimentos): CLI fixado e executado sem shell, chave só pelo ambiente, sem `pull_request`, erros redigidos; só definições públicas saem do repositório |
| 2026-12-22 | `HEALTHCHECK` nas imagens do WhatsApp e do whisper | `GET /healthz` do MCP sem autenticação, só com `ok` e sem ler o banco; a ponte grava em `<data>/saude` só a hora da última conexão e não abre porta; o whisper usa o `/health` do próprio servidor. Testes em `test_saude.py`, `saude_test.go` e no e2e do `whisper.yml` |
| 2026-12-22 | Repositório renomeado de `mcp-imobiliarias` para `mcp-superlogica-imobiliarias` | O `docker.yml` publica em `ghcr.io/${{ github.repository }}/<conector>`, então `nightly` e as releases novas saem em `ghcr.io/danielsdian/mcp-superlogica-imobiliarias/<conector>`; o caminho antigo fica nas tags até `superlogica-erp` 0.13.0, `google-contatos` 2.3.2, `whatsapp` 0.7.5 e `scaza` 1.0.2 e não recebe mais correções, por isso [DOCKER.md](DOCKER.md) pede a troca do `image:`. Atestados e proveniência guardam o nome da época do build: os antigos se conferem com `danielsdian/mcp-imobiliarias` em `--repo`, `--signer-workflow` e `--source-uri` ([README](README.md#verify-releases)) |
