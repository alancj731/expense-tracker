FROM oven/bun:1.3.14-slim AS deps

WORKDIR /app

COPY package.json bun.lock ./
RUN bun install --frozen-lockfile --production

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

COPY --from=deps /app/node_modules ./node_modules
COPY package.json bun.lock ./
COPY src ./src

USER bun

EXPOSE 3456

CMD ["bun", "src/index.ts"]
