# Roadmap

Intenções para os próximos meses. É uma declaração de intenção, não uma promessa. Sugestões são bem-vindas nas issues.

## Planejado

- **WhatsApp:** transcrição de áudios e um modo local (stdio) para o Claude Desktop.
- **Documentos do ERP** (no conector `superlogica-erp`): contrato para impressão, PDF do laudo de vistoria e recibo de despesa. Testadas com a API real, as rotas não servem para isso: a de impressão só devolve um link que exige login (e registra a impressão no ERP), a do laudo devolve o catálogo de relatórios e a do recibo não gera nada. Volta à pauta se a Superlógica documentar os parâmetros. O código de barras de despesa fica de fora de propósito: é dado de pagamento.
- **Validação do DRE e do fluxo de caixa com dados reais** (no `superlogica-erp`): `calcular_dre` e `calcular_fluxo_caixa` já estão implementados, porque o relatório 111A volta vazio pela API. Falta conferir com um caso real o formato da categoria nas apropriações (`st_conta_cont`); o diagnóstico de lançamentos sem categoria ajuda nisso.
- **Servidor remoto:** limite de requisições por usuário e OAuth também no MCP do WhatsApp. A entrada HTTP nativa com OAuth 2.1 dos conectores Node já existe (veja [docs/ARQUITETURA.md](docs/ARQUITETURA.md#fase-2-em-andamento-remoto-em-um-servidor)).
- **Extensões do Claude Desktop (`.mcpb`):** uma por conector, com instalação com um clique e tokens guardados no cofre do sistema operacional, em vez de texto no `claude_desktop_config.json`.
- **Escrita no ERP:** todas as rotas `POST` e `PUT` da especificação já têm ferramenta, cada uma desligada por padrão. Falta conferir com a API real os corpos que a especificação não documenta (29 rotas), e a importação de encargos e despesas por arquivo CSV, que precisa de envio de arquivo (veja [docs/ARQUITETURA.md](docs/ARQUITETURA.md#fase-3-em-andamento-acesso-de-escrita)).

## Possível no futuro

- **CRM Superlógica (Arbo Imóveis):** um conector somente leitura para imóveis (descrição completa e fotos), condomínios e leads chegou a ser escrito e foi retirado na versão 0.4.0. Exige que o plano do CRM inclua as integrações "API Imóveis" e "API Leads". O código continua no histórico do Git (pasta `connectors/superlogica-crm`) e pode voltar quando fizer sentido.

## Fora do escopo

- Armazenar, sincronizar ou fazer cache dos dados das fontes.
- Rotas genéricas ("chame qualquer endpoint") ou ferramentas que recebam URL do modelo.
- Conectores que não sigam as regras de [`AGENTS.md`](AGENTS.md#2-regras-invioláveis). Outros sistemas usados por imobiliárias são bem-vindos como conectores novos (veja [CONTRIBUTING.md](CONTRIBUTING.md#novo-conector)).
