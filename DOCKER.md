# Rodar o MCP da Superlógica em Docker na VPS

O `Dockerfile` deste repositório compila o MCP (stdio) e o expõe em Streamable HTTP na
porta 8080 com o `supergateway`, sem mudar o código do servidor.

Na VPS, o serviço faz parte da stack em `/srv/stack` (app `apps/superlogica-mcp`), publicado
pelo Traefik com HTTPS, segredo no caminho da URL, IPs da Anthropic e log de acesso desligado.

## Ligar (com os tokens reais)

```bash
git clone <este repo> /srv/superlogica-imobiliarias-mcp
nano /srv/mcp/.env     # tokens SOMENTE LEITURA (veja abaixo)
cd /srv/stack && docker compose --profile superlogica-mcp up -d --build
docker compose --profile superlogica-mcp logs -f
```

Variáveis do `/srv/mcp/.env` (modelo completo em [`.env.example`](.env.example)).
Cada fonte é opcional; o servidor só liga as ferramentas das fontes configuradas:

| Fonte | Variáveis |
|---|---|
| ERP Superlógica | `SUPERLOGICA_APP_TOKEN`, `SUPERLOGICA_ACCESS_TOKEN` |
| CRM: imóveis, condomínios, proprietários | `ARBO_IMOVEIS_TOKEN` |
| CRM: leads | `ARBO_LEADS_TOKEN` |
| Google Contatos | `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET`, `GOOGLE_REFRESH_TOKEN` |

O `GOOGLE_REFRESH_TOKEN` é gerado **no seu computador** com `npm run google:auth` (precisa de navegador)
e depois copiado para o `.env` da VPS. Deixe o arquivo com `chmod 600`.

Depois de mudar o `.env`, recrie o container: `docker compose --profile superlogica-mcp up -d`.
Os logs da inicialização mostram quais fontes foram ligadas (`Fontes: ERP, CRM imóveis, ...`).

Para subir junto com o resto, adicione `superlogica-mcp` em `COMPOSE_PROFILES` no `/srv/stack/.env`.

URL do conector no Claude (Configurações > Conectores > Adicionar conector personalizado):
`https://mcp.exemplo.com.br/<SUPERLOGICA_MCP_PATH_TOKEN>/mcp`
(o segredo está em `/srv/stack/.env`).

## Operação

- Atualizar: `git -C /srv/superlogica-imobiliarias-mcp pull && docker compose --profile superlogica-mcp up -d --build`
- Trocar o segredo: novo valor em `SUPERLOGICA_MCP_PATH_TOKEN` (`openssl rand -hex 32`), `up -d`, e atualizar o conector.
