# MCP somente leitura da Superlógica Imobiliárias, exposto em HTTP (Streamable HTTP)
# O servidor do repositório fala stdio; o supergateway faz a ponte stdio -> HTTP
# sem precisar mudar o código do MCP.

# O build roda na arquitetura da máquina que compila (o resultado é JavaScript puro),
# o que evita emulação lenta ao gerar a imagem arm64.
FROM --platform=$BUILDPLATFORM node:22-alpine AS build
WORKDIR /app
COPY package*.json ./
RUN npm ci
COPY . .
RUN npm run build && npm prune --omit=dev

FROM node:22-alpine
ENV NODE_ENV=production
RUN npm install -g supergateway@4.4.0 && npm cache clean --force
WORKDIR /app
COPY --from=build /app/package*.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/dist ./dist
# Servidor a expor: dist/erp/index.js (padrão), dist/crm/index.js ou dist/google/index.js
ENV MCP_ENTRY=dist/erp/index.js
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s \
  CMD wget -qO- http://127.0.0.1:8080/healthz >/dev/null || exit 1
CMD ["sh", "-c", "exec supergateway --stdio \"node /app/$MCP_ENTRY\" --outputTransport streamableHttp --stateful --sessionTimeout 900000 --port 8080 --streamableHttpPath /mcp --healthEndpoint /healthz --logLevel info"]
