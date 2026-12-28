FROM node:24-bookworm-slim AS dependencies
WORKDIR /app
ENV NEXT_TELEMETRY_DISABLED=1
COPY package*.json ./
COPY apps/web/package.json apps/web/
COPY packages/engine/package.json packages/engine/
COPY packages/ui/package.json packages/ui/
COPY packages/i18n/package.json packages/i18n/
RUN npm ci --no-audit --no-fund

FROM dependencies AS dev
COPY apps/web apps/web
COPY packages packages
COPY games games
COPY tests tests
COPY backup/*-kids.html backup/
EXPOSE 3000
CMD ["npm","run","dev"]

FROM dev AS build
RUN npm test && npm run typecheck && npm run build

FROM caddy:2-alpine AS production
ENV PORT=8080
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /app/apps/web/out /srv
USER 1000:1000
EXPOSE 8080
