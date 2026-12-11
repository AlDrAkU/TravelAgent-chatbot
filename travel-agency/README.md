# Travel Chill Agency

A small React travel site with a self-hosted chat assistant ("Dan"). The chat
backend is **provider-agnostic** and speaks the OpenAI-compatible API, so you can
run it against **LM Studio**, **Ollama**, **OpenAI**, **OpenRouter**, **Groq**,
**Together AI**, or any other compatible endpoint.

Botpress has been removed completely.

## Architecture

```
Browser (React)
  └─ ChatWidget
       └─ POST /api/chat  ──────────────►  Node/Express server
                                             ├─ validates + rate-limits
                                             ├─ adds the travel system prompt
                                             └─ POST {CHAT_BASE_URL}/chat/completions
                                                  ├─ LM Studio  (local)
                                                  ├─ Ollama     (local)
                                                  ├─ OpenAI     (online)
                                                  ├─ OpenRouter / Groq / Together
                                                  └─ custom OpenAI-compatible API
```

API keys stay on the server. Only `VITE_`-prefixed values are ever exposed to the
browser, and the app never puts a model key in a `VITE_` variable.

## Quick start with LM Studio

Requires Node.js 20.19+ (or 22.12+).

1. Install [LM Studio](https://lmstudio.ai/), download a model, and start its
   local server (**Developer → Start Server**, default
   `http://127.0.0.1:1234`).
2. Create your env file:

   ```powershell
   Copy-Item .env.example .env
   ```

   The default config already targets LM Studio:

   ```dotenv
   CHAT_PROVIDER=lmstudio
   CHAT_BASE_URL=http://127.0.0.1:1234/v1
   CHAT_MODEL=
   ```

3. Install and start:

   ```bash
   npm install
   npm start
   ```

4. Open <http://localhost:3000> and click **Ask Dan** in the bottom-right corner.

`CHAT_MODEL` can stay empty — the server will use the first model LM Studio
reports from `/v1/models`.

## Local models with Ollama

```bash
ollama serve
ollama pull llama3.1
```

```dotenv
CHAT_PROVIDER=ollama
CHAT_BASE_URL=http://127.0.0.1:11434/v1
CHAT_MODEL=llama3.1
```

Restart the dev server after changing `.env`.

## Online providers

Set the provider, model, and key in `.env`. The key is read only by the server.

```dotenv
# OpenAI
CHAT_PROVIDER=openai
CHAT_MODEL=gpt-4o-mini
CHAT_API_KEY=sk-...

# OpenRouter
CHAT_PROVIDER=openrouter
CHAT_MODEL=openai/gpt-4o-mini
CHAT_API_KEY=sk-or-...

# Groq
CHAT_PROVIDER=groq
CHAT_MODEL=llama-3.3-70b-versatile
CHAT_API_KEY=gsk_...

# Any OpenAI-compatible server
CHAT_PROVIDER=custom
CHAT_BASE_URL=https://my-endpoint.example/v1
CHAT_MODEL=my-model
CHAT_API_KEY=...
```

| Provider   | Default base URL                       | Key required |
| ---------- | -------------------------------------- | ------------ |
| LM Studio  | `http://127.0.0.1:1234/v1`             | No           |
| Ollama     | `http://127.0.0.1:11434/v1`            | No           |
| OpenAI     | `https://api.openai.com/v1`            | Yes          |
| OpenRouter | `https://openrouter.ai/api/v1`         | Yes          |
| Groq       | `https://api.groq.com/openai/v1`       | Yes          |
| Together   | `https://api.together.xyz/v1`          | Yes          |
| Custom     | set `CHAT_BASE_URL`                    | Depends      |

## Production

The Express server serves the built site **and** the chat API:

```bash
npm run build
npm run serve       # or: npm run preview
```

It listens on `PORT` (default `3001`) and binds to `127.0.0.1` by default. In a
container or VM, set `HOST=0.0.0.0` so the host can reach it. If you put it
behind Nginx/Caddy, set `TRUST_PROXY=1` so rate limiting sees the real client
IP. If the frontend is on a different origin, set `ALLOWED_ORIGIN` and
`VITE_CHAT_API_URL` to that API URL.

`npm start` (Vite dev server) also mounts the chat API, so you only need one
process during development.

## Configuration reference

| Variable               | Default                  | Purpose                                                        |
| ---------------------- | ------------------------ | -------------------------------------------------------------- |
| `CHAT_PROVIDER`        | `lmstudio`               | `lmstudio`, `ollama`, `openai`, `openrouter`, `groq`, `together`, `custom` |
| `CHAT_BASE_URL`        | provider preset          | OpenAI-compatible base URL (no trailing slash needed)          |
| `CHAT_API_KEY`         | empty                    | Server-side key; required for online providers                 |
| `CHAT_MODEL`           | provider preset / auto   | Model name; empty means auto-detect for local servers          |
| `CHAT_SYSTEM_PROMPT`   | built-in travel prompt   | Override the assistant's instructions                          |
| `CHAT_TEMPERATURE`     | `0.7`                    | Sampling temperature (0–2)                                     |
| `CHAT_MAX_TOKENS`      | `600`                    | Maximum reply length                                           |
| `CHAT_TIMEOUT_MS`      | `60000`                  | Upstream request timeout                                       |
| `PORT`                 | `3001`                   | Production server port                                         |
| `HOST`                 | `127.0.0.1`              | Bind address; use `0.0.0.0` in containers/VMs                  |
| `TRUST_PROXY`          | `0`                      | Set to `1` behind a trusted reverse proxy                      |
| `ALLOWED_ORIGIN`       | empty                    | Exact frontend origin for cross-origin deployments             |
| `RATE_LIMIT_WINDOW_MS` | `60000`                  | Rate-limit window                                              |
| `RATE_LIMIT_MAX`       | `30`                     | Max chat requests per window per IP                            |
| `VITE_CHAT_API_URL`    | `/api/chat`              | Frontend API endpoint (same-origin by default)                 |
| `VITE_CHAT_TITLE`      | `Travel Assistant`       | Widget heading                                                 |

## API

```http
GET /api/chat/config
```

Returns `{ configured, provider, providerLabel, model, title }` — no secrets.

```http
POST /api/chat
Content-Type: application/json

{ "messages": [{ "role": "user", "content": "3 days in Lisbon on a budget" }] }
```

Returns `{ reply, model, provider }`. The server accepts only `user` and
`assistant` roles, caps messages at 24 / 4,000 characters each / 24,000 total,
prepends its own system prompt, and rate-limits by IP.

## Security notes

- **No API key reaches the browser.** The React app only talks to `/api/chat`.
- The server enforces the system prompt; clients cannot inject a `system` role.
- Chat requests are size-limited, validated, timed out, and rate-limited.
- Upstream errors are logged server-side and returned as generic messages, so
  provider internals are not leaked.
- Production responses include CSP (`script-src 'self'`, `connect-src 'self'` or
  your configured API origin), `nosniff`, `X-Frame-Options: DENY`,
  `Referrer-Policy: no-referrer`, and a restrictive `Permissions-Policy`.
- `.env` is git-ignored. Never commit `CHAT_API_KEY`.
- `websocket-driver` (CVE-2026-144303 / GHSA-mxfr-rg9v-vp3c) was part of the
  old `react-scripts → webpack-dev-server → sockjs` chain. It is no longer in
  the dependency tree, and `package.json` pins any future occurrence to
  `>= 0.8.3`. `npm test` runs `scripts/check-security.mjs` to fail if a
  vulnerable version is reintroduced.
- The production build is served by the Express server; if you split static
  hosting from the API, set `VITE_CHAT_API_URL` and replicate the security
  headers at your host.

## Troubleshooting

| Symptom | Likely cause |
| ------- | ------------ |
| Widget says **Not configured** | `.env` is missing or `CHAT_API_KEY` is empty for an online provider. Restart the server after editing. |
| Widget says **Backend unavailable** | The app was opened without the API server, or the static build is being served by something else. Use `npm start` / `npm run serve`. |
| `502 Could not reach the chat provider` | LM Studio/Ollama is not running, the base URL is wrong, or the port is different. |
| `503 No model is loaded` | Start/load a model in LM Studio, or set `CHAT_MODEL` explicitly. |
| `504 took too long` | The model is slow or too large. Raise `CHAT_TIMEOUT_MS` or use a smaller model. |
| `429 Too many chat requests` | Rate limit hit; raise `RATE_LIMIT_MAX` or wait for the window to reset. |

### Local model from a deployed site

A cloud-hosted site cannot reach `127.0.0.1` on your laptop. To use LM Studio or
Ollama from a deployed site, run the Node server on the same machine as the
model server and expose it through a private tunnel/VPN, or use an online
provider. Do not expose an unauthenticated local model server to the public
internet.

## Commands

```bash
npm start          # Vite dev server + chat API, http://localhost:3000
npm run build      # production build in ./build
npm run serve      # Express: static build + chat API, http://localhost:3001
npm test           # dependency security check + Vitest
npm run check:security  # websocket-driver version guard
```
