---
applyTo: "connectors/whatsapp/**"
---

Siga [`connectors/whatsapp/AGENTS.md`](../../connectors/whatsapp/AGENTS.md): a ponte Go só grava (nada de envio, leitura confirmada ou presença), o MCP Python só lê (`mode=ro`), o SDK fica em `mcp<2`, os `requirements*.txt` são gerados com hashes a partir dos `.in`, e testes usam só números e documentos fictícios.
