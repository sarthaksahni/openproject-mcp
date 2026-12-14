# OpenProject MCP Server — Model Context Protocol Connector for OpenProject API v3

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B-green.svg)](https://nodejs.org/)
[![MCP](https://img.shields.io/badge/MCP-stdio-purple.svg)](https://modelcontextprotocol.io/)
[![OpenProject](https://img.shields.io/badge/OpenProject-API%20v3-1F75CB.svg)](https://www.openproject.org/)

**OpenProject MCP** is an open-source [Model Context Protocol (MCP)](https://modelcontextprotocol.io/) server for [OpenProject](https://www.openproject.org/) **API v3**. Use it from any MCP-compatible AI client—**Claude**, **Gemini**, **Grok**, **ChatGPT**, **Cursor**, and others—to manage projects, work packages, sprints/versions, comments, and time entries (self-hosted or OpenProject Cloud).

> Clone → `npm install` → create an API token at `{BASE}/my/access_tokens` → point your MCP client at `server.mjs` → set env locally. Never commit secrets.

**Create a token:** open [Access tokens](https://www.openproject.org/docs/user-guide/account-settings/access-tokens/) in the UI, or go directly to:

```text
https://YOUR-OPENPROJECT-HOST/my/access_tokens
```

Account settings → Access tokens → **+ API token**. Copy it once (OpenProject will not show it again). Full checklist: **[docs/setup.md](docs/setup.md)**.

## Connect your AI client

| Client | Setup |
|--------|--------|
| **Claude Desktop** | [docs/clients.md § Claude Desktop](docs/clients.md#claude-desktop) · [Local MCP guide](https://modelcontextprotocol.io/docs/develop/connect-local-servers) · [Download](https://claude.ai/download) |
| **Gemini CLI** | [docs/clients.md § Gemini CLI](docs/clients.md#gemini-cli) · [MCP docs](https://geminicli.com/docs/tools/mcp-server/) · [Gemini CLI](https://geminicli.com/) |
| **Grok** | [docs/clients.md § Grok](docs/clients.md#grok-build--terminal) · [MCP docs](https://docs.grok.com/build/features/mcp-servers) · [Connectors](https://grok.com/connectors) |
| **ChatGPT** | [docs/clients.md § ChatGPT](docs/clients.md#chatgpt) · [Custom MCP](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt) |
| **Cursor** | [docs/clients.md § Cursor](docs/clients.md#cursor) · [Cursor MCP](https://docs.cursor.com/context/model-context-protocol) |

Full steps, config snippets, and tunnel notes for cloud UIs: **[docs/clients.md](docs/clients.md)**.

## Why this connector?

- Control OpenProject from the AI assistant you already use
- List and create work packages, update status, comment, and log time via API v3
- Works with **self-hosted OpenProject** and **OpenProject Cloud**
- Includes optional **agent playbooks** (`skills/`) so models discover your instance’s types and hierarchy instead of guessing
- Lightweight Node.js **stdio** MCP server

## Features

| Area | What you get |
|------|----------------|
| **Projects** | List projects; optional default project id |
| **Work packages** | Get, list (with filters), create, comment, update status |
| **Versions / sprints** | List project versions for roadmap and sprint workflows |
| **Types** | List work-package types (required before create) |
| **Time tracking** | Schema lookup, list entries, create time entries (ISO-8601 hours) |
| **Auth** | OpenProject API token via HTTP Basic (`apikey` + token) |

## Compatibility

| Component | Support |
|-----------|---------|
| OpenProject API protocol | **`/api/v3`** (not versioned as v10/v18 — see [docs/compatibility.md](docs/compatibility.md)) |
| OpenProject product | **10+** through current **18.x** (self-hosted or cloud), with adaptive routes |
| Runtime | **Node.js 18+** |
| Transport | MCP **stdio** (local). Cloud UIs may need an HTTPS tunnel — see [docs/clients.md](docs/clients.md#remote--tunnel-for-cloud-clients) |
| Clients | Claude, Gemini, Grok, ChatGPT, Cursor, and other MCP clients |

The server detects `coreVersion` (or probes capabilities) and selects compatible paths/fields — e.g. `/workspaces/:id/...` on **17+**, time-entry `_links.entity` vs `workPackage`. Call `openproject.get_server_info` first. Details: **[docs/compatibility.md](docs/compatibility.md)**.

## Quick start

```bash
git clone https://github.com/sarthaksahni/openproject-mcp.git
cd openproject-mcp
npm install
```

Point your client at:

```text
node /absolute/path/to/openproject-mcp/server.mjs
```

With environment:

| Variable | Required | Notes |
|----------|----------|--------|
| `OPENPROJECT_BASE_URL` | yes | Origin only, e.g. `https://openproject.example.com` |
| `OPENPROJECT_TOKEN` | yes | API token from `{BASE}/my/access_tokens` |
| `OPENPROJECT_PROJECT_ID_DEFAULT` | no | Numeric id or project/workspace identifier |
| `OPENPROJECT_CORE_VERSION` | no | Force product version (e.g. `18.0.2`) when root omits `coreVersion` |
| `OPENPROJECT_API_PATH` | no | Default `/api/v3` |

A ready-to-copy JSON block is in [`mcp.json.example`](mcp.json.example). Client-specific files and commands are in **[docs/clients.md](docs/clients.md)**.

Blank env values in some editors fall back to a gitignored `.env` (see [`.env.example`](.env.example)).

Smoke-test: `openproject.get_current_user`.

## Agent playbooks

Optional instructions under [`skills/`](skills/) teach any model **when** and **how** to use the tools. Paste into system prompts, project rules, or your client’s skill mechanism:

| Playbook | Role |
|----------|------|
| [`setup-open-project`](skills/setup-open-project/SKILL.md) | **First-time setup.** Explain `/my/access_tokens`, ask for base URL / project, verify MCP env. |
| [`openproject-discover`](skills/openproject-discover/SKILL.md) | Learn types, statuses, hierarchy, and conventions from the live instance. |
| [`openproject`](skills/openproject/SKILL.md) | Day-to-day tool usage after discovery. |

## MCP tools (OpenProject API v3)

| Tool | Method | Endpoint |
|------|--------|----------|
| `openproject.get_server_info` | GET (+ probes) | `/api/v3` — version & capability detection |
| `openproject.get_current_user` | GET | `/api/v3/users/me` |
| `openproject.list_projects` | GET | `/api/v3/projects` |
| `openproject.get_work_package` | GET | `/api/v3/work_packages/:id` |
| `openproject.list_work_packages` | GET | `/workspaces\|projects/:id/work_packages` (version-aware) |
| `openproject.list_project_versions` | GET | `/workspaces\|projects/:id/versions` (version-aware) |
| `openproject.list_types` | GET | `/api/v3/types` |
| `openproject.list_time_entries` | GET | `/api/v3/time_entries` |
| `openproject.get_time_entry_schema` | GET | `/api/v3/time_entries/schema` |
| `openproject.create_time_entry` | POST | `/api/v3/time_entries` (`entity` / `workPackage` adaptive) |
| `openproject.create_work_package` | POST | `/api/v3/work_packages` |
| `openproject.comment_work_package` | POST | `/api/v3/work_packages/:id/activities` |
| `openproject.update_work_package_status` | PATCH | `/api/v3/work_packages/:id` |

### Tool notes

- HAL `_links` use path-only `href` values (e.g. `/api/v3/projects/1`). The tools build those.
- `create_work_package` needs a numeric `typeId` from `list_types`.
- `list_work_packages` / `list_time_entries` `filters` is a **JSON string** of [query filter](https://www.openproject.org/docs/api/endpoints/queries/) objects. `pageSize` up to 500.
- `create_time_entry` `hours` is ISO-8601 duration (`PT1H`, `PT30M`, `PT1H30M`). Resolve `activityId` via `get_time_entry_schema`. Optional `spentOn` is `YYYY-MM-DD`.
- `update_work_package_status` needs `statusId`. If `lockVersion` is omitted, the tool GETs the work package first.

## Requirements

- Node.js 18+
- An OpenProject instance with API v3 access and an API token
- An MCP-compatible client (see [docs/clients.md](docs/clients.md))

## Keywords

`openproject` · `mcp` · `model-context-protocol` · `claude` · `gemini` · `grok` · `chatgpt` · `cursor` · `ai-agent` · `project-management` · `work-packages` · `time-tracking` · `openproject-api` · `stdio-mcp`

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Keep this repo generic: no private hosts, tokens, or org-specific type maps.

## License

[MIT](LICENSE) © Sarthak Sawhney

## Links

- Repository: [github.com/sarthaksahni/openproject-mcp](https://github.com/sarthaksahni/openproject-mcp)
- OpenProject account / token setup: [docs/setup.md](docs/setup.md)
- Client setup: [docs/clients.md](docs/clients.md)
- Version compatibility: [docs/compatibility.md](docs/compatibility.md)
- OpenProject: [openproject.org](https://www.openproject.org/)
- Model Context Protocol: [modelcontextprotocol.io](https://modelcontextprotocol.io/)
