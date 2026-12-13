# Regras do conector `google-contatos`

Valem para todos os arquivos desta pasta. As regras gerais (somente leitura, máscara, sem segredos) estão no [`AGENTS.md`](../../AGENTS.md) da raiz.

## API

- [People API](https://developers.google.com/people/api/rest), escopo `contacts.readonly`. Autenticação por refresh token OAuth (`GOOGLE_REFRESH_TOKEN`), trocado por um access token que fica só em memória.
- Os dados são lidos com `getJson()` do núcleo. O único POST é a troca do token em `https://oauth2.googleapis.com/token` (URL fixa em `src/client.ts`). Não acrescente outro verbo nem outra URL sem decisão do mantenedor.
- O `resourceName` que entra no caminho é validado (`people/[A-Za-z0-9_-]+`).

## Armadilhas conhecidas

- **Busca:** `people:searchContacts` precisa de uma busca vazia de aquecimento antes da primeira busca real (o cliente faz uma vez por processo) e aceita no máximo 30 resultados.
- **Listagem:** `people/me/connections` aceita até 1000 por página. A comparação lê só `names,phoneNumbers,emailAddresses` para ser rápida.
- **App em teste:** com o app OAuth em "Teste", o Google invalida o refresh token em 7 dias. O README manda publicar o app.

## Comparação com o ERP

- `comparar_contatos_erp_google` recebe as pessoas do ERP **pelo Claude** (nome, telefones, e-mails). O conector não importa nada do `superlogica-erp`.
- Telefones são casados por `src/telefone.ts`: sem formatação, com DDI 55 e sem zero de tronco, e pela chave `55 + DDD + 8 últimos dígitos`, para que o celular sem o nono dígito case com o número atual. Mudou a regra, mude `test/telefone.test.ts`.
- Nada é gravado: a agenda é lida a cada chamada e descartada.

## Validação

```bash
npm run typecheck && npx vitest run connectors/google-contatos && npm run build
```
