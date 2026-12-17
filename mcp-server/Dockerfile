FROM node:20-alpine

LABEL maintainer="EdCode Devs"
LABEL description="Independent Model Context Protocol (MCP) Server for EdKart"

WORKDIR /app

COPY package.json ./
RUN npm install --omit=dev

COPY src/ ./src/

RUN addgroup -S mcp && adduser -S mcp -G mcp && chown -R mcp:mcp /app
USER mcp

EXPOSE 3100

ENV NODE_ENV=production \
    MCP_HOST=0.0.0.0 \
    MCP_PORT=3100

HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --retries=3 \
  CMD wget -qO- http://localhost:3100/health || exit 1

CMD ["node", "src/index.js"]
