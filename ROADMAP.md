# Roadmap

Intenções para os próximos meses. É uma declaração de intenção, não uma promessa. Sugestões são bem-vindas nas issues.

## Planejado

- **Google Contatos:** gravar no Google, uma pessoa por vez e só depois de confirmação, as correções apontadas por `comparar_contatos_erp_google` (exige escopo `contacts` e decisão do mantenedor sobre a regra de somente leitura).
- **WhatsApp:** transcrição de áudios e um modo local (stdio) para o Claude Desktop.
- **Mais dados do ERP** (no conector `superlogica-erp`), sempre somente leitura: rotas que devolvem documento em vez de JSON (contrato para impressão, PDF do laudo de vistoria, recibo de despesa), se a API der um link em vez do arquivo. O código de barras de despesa fica de fora de propósito: é dado de pagamento.
- **Resumo do DRE** (no `superlogica-erp`): o relatório 111A (Demonstrativo de Receitas e Despesas) volta vazio pela API, então o conector calcularia o resultado do período a partir do plano de contas e das contas a pagar e cobranças por categoria. A outra saída é a Superlógica informar o parâmetro de exportação do relatório.
- **Servidor remoto nativo:** entrypoint Streamable HTTP próprio com OAuth 2.1, substituindo a ponte stdio → HTTP (veja [docs/ARQUITETURA.md](docs/ARQUITETURA.md#fase-2-em-andamento-remoto-em-um-servidor)).
- **Extensões do Claude Desktop (`.mcpb`):** uma por conector, com instalação com um clique e tokens guardados no cofre do sistema operacional, em vez de texto no `claude_desktop_config.json`.
- **Escrita com salvaguardas:** só depois de tudo acima, só no conector do ERP e com token próprio, com confirmação e auditoria (veja [docs/ARQUITETURA.md](docs/ARQUITETURA.md#fase-3-planejada-acesso-de-escrita)).

## Possível no futuro

- **CRM Superlógica (Arbo Imóveis):** um conector somente leitura para imóveis (descrição completa e fotos), condomínios e leads chegou a ser escrito e foi retirado na versão 0.4.0. Exige que o plano do CRM inclua as integrações "API Imóveis" e "API Leads". O código continua no histórico do Git (pasta `connectors/superlogica-crm`) e pode voltar quando fizer sentido.

## Fora do escopo

- Armazenar, sincronizar ou fazer cache dos dados das fontes.
- Rotas genéricas ("chame qualquer endpoint") ou ferramentas que recebam URL do modelo.
- Conectores que não sigam as regras de [`AGENTS.md`](AGENTS.md#2-regras-invioláveis). Outros sistemas usados por imobiliárias são bem-vindos como conectores novos (veja [CONTRIBUTING.md](CONTRIBUTING.md#novo-conector)).
