# 🏢 MCP Imobiliárias

[![OpenSSF Best Practices](https://www.bestpractices.dev/projects/18159/badge)](https://www.bestpractices.dev/projects/18159) [![OpenSSF Baseline](https://www.bestpractices.dev/projects/18159/baseline)](https://www.bestpractices.dev/projects/18159) [![OpenSSF Scorecard](https://api.scorecard.dev/projects/github.com/danielsdian/mcp-imobiliarias/badge)](https://scorecard.dev/viewer/?uri=github.com/danielsdian/mcp-imobiliarias) [![SLSA Level 3](https://img.shields.io/badge/SLSA-Level%203-2E7D32)](ASSURANCE_CASE.md#conformidade-slsa-build-level-3) [![Attestations Sigstore](https://img.shields.io/badge/attestations-Sigstore%20SLSA-2E7D32?logo=sigstore&logoColor=white)](https://github.com/danielsdian/mcp-imobiliarias/attestations) [![CodeQL](https://github.com/danielsdian/mcp-imobiliarias/actions/workflows/codeql.yml/badge.svg)](https://github.com/danielsdian/mcp-imobiliarias/actions/workflows/codeql.yml) [![Socket Security](https://img.shields.io/badge/Socket_Security-passing-brightgreen?logo=socketdotdev&logoColor=white)](https://github.com/danielsdian/mcp-imobiliarias/actions/workflows/socket.yml)

[![Glama Score Badge](https://glama.ai/mcp/servers/danielsdian/mcp-imobiliarias/badges/score.svg)](https://glama.ai/mcp/servers/danielsdian/mcp-imobiliarias) [![TDQS 4.1–4.4/5](https://img.shields.io/badge/mcp--tdqs-4.1%E2%80%934.4%2F5%20(92%20tools)-2E7D32)](docs/INTERFACES.md) [![SonarQube Quality Gate](https://sonarcloud.io/api/project_badges/measure?project=danielsdian_mcp-imobiliarias&metric=alert_status)](https://sonarcloud.io/summary/new_code?id=danielsdian_mcp-imobiliarias) [![Reliability Rating](https://sonarcloud.io/api/project_badges/measure?project=danielsdian_mcp-imobiliarias&metric=reliability_rating)](https://sonarcloud.io/summary/new_code?id=danielsdian_mcp-imobiliarias) [![Security Rating](https://sonarcloud.io/api/project_badges/measure?project=danielsdian_mcp-imobiliarias&metric=security_rating)](https://sonarcloud.io/summary/new_code?id=danielsdian_mcp-imobiliarias) [![Maintainability Rating](https://sonarcloud.io/api/project_badges/measure?project=danielsdian_mcp-imobiliarias&metric=sqale_rating)](https://sonarcloud.io/summary/new_code?id=danielsdian_mcp-imobiliarias) [![LGPD máscara automática](https://img.shields.io/badge/LGPD-m%C3%A1scara%20autom%C3%A1tica-2E7D32)](ASSURANCE_CASE.md) [![Escrita desligada por padrão](https://img.shields.io/badge/escrita-desligada%20por%20padr%C3%A3o-2E7D32)](#-segurança-e-lgpd)

[![CI](https://github.com/danielsdian/mcp-imobiliarias/actions/workflows/ci.yml/badge.svg)](https://github.com/danielsdian/mcp-imobiliarias/actions/workflows/ci.yml) [![Imagens Docker](https://github.com/danielsdian/mcp-imobiliarias/actions/workflows/docker.yml/badge.svg)](https://github.com/danielsdian/mcp-imobiliarias/actions/workflows/docker.yml) [![Release](https://img.shields.io/github/v/release/danielsdian/mcp-imobiliarias?label=release&color=blue)](https://github.com/danielsdian/mcp-imobiliarias/releases) [![Node.js >=22](https://img.shields.io/badge/Node.js-%E2%89%A522-339933?logo=node.js&logoColor=white)](https://nodejs.org) [![TypeScript 7](https://img.shields.io/badge/TypeScript-7-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org) [![Python 3.15](https://img.shields.io/badge/Python-3.15-3776AB?logo=python&logoColor=white)](https://www.python.org) [![Go whatsmeow](https://img.shields.io/badge/Go-whatsmeow-00ADD8?logo=go&logoColor=white)](connectors/whatsapp/README.md) [![Extensão .mcpb](https://img.shields.io/badge/extens%C3%A3o-.mcpb-6E56CF)](#extensão-mcpb-recomendado) [![REUSE 3.3](https://img.shields.io/badge/REUSE_3.3-compliant-brightgreen?logo=spdx&logoColor=white)](https://github.com/danielsdian/mcp-imobiliarias/actions/workflows/ci.yml) [![Licença AGPL-3.0](https://img.shields.io/badge/licen%C3%A7a-AGPL--3.0-blue)](LICENSE)

Conectores [MCP (Model Context Protocol)](https://modelcontextprotocol.io) que dão ao **Claude** acesso de **leitura e, com salvaguardas, de escrita** aos sistemas do dia a dia de uma imobiliária: ERP de locação (com o financeiro), agenda do Google Contatos e WhatsApp.

Com eles, dá para perguntar ao Claude coisas como *"quais contratos vencem o reajuste em janeiro?"*, *"quais imóveis estão vagos e quanto gastamos com eles?"* ou *"qual o telefone do inquilino desse contrato?"*, sem exportar planilhas.

## 🛡️ Engenharia de segurança e qualidade por design

- **Privacidade LGPD antes do modelo:** CPF/CNPJ, RG, dados bancários, chaves PIX, linhas digitáveis e tokens são mascarados em memória (`packages/core/src/mask.ts`) antes de qualquer resposta chegar ao Claude.
- **Escrita bloqueada por padrão com supervisão humana:** nenhuma operação de alteração é exposta sem habilitação explícita; quando ativa, exige prévia (`idPrevia`), confirmação do usuário e registro de auditoria.
- **Cadeia de suprimentos verificável (SLSA Level 3):** releases e imagens Docker assinadas com proveniência Sigstore, SBOM CycloneDX, builds reproduzíveis SHA-256, OpenVEX, análise contínua via CodeQL, SonarCloud (AAA / 0 issues), Socket Security, fuzzing (ClusterFuzzLite) e testes de mutação (StrykerJS).
- **Superfície mínima de ataque:** o núcleo `@mcp-imobiliarias/core` mantém apenas 3 dependências de produção (`@modelcontextprotocol/server`, `zod` e `jose`).

## 🌎 Overview (English)

**mcp-imobiliarias** is a security-first set of [Model Context Protocol](https://modelcontextprotocol.io) servers that give Claude read access (and opt-in, human-approved write access) to the systems a Brazilian real-estate agency uses: the Superlógica ERP, Google Contacts and WhatsApp. Built with **OpenSSF Best Practices (Silver)**, **SLSA Level 3** provenance, **SonarCloud AAA (0 issues)**, and audited tool definitions (**TDQS 4.1–4.4/5 across 92 tools**), every response is masked for LGPD (CPF/CNPJ, bank data, secrets) before reaching the model, and writes remain off by default with mandatory preview, explicit user confirmation and audit logging.

**Quick start:** download a `.mcpb` from [Releases](https://github.com/danielsdian/mcp-imobiliarias/releases) and open it in Claude Desktop, or build from source (Node.js 22+):

```bash
git clone [https://github.com/danielsdian/mcp-imobiliarias.git](https://github.com/danielsdian/mcp-imobiliarias.git) && cd mcp-imobiliarias
npm ci && npm run build && npm test
```

**Get help and contribute:** report bugs or ideas in [Issues](https://github.com/danielsdian/mcp-imobiliarias/issues), send changes via pull request ([CONTRIBUTING.md](CONTRIBUTING.md)), and report vulnerabilities privately ([SECURITY.md](SECURITY.md)). Issues and pull requests are welcome in **Portuguese or English**. Full interface reference (MCP tools, HTTP routes, environment variables): [docs/INTERFACES.md](docs/INTERFACES.md).

**Links rápidos:** [Início rápido](#-início-rápido) · [Conectores](#-conectores) · [Google Contatos](#-por-que-um-conector-próprio-para-o-google-contatos) · [Instalação](#-instalação) · [Claude Desktop](#-configuração-no-claude-desktop) · [Servidor remoto](#-servidor-remoto-docker) · [Segurança](#-segurança-e-lgpd) · [Caso de segurança](ASSURANCE_CASE.md) · [Desenvolvimento](#-desenvolvimento) · [Contribuir](#-comunidade-segurança-e-contribuição)

---

## 🚀 Início rápido

1. **Obter:** baixe o `.mcpb` do conector nas [releases](https://github.com/danielsdian/mcp-imobiliarias/releases) e abra no Claude Desktop ([detalhes](#extensão-mcpb-recomendado)), ou clone e compile ([Instalação](#-instalação)).
2. **Configurar:** preencha as credenciais pedidas (cada README de conector explica como obtê-las). A escrita fica desligada.
3. **Usar:** pergunte ao Claude, por exemplo, *"quais contratos vencem o reajuste em janeiro?"*.
4. **Reportar bugs e sugerir melhorias:** [issues](https://github.com/danielsdian/mcp-imobiliarias/issues/new/choose); **contribuir:** [CONTRIBUTING.md](CONTRIBUTING.md); **vulnerabilidades:** em particular, pela [política de segurança](SECURITY.md).

Referência completa das interfaces externas (ferramentas MCP com parâmetros e modo leitura/escrita, saída mascarada, rotas HTTP e variáveis de ambiente): [docs/INTERFACES.md](docs/INTERFACES.md).

---

## 🧩 Conectores

Cada conector é um servidor MCP independente, com as próprias credenciais e a própria imagem Docker. O WhatsApp tem duas imagens (ponte e MCP) e reimplementa em Python as mesmas regras de segurança e máscara. Os conectores em Node compartilham o núcleo [`packages/core`](packages/core) (HTTP de leitura, máscara LGPD, configuração). Instale só os que usar.

| Conector | Sistema | Ferramentas | TDQS (`mcp-tdqs`) | Situação |
| :---- | :---- | :---- | :---- | :---- |
| [`superlogica-erp`](connectors/superlogica-erp/README.md) | ERP Superlógica Imobiliárias: contratos, imóveis administrados, encargos/IPTU, manutenções, vistorias, despesas, cobranças, repasses, pessoas (proprietários, inquilinos, fiadores, corretores) e financeiro (inadimplência, cobranças, contas a pagar, caixa, plano de contas, fornecedores, clientes, notas fiscais), resumos de imóvel e de pessoa, e DRE e fluxo de caixa calculados pelo conector | 33 (+44 de escrita, desligadas por padrão) | **4.1 / 5** (77 tools) | ✅ Disponível |
| [`google-contatos`](connectors/google-contatos/README.md) | Google Contatos (People API): busca e listagem da agenda, relatório de divergências com o cadastro do ERP e, opcionalmente, criação e correção de contatos com confirmação | 4 (+2 com escrita) | **4.4 / 5** (6 tools) | ✅ Disponível |
| [`whatsapp`](connectors/whatsapp/README.md) | WhatsApp: conversas de um número, via ponte [whatsmeow](https://github.com/tulir/whatsmeow) (Go) que grava as mensagens e MCP em Python que as lê, com transcrição de áudios opcional | 8 (+1 com transcrição) | **4.3 / 5** (9 tools) | ✅ Disponível (remoto ou local; [aviso sobre os Termos do WhatsApp](connectors/whatsapp/README.md)) |

> **Qualidade das definições MCP (TDQS 4.1–4.4/5):** todas as 92 ferramentas foram auditadas com [`mcp-tdqs`](https://github.com/glama-ai/mcp-tdqs) e documentadas em [`docs/INTERFACES.md`](docs/INTERFACES.md), garantindo descrições sem ambiguidade, esquemas Zod estritos e menor taxa de erro na escolha de ferramentas pelo Claude.

### 👥 Por que um conector próprio para o Google Contatos

O Google tem um [servidor MCP oficial da People API](https://developers.google.com/people/v1/configure-mcp-server), mas ele só **busca** contatos (`search_contacts`), com escopo somente leitura. Não lista a agenda inteira, não compara com outro sistema e não mascara documentos. O conector [`google-contatos`](connectors/google-contatos/README.md) lê a agenda completa, compara com o cadastro do ERP, que costuma estar mais atualizado, e, se você ligar a escrita, corrige os contatos no Google depois da sua confirmação, um por vez. Como o WhatsApp do celular usa a agenda do Google, alinhar os dois corrige também os nomes no WhatsApp.

**Por que separados?** Cada sistema tem tokens, permissões e ritmo de mudança próprios. Separados, um token com problema não derruba os outros, dá para ligar e desligar cada sistema no Claude, e a escrita de cada sistema fica isolada no próprio conector.

**Cruzando sistemas.** Com vários conectores ligados, o próprio Claude cruza os dados: por exemplo, busca o inquilino de um contrato no ERP e o telefone dele no Google Contatos, ou lê as pessoas do ERP e pede ao `google-contatos` o relatório do que falta ou está diferente na agenda.

---

## 📦 Instalação

Requisitos: **Node.js 22 ou superior** ([nodejs.org](https://nodejs.org)) e o **Claude Desktop** ([claude.ai/download](https://claude.ai/download)).

```bash
git clone [https://github.com/danielsdian/mcp-imobiliarias.git](https://github.com/danielsdian/mcp-imobiliarias.git)
cd mcp-imobiliarias
npm ci
npm run build   # compila o núcleo e todos os conectores
npm test        # opcional: testes com dados simulados, sem acessar nenhuma API
```

Como obter as credenciais de cada sistema está no README de cada conector.

---

## 💻 Configuração no Claude Desktop

### Extensão `.mcpb` (recomendado)

Sem Node.js nem clone do repositório: baixe o `.mcpb` do conector na [página de releases](https://github.com/danielsdian/mcp-imobiliarias/releases) (ex.: `superlogica-erp-<versão>.mcpb`) e dê dois cliques nele, ou arraste para a janela do Claude Desktop. O Desktop pede as credenciais num formulário e guarda os tokens no cofre do sistema operacional (Keychain no macOS, Credential Manager no Windows). Escrita continua desligada até você preencher o campo **Escrita**. Para gerar o pacote do código atual: `npm run mcpb` (sai em `dist-mcpb/`).

Extensões disponíveis: `superlogica-erp`, `google-contatos` e `whatsapp` (esta exige o [uv](https://docs.astral.sh/uv/) e a ponte rodando no computador; veja o [modo local](connectors/whatsapp/README.md#-modo-local-claude-desktop)).

### Configuração manual

1. No Claude Desktop, abra **Configurações > Desenvolvedor > Editar configuração** (`claude_desktop_config.json`):
   - Windows: `%APPDATA%\Claude\claude_desktop_config.json`
   - macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`
2. Adicione um bloco por conector, apontando para `connectors/<conector>/dist/index.js` (troque o caminho pelo da sua pasta; no Windows, use `\\`):

   ```json
   {
     "mcpServers": {
       "superlogica-erp": {
         "command": "node",
         "args": ["C:\\Users\\voce\\mcp-imobiliarias\\connectors\\superlogica-erp\\dist\\index.js"],
         "env": {
           "SUPERLOGICA_APP_TOKEN": "...",
           "SUPERLOGICA_ACCESS_TOKEN": "..."
         }
       }
     }
   }
   ```

   As variáveis de cada conector estão no README dele. Todos aceitam também `MCP_TIMEOUT_MS`, `MCP_MAX_RESPONSE_CHARS` e `MCP_MASK_SENSITIVE`. Modelo completo em [`.env.example`](.env.example).
3. Feche o Claude Desktop **completamente** (inclusive na bandeja do sistema) e abra de novo. No ícone de ferramentas aparecem os conectores configurados.

> Os tokens ficam em texto no `claude_desktop_config.json` do seu computador. Não compartilhe esse arquivo e nunca coloque tokens no repositório (o `.gitignore` já ignora `.env`).

---

## 🌐 Servidor remoto (Docker)

**Tags das imagens:** `nightly` é gerada a cada merge na `main` (para testar o que ainda não saiu); `latest` e `X.Y.Z` só mudam quando sai uma release. Para produção, prefira uma versão fixa. Veja [DOCKER.md](DOCKER.md#acesso-às-imagens).

Para usar os conectores no claude.ai e no celular, sem instalar nada em cada computador, rode-os em um servidor com Docker, atrás de um proxy com HTTPS. Cada conector tem uma imagem pronta (`ghcr.io/danielsdian/mcp-imobiliarias/<conector>`, amd64 e arm64), publicada a cada merge na `main`, então o servidor só precisa de `docker compose pull`, sem build. Os conectores Node falam Streamable HTTP nativo, sem estado, com login por [OAuth 2.1](DOCKER.md#oauth-21-recomendado) e lista de usuários permitidos. Passo a passo e exemplo de `compose.yaml` em [DOCKER.md](DOCKER.md).

### Verify releases

Cada release traz `SHA256SUMS.txt`, SBOM CycloneDX (`*-sbom.cdx.json`; no WhatsApp, `whatsapp-sbom.cdx.json` do Python e `whatsapp-bridge-sbom.cdx.json` da ponte Go, gerado com `cyclonedx-gomod`) e atestado de proveniência Sigstore; as imagens Docker têm SBOM e proveniência do BuildKit.

```bash
sha256sum -c SHA256SUMS.txt --ignore-missing
gh attestation verify superlogica-erp-<versão>.mcpb --repo danielsdian/mcp-imobiliarias \
  --signer-workflow danielsdian/mcp-imobiliarias/.github/workflows/release.yml
```

`--signer-workflow` garante que o arquivo foi gerado pelo workflow de release deste repositório, e não por outro workflow qualquer do mesmo repo.

Cada release também traz `<tag>.intoto.jsonl`: a proveniência SLSA (declaração in-toto assinada via Sigstore) do mesmo atestado, para conferir sem consultar a API do GitHub:

```bash
gh attestation verify superlogica-erp-<versão>.mcpb --repo danielsdian/mcp-imobiliarias \
  --bundle superlogica-erp-v<versão>.intoto.jsonl
```

As releases nascem como rascunho e só são publicadas depois que as imagens e todos os arquivos foram anexados, tornando-se imutáveis após a publicação. As releases atuais publicadas (`superlogica-erp`, `google-contatos` e `whatsapp`) já incluem os atestados de proveniência.

As imagens Docker do GHCR também têm atestado Sigstore de proveniência, gravado no registro e ligado ao digest da imagem. O `gh` resolve a tag para o digest da imagem e confere o atestado desse digest:

```bash
gh attestation verify oci://ghcr.io/danielsdian/mcp-imobiliarias/superlogica-erp:<versão> --repo danielsdian/mcp-imobiliarias \
  --signer-workflow danielsdian/mcp-imobiliarias/.github/workflows/docker.yml
```

O mesmo vale para `google-contatos`, `whatsapp-bridge` e `whatsapp-mcp`. O atestado vale para as imagens publicadas depois da data em que foi adotado; imagens mais antigas não têm. A proveniência e o SBOM do BuildKit continuam disponíveis com `docker buildx imagetools inspect <imagem> --format '{{json .Provenance}}'`.

---

## 🔒 Segurança e LGPD

[![Builds reproduzíveis SHA-256](https://img.shields.io/badge/builds-reproduz%C3%ADveis%20SHA--256-2E7D32)](scripts/conferir-build-repetivel.sh) [![SBOM CycloneDX](https://img.shields.io/badge/SBOM-CycloneDX-025E8C)](https://github.com/danielsdian/mcp-imobiliarias/releases) [![OpenVEX v0.2.0](https://img.shields.io/badge/OpenVEX-v0.2.0-025E8C)](.openvex.json) [![Dependabot ativo](https://img.shields.io/badge/Dependabot-ativo-025E8C?logo=dependabot&logoColor=white)](.github/dependabot.yml) [![SonarCloud Issues](https://img.shields.io/sonar/violations/danielsdian_mcp-imobiliarias?server=https%3A%2F%2Fsonarcloud.io&label=SonarCloud%20issues)](https://sonarcloud.io/summary/new_code?id=danielsdian_mcp-imobiliarias) [![Cobertura](https://sonarcloud.io/api/project_badges/measure?project=danielsdian_mcp-imobiliarias&metric=coverage)](https://sonarcloud.io/summary/new_code?id=danielsdian_mcp-imobiliarias) [![Auth OAuth 2.1 | PKCE](https://img.shields.io/badge/auth-OAuth%202.1%20%7C%20PKCE-6E56CF)](DOCKER.md#oauth-21-recomendado)

- **Leitura e escrita separadas.** A leitura passa por `getJson()` (`packages/core/src/http.ts`), que só faz GET, em rotas fixas no código. A escrita é ligada por conector, com variável própria, e segue sempre o mesmo modelo: operações e rotas fixas no código, prévia do que vai mudar, gravação só depois da confirmação do usuário e registro de auditoria. Hoje têm escrita o [ERP](connectors/superlogica-erp/README.md#-escrita-opcional-desligada-por-padrão) (as rotas `POST` e `PUT` da especificação) e o Google Contatos (criar e corrigir contatos): desligada por padrão, com prévia, aprovação e auditoria. O WhatsApp não envia: só prepara um link com o texto para você enviar.
- **Máscara antes de chegar ao Claude**, em todos os servidores:
  - **CPF e CNPJ** em campos próprios e no meio de textos livres. Ex.: `529.982.247-25` vira `***.982.247-**`.
  - **RG** e outros documentos.
  - **Dados bancários:** agência, conta, dígito, chave PIX, linha digitável, código de barras, cartão. Ex.: `987654-3` vira `****-3`.
  - **Senhas e tokens** que venham na resposta.
- **Nada é armazenado:** cada pergunta vai direto à API, e as fotos não são baixadas (só os links chegam ao Claude). A exceção é a ponte do WhatsApp, que guarda as mensagens (e, se ligado, os áudios por N dias) num volume local.
- Nomes, endereços, telefones e valores continuam visíveis, porque são necessários no dia a dia.
- **A URL de um conector remoto é uma credencial:** fica só nas configurações do Claude e no `.env` do servidor, nunca no repositório nem em projetos compartilhados.

> **Escopo da reprodutibilidade:** o selo **Builds reproduzíveis SHA-256** refere-se à verificação executada por `scripts/conferir-build-repetivel.sh` — e não às imagens Docker, que aplicam `apk upgrade`/`apt-get upgrade` em tempo de build para incorporar correções de segurança da distribuição.

Detalhes no [caso de segurança](ASSURANCE_CASE.md) e na [política de segurança](SECURITY.md).

---

## 🩺 Solução de problemas

- **O conector não aparece no Claude Desktop:** na extensão `.mcpb`, veja **Configurações > Extensões** (campos obrigatórios e o log da extensão). Na configuração manual, confira o caminho em `args`, se rodou `npm run build` e se reiniciou o app. Logs: `%APPDATA%\Claude\logs\mcp-server-<nome>.log` (Windows) ou `~/Library/Logs/Claude/mcp-server-<nome>.log` (macOS).
- **"Erro de configuração: faltam as variáveis…":** faltou alguma variável no bloco `env` daquele servidor.
- **HTTP 401 ou 403:** token inválido, expirado ou sem permissão.
- **"Resposta truncada":** peça ao Claude para filtrar mais (status, imóvel, período) ou paginar.

---

## 🔧 Desenvolvimento

O repositório é um monorepo com [npm workspaces](https://docs.npmjs.com/cli/using-npm/workspaces) e TypeScript com project references.

```bash
npm run typecheck
npm test
npm run build
npm run lint:md
npx @modelcontextprotocol/inspector node --env-file=.env connectors/superlogica-erp/dist/index.js   # testar interativamente
```

| Caminho | Conteúdo |
| :---- | :---- |
| `packages/core/` | Núcleo compartilhado (`@mcp-imobiliarias/core`): `http.ts` (GET, timeout, erros sem vazar tokens), `mask.ts` (LGPD), `config.ts`, `server.ts` (fábrica MCP), `entrada.ts` (stdio ou HTTP), `oauth.ts`, `escrita.ts` (prévia e auditoria) |
| `connectors/<conector>/` | Um conector: `src/` (cliente, ferramentas, configuração e entrada), `test/` (com `fetch` simulado) e `README.md` |
| `scripts/` | `empacotar-mcpb.mjs` (gera as extensões `.mcpb`, com esbuild nos conectores Node, `uv.lock` conferido contra os hashes no WhatsApp e teste de fumaça) e `conferir-build-repetivel.sh` (confere builds reproduzíveis) |
| `test-utils/` | Utilidades de teste compartilhadas (`fetch` simulado) |
| `docker/` e Dockerfiles do WhatsApp | `docker/node.Dockerfile` (imagem dos conectores Node, via `--build-arg CONNECTOR=<conector>`) e Dockerfiles de ponte/MCP em `connectors/whatsapp/` |
| `docs/ARQUITETURA.md` | Arquitetura, decisões e fases futuras |
| `docs/adr/` | ADRs das decisões arquiteturais duráveis |
| `docs/IMPORTAR-WHATSAPP.md` | Procedimento para trazer o conector do WhatsApp com histórico |

Para criar um conector novo, veja [CONTRIBUTING.md](CONTRIBUTING.md#novo-conector). Regras para assistentes de IA (Claude Code, Codex, Copilot, Cursor, Gemini CLI) ficam em [`AGENTS.md`](AGENTS.md).

---

## 🤝 Comunidade, segurança e contribuição

[![Good First Issues](https://img.shields.io/github/issues/danielsdian/mcp-imobiliarias/good%20first%20issue?label=good%20first%20issues&color=2E7D32)](https://github.com/danielsdian/mcp-imobiliarias/labels/good%20first%20issue)

O projeto tem um único mantenedor e procura mais gente. Para começar, escolha uma das issues marcadas [`good first issue`](https://github.com/danielsdian/mcp-imobiliarias/labels/good%20first%20issue) (testes, exemplos de uso nos READMEs e instalação do zero). Leia o [guia de contribuição](CONTRIBUTING.md) (inclusive o sign-off DCO em todo commit) e abra o PR; o CI confere o resto. Outros sistemas usados por imobiliárias também são bem-vindos como conectores novos.

- **Dúvidas e suporte:** veja [SUPPORT.md](.github/SUPPORT.md).
- **Contribuir:** leia o [guia de contribuição](CONTRIBUTING.md) e o [código de conduta](CODE_OF_CONDUCT.md).
- **Segurança:** reporte vulnerabilidades em particular, conforme a [política de segurança](SECURITY.md).
- **Governança e roadmap:** [GOVERNANCE.md](GOVERNANCE.md) e [ROADMAP.md](ROADMAP.md). Mudanças em [CHANGELOG.md](CHANGELOG.md).
- **Licença:** [GNU AGPL-3.0](LICENSE) (`AGPL-3.0-only`). Você pode usar, estudar, modificar e redistribuir o código, inclusive comercialmente, desde que mantenha a mesma licença e publique o código-fonte das suas modificações, **também quando oferecer o software pela rede** (por exemplo, como serviço). Para usar sem essas obrigações, por exemplo num produto fechado, fale com o mantenedor sobre uma licença comercial.

Este projeto é independente e não tem vínculo com a Superlógica, o Google, a Meta (WhatsApp) ou a Anthropic. Os nomes são usados só para identificar os sistemas com que ele se integra.
