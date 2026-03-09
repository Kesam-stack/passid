# PassID Bank SANDBOX

A hostable sandbox bank backend for PassID with:
- synthetic customers, accounts, cards, transactions, and risk events
- search and investigation endpoints
- Plaid-like Link flow for sandbox login and account connection
- browser demo pages for login, account selection, token exchange, and data fetches

This is a **demo-only bank simulator**. It does not connect to real banks, real identities, real payment rails, or real card networks.

## Features

### Core bank API
- `GET /` — browser homepage with sample credentials and links
- `GET /health`
- `GET /meta`
- `GET /customers`
- `GET /accounts`
- `GET /transactions`
- `POST /agent/search`
- `POST /agent/investigate`
- `POST /accounts/:accountId/freeze`
- `POST /accounts/:accountId/unfreeze`
- `POST /simulator/bootstrap`
- `POST /simulator/reset`

### Plaid-like sandbox flow
- `GET /link/demo` — browser demo for the full flow
- `GET /sandbox/demo-users` — demo credentials
- `POST /link/create` — create a link token
- `POST /auth/login` — log in with sandbox credentials
- `POST /link/select-accounts` — choose which accounts to connect
- `POST /link/exchange` — exchange `public_token` for `access_token`
- `GET /plaid/accounts`
- `GET /plaid/balance`
- `GET /plaid/identity`
- `GET /plaid/transactions`
- `GET /plaid/item`

## Environment variables

Copy `.env.example` to `.env`.

```env
PORT=8080
BANK_NAME=PassID Bank SANDBOX
SANDBOX_ID=passid-bank-sandbox
SEED=passid-demo-001
CUSTOMER_COUNT=120
TX_DAYS=120
PERSIST_PATH=
```

## Local run

```bash
npm install
cp .env.example .env
npm run dev
```

Or production:

```bash
npm install
npm run build
npm start
```

## What to open in the browser

After the server is live:

- `http://localhost:8080/` — bank homepage
- `http://localhost:8080/link/demo` — Plaid-style sandbox connect demo
- `http://localhost:8080/sandbox/demo-users` — first demo credentials
- `http://localhost:8080/meta`

## Fast test flow

### 1. Create a link token

```bash
curl -X POST http://localhost:8080/link/create
```

### 2. Get demo credentials

```bash
curl http://localhost:8080/sandbox/demo-users?limit=1
```

Example response:

```json
{
  "environment": "SANDBOX",
  "note": "Demo-only credentials for the PassID Bank sandbox.",
  "demo_users": [
    {
      "customer_id": "cus_0001",
      "username": "oakline.foods.1.0001",
      "password": "passid-0001",
      "display_name": "Oakline Foods 1",
      "account_ids": ["acc_00001", "acc_00002"]
    }
  ]
}
```

### 3. Log in

```bash
curl -X POST http://localhost:8080/auth/login \
  -H "content-type: application/json" \
  -d '{
    "username": "oakline.foods.1.0001",
    "password": "passid-0001"
  }'
```

### 4. Select accounts

```bash
curl -X POST http://localhost:8080/link/select-accounts \
  -H "content-type: application/json" \
  -d '{
    "session_token": "sess_xxx",
    "account_ids": ["acc_00001"]
  }'
```

### 5. Exchange public token

```bash
curl -X POST http://localhost:8080/link/exchange \
  -H "content-type: application/json" \
  -d '{
    "public_token": "public_xxx"
  }'
```

### 6. Fetch Plaid-like data

```bash
curl "http://localhost:8080/plaid/accounts?access_token=access_xxx"
curl "http://localhost:8080/plaid/balance?access_token=access_xxx"
curl "http://localhost:8080/plaid/identity?access_token=access_xxx"
curl "http://localhost:8080/plaid/transactions?access_token=access_xxx&limit=25"
```

## Deploy

This project deploys cleanly on Railway, Render, and Fly.io.

### Railway
1. Push the repo to GitHub.
2. Create a new Railway project from the repo.
3. Add the environment variables from `.env.example`.
4. Deploy.
5. Open `/` and `/link/demo`.

## Project structure

```text
src/
  auth.ts       # sandbox credentials, session tokens, token exchange, Plaid-style access
  data.ts       # synthetic bank generation and search/investigation logic
  server.ts     # Fastify routes
  types.ts      # shared types
  ui.ts         # HTML homepage and Link demo page
  utils.ts      # RNG and helpers
```

## Notes

- All usernames/passwords are synthetic and generated from synthetic customer records.
- Tokens are in-memory demo tokens. Restarting the server clears them.
- `GET /` now returns a browser page instead of a 404.
- `GET /link/demo` gives you a visual login-and-connect flow that feels like a lightweight Plaid Link for demos.
