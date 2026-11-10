# No build step and no runtime dependencies: the server is plain Node and the Supabase browser bundle is vendored.
FROM node:22-alpine
WORKDIR /app
COPY . .
ENV NODE_ENV=production HOST=0.0.0.0 PORT=5173
USER node
EXPOSE 5173
HEALTHCHECK --interval=30s --timeout=3s CMD wget -qO- http://127.0.0.1:5173/healthz || exit 1
CMD ["node", "server.js"]
