---
applyTo: "connectors/whatsapp/**"
---

Siga [`connectors/whatsapp/AGENTS.md`](../../connectors/whatsapp/AGENTS.md): a ponte Go só grava (nada de envio, leitura confirmada ou presença), o MCP Python só lê (`mode=ro`), o SDK MCP é a 2.x (`MCPServer`), os `requirements*.txt` são gerados com hashes a partir dos `.in`, e testes usam só números e documentos fictícios.
