# Roadmap

Intenções para os próximos 12 meses (até dezembro de 2027). É uma declaração de intenção, não uma promessa. Sugestões são bem-vindas nas issues.

## Metas para 12 meses

| Meta | Indicador | Situação (18/12/2026) |
| :---- | :---- | :---- |
| Selo OpenSSF Best Practices | [Projeto 18159](https://www.bestpractices.dev/projects/18159) ([JSON](https://www.bestpractices.dev/projects/18159.json)) | Em 14/12/2026: *Passing* e *Silver* conquistados, *Baseline* 1 e 2 conquistados, *Gold* em 87% e *Baseline* 3 em 95%. Faltam só critérios que dependem de um segundo colaborador (abaixo) |
| OpenSSF Scorecard ≥ 8 | Badge do README | ✅ Feito: nota ≥ 8 alcançada (badge no README) |
| SLSA Build Level 3 | Proveniência verificável (`slsa-verifier` e `gh attestation verify`) e rulesets íntegros | Em andamento: proveniência pelos geradores isolados do `slsa-github-generator` (build sem permissão de assinar), SBOM e `SHA256SUMS.txt`; falta conferir a primeira release com `slsa-verifier` e revisar as regras |
| Escrita do ERP validada com a API real | Operações conferidas listadas no README do conector | Implementada (44 operações, desligadas por padrão); validação em andamento |
| Servidor remoto com OAuth em produção | Guia do provedor em [DOCKER.md](DOCKER.md) | Código pronto (HTTP sem estado, OAuth 2.1, limite por usuário); falta escolher o provedor e ligar |
| Releases reprodutíveis e verificáveis | SBOM, `SHA256SUMS.txt` e atestado em toda release | ✅ Feito: releases por conector, `.mcpb`, SBOM, `SHA256SUMS.txt` e atestado |

## Selos OpenSSF Best Practices: o que falta

Estado em 14/12/2026 na página do projeto: *Passing*, *Silver*, *Baseline* 1 e 2 conquistados; *Gold* em 87% e *Baseline* 3 em 95%. O selo do README (Best Practices) acompanha o nível atual e hoje mostra *silver*; o selo *Baseline* aparece ao lado.

Falta só o que depende de um segundo colaborador no projeto:

- ***Gold*:** `bus_factor` (pelo menos duas pessoas capazes de tocar o projeto), `contributors_unassociated` (contribuidores relevantes sem vínculo entre si) e `two_person_review` (metade das mudanças revisada por quem não é o autor).
- ***Baseline* 3:** OSPS-QA-07.01 (aprovação das mudanças por outra pessoa).

## Meta: atrair um segundo colaborador

Para fechar os critérios acima, a meta é ter pelo menos uma pessoa de fora, ativa e com vínculo próprio, que contribua e revise PRs: manter as issues [`good first issue`](https://github.com/danielsdian/mcp-superlogica-imobiliarias/labels/good%20first%20issue) abertas e divulgar o projeto em comunidades de Superlógica e de MCP. **A pessoa de confiança do arranjo de continuidade não conta para o *bus factor*:** ela só entra em ação nos casos descritos no [GOVERNANCE.md](GOVERNANCE.md#se-o-mantenedor-ficar-indisponível) e não participa do dia a dia nem revisa PRs.

## Planejado

- **Documentos do ERP** (no conector `superlogica-erp`): contrato para impressão, PDF do laudo de vistoria e recibo de despesa. Testadas com a API real, as rotas não servem para isso: a de impressão só devolve um link que exige login (e registra a impressão no ERP), a do laudo devolve o catálogo de relatórios e a do recibo não gera nada. Volta à pauta se a Superlógica documentar os parâmetros. O código de barras de despesa fica de fora de propósito: é dado de pagamento.
- **Validação do DRE e do fluxo de caixa com dados reais** (no `superlogica-erp`): `calcular_dre` e `calcular_fluxo_caixa` já estão implementados, porque o relatório 111A volta vazio pela API. Falta conferir com um caso real o formato da categoria nas apropriações (`st_conta_cont`); o diagnóstico de lançamentos sem categoria ajuda nisso.
- **Escrita no ERP:** todas as rotas `POST` e `PUT` da especificação já têm ferramenta, cada uma desligada por padrão. Falta conferir com a API real os corpos que a especificação não documenta (29 rotas), e a importação de encargos e despesas por arquivo CSV, que precisa de envio de arquivo (veja [docs/ARQUITETURA.md](docs/ARQUITETURA.md#fase-3-em-andamento-acesso-de-escrita)).
- **Servidor remoto em produção:** escolher o provedor OAuth (Auth0, Keycloak ou similar), publicar em um domínio com TLS e ligar `MCP_OAUTH_*` nos conectores (os três em Node e, no WhatsApp, `MCP_OAUTH_EMISSOR` do MCP em Python).
- **Compatibilidade com outras IAs (ex.: Gemini):** validar e documentar o uso dos conectores via stdio e Streamable HTTP/OAuth 2.1 em clientes MCP além do Claude (como Gemini CLI), preservando máscara LGPD e confirmação humana na escrita.

## Já entregue

- Conectores `superlogica-erp` (33 ferramentas de leitura), `google-contatos`, `whatsapp` e `scaza` (5 ferramentas, somente leitura, com os `POST` de leitura da [ADR 0005](docs/adr/0005-scaza-post-de-leitura-em-rotas-fixas.md)), com extensões `.mcpb` para o Claude Desktop.
- Escrita com prévia, confirmação e auditoria no ERP (44 operações) e no Google Contatos; no WhatsApp, só rascunhos (`preparar_resposta`).
- Transcrição de áudios do WhatsApp com a imagem do `whisper.cpp` compilada no GitHub Actions (modelo `small`) em segundo plano na ponte e sob demanda no MCP.
- DRE e fluxo de caixa calculados, resumos de imóvel e de pessoa, e API Financeiro.
- Servidor HTTP nativo sem estado, OAuth 2.1 e limite de chamadas por usuário.
- Releases automáticas por conector, imagens Docker versionadas e cadeia de suprimentos endurecida.
- Descrições das ferramentas revisadas pela avaliação TDQS, `outputSchema` nas listagens do ERP e nas ferramentas do WhatsApp e avaliação TDQS no CI (`tdqs.yml`).
- `HEALTHCHECK` em todas as imagens (`/healthz` nos conectores Node e no MCP do WhatsApp; marca de conexão na ponte; `/health` no whisper).

## Possível no futuro

- **Envio automático no WhatsApp:** avaliado e deixado de lado pelo risco de banimento do número; só com nova decisão do mantenedor.
- **CRM Superlógica (Arbo Imóveis):** um conector somente leitura para imóveis (descrição completa e fotos), condomínios e leads chegou a ser escrito e foi retirado na versão 0.4.0. Exige que o plano do CRM inclua as integrações "API Imóveis" e "API Leads". O código continua no histórico do Git (pasta `connectors/superlogica-crm`) e pode voltar quando fizer sentido.

## Fora do escopo

- Armazenar, sincronizar ou fazer cache dos dados das fontes.
- Rotas genéricas ("chame qualquer endpoint") ou ferramentas que recebam URL do modelo.
- Conectores que não sigam as regras de [`AGENTS.md`](AGENTS.md#2-regras-invioláveis). Outros sistemas usados por imobiliárias são bem-vindos como conectores novos (veja [CONTRIBUTING.md](CONTRIBUTING.md#novo-conector)).
