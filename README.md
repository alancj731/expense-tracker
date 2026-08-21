# Medical Expense Receipt App

Next.js app that lets invited users sign up, log in, upload receipts, store the original file in Supabase Storage, extract receipt fields with the installed Claude CLI, and write the extraction result to Supabase Postgres.

Accounts live in Supabase Auth. Sign-up is invite-only: an address must be present in the `allowed_emails` table before an account can be created, and the admin manages that list from the dashboard.

The original backend webhook still exists at `POST /webhooks/receipt`.

## Setup

1. Copy `.env.example` to `.env` and fill in the real values. `ADMIN_EMAIL` is required — the app exits at startup without it.
2. Create a Supabase Storage bucket named `receipt-images`, or set `SUPABASE_RECEIPT_BUCKET` to another bucket name.
3. Install dependencies:

```bash
bun install
```

Tables are created on first boot (see below), so there is no manual SQL step when `SUPABASE_DB_URL` is set.

## Environment

| Variable | Required | Notes |
| --- | --- | --- |
| `NEXT_PUBLIC_SUPABASE_URL` | yes | Project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | yes | Used for password sign-in |
| `SUPABASE_SERVICE_ROLE_KEY` | yes | Auth admin calls, table access, Storage |
| `WEBHOOK_SECRET` | yes | `x-webhook-secret` for `POST /webhooks/receipt` |
| `ADMIN_EMAIL` | yes | The admin account; the app exits without it |
| `ADMIN_PASSWORD` | no | Defaults to `medical_track`; reapplied on every start |
| `SUPABASE_DB_URL` | no | Direct Postgres URI; enables automatic table creation |
| `SUPABASE_RECEIPT_BUCKET` | no | Defaults to `receipt-images` |
| `CLAUDE_EXECUTABLE` | no | Defaults to `claude` on `PATH` |
| `SESSION_SECRET` | no | Defaults to a key derived from the service role key |

The port is not read from the environment — it comes from the `-p 3456` flag in `package.json`.

## Startup checks

`src/instrumentation.ts` runs `ensureBootstrapped()` before the server accepts traffic. It:

1. Verifies the required environment variables. A missing one — `ADMIN_EMAIL` included — logs the reason and exits with code 1.
2. Checks that `allowed_emails`, `receipts`, and the receipt owner column exist. Only when required schema is missing does it use `SUPABASE_DB_URL` to apply `schema.sql`; normal startup does not open a direct database connection. Without `SUPABASE_DB_URL`, it exits and tells you to run `schema.sql` by hand.
3. Creates the `ADMIN_EMAIL` account in Supabase Auth if it does not exist, and adds that address to `allowed_emails`.

`ADMIN_PASSWORD` is optional and defaults to `medical_track`. It is reapplied to the admin account on every start, so `.env` stays authoritative and a restart always restores access.

`SUPABASE_DB_URL` is the direct connection string from Supabase → Settings → Database. It is only used for this schema step; all other queries go through the REST API.

## Accounts

- **Sign in / sign up** at `/login`. The form switches between the two.
- **Sign up** is rejected with "This email is not allowed to sign up." unless the address is in `allowed_emails`. Accounts are created pre-confirmed, so there is no confirmation email.
- **Admin** is whoever signs in as `ADMIN_EMAIL`. Only the admin sees the "Allowed emails" panel on the dashboard and may call the allow-list API. The admin's own address cannot be removed from the list.

The dashboard shows the signed-in address in the top bar, with an `admin` badge when it matches `ADMIN_EMAIL`.

### Removing an address

Removing an address stops future sign-ups and permanently deletes the Supabase Auth account, its receipts, and its uploaded receipt files. Because this cannot be undone, the Remove button opens a confirmation modal naming the address, and nothing is sent to the server until the admin accepts.

Receipts belong to the account that uploaded them. Each dashboard account can list and edit only its own receipts, including the admin account.

Passwords are checked by Supabase Auth. A successful sign-in sets an HttpOnly, SameSite=Lax cookie signed with HMAC-SHA256 that is valid for 7 days; `POST /api/auth/logout` clears it. The signing key comes from `SESSION_SECRET`, defaulting to a key derived from `SUPABASE_SERVICE_ROLE_KEY`.

## API

| Route | Auth | Purpose |
| --- | --- | --- |
| `POST /api/auth/signup` | none (allow list) | Create an account and sign in |
| `POST /api/auth/login` | none | Sign in |
| `POST /api/auth/logout` | none | Clear the session cookie |
| `GET /api/auth/me` | session | Current user and admin flag |
| `GET /api/receipts` | session | 50 most recent receipts |
| `POST /api/receipts` | session | Upload and extract a receipt |
| `PATCH /api/receipts/:id` | session | Edit an owned receipt |
| `DELETE /api/receipts/:id` | session | Delete an owned receipt and file |
| `GET /api/receipts/:id/download` | session | Download an owned receipt file |
| `GET /api/allowed-emails` | admin | List the allow list |
| `POST /api/allowed-emails` | admin | Add an address |
| `DELETE /api/allowed-emails/:id` | admin | Remove an address and delete its account |
| `POST /webhooks/receipt` | webhook secret + bearer token | Upload for an Auth user |

Uploads accept JPEG, PNG, WebP, and PDF up to 10 MB, in the multipart field `receipt`.

## Run

```bash
bun run dev      # dev server on port 3456
bun run build
bun run start    # production server on port 3456
bun run typecheck
```

Open `http://localhost:3456`.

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
curl -X POST http://localhost:3456/webhooks/receipt \
  -H "x-webhook-secret: replace-with-a-long-random-secret" \
  -H "Authorization: Bearer replace-with-a-supabase-user-access-token" \
  -F "receipt=@./receipt.jpg"
```

## Claude CLI

The service uses `CLAUDE_EXECUTABLE`, defaulting to `claude`. Verify it works for the same Linux user that runs the app:

```bash
which claude
claude --version
claude -p "Return only the word OK"
```
