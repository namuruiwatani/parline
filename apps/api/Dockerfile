FROM node:24-alpine AS builder
WORKDIR /app

COPY package.json package-lock.json tsconfig.base.json ./
COPY packages/analytics/package.json packages/analytics/tsconfig.json packages/analytics/
COPY apps/api/package.json apps/api/tsconfig.json apps/api/
COPY apps/web/package.json apps/web/

RUN npm ci --ignore-scripts

COPY packages/analytics/src packages/analytics/src
COPY apps/api/src apps/api/src

RUN npm run build:analytics && npm run build:api

FROM node:24-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production
ENV HOST=0.0.0.0
ENV PORT=4000
ENV PARLINE_DB_PATH=/data/parline.db

COPY package.json package-lock.json ./
COPY packages/analytics/package.json packages/analytics/
COPY apps/api/package.json apps/api/
COPY apps/web/package.json apps/web/

RUN npm ci --omit=dev --ignore-scripts

COPY --from=builder /app/packages/analytics/dist packages/analytics/dist
COPY --from=builder /app/apps/api/dist apps/api/dist

VOLUME ["/data"]
EXPOSE 4000

CMD ["node", "apps/api/dist/index.js"]
