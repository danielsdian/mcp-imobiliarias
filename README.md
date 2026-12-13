# 🏢 Superlógica Imobiliárias MCP

[![CI](https://github.com/danielsdian/superlogica-imobiliarias-mcp/actions/workflows/ci.yml/badge.svg)](https://github.com/danielsdian/superlogica-imobiliarias-mcp/actions/workflows/ci.yml) [![Node.js 22+](https://img.shields.io/badge/node-%E2%89%A522-339933?logo=node.js&logoColor=white)](https://nodejs.org) [![MCP](https://img.shields.io/badge/MCP-servidores-6E56CF)](https://modelcontextprotocol.io) [![Somente leitura](https://img.shields.io/badge/acesso-somente%20leitura-2E7D32)](#-segurança-e-lgpd) [![Último commit](https://img.shields.io/github/last-commit/danielsdian/superlogica-imobiliarias-mcp?color=blue)](https://github.com/danielsdian/superlogica-imobiliarias-mcp/commits/main)

Servidores [MCP (Model Context Protocol)](https://modelcontextprotocol.io) que dão ao **Claude** acesso **somente leitura** aos sistemas de uma imobiliária que usa a **Superlógica**: o ERP (administração de locação), o CRM (imóveis, fotos e leads) e, opcionalmente, a agenda do **Google Contatos**.

Com eles, dá para perguntar ao Claude coisas como *"quais contratos vencem o reajuste em janeiro?"*, *"monte o anúncio do imóvel do contrato 456 com as fotos do CRM"* ou *"qual o telefone do inquilino desse contrato?"*, sem exportar planilhas.

**Links rápidos:** [Servidores](#-os-três-servidores) · [Ferramentas](#-ferramentas) · [Instalação](#-instalação) · [Claude Desktop](#-configuração-no-claude-desktop) · [Google Contatos](#-google-contatos) · [Servidor remoto](#-servidor-remoto-docker) · [Segurança](#-segurança-e-lgpd) · [Contribuir](#-comunidade-segurança-e-contribuição)

---

## 🧩 Os três servidores

O projeto é um **monorepo** com três servidores MCP independentes, que compartilham o mesmo núcleo (HTTP somente GET, máscara LGPD, configuração). Você instala só os que usar, e cada um tem as próprias credenciais.

| Servidor | Comando | Sistema | Credenciais |
| :---- | :---- | :---- | :---- |
| `superlogica-erp` | `node dist/erp/index.js` | ERP Superlógica Imobiliárias: contratos, imóveis administrados, encargos/IPTU, manutenções, vistorias, despesas | `SUPERLOGICA_APP_TOKEN`, `SUPERLOGICA_ACCESS_TOKEN` |
| `superlogica-crm` | `node dist/crm/index.js` | CRM Superlógica (Arbo Imóveis): imóveis com descrição completa e fotos, condomínios, proprietários, leads | `ARBO_IMOVEIS_TOKEN` e/ou `ARBO_LEADS_TOKEN` |
| `google-contatos` | `node dist/google/index.js` | Google Contatos (People API) | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN` |

**Por que separados?** Cada sistema tem tokens, permissões e ritmo de mudança próprios. Separados, um token com problema não derruba os outros, dá para ligar e desligar cada sistema no Claude, e a futura escrita no ERP fica isolada num servidor só (veja o [Roadmap](ROADMAP.md)).

**Cruzando ERP e CRM.** O mesmo imóvel costuma existir nos dois sistemas: no ERP com a administração (contrato, inquilino, encargos) e no CRM com a descrição e as fotos. Com os dois servidores ligados, o próprio Claude faz o cruzamento: busca o imóvel no ERP, procura no CRM com `buscar_imoveis_crm` pelo código (`codigo`, `codigo_origem` ou `ref_id`) e confere pelo endereço. Se a imobiliária usa o mesmo código nos dois sistemas, o cruzamento é direto.

---

## 🧰 Ferramentas

Todas são somente leitura (`readOnlyHint: true`).

### ERP Superlógica (`superlogica-erp`)

| Ferramenta | O que faz | Rota da API |
| :---- | :---- | :---- |
| `listar_contratos` | Contratos por status, imóvel, inquilino ou proprietário | `GET /contratos` |
| `historico_contrato` | Histórico de um contrato | `GET /contratos/historico` |
| `listar_imoveis` | Imóveis, com busca textual e filtro de status | `GET /imoveis` |
| `listar_cidades` / `listar_bairros` | Cidades e bairros com imóveis | `GET /imoveis/cidades`, `/imoveis/bairros` |
| `listar_encargos_imovel` | Encargos (IPTU, condomínio etc.) de um imóvel | `GET /imoveis/encargos` |
| `listar_lancamentos_iptu` | Lançamentos de IPTU | `GET /imoveis/lancamentosiptu` |
| `listar_manutencoes` | Chamados de manutenção | `GET /manutencoes` |
| `listar_vistorias` | Vistorias de entrada, saída ou periódicas | `GET /vistorias` |
| `listar_despesas_contrato` | Despesas de contratos por período | `GET /despesas` |
| `listar_despesas_imoveis_vagos` | Despesas de imóveis desocupados | `GET /imoveisdespesa` |

Rotas da [especificação oficial no SwaggerHub](https://portal.swaggerhub.com/apis/superlogicaimobi/superlogica-imobiliarias-api/1.0.0) (v1.0.0). Datas podem ser informadas em DD/MM/AAAA ou AAAA-MM-DD; o servidor converte para MM/DD/AAAA, o formato da API. Cobranças, repasses e extratos ficam em outra API (Financeiro) e ainda não estão aqui.

### CRM Superlógica / Arbo (`superlogica-crm`)

| Ferramenta | O que faz | Rota da API |
| :---- | :---- | :---- |
| `buscar_imoveis_crm` | Busca por código, endereço, bairro, cidade, condomínio, quartos, valores ou texto. Descrição resumida e até 3 fotos | `GET /imoveis` |
| `detalhar_imovel_crm` | Descrição completa, características e **todas as fotos** (URLs, a principal primeiro) | `GET /imoveis/:id` |
| `listar_condominios_crm` / `detalhar_condominio_crm` | Condomínios, com descrição e fotos | `GET /condominios` |
| `listar_tipos_imovel_crm` | Tipos de imóvel | `GET /tiposimovel` |
| `listar_cidades_crm` / `listar_bairros_crm` | Cidades e bairros com contagem de imóveis | `GET /cidades`, `/bairros` |
| `detalhar_proprietario_crm` | Contato do proprietário de um imóvel (CPF/RG mascarados) | `GET /proprietarios/:prop_id` |
| `listar_leads_crm` / `detalhar_lead_crm` | Leads com contato, corretor e status | `GET /leads` (API de leads) |

Documentação oficial: [API de imóveis](https://documenter.getpostman.com/view/17050484/UVBzpAZ8) e [API de leads](https://documenter.getpostman.com/view/20302231/Uz5CNeHd). As ferramentas de imóveis exigem `ARBO_IMOVEIS_TOKEN` e as de leads, `ARBO_LEADS_TOKEN`. Por padrão, `buscar_imoveis_crm` traz imóveis ativos, **publicados ou não**, porque imóveis alugados costumam estar fora do site.

### Google Contatos (`google-contatos`)

| Ferramenta | O que faz |
| :---- | :---- |
| `buscar_contatos_google` | Busca por nome, telefone, e-mail ou empresa |
| `listar_contatos_google` | Lista a agenda, dos alterados mais recentemente para os mais antigos |
| `detalhar_contato_google` | Todos os dados de um contato |

> **Alternativa oficial:** o Google oferece um [servidor MCP remoto da People API](https://developers.google.com/people/v1/configure-mcp-server) (`https://people.googleapis.com/mcp/v1`), que pode ser adicionado ao Claude como conector personalizado, sem instalar nada. Ele faz **busca** de contatos, mas não lista a agenda inteira nem mascara documentos. Use o oficial se a busca bastar; use este servidor se quiser listagem completa, máscara LGPD ou rodar tudo no seu servidor.

---

## 📦 Instalação

Requisitos: **Node.js 22 ou superior** ([nodejs.org](https://nodejs.org)) e o **Claude Desktop** ([claude.ai/download](https://claude.ai/download)).

```bash
git clone https://github.com/danielsdian/superlogica-imobiliarias-mcp.git
cd superlogica-imobiliarias-mcp
npm install
npm run build
npm test        # opcional: testes com dados simulados, sem acessar nenhuma API
```

### Credenciais

- **ERP:** `app_token` e `access_token` gerados no Superlógica. Crie um **usuário dedicado, só de consulta**: o token herda as permissões de quem o gerou. A Superlógica cobra por integrações via API desde 01/07/2026; confirme com o suporte se a sua integração entra nessa cobrança.
- **CRM:** em [crm.arboimoveis.com.br](https://crm.arboimoveis.com.br), **Integrações > Integrações Personalizadas**, crie uma integração **API Imóveis** e outra **API Leads**. Cada uma gera um token.
- **Google Contatos:** veja [abaixo](#-google-contatos).

---

## 💻 Configuração no Claude Desktop

1. No Claude Desktop, abra **Configurações > Desenvolvedor > Editar configuração** (`claude_desktop_config.json`):
   - Windows: `%APPDATA%\Claude\claude_desktop_config.json`
   - macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`
2. Adicione os servidores que for usar (troque o caminho pelo da sua pasta; no Windows, use `\\`):

   ```json
   {
     "mcpServers": {
       "superlogica-erp": {
         "command": "node",
         "args": ["C:\\Users\\voce\\superlogica-imobiliarias-mcp\\dist\\erp\\index.js"],
         "env": {
           "SUPERLOGICA_APP_TOKEN": "...",
           "SUPERLOGICA_ACCESS_TOKEN": "..."
         }
       },
       "superlogica-crm": {
         "command": "node",
         "args": ["C:\\Users\\voce\\superlogica-imobiliarias-mcp\\dist\\crm\\index.js"],
         "env": {
           "ARBO_IMOVEIS_TOKEN": "...",
           "ARBO_LEADS_TOKEN": "..."
         }
       },
       "google-contatos": {
         "command": "node",
         "args": ["C:\\Users\\voce\\superlogica-imobiliarias-mcp\\dist\\google\\index.js"],
         "env": {
           "GOOGLE_CLIENT_ID": "...",
           "GOOGLE_CLIENT_SECRET": "...",
           "GOOGLE_REFRESH_TOKEN": "..."
         }
       }
     }
   }
   ```

3. Feche o Claude Desktop **completamente** (inclusive na bandeja do sistema) e abra de novo. No ícone de ferramentas aparecem os servidores configurados.

> Os tokens ficam em texto no `claude_desktop_config.json` do seu computador. Não compartilhe esse arquivo e nunca coloque tokens no repositório (o `.gitignore` já ignora `.env`).

### Variáveis de ambiente

| Variável | Servidor | Padrão | Descrição |
| :---- | :---- | :---- | :---- |
| `SUPERLOGICA_APP_TOKEN` | ERP | | Token da aplicação |
| `SUPERLOGICA_ACCESS_TOKEN` | ERP | | Token de acesso do usuário |
| `SUPERLOGICA_BASE_URL` | ERP | `https://apps.superlogica.net/imobiliaria/api` | URL da API (só HTTPS) |
| `ARBO_IMOVEIS_TOKEN` | CRM | | Token da integração "API Imóveis" |
| `ARBO_LEADS_TOKEN` | CRM | | Token da integração "API Leads" |
| `ARBO_IMOVEIS_BASE_URL` | CRM | `https://app-integracao.arboimoveis.com/api` | URL da API de imóveis |
| `ARBO_LEADS_BASE_URL` | CRM | `https://8cjlgzfyye.execute-api.sa-east-1.amazonaws.com/production` | URL da API de leads |
| `GOOGLE_CLIENT_ID` | Google | | Client ID OAuth (App para computador) |
| `GOOGLE_CLIENT_SECRET` | Google | | Client secret OAuth |
| `GOOGLE_REFRESH_TOKEN` | Google | | Gerado com `npm run google:auth` |
| `MCP_TIMEOUT_MS` | Todos | `20000` | Tempo máximo de espera por resposta |
| `MCP_MAX_RESPONSE_CHARS` | Todos | `60000` | Tamanho máximo da resposta; acima disso é truncada com aviso |
| `MCP_MASK_SENSITIVE` | Todos | `true` | Mascara CPF/CNPJ e dados bancários |

Os nomes antigos `SUPERLOGICA_TIMEOUT_MS`, `SUPERLOGICA_MAX_RESPONSE_CHARS` e `SUPERLOGICA_MASK_SENSITIVE` continuam aceitos. Modelo completo em [`.env.example`](.env.example).

---

## 👥 Google Contatos

Feito uma única vez, com a conta Google compartilhada:

1. Em [console.cloud.google.com](https://console.cloud.google.com), crie um projeto (ex.: "Claude Contatos").
2. Em **APIs e serviços > Biblioteca**, ative a **People API**.
3. Em **APIs e serviços > Tela de consentimento OAuth**, escolha o tipo **Externo**, preencha nome e e-mail, adicione o escopo `.../auth/contacts.readonly` e coloque a conta compartilhada como **usuário de teste**. Depois clique em **Publicar app** (em "Status de publicação"): enquanto o app estiver em teste, o Google invalida o refresh token a cada 7 dias.
4. Em **APIs e serviços > Credenciais**, crie um **ID do cliente OAuth** do tipo **App para computador**. Anote o *Client ID* e o *Client secret*.
5. No seu computador, dentro da pasta do projeto (depois do `npm run build`):

   ```bash
   # macOS/Linux
   GOOGLE_CLIENT_ID=... GOOGLE_CLIENT_SECRET=... npm run google:auth
   ```

   ```powershell
   # Windows (PowerShell)
   $env:GOOGLE_CLIENT_ID="..."; $env:GOOGLE_CLIENT_SECRET="..."; npm run google:auth
   ```

   O terminal mostra um endereço. Abra no navegador, entre com a **conta compartilhada** e autorize. O terminal exibe o `GOOGLE_REFRESH_TOKEN`.
6. Coloque `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` e `GOOGLE_REFRESH_TOKEN` na configuração (bloco `env` do `google-contatos` no Claude Desktop, ou `.env` do servidor). Trate o refresh token como senha: ele dá leitura a todos os contatos.

Para revogar o acesso a qualquer momento: [myaccount.google.com/permissions](https://myaccount.google.com/permissions) na conta compartilhada.

---

## 🌐 Servidor remoto (Docker)

Para usar os servidores no claude.ai e no celular, sem instalar nada em cada computador, rode-os em um servidor com Docker, atrás de um proxy com HTTPS. A imagem pronta (`ghcr.io/danielsdian/superlogica-imobiliarias-mcp`, para amd64 e arm64) é publicada a cada merge, então o servidor só precisa de `docker compose pull`, sem build. Passo a passo e exemplo de `compose.yaml` em [DOCKER.md](DOCKER.md).

---

## 🔒 Segurança e LGPD

- **Somente leitura por construção.** Todo acesso de dados passa por `getJson()` (`src/core/http.ts`), que só faz GET, em rotas fixas no código. O único POST do projeto é a troca do refresh token do Google por um token temporário, que é como o OAuth funciona.
- **Máscara antes de chegar ao Claude**, em todos os servidores:
  - **CPF e CNPJ** em campos próprios e no meio de textos livres. Ex.: `529.982.247-25` vira `***.982.247-**`.
  - **RG** e outros documentos.
  - **Dados bancários:** agência, conta, dígito, chave PIX, linha digitável, código de barras, cartão. Ex.: `987654-3` vira `****-3`.
  - **Senhas e tokens** que venham na resposta.
- **Nada é armazenado:** cada pergunta vai direto à API, e as fotos não são baixadas (só os links chegam ao Claude).
- Nomes, endereços, telefones e valores continuam visíveis, porque são necessários no dia a dia.

Detalhes no [caso de segurança](ASSURANCE_CASE.md) e na [política de segurança](SECURITY.md).

---

## 🩺 Solução de problemas

- **O servidor não aparece no Claude Desktop:** confira o caminho em `args`, se rodou `npm run build` e se reiniciou o app. Logs: `%APPDATA%\Claude\logs\mcp-server-<nome>.log` (Windows) ou `~/Library/Logs/Claude/mcp-server-<nome>.log` (macOS).
- **"Erro de configuração: faltam as variáveis…":** faltou alguma variável no bloco `env` daquele servidor.
- **HTTP 401 ou 403:** token inválido, expirado ou sem permissão. No CRM, confira se o token é da integração certa (API Imóveis ou API Leads).
- **"O Google recusou o refresh token":** foi revogado ou expirou (apps em modo de teste expiram em 7 dias). Publique o app na tela de consentimento e rode `npm run google:auth` de novo.
- **"Resposta truncada":** peça ao Claude para filtrar mais (status, imóvel, período) ou paginar.

---

## 🔧 Desenvolvimento

```bash
npm run typecheck
npm test
npm run build
npm run lint:md
npx @modelcontextprotocol/inspector node --env-file=.env dist/erp/index.js   # testar interativamente
```

| Caminho | Conteúdo |
| :---- | :---- |
| `src/core/` | Núcleo compartilhado: `http.ts` (GET, timeout, erros sem vazar tokens), `mask.ts` (LGPD), `config.ts`, `server.ts` (fábrica MCP), `stdio.ts` |
| `src/erp/` | Servidor do ERP: cliente com lista de rotas permitidas, ferramentas, configuração e entrada |
| `src/crm/` | Servidor do CRM: clientes das APIs de imóveis e leads, ferramentas, configuração e entrada |
| `src/google/` | Servidor do Google Contatos, mais `auth.ts` (`npm run google:auth`) |
| `test/` | Testes com `fetch` simulado: nenhuma chamada real |
| `docs/ARQUITETURA.md` | Arquitetura, decisões e fases futuras |
| `DOCKER.md`, `Dockerfile` | Implantação como servidor remoto |

Regras para assistentes de IA (Claude Code, Codex, Copilot, Cursor, Gemini CLI) ficam em [`AGENTS.md`](AGENTS.md).

---

## 🤝 Comunidade, segurança e contribuição

- **Dúvidas e suporte:** veja [SUPPORT.md](SUPPORT.md).
- **Contribuir:** leia o [guia de contribuição](CONTRIBUTING.md) e o [código de conduta](CODE_OF_CONDUCT.md).
- **Segurança:** reporte vulnerabilidades em particular, conforme a [política de segurança](SECURITY.md).
- **Governança e roadmap:** [GOVERNANCE.md](GOVERNANCE.md) e [ROADMAP.md](ROADMAP.md). Mudanças em [CHANGELOG.md](CHANGELOG.md).
- **Licença:** ainda não definida. Até lá, todos os direitos são reservados ao autor.

Este projeto é independente e não tem vínculo com a Superlógica, a Arbo Imóveis, o Google ou a Anthropic. Os nomes são usados só para identificar os sistemas com que ele se integra.
