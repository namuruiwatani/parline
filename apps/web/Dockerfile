FROM node:24-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/analytics/package.json packages/analytics/tsconfig.json packages/analytics/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/tsconfig.json apps/web/

RUN npm ci

COPY packages/analytics/src packages/analytics/src
COPY apps/web/index.html apps/web/vite.config.ts apps/web/
COPY apps/web/src apps/web/src

RUN npm run build:analytics && npm run build:web

FROM nginx:alpine AS runner
COPY apps/web/nginx.conf /etc/nginx/conf.d/default.conf
COPY --from=builder /app/apps/web/dist /usr/share/nginx/html
EXPOSE 80
