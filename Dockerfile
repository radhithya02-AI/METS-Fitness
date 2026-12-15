# syntax=docker/dockerfile:1
# METS Fitness: production image. Works with zero paid API keys; see docs/deploy.md.

FROM node:22-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

# Build stage. Also used by docker-compose's one-shot `migrate` service, since drizzle-kit is a dev dependency.
FROM node:22-alpine AS builder
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1 NEXT_OUTPUT=standalone
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN npm run build

FROM node:22-alpine AS runner
WORKDIR /app
ENV NODE_ENV=production NEXT_TELEMETRY_DISABLED=1 PORT=3000 HOSTNAME=0.0.0.0
RUN addgroup -S mets && adduser -S mets -G mets
COPY --from=builder --chown=mets:mets /app/.next/standalone ./
COPY --from=builder --chown=mets:mets /app/.next/static ./.next/static
USER mets
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s CMD wget -qO- http://127.0.0.1:3000/signin >/dev/null || exit 1
CMD ["node", "server.js"]
