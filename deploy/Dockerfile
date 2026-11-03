FROM node:24-bookworm-slim AS assets
WORKDIR /build
COPY package.json package-lock.json ./
RUN npm ci --ignore-scripts --no-audit --no-fund
COPY dist ./dist
COPY tools/restore-assets.mjs tools/binary-assets.json tools/prepare-vendor.mjs ./tools/
RUN node tools/restore-assets.mjs && node tools/prepare-vendor.mjs

FROM node:24-bookworm-slim
ENV NODE_ENV=production
WORKDIR /app
COPY --chown=node:node server ./server
COPY --from=assets --chown=node:node /build/dist ./dist
COPY --chown=node:node deploy ./deploy
RUN mkdir -p /data /backups && chown node:node /data /backups
USER node
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=15s --retries=3 CMD node -e "fetch('http://127.0.0.1:8080/healthz').then(r=>{if(!r.ok)process.exit(1)}).catch(()=>process.exit(1))"
CMD ["node", "server/server.mjs"]
