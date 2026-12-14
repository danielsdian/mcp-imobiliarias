# Roadmap

Intenções para os próximos 12 meses (até dezembro de 2027). É uma declaração de intenção, não uma promessa. Sugestões são bem-vindas nas issues.

## Metas para 12 meses

| Meta | Indicador | Situação (14/12/2026) |
| :---- | :---- | :---- |
| Selo OpenSSF Best Practices | [Projeto 18159](https://www.bestpractices.dev/projects/18159) | *Passing*, *Silver* e *Baseline* 2 conquistados em 14/12/2026. *Gold* em 87% (relato do mantenedor); faltam só três critérios, que dependem de mais gente no projeto (abaixo) |
| OpenSSF Scorecard ≥ 8 | Badge do README | Em acompanhamento depois do ruleset da `main` e das correções de segurança |
| Escrita do ERP validada com a API real | Operações conferidas listadas no README do conector | Implementada (44 operações, desligadas por padrão); validação em andamento |
| Servidor remoto com OAuth em produção | Guia do provedor em [DOCKER.md](DOCKER.md) | Código pronto (HTTP sem estado, OAuth 2.1, limite por usuário); falta escolher o provedor e ligar |
| Releases reprodutíveis e verificáveis | SBOM, `SHA256SUMS.txt` e atestado em toda release | ✅ Feito: releases por conector, `.mcpb`, SBOM, `SHA256SUMS.txt` e atestado |

## Selos OpenSSF Best Practices: o que falta

Estado em 14/12/2026, segundo o mantenedor (a página do projeto é a fonte): *Passing*, *Silver* e *Baseline* 2 conquistados; *Gold* em 87%. O README mostra o selo de Best Practices (que acompanha o nível atual) e o de *Baseline*.

- ***Gold*, três critérios que só fecham com mais gente no projeto:** `bus_factor` (pelo menos duas pessoas capazes de tocar o projeto), `contributors_unassociated` (contribuidores relevantes sem vínculo entre si) e `two_person_review` (metade das mudanças revisada por quem não é o autor). O próximo passo é atrair colaboradores: as issues [`good first issue`](https://github.com/danielsdian/mcp-imobiliarias/labels/good%20first%20issue) são o começo.
- ***Baseline* 3:** a aprovação de outra pessoa nas mudanças depende do mesmo.
- **A pessoa de confiança não conta para o `bus_factor`:** ela só entra em ação nos casos do arranjo de continuidade de 14/12/2026 ([GOVERNANCE.md](GOVERNANCE.md#se-o-mantenedor-ficar-indisponível)); não participa do dia a dia nem revisa PRs. O arranjo atende a continuidade em até uma semana (*Silver* `access_continuity`).
- **Depende do mantenedor:** conferir as evidências antes de qualquer declaração de VEX (hoje o `.openvex.json` está vazio).
- **DCO:** commits de IA levam o `Signed-off-by` do mantenedor, por autorização dele de 14/12/2026 (revogável, registrada em `.github/dco-autorizados.txt`), conferido no PR e no commit da main. É escolha dele, e cabe a ele avaliar se atende o critério no formulário.
- **Verificação de releases:** os arquivos de release têm atestado Sigstore, e as imagens do GHCR passam a ter também (conferido na `nightly`; as versionadas ganham o atestado na próxima release). Como conferir: [README, "Verify releases"](README.md#verify-releases).

## Planejado

- **Documentos do ERP** (no conector `superlogica-erp`): contrato para impressão, PDF do laudo de vistoria e recibo de despesa. Testadas com a API real, as rotas não servem para isso: a de impressão só devolve um link que exige login (e registra a impressão no ERP), a do laudo devolve o catálogo de relatórios e a do recibo não gera nada. Volta à pauta se a Superlógica documentar os parâmetros. O código de barras de despesa fica de fora de propósito: é dado de pagamento.
- **Validação do DRE e do fluxo de caixa com dados reais** (no `superlogica-erp`): `calcular_dre` e `calcular_fluxo_caixa` já estão implementados, porque o relatório 111A volta vazio pela API. Falta conferir com um caso real o formato da categoria nas apropriações (`st_conta_cont`); o diagnóstico de lançamentos sem categoria ajuda nisso.
- **Escrita no ERP:** todas as rotas `POST` e `PUT` da especificação já têm ferramenta, cada uma desligada por padrão. Falta conferir com a API real os corpos que a especificação não documenta (29 rotas), e a importação de encargos e despesas por arquivo CSV, que precisa de envio de arquivo (veja [docs/ARQUITETURA.md](docs/ARQUITETURA.md#fase-3-em-andamento-acesso-de-escrita)).

- **Servidor remoto em produção:** escolher o provedor OAuth (Auth0, Keycloak ou similar), publicar em um domínio com TLS e ligar `MCP_OAUTH_*` nos três conectores.
- **Transcrição de áudios do WhatsApp:** validar a imagem do whisper.cpp na VPS (modelo `small`) e a transcrição em segundo plano na ponte.

## Já entregue

- Conectores `superlogica-erp` (33 ferramentas de leitura), `google-contatos` e `whatsapp`, com extensões `.mcpb` para o Claude Desktop.
- Escrita com prévia, confirmação e auditoria no ERP (44 operações) e no Google Contatos; no WhatsApp, só rascunhos (`preparar_resposta`).
- DRE e fluxo de caixa calculados, resumos de imóvel e de pessoa, e API Financeiro.
- Servidor HTTP nativo sem estado, OAuth 2.1 e limite de chamadas por usuário.
- Releases automáticas por conector, imagens Docker versionadas e cadeia de suprimentos endurecida.

## Possível no futuro

- **Envio automático no WhatsApp:** avaliado e deixado de lado pelo risco de banimento do número; só com nova decisão do mantenedor.

- **CRM Superlógica (Arbo Imóveis):** um conector somente leitura para imóveis (descrição completa e fotos), condomínios e leads chegou a ser escrito e foi retirado na versão 0.4.0. Exige que o plano do CRM inclua as integrações "API Imóveis" e "API Leads". O código continua no histórico do Git (pasta `connectors/superlogica-crm`) e pode voltar quando fizer sentido.

## Fora do escopo

- Armazenar, sincronizar ou fazer cache dos dados das fontes.
- Rotas genéricas ("chame qualquer endpoint") ou ferramentas que recebam URL do modelo.
- Conectores que não sigam as regras de [`AGENTS.md`](AGENTS.md#2-regras-invioláveis). Outros sistemas usados por imobiliárias são bem-vindos como conectores novos (veja [CONTRIBUTING.md](CONTRIBUTING.md#novo-conector)).
