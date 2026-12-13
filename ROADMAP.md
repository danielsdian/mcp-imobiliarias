# Roadmap

Intenções para os próximos meses. É uma declaração de intenção, não uma promessa. Sugestões são bem-vindas nas issues.

## Planejado

- **Conector do WhatsApp:** importar a ponte whatsmeow (Go) e o MCP (Python) para `connectors/whatsapp/`, com histórico, imagem própria no GHCR e as mesmas regras de somente leitura e máscara (veja [docs/IMPORTAR-WHATSAPP.md](docs/IMPORTAR-WHATSAPP.md)).
- **Mais dados do ERP** (no conector `superlogica-erp`): pessoas (proprietários, locatários, fiadores, corretores) e, se a licença permitir, o módulo financeiro (cobranças, inadimplência, repasses, extrato), sempre somente leitura.
- **Servidor remoto nativo:** entrypoint Streamable HTTP próprio com OAuth 2.1, substituindo a ponte stdio → HTTP (veja [docs/ARQUITETURA.md](docs/ARQUITETURA.md#fase-2-em-andamento-remoto-em-um-servidor)).
- **Extensões do Claude Desktop (`.mcpb`):** uma por conector, com instalação com um clique e tokens guardados no cofre do sistema operacional, em vez de texto no `claude_desktop_config.json`.
- **Escrita com salvaguardas:** só depois de tudo acima, só no conector do ERP e com token próprio, com confirmação e auditoria (veja [docs/ARQUITETURA.md](docs/ARQUITETURA.md#fase-3-planejada-acesso-de-escrita)).

## Possível no futuro

- **CRM Superlógica (Arbo Imóveis):** um conector somente leitura para imóveis (descrição completa e fotos), condomínios e leads chegou a ser escrito e foi retirado na versão 0.4.0. Exige que o plano do CRM inclua as integrações "API Imóveis" e "API Leads". O código continua no histórico do Git (pasta `connectors/superlogica-crm`) e pode voltar quando fizer sentido.

## Fora do escopo

- Armazenar, sincronizar ou fazer cache dos dados das fontes.
- Rotas genéricas ("chame qualquer endpoint") ou ferramentas que recebam URL do modelo.
- Conectores que não sigam as regras de [`AGENTS.md`](AGENTS.md#2-regras-invioláveis). Outros sistemas usados por imobiliárias são bem-vindos como conectores novos (veja [CONTRIBUTING.md](CONTRIBUTING.md#novo-conector)).
