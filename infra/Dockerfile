# Production image: build the SPA with Node, serve dist/ with nginx (unprivileged, port 8080).
# Keep NODE_VERSION / NPM_VERSION in sync with .devcontainer/Dockerfile.
ARG NODE_VERSION=24.22.1
ARG NPM_VERSION=12.2.1
ARG NGINX_VERSION=1.30.4

FROM node:${NODE_VERSION}-alpine AS build
ARG NPM_VERSION
RUN npm install -g npm@${NPM_VERSION}
USER node
WORKDIR /app

# Dependencies layer: cached until package.json / package-lock.json change.
COPY --chown=node package.json package-lock.json ./
RUN npm ci

COPY --chown=node . .

# Vite inlines VITE_* variables at build time (a static SPA has no runtime config),
# so the API URL must be known here.
ARG VITE_API_BASE_URL
RUN set -eu; \
    if [ -z "${VITE_API_BASE_URL:-}" ]; then \
      echo "ERROR: --build-arg VITE_API_BASE_URL is required (e.g. https://api.example.com/v1)." >&2; \
      exit 1; \
    fi; \
    printf 'VITE_API_BASE_URL=%s\n' "$VITE_API_BASE_URL" > .env.production.local

RUN npm run build

FROM nginx:${NGINX_VERSION}-alpine-slim
COPY infra/nginx/default.conf /etc/nginx/conf.d/default.conf
COPY --from=build --chown=101 /app/dist /usr/share/nginx/html
RUN chown 101:101 /var/cache/nginx /run /tmp
VOLUME ["/var/cache/nginx", "/run", "/tmp"]
USER 101:101
EXPOSE 8080
CMD ["nginx", "-g", "daemon off;"]
