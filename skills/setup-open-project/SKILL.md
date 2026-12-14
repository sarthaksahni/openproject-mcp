---
name: setup-open-project
description: >-
  Walk the user through configuring OpenProject for the MCP connector: base URL,
  API token from /my/access_tokens, optional default project, and client env.
  Use when first connecting OpenProject, when auth fails, or when OPENPROJECT_*
  env is missing.
---

# Set up OpenProject for MCP

Help the user collect and configure credentials. **Do not ask them to paste the API token into chat** if they can set it in the MCP client env or a local `.env`. Prefer confirming that they created and stored it themselves.

If the MCP server is already configured, verify with tools instead of re-asking everything.

## What to explain (from OpenProject docs)

1. **Admin prerequisite** — REST / personal API tokens must be allowed: **Administration → API and webhooks**. Optional: enable `/api/docs`. Docs: https://www.openproject.org/docs/system-admin-guide/api-and-webhooks/
2. **Create an API token** — open:
   ```text
   {BASE_URL}/my/access_tokens
   ```
   Or **Account settings → Access tokens → Provider tokens → API → + API token**. Name it, set an expiration, **copy once** (cannot view again). Docs: https://www.openproject.org/docs/user-guide/account-settings/access-tokens/
3. **Auth model** — this MCP server uses HTTP Basic with username `apikey` and password = token (not the user’s login). OpenProject also supports Bearer; we use Basic. Docs: https://www.openproject.org/docs/api/introduction/
4. **API protocol** — always `/api/v3` on OpenProject 10–18+; product version is separate (see `docs/compatibility.md`).

## Ask the user (interview)

Ask one cluster at a time; wait for answers before continuing.

### A. Instance

- What is your OpenProject **base URL**? (origin only, e.g. `https://openproject.example.com` — no `/api/v3`)
- Self-hosted or OpenProject Cloud?
- Roughly which **product version** (e.g. 14, 16, 18)? If unknown, we will detect later via `openproject.get_server_info`.

### B. Token

- Can they open `{BASE}/my/access_tokens` while logged in?
- Have they created an **API** provider token (not RSS / iCalendar / OAuth)?
- Did they copy it somewhere safe for the MCP client env? Remind: shown **only once**; separate token per app; prefer an expiry.
- Confirm they will set `OPENPROJECT_TOKEN` in the **MCP client config** (or gitignored `.env`) — **do not** request the raw secret in chat unless they insist and understand the risk.

### C. Default project (optional)

- Do they want a default project/workspace? If yes, numeric **id** or **identifier** for `OPENPROJECT_PROJECT_ID_DEFAULT`.
- If unknown, after auth we can `openproject.list_projects` and let them pick.

### D. MCP client

- Which client will they use (Claude Desktop, Gemini CLI, Grok, ChatGPT, Cursor, other)?
- Point them at repo `docs/clients.md` for that client’s config file / command.
- Ensure `command`/`args` use an **absolute** path to `server.mjs` and `npm install` was run.

## Env checklist to produce for them

Give them a filled template (token redacted):

```text
OPENPROJECT_BASE_URL=https://…
OPENPROJECT_TOKEN=<set in MCP client — from /my/access_tokens>
OPENPROJECT_PROJECT_ID_DEFAULT=   # optional
# OPENPROJECT_CORE_VERSION=18.0.2  # optional if non-admin and detection fails
```

## Verify (when MCP tools are available)

1. `openproject.get_current_user` — must succeed.
2. `openproject.get_server_info` — note `coreVersion` and capabilities.
3. `openproject.list_projects` — confirm they see expected projects.
4. Then hand off to **openproject-discover** for types/hierarchy, or **openproject** for day-to-day work.

## If something fails

| Symptom | Likely cause |
|---------|----------------|
| Missing env errors | Client env / `.env` not set — re-check `docs/clients.md` |
| HTTP 401 | Wrong/expired token; Basic user must be `apikey`; token revoked |
| HTTP 403 / empty projects | User lacks project membership or API disabled for tokens |
| HTTP 404 on `/workspaces/...` | Older OpenProject — server should fall back to `/projects/...`; run `get_server_info` |
| Cannot create token | Admin must allow API tokens under Administration → API and webhooks |

## Hard rules

- Never invent a base URL or token.
- Never commit secrets or write tokens into tracked files.
- Prefer `/my/access_tokens` as the canonical path when giving links.
- After setup succeeds, suggest **openproject-discover** before bulk creates.
