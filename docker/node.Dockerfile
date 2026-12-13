# Imagem de um conector MCP em Node, exposto em HTTP (Streamable HTTP).
# Os conectores falam stdio; o supergateway faz a ponte stdio -> HTTP
# sem precisar mudar o código do MCP.
#
# Uma imagem por conector:
#   docker build -f docker/node.Dockerfile --build-arg CONNECTOR=superlogica-erp .
#   docker build -f docker/node.Dockerfile --build-arg CONNECTOR=google-contatos .

ARG CONNECTOR=superlogica-erp

# O build roda na arquitetura da máquina que compila (o resultado é JavaScript puro),
# o que evita emulação lenta ao gerar a imagem arm64.
FROM --platform=$BUILDPLATFORM node:26-alpine@sha256:86e5f875d14818ce8131f24a3e8936c20694140045b8f03b645e60534852424e AS build
ARG CONNECTOR
WORKDIR /app
COPY package.json package-lock.json tsconfig.base.json tsconfig.json ./
COPY packages/core/package.json packages/core/
COPY connectors/superlogica-erp/package.json connectors/superlogica-erp/
COPY connectors/google-contatos/package.json connectors/google-contatos/
RUN npm ci
COPY packages/core packages/core
COPY connectors/${CONNECTOR} connectors/${CONNECTOR}
RUN npx tsc -b connectors/${CONNECTOR} \
  && npm prune --omit=dev

FROM node:26-alpine@sha256:86e5f875d14818ce8131f24a3e8936c20694140045b8f03b645e60534852424e
ARG CONNECTOR
ENV NODE_ENV=production
# supergateway com versão e hashes fixos pelo lockfile (npm ci), em vez de npm install -g.
COPY docker/supergateway/package.json docker/supergateway/package-lock.json /opt/supergateway/
RUN npm ci --prefix /opt/supergateway --omit=dev --ignore-scripts && npm cache clean --force
ENV PATH="/opt/supergateway/node_modules/.bin:$PATH"
WORKDIR /app
COPY --from=build /app/package.json ./
COPY --from=build /app/node_modules ./node_modules
COPY --from=build /app/packages/core/package.json packages/core/
COPY --from=build /app/packages/core/dist packages/core/dist
COPY --from=build /app/connectors/${CONNECTOR}/package.json connectors/${CONNECTOR}/
COPY --from=build /app/connectors/${CONNECTOR}/dist connectors/${CONNECTOR}/dist
ENV MCP_ENTRY=connectors/${CONNECTOR}/dist/index.js
LABEL org.opencontainers.image.source="https://github.com/danielsdian/mcp-imobiliarias" \
      org.opencontainers.image.licenses="AGPL-3.0-only"
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s \
  CMD wget -qO- http://127.0.0.1:8080/healthz >/dev/null || exit 1
CMD ["sh", "-c", "exec supergateway --stdio \"node /app/$MCP_ENTRY\" --outputTransport streamableHttp --stateful --sessionTimeout 900000 --port 8080 --streamableHttpPath /mcp --healthEndpoint /healthz --logLevel info"]
