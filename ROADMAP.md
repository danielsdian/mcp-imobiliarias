# Roadmap

Intenções para os próximos meses. É uma declaração de intenção, não uma promessa. Sugestões são bem-vindas nas issues.

## Planejado

- **WhatsApp:** transcrição de áudios e um modo local (stdio) para o Claude Desktop.
- **Documentos do ERP** (no conector `superlogica-erp`): contrato para impressão, PDF do laudo de vistoria e recibo de despesa. Testadas com a API real, as rotas não servem para isso: a de impressão só devolve um link que exige login (e registra a impressão no ERP), a do laudo devolve o catálogo de relatórios e a do recibo não gera nada. Volta à pauta se a Superlógica documentar os parâmetros. O código de barras de despesa fica de fora de propósito: é dado de pagamento.
- **Resumo do DRE** (no `superlogica-erp`): o relatório 111A (Demonstrativo de Receitas e Despesas) volta vazio pela API, então o conector calcularia o resultado do período a partir do plano de contas e das contas a pagar e cobranças por categoria. A outra saída é a Superlógica informar o parâmetro de exportação do relatório.
- **Servidor remoto nativo:** entrypoint Streamable HTTP próprio com OAuth 2.1, substituindo a ponte stdio → HTTP (veja [docs/ARQUITETURA.md](docs/ARQUITETURA.md#fase-2-em-andamento-remoto-em-um-servidor)).
- **Extensões do Claude Desktop (`.mcpb`):** uma por conector, com instalação com um clique e tokens guardados no cofre do sistema operacional, em vez de texto no `claude_desktop_config.json`.
- **Mais operações de escrita no ERP:** a primeira versão (histórico de contrato e chamados de manutenção) já existe, desligada por padrão. Próximas candidatas, cada uma com decisão explícita: histórico da manutenção (a API só tem `PUT /manutencoes/historico`, sem corpo documentado), vincular fornecedor e orçamento à manutenção, e vistorias. **Fora até decisão explícita**, porque mexem com dinheiro ou desfazem lançamentos: liquidar, estornar e invalidar despesas, aplicar ou adiar reajuste, lançar encargos e despesas, e qualquer `DELETE` (veja [docs/ARQUITETURA.md](docs/ARQUITETURA.md#fase-3-em-andamento-acesso-de-escrita)).

## Possível no futuro

- **CRM Superlógica (Arbo Imóveis):** um conector somente leitura para imóveis (descrição completa e fotos), condomínios e leads chegou a ser escrito e foi retirado na versão 0.4.0. Exige que o plano do CRM inclua as integrações "API Imóveis" e "API Leads". O código continua no histórico do Git (pasta `connectors/superlogica-crm`) e pode voltar quando fizer sentido.

## Fora do escopo

- Armazenar, sincronizar ou fazer cache dos dados das fontes.
- Rotas genéricas ("chame qualquer endpoint") ou ferramentas que recebam URL do modelo.
- Conectores que não sigam as regras de [`AGENTS.md`](AGENTS.md#2-regras-invioláveis). Outros sistemas usados por imobiliárias são bem-vindos como conectores novos (veja [CONTRIBUTING.md](CONTRIBUTING.md#novo-conector)).
