# The MCP server only (what ChatGPT and Claude connect to), not the website. See DEPLOY.md.
FROM oven/bun:1.4 AS widget
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY widget ./widget
RUN bun run build:widget

FROM node:24-slim
WORKDIR /app
ENV NODE_ENV=production MCP_HOST=0.0.0.0 PORT=3200
COPY --from=widget /app/node_modules ./node_modules
COPY package.json ./
COPY server ./server
COPY public/engine ./public/engine
COPY --from=widget /app/widget/dist ./widget/dist
USER node
EXPOSE 3200
CMD ["node", "node_modules/tsx/dist/cli.mjs", "server/mcp/standalone.ts"]
