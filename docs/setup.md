# Set up OpenProject for this MCP server

This guide mirrors OpenProject’s official docs for API tokens and APIv3 access. Use it before connecting Claude, Gemini, Grok, ChatGPT, Cursor, or any other MCP client.

## 1. Prerequisites (admin)

REST API access must be allowed on the instance.

1. Sign in as an administrator.
2. Open **Administration → API and webhooks**.
3. Ensure users can create personal API tokens (provider API tokens).
4. Optional but useful:
   - Enable the interactive **APIv3 docs** page → available at `{BASE}/api/docs`
   - Configure **CORS** only if a browser app will call the API cross-origin (not required for this local stdio MCP server)
   - Note **max page size** (API responses cannot exceed it)

Official: [API and webhooks](https://www.openproject.org/docs/system-admin-guide/api-and-webhooks/).

On-premises env vars (examples): `OPENPROJECT_APIV3__ENABLE__BASIC__AUTH` (default true), `OPENPROJECT_APIV3__DOCS__ENABLED`, `OPENPROJECT_APIV3__CORS__ENABLED` — see [environment variables](https://www.openproject.org/docs/installation-and-operations/configuration/environment/).

## 2. Create an API access token

Tokens act **as your user** (same permissions). Prefer a dedicated token per integration.

### Direct URL

```text
{OPENPROJECT_BASE_URL}/my/access_tokens
```

Example: `https://openproject.example.com/my/access_tokens`

(Also reachable via **Account settings → Access tokens**. Older docs sometimes say “Access token”; the path is **`/my/access_tokens`**.)

Official: [Access tokens](https://www.openproject.org/docs/user-guide/account-settings/access-tokens/).

### Steps

1. Open `/my/access_tokens` while logged in.
2. Under **Provider tokens → API**, click **+ API token**.
3. Enter a descriptive name (e.g. `openproject-mcp`).
4. Choose an expiration (7 / 30 / 60 / 90 days, custom date, or no expiration). Prefer an expiry for safer rotation.
5. Click **Create**.
6. **Copy the token immediately** — OpenProject shows it **only once**. Store it in your MCP client env or a local gitignored `.env`. If lost, delete and create a new token.

Tips from OpenProject:

- Use a **separate token per app** so you can revoke one without breaking others.
- Expired tokens are rejected automatically; create a new one and update the client config.
- Deleted tokens are invalid immediately.

## 3. How this MCP server authenticates

OpenProject APIv3 accepts the token as:

| Method | How |
|--------|-----|
| **Basic auth** (used by this server) | Username `apikey` (literal, **not** your login), password = API token |
| Bearer | `Authorization: Bearer <token>` (also supported by modern OpenProject; this server uses Basic) |

Official: [API introduction — authentication](https://www.openproject.org/docs/api/introduction/).

Never commit the token. Never paste it into chat if you can set it in the MCP client env instead.

## 4. Values to collect for MCP env

| Variable | What to ask / find | Example |
|----------|--------------------|---------|
| `OPENPROJECT_BASE_URL` | Origin only (scheme + host, no `/api`) | `https://openproject.example.com` |
| `OPENPROJECT_TOKEN` | API token from `/my/access_tokens` | `opapi-…` (shown once) |
| `OPENPROJECT_PROJECT_ID_DEFAULT` | Optional numeric id or identifier of the usual project | `42` or `my-project` |
| `OPENPROJECT_CORE_VERSION` | Optional; force product version if non-admin root omits `coreVersion` | `18.0.2` |

Then wire the client per [clients.md](clients.md). Smoke-test with `openproject.get_current_user`, then `openproject.get_server_info`.

## 5. Helpful OpenProject URLs on your instance

| Path | Purpose |
|------|---------|
| `/my/access_tokens` | Create / revoke API tokens |
| `/api/docs` | Interactive APIv3 explorer (if admin enabled docs) |
| `/api/v3` | API root (`instanceName`, `coreVersion` for admins) |
| `/api/v3/spec.json` | OpenAPI spec for this instance |
| `/api/v3/users/me` | Who the token authenticates as |

## 6. Permissions checklist

The token inherits **your** OpenProject permissions. To use this MCP usefully you typically need rights to:

- View (and optionally create/update) **work packages** in the target project
- View **projects** / workspaces you will list
- Log **time** (if using time-entry tools)
- View **types**, **statuses**, and **versions** as needed

If a tool returns HTTP 403/404, check project membership and roles in OpenProject — not only the MCP config.

## Next steps

1. Configure your AI client — [clients.md](clients.md)
2. Version / route notes — [compatibility.md](compatibility.md)
3. In the agent: run playbook **`setup-open-project`**, then **`openproject-discover`**
