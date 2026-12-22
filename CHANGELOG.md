# Changelog

Todas as mudanças relevantes deste projeto são registradas aqui.

O formato segue o [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/) e o projeto usa [Versionamento Semântico](https://semver.org/lang/pt-BR/).

> **A partir das releases por conector, cada conector tem o próprio changelog, gerado automaticamente:** [`superlogica-erp`](connectors/superlogica-erp/CHANGELOG.md) e o núcleo [`core`](packages/core/CHANGELOG.md) aqui; o [`whatsapp`](https://github.com/danielsdian/mcp-whatsapp/blob/main/CHANGELOG.md), o [`google-contatos`](https://github.com/danielsdian/mcp-google-contatos/blob/main/CHANGELOG.md) e a [`scaza`](https://github.com/danielsdian/mcp-scaza/blob/main/CHANGELOG.md) nos repositórios próprios desde a [ADR 0006](docs/adr/0006-cisao-do-monorepo.md). Este arquivo guarda o histórico anterior e não recebe mais entradas.

## [0.5.0] - 2026-12-15

### Adicionado

- Empacotamento de extensões `.mcpb` (`scripts/empacotar-mcpb.mjs`) com builds repetíveis e testes de fumaça via `StdioClientTransport`.
- Geração de interfaces (`scripts/gerar-interfaces.mjs`) e exportação de ferramentas para avaliação TDQS (`scripts/exportar-tools.mjs`).
- Concorrência e configuração multi-linguagem nos workflows de CI (#126).

### Alterado

- Refinamento das descrições das 77 ferramentas do `superlogica-erp` para Tier A no TDQS (#148).
- Endurecimento de segurança em múltiplas camadas (#145, #146, #147), permissões do CodeQL (#137) e ajustes no Scorecard (#138).
- Execução de `npm ci` / instalações com `--ignore-scripts` e `--only-binary :all:` nos fluxos de build, Docker e release (#134, #135, #136, #144).

### Corrigido

- Atualização da dependência transitiva `qs` via `npm audit fix` (#149).
- Fixação de digest e versão do `go-118-fuzz-build` no ClusterFuzzLite (#150).
- Resolução explícita do binário `uv`, `PATH` estático, `String.raw` e empacotamento paralelo com `Promise.all` nos scripts (#151, #152).

## [Histórico anterior às releases por conector]

*(Entradas originalmente listadas sob "Não lançado" antes da separação dos changelogs por conector em `superlogica-erp` 0.5.0 e `whatsapp` 0.1.0.)*

### Segurança

- Cadeia de suprimentos (OpenSSF Scorecard, Pinned-Dependencies): imagens base fixadas por digest (Node, Python, Go e distroless), `supergateway` instalado com `npm ci` a partir de um lockfile próprio (`docker/supergateway/`) e dependências Python do WhatsApp com versões e hashes fixos (`requirements.in` → `requirements.txt` via `uv pip compile --generate-hashes`), também no CI. Teste de fuzzing (`FuzzDescribe`) na ponte Go.

### Corrigido

- `superlogica-erp`: `listar_manutencoes` pede sempre a primeira página da API com até 500 itens (a página 2 da API vinha vazia), filtra por ID, imóvel e contrato no conector (a API ignora esses filtros) e devolve só as colunas principais por padrão (`completo: true` traz tudo).
- `superlogica-erp`, após teste com a API real: as colunas principais de pessoas e a paginação local agora funcionam no formato `{ status, data }` da API Imobiliárias (antes só valiam para listas sem embrulho); `listar_manutencoes` passa a ser paginada pelo conector (a API ignora `itensPorPagina`); `detalhar_manutencao` filtra pelo ID no conector (a API devolve todas); `detalhar_vistoria` perde a opção de itens, cuja rota não existe. O campo `session` deixa de ser repassado.
- WhatsApp MCP: volta a fixar `mcp<2` (a atualização automática para 2.x quebrou o `server.py`, que usa `FastMCP`) e o Dependabot passa a ignorar versões maiores do `mcp` até a migração.
- Máscara LGPD: campos `id_*`, `fl_*`, `dt_*` e `vl_*` não são mais mascarados (antes `id_conta_cb`, o ID usado em `idConta`, saía como `[OCULTO]`), e a agência passa a ser mascarada também em nomes colados como `st_agenciabanco_cb` e em `st_numero_agb`.

### Adicionado

- `superlogica-erp`: as ferramentas de pessoas passam a devolver só as colunas principais por padrão (cada cadastro completo tem cerca de 7 KB e as listas eram truncadas); `completo: true` traz todos os campos.
- `superlogica-erp`: `detalhar_manutencao` (histórico, fornecedores e orçamentos), `detalhar_vistoria` (itens, modelos e histórico) e `listar_despesas_imoveis_vagos_detalhado` (`GET /imoveisdespesa/listar`), rotas GET da spec que ainda não tinham ferramenta.
- `superlogica-erp`: `listar_repasses` (somente leitura, `GET /imoveisdespesa`), com os filtros conferidos na API real: não repassados, status, sem boleto, imóvel, contrato e lançamento. Nomes de proprietários de crédito e débito e o documento do pagador vêm ocultos; a máscara passa a reconhecer campos como `st_cpfcnpjpagadororiginal_imod`.
- `superlogica-erp`: cadastro de pessoas somente leitura: `listar_pessoas`, `listar_proprietarios`, `listar_inquilinos`, `listar_fiadores` e `listar_corretores` (busca por texto, ID e paginação), com CPF/CNPJ, RG e dados bancários mascarados.
- Conector `whatsapp` importado com o histórico (sanitizado e convertido para SHA-256) em `connectors/whatsapp/`: ponte whatsmeow em Go que só grava as mensagens e MCP em Python somente leitura (`listar_conversas`, `ler_conversa`, `buscar_mensagens`, `mensagens_recentes`). Novidades na importação: máscara de CPF/CNPJ no texto das mensagens (`MCP_MASK_SENSITIVE`), testes em Go e Python no CI, imagens `whatsapp-bridge` e `whatsapp-mcp` no GHCR (amd64 e arm64), MCP com usuário sem privilégios e Dependabot para Go, pip e as imagens base.
- Licença [GNU AGPL-3.0](LICENSE) (`AGPL-3.0-only`), com cabeçalhos SPDX nos arquivos de código, sign-off (DCO) obrigatório e aviso de CLA para contribuições relevantes no `CONTRIBUTING.md`.
- `superlogica-erp`: financeiro somente leitura pela API Financeiro (mesmos tokens): `listar_inadimplencia`, `consultar_extrato_caixa` (período obrigatório, paginado pelo conector), `consultar_saldo_caixa` e `listar_contas_bancarias`. Na API Imobiliárias, `listar_cobrancas` (status, período, contrato e cliente). Nova variável opcional `SUPERLOGICA_FINANCEIRO_BASE_URL`.

### Alterado

- `listar_contratos` não traz mais, por padrão, os dados embutidos de proprietários, inquilinos e imóveis (antes poucos contratos já passavam do limite da resposta). Os parâmetros enviados à API passam a ser `comDadosDosProprietarios`, `comDadosDosInquilinos` e `comDadosDosImoveis`, conferidos com a API real.
- Todas as respostas vêm sem campos vazios e em JSON compacto, o que reduz bastante o tamanho.
- Documentado que o código do imóvel na imobiliária é o campo `st_identificador_imo`.

## [0.4.0] - 2026-12-13

### Alterado (incompatível)

- O projeto passa a se chamar **mcp-imobiliarias** e vira um catálogo de conectores MCP para imobiliárias. O repositório anterior (`superlogica-imobiliarias-mcp`) foi importado com todo o histórico.
- Estrutura em npm workspaces: núcleo em `packages/core` (`@mcp-imobiliarias/core`) e um pacote por conector em `connectors/<conector>`. As entradas mudaram para `connectors/<conector>/dist/index.js`: atualize o `claude_desktop_config.json`.
- **Uma imagem Docker por conector:** `ghcr.io/danielsdian/mcp-imobiliarias/<conector>`, gerada por `docker/node.Dockerfile` com `--build-arg CONNECTOR=<conector>`. `MCP_ENTRY` deixa de ser necessário no `compose.yaml` (veja a migração no `DOCKER.md`).

### Removido

- Conector `superlogica-crm` (CRM Arbo): fora do escopo por enquanto, porque exige as integrações de API no plano do CRM. Continua no histórico do Git e está no `ROADMAP.md` como possível futuro.
- Conector `google-contatos` (e `npm run google:auth`): o Google oferece um servidor MCP oficial da People API, que entra no Claude como conector personalizado. O README explica como configurá-lo. Remova o serviço `google-contatos` do `compose.yaml` e o bloco do `claude_desktop_config.json`.

### Adicionado

- README próprio para cada conector, com ferramentas, credenciais e configuração.
- Regra documentada (`SECURITY.md`, `DOCKER.md`, `AGENTS.md`): a URL de um conector remoto é uma credencial e nunca vai para o repositório nem para projetos compartilhados.
- Guia para criar um conector novo (`CONTRIBUTING.md`) e procedimento para importar o conector do WhatsApp com histórico (`docs/IMPORTAR-WHATSAPP.md`).

## [0.3.0] - 2026-12-13

### Alterado (incompatível)

- O projeto virou um monorepo com **três servidores MCP separados**: `superlogica-erp` (`dist/erp/index.js`), `superlogica-crm` (`dist/crm/index.js`) e `google-contatos` (`dist/google/index.js`), com núcleo comum em `src/core/`. O antigo `dist/index.js`, que juntava tudo, deixou de existir: atualize o `claude_desktop_config.json` e o `MCP_ENTRY` do Docker.
- O `Dockerfile` passa a usar `MCP_ENTRY=dist/erp/index.js` por padrão; rode um container por servidor (exemplo no `DOCKER.md`).
- `npm run google:auth` agora executa `dist/google/auth.js`.

### Adicionado

- Variáveis comuns `MCP_TIMEOUT_MS`, `MCP_MAX_RESPONSE_CHARS` e `MCP_MASK_SENSITIVE` (os nomes `SUPERLOGICA_*` continuam aceitos).
- Documentação no padrão de projeto aberto: `AGENTS.md`, guia de contribuição, política de segurança, caso de segurança, governança, roadmap, suporte, código de conduta, modelos de issue e PR, `CODEOWNERS`, Dependabot, `.editorconfig` e lint de Markdown no CI.
- Imagem Docker multi-arquitetura (`linux/amd64` e `linux/arm64`) publicada no GHCR pelo workflow `docker.yml`, com tags `latest`, versão e `sha-<commit>`. O servidor só precisa de `docker compose pull`.
- Indicação do servidor MCP oficial do Google para contatos como alternativa ao `google-contatos`.

### Alterado

- GitHub Actions fixadas por SHA completo e `setup-node` atualizado para v6.
- Exemplos de implantação genéricos (sem domínios ou caminhos de um ambiente específico).

## [0.2.0] - 2026-12-13

### Adicionado

- CRM Superlógica (Arbo Imóveis), API Imóveis: `buscar_imoveis_crm`, `detalhar_imovel_crm` (descrição completa e todas as fotos), `listar_condominios_crm`, `detalhar_condominio_crm`, `listar_tipos_imovel_crm`, `listar_cidades_crm`, `listar_bairros_crm` e `detalhar_proprietario_crm`.
- CRM Superlógica, API Leads: `listar_leads_crm` e `detalhar_lead_crm`.
- Google Contatos (somente leitura): `buscar_contatos_google`, `listar_contatos_google`, `detalhar_contato_google` e o assistente `npm run google:auth`.
- Cada fonte de dados é opcional e liga só com as próprias variáveis de ambiente.

### Corrigido

- Datas do ERP enviadas em MM/DD/AAAA, o formato da API Superlógica.

## [0.1.0] - 2026-12-12

### Adicionado

- Servidor MCP somente leitura para o ERP Superlógica Imobiliárias, com 11 ferramentas (contratos, imóveis, encargos/IPTU, manutenções, vistorias e despesas).
- Máscara LGPD de CPF/CNPJ, RG, dados bancários e segredos.
- Imagem Docker com ponte stdio → Streamable HTTP.

[0.3.0]: https://github.com/danielsdian/mcp-imobiliarias/compare/v0.2.0...v0.3.0
[0.2.0]: https://github.com/danielsdian/mcp-imobiliarias/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/danielsdian/mcp-imobiliarias/releases/tag/v0.1.0
