# Medical Expense Receipt App

Next.js app that lets the single configured user log in, upload receipts, store the original file in Supabase Storage, extract receipt fields with the installed Claude CLI, and write the extraction result to Supabase Postgres.

Supabase is used only for storage and Postgres. Authentication is a single username/password pair read from `.env` — there is no sign-up.

The original backend webhook still exists at `POST /webhooks/receipt`.

## Setup

1. Create the `receipts` table with `schema.sql`.
2. Create a Supabase Storage bucket named `receipt-images`, or set `SUPABASE_RECEIPT_BUCKET` to another bucket name.
3. Copy `.env.example` to `.env` and fill in the real values, including `APP_USERNAME` and `APP_PASSWORD`.
4. Install dependencies:

```bash
bun install
```

## Authentication

Sign in at `/login` with the `APP_USERNAME` and `APP_PASSWORD` values from `.env`. A successful login sets an HttpOnly, SameSite=Lax session cookie signed with HMAC-SHA256 that is valid for 7 days; `POST /api/auth/logout` clears it.

The signing key comes from `SESSION_SECRET`. If that variable is unset, the key is derived from the configured credentials, so changing the password invalidates existing sessions. Credentials are compared in constant time.

To change the account, edit `APP_USERNAME` / `APP_PASSWORD` in `.env` and restart the app.

## Run

```bash
bun run dev
```

Open `http://localhost:3000`.

## Docker

Build the image:

```bash
docker build -t medical-expense .
```

Run it with your environment file:

```bash
docker run --rm -p 3456:3456 --env-file .env medical-expense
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
