# Roadmap

Intenções para os próximos meses. É uma declaração de intenção, não uma promessa. Sugestões são bem-vindas nas issues.

## Planejado

- **Validação com APIs reais:** confirmar o header de autenticação do CRM, o identificador de `/imoveis/:id`, a busca de imóveis não publicados e o campo do ERP que corresponde ao código do imóvel no CRM.
- **Mais dados do ERP** (no servidor `superlogica-erp`): pessoas (proprietários, locatários, fiadores, corretores) e, se a licença permitir, o módulo financeiro (cobranças, inadimplência, repasses, extrato), sempre somente leitura.
- **Servidor remoto nativo:** entrypoint Streamable HTTP próprio com OAuth 2.1, substituindo a ponte stdio → HTTP (veja [docs/ARQUITETURA.md](docs/ARQUITETURA.md#fase-2-em-andamento-remoto-em-um-servidor)).
- **Extensões do Claude Desktop (`.mcpb`):** uma por servidor, com instalação com um clique e tokens guardados no cofre do sistema operacional, em vez de texto no `claude_desktop_config.json`.
- **Escrita com salvaguardas:** só depois de tudo acima, só no servidor do ERP e com token próprio, com confirmação e auditoria (veja [docs/ARQUITETURA.md](docs/ARQUITETURA.md#fase-3-planejada-acesso-de-escrita)).

## Fora do escopo

- Armazenar, sincronizar ou fazer cache dos dados das fontes.
- Rotas genéricas ("chame qualquer endpoint") ou ferramentas que recebam URL do modelo.
- Suporte a outros ERPs ou CRMs neste repositório (um fork é o caminho).
