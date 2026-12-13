# GeoTalos UI: production image (Next.js standalone server).
#
# NEXT_PUBLIC_* values are compiled into the browser bundle, so they are read at build
# time from a BuildKit secret file (KEY=value lines, see deploy/ec2/build.env.example):
#
#   DOCKER_BUILDKIT=1 docker build --secret id=buildenv,src=deploy/ec2/build.env -t geotalos-ui .
#
# Server-only secrets (CLERK_SECRET_KEY, INTERNAL_API_KEY, ...) are passed when the
# container starts, never baked into the image.

FROM node:20-alpine AS deps
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci --no-audit --no-fund

FROM node:20-alpine AS build
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN --mount=type=secret,id=buildenv,target=/app/.env.production npm run build

FROM node:20-alpine AS run
WORKDIR /app
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
COPY --from=build --chown=node:node /app/.next/standalone ./
COPY --from=build --chown=node:node /app/.next/static ./.next/static
COPY --from=build --chown=node:node /app/public ./public
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=5s --start-period=20s --retries=3 \
  CMD wget -q -O /dev/null http://127.0.0.1:3000/ || exit 1
CMD ["node", "server.js"]
