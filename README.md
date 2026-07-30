# Medical Expense Receipt Webhook

Elysia/Bun webhook that accepts a receipt upload, stores the original file in Supabase Storage, extracts receipt fields with the installed Claude CLI, and writes the extraction result to Supabase Postgres.

## Setup

1. Create the `receipts` table with `schema.sql`.
2. Create a Supabase Storage bucket named `receipt-images`, or set `SUPABASE_RECEIPT_BUCKET` to another bucket name.
3. Copy `.env.example` to `.env` and fill in the real values.
4. Install dependencies:

```bash
bun install
```

## Run

```bash
bun run dev
```

## Docker

Build the image:

```bash
docker build -t medical-expense .
```

Run it with your environment file:

```bash
docker run --rm -p 3000:3000 --env-file .env medical-expense
```

The Dockerfile installs the Claude Code CLI and sets:

```env
CLAUDE_EXECUTABLE=/usr/local/bin/claude
```

Claude still needs authentication inside the container. For Docker deployments,
prefer setting an Anthropic API key in `.env` if your Claude Code setup supports
it:

```env
ANTHROPIC_API_KEY=your-anthropic-api-key
```

If you rely on local Claude login instead, you need to mount the relevant Claude
configuration from the host into the container. That is more machine-specific
and less reliable than using an API key.

## Test

```bash
curl -X POST http://localhost:3000/webhooks/receipt \
  -H "x-webhook-secret: replace-with-a-long-random-secret" \
  -F "receipt=@./receipt.jpg"
```

## Claude CLI

The service uses `CLAUDE_EXECUTABLE`, defaulting to `claude`. Verify it works for the same Linux user that runs the webhook:

```bash
which claude
claude --version
claude -p "Return only the word OK"
```
