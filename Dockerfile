# Stage 1: the web app (the Expo app in apps/mobile, exported for the web)
FROM node:24-alpine AS web
WORKDIR /mobile

COPY apps/mobile/package.json apps/mobile/package-lock.json ./
RUN npm ci

COPY apps/mobile/ ./
# The version that the settings page shows. The workflows set it from the git tag.
ARG TUIS_VERSION=dev
RUN TUIS_VERSION="$TUIS_VERSION" npx expo export --platform web --output-dir dist

# Stage 2: the server packages
FROM oven/bun:1-alpine AS deps
WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

# Stage 3: the MCP server
FROM node:24-alpine AS mcp
WORKDIR /mcp

COPY mcp-server/package.json mcp-server/package-lock.json ./
RUN npm ci
COPY mcp-server/ ./
RUN npm run build && npm prune --omit=dev

# Stage 4: the server
FROM oven/bun:1-alpine AS runner
WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3000
# The time zone of the household. It decides which day is "today" for the due
# dates, the reminders and the stats. Set TZ on the container to change it.
ENV TZ=Australia/Sydney

# The same user ID as the Next.js image (1001), so that the files in an
# existing data volume stay writable.
RUN addgroup -S -g 1001 tuis && adduser -S -u 1001 -G tuis tuis

COPY --from=deps /app/node_modules ./node_modules
COPY package.json tsconfig.json ./
COPY src ./src
COPY --from=web /mobile/dist ./web

COPY --from=mcp /mcp/dist ./mcp-server/dist
COPY --from=mcp /mcp/node_modules ./mcp-server/node_modules
COPY --from=mcp /mcp/package.json ./mcp-server/package.json

# The database, the backups and the uploads are in /app/data.
RUN mkdir -p /app/data/uploads && chown -R tuis:tuis /app/data

USER tuis

EXPOSE 3000

CMD ["bun", "src/server/index.ts"]
