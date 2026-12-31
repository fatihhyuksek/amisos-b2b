# Canlı ortam: tek kapsayıcı hem vitrini hem API'yi sunar. Kurulum: docs/canliya-alma.md
FROM node:22-bookworm-slim AS frontend
WORKDIR /app/frontend
COPY frontend/package.json frontend/package-lock.json ./
RUN npm ci
COPY frontend/ ./
RUN npm run build

FROM node:22-bookworm-slim AS backend
WORKDIR /app/backend
COPY backend/package.json backend/package-lock.json backend/.npmrc ./
RUN npm ci
COPY backend/ ./
RUN npm run build && npm prune --omit=dev

FROM node:22-bookworm-slim
ENV NODE_ENV=production TZ=Europe/Istanbul \
    SERVE_FRONTEND_DIR=/app/frontend/dist MEDIA_DIR=/data/media
WORKDIR /app/backend
COPY --from=backend /app/backend/package.json ./
COPY --from=backend /app/backend/node_modules ./node_modules
COPY --from=backend /app/backend/dist ./dist
COPY --from=backend /app/backend/drizzle ./drizzle
COPY --from=backend /app/backend/data ./data
COPY --from=frontend /app/frontend/dist /app/frontend/dist
COPY deploy/start.sh /app/start.sh
COPY deploy/needs-setup.mjs ./needs-setup.mjs
EXPOSE 3100
CMD ["sh", "/app/start.sh"]
