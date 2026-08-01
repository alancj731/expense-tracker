FROM oven/bun:1.3.14-slim AS deps

WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile

FROM oven/bun:1.3.14-slim AS builder

WORKDIR /app

COPY --from=deps /app/node_modules ./node_modules
COPY . .
RUN bun run build

FROM oven/bun:1.3.14-slim AS runtime

WORKDIR /app

ENV NODE_ENV=production
ENV PORT=3456
ENV CLAUDE_EXECUTABLE=/usr/local/bin/claude

RUN apt-get update \
  && apt-get install -y --no-install-recommends ca-certificates npm \
  && npm install -g @anthropic-ai/claude-code \
  && apt-get purge -y npm \
  && apt-get autoremove -y \
  && rm -rf /var/lib/apt/lists/*

COPY --from=builder /app/.next ./.next
COPY --from=builder /app/public ./public
COPY --from=builder /app/node_modules ./node_modules
COPY package.json bun.lock ./

USER bun

EXPOSE 3456

CMD ["bun", "run", "start", "--", "-p", "3456"]
