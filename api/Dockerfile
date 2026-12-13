# Built from the repo root (compose.yaml sets the context), because the API bundles ../shared.
FROM node:24-alpine AS build
WORKDIR /repo
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY api/package.json api/
RUN npm ci --workspace=@framely/api --include-workspace-root=false --ignore-scripts
COPY shared shared
COPY api api
RUN npm run build --workspace=@framely/api

FROM node:24-alpine AS deps
WORKDIR /repo
COPY package.json package-lock.json ./
COPY shared/package.json shared/
COPY api/package.json api/
RUN npm ci --workspace=@framely/api --include-workspace-root=false --ignore-scripts --omit=dev

FROM node:24-alpine
ENV NODE_ENV=production
# SQL migrations run at start-up (api/src/db/client.ts).
ENV MIGRATIONS_DIR=/srv/drizzle
# Pictures and fonts a content release publishes (node dist/publish.js).
ENV CONTENT_ASSETS_DIR=/srv/content/assets
WORKDIR /srv
COPY --from=deps /repo/node_modules ./node_modules
COPY --from=build /repo/api/dist ./dist
COPY api/package.json ./package.json
COPY api/drizzle ./drizzle
COPY api/content ./content
USER node
EXPOSE 8080
CMD ["node", "--enable-source-maps", "dist/main.js"]
