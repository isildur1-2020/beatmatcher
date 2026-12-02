# syntax=docker/dockerfile:1.7
# Multi-stage build for the whole monorepo.
#   docker build --target api -t beatmatcher-api .
#   docker build --target web -t beatmatcher-web .
# (docker compose does this for you — see compose.yaml)

ARG NODE_VERSION=26

# ---------- base: node + pnpm ----------
FROM node:${NODE_VERSION}-alpine AS base
ENV PNPM_HOME=/pnpm \
    PATH=/pnpm:$PATH \
    CI=true
# Node 25+ no longer ships corepack: install the pnpm version pinned in package.json
RUN npm install -g pnpm@12.8.1
WORKDIR /repo

# ---------- manifests only (better layer caching) ----------
FROM base AS manifests
COPY pnpm-lock.yaml pnpm-workspace.yaml package.json ./
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/
COPY packages/engine/package.json packages/engine/
COPY packages/shared/package.json packages/shared/
COPY e2e/package.json e2e/

# ---------- full install + build ----------
FROM manifests AS build
RUN --mount=type=cache,id=pnpm,target=/pnpm/store pnpm install --frozen-lockfile
COPY . .
RUN pnpm --filter @beatmatcher/web build \
 && pnpm --filter @beatmatcher/api build

# ---------- production dependencies of the API only ----------
FROM manifests AS api-deps
RUN --mount=type=cache,id=pnpm,target=/pnpm/store \
    pnpm install --prod --frozen-lockfile --filter @beatmatcher/api

# ---------- API runtime ----------
FROM node:${NODE_VERSION}-alpine AS api
ENV NODE_ENV=production \
    PORT=3000 \
    HOST=0.0.0.0 \
    MEDIA_DIR=/data/media
WORKDIR /app
COPY --from=api-deps /repo/node_modules ./node_modules
COPY --from=api-deps /repo/apps/api/node_modules ./apps/api/node_modules
COPY --from=build /repo/apps/api/dist ./apps/api/dist
COPY --from=build /repo/apps/api/data ./apps/api/data
RUN mkdir -p /data/media && chown -R node:node /data
WORKDIR /app/apps/api
USER node
EXPOSE 3000
HEALTHCHECK --interval=10s --timeout=3s --start-period=20s --retries=10 \
  CMD wget -qO- http://127.0.0.1:3000/api/health || exit 1
CMD ["node", "dist/server.mjs"]

# ---------- Web (static SPA + reverse proxy) ----------
FROM nginx:1-alpine AS web
COPY docker/nginx.conf /etc/nginx/conf.d/default.conf
COPY docker/security-headers.conf /etc/nginx/snippets/security-headers.conf
COPY --from=build /repo/apps/web/dist /usr/share/nginx/html
EXPOSE 80
HEALTHCHECK --interval=10s --timeout=3s CMD wget -qO- http://127.0.0.1/ >/dev/null || exit 1
