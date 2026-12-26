# syntax=docker/dockerfile:1.7
# csTimer plus a proxy to cube-db on /api and /stats.
# Build from the repo root: docker build -f docker/Dockerfile .
FROM oven/bun:1.4.5-alpine AS build
WORKDIR /app
COPY package.json bun.lock ./
RUN bun install --frozen-lockfile
COPY build.js vite.config.js svelte.config.js ./
COPY src src
ARG VERSION=selfhosted
RUN VERSION="$VERSION" bun run build

FROM oven/bun:1.4.5-alpine
WORKDIR /app
COPY docker/server.js ./
COPY --from=build /app/dist/local dist/local
USER 101:101
EXPOSE 8080
CMD ["bun", "--smol", "server.js"]
