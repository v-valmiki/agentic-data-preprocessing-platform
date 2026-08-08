# Deployment

## Production topology

Deploy the Next.js application to Vercel. Deploy the API and Celery worker as separate containers on Railway (or another container host), PostgreSQL on Neon, Redis/Valkey on a managed Redis provider, and artifacts in a private Cloudflare R2 bucket. This keeps large uploads and long jobs out of Vercel functions.

## 1. Provision services

Create:

- A PostgreSQL database and a pooled `DATABASE_URL` using the `postgresql+asyncpg` driver form.
- A Redis/Valkey instance for sessions and Celery.
- A private R2 bucket, with a scoped access key limited to that bucket.
- An OpenRouter OAuth application with a callback URL from step 3.

Configure R2 CORS to allow direct `PUT` uploads from the Vercel application domain. Limit the allowed origin to the exact production URL and permit only the `Content-Type` request header.

## 2. Deploy the API and worker

Create two container services from this repository:

| Service | Docker context | Start command |
| --- | --- | --- |
| API | `services/api` | Dockerfile default |
| Worker | `services/worker` | Dockerfile default |

Run `alembic upgrade head` from `services/api` once against the production database before routing traffic. Set the same `REDIS_URL` for both services.

Set these API variables:

```env
APP_ENV=production
API_PREFIX=/api/v1
DATABASE_URL=postgresql+asyncpg://...
REDIS_URL=rediss://...
ARTIFACT_BUCKET=your-private-bucket
R2_ENDPOINT_URL=https://<account-id>.r2.cloudflarestorage.com
R2_REGION=auto
R2_ACCESS_KEY_ID=...
R2_SECRET_ACCESS_KEY=...
FERNET_KEY=...
SESSION_SIGNING_SECRET=...
OPENROUTER_CLIENT_ID=...
WEB_APP_URL=https://your-app.vercel.app
ALLOWED_ORIGINS=https://your-app.vercel.app
OPENROUTER_CALLBACK_URL=https://your-app.vercel.app/api/control/api/v1/auth/openrouter/callback
```

Generate `FERNET_KEY` with `python -c "from cryptography.fernet import Fernet; print(Fernet.generate_key().decode())"` and `SESSION_SIGNING_SECRET` with a cryptographically secure secret generator. Do not reuse development values.

Set the worker variable:

```env
REDIS_URL=rediss://...
```

## 3. Deploy the web application to Vercel

Import the repository into Vercel. The root `vercel.json` builds the `apps/web` workspace. Add this Vercel environment variable for Production and Preview as appropriate:

```env
CONTROL_PLANE_URL=https://your-api-host.example.com
```

The Next.js rewrite keeps browser API calls under `/api/control`, including the OAuth callback. It allows the API to set an `HttpOnly`, same-origin session cookie through Vercel's proxy. Do not expose provider keys through a `NEXT_PUBLIC_*` variable.

## 4. Verify

1. Open `/` and complete the OpenRouter sign-in flow.
2. Confirm the browser receives only an `HttpOnly` session cookie and no provider credential appears in local storage, session storage, or network request headers.
3. Upload a small CSV and confirm it reaches the private bucket without transiting the API or Vercel function.
4. Confirm unauthenticated API requests receive `401`, and one user cannot list another user's datasets.
5. Enable a 30-day retention job before accepting real user data.

## Operating limits

The current direct `PUT` upload flow supports artifacts up to 5 GB. Add resumable multipart uploads before promising reliable recovery for multi-gigabyte uploads on unstable connections. Keep Vercel out of the artifact byte path; its functions are intentionally not the data-processing runtime.
