# OpenProject MCP Server — Model Context Protocol Connector for OpenProject API v3

[![License: MIT](https://img.shields.io/badge/License-MIT-blue.svg)](LICENSE)
[![Node.js](https://img.shields.io/badge/Node.js-18%2B-green.svg)](https://nodejs.org/)
[![MCP](https://img.shields.io/badge/MCP-stdio-purple.svg)](https://modelcontextprotocol.io/)
[![OpenProject](https://img.shields.io/badge/OpenProject-API%20v3-1F75CB.svg)](https://www.openproject.org/)

**OpenProject MCP** is an open-source [Model Context Protocol (MCP)](https://modelcontextprotocol.io/) server that connects AI coding agents—like [Cursor](https://cursor.com/), Claude Desktop, and other MCP clients—to [OpenProject](https://www.openproject.org/). Manage projects, work packages, sprints/versions, comments, and time entries through natural language against **OpenProject API v3** (self-hosted or OpenProject Cloud).

> Clone → `npm install` → point your MCP client at `server.mjs` → set your API token locally. Never commit secrets.

## Why use an OpenProject MCP connector?

- Talk to OpenProject from Cursor or any MCP-compatible AI assistant
- List and create work packages, update status, comment, and log time without leaving the editor
- Works with **self-hosted OpenProject** and **OpenProject Cloud**
- Includes **Cursor Agent Skills** so the model discovers your instance’s types, statuses, and hierarchy instead of guessing
- Lightweight Node.js stdio server — no separate daemon to host

## Features

| Area | What you get |
|------|----------------|
| **Projects** | List projects; optional default project id |
| **Work packages** | Get, list (with filters), create, comment, update status |
| **Versions / sprints** | List project versions for roadmap and sprint workflows |
| **Types** | List work-package types (required before create) |
| **Time tracking** | Schema lookup, list entries, create time entries (ISO-8601 hours) |
| **Auth** | OpenProject API token via HTTP Basic (`apikey` + token) |
| **Skills** | `openproject-discover` + `openproject` for Cursor agents |

## Compatibility

| Component | Support |
|-----------|---------|
| OpenProject API | **v3** |
| OpenProject product | Any instance exposing API v3 (self-hosted or cloud) |
| Runtime | **Node.js 18+** |
| Transport | MCP **stdio** |
| Clients | Cursor, Claude Desktop, and other MCP clients |

## Quick start

```bash
git clone https://github.com/sarthaksahni/openproject-mcp.git
cd openproject-mcp
npm install
```

### Configure Cursor (MCP)

1. Open **Cursor Settings → MCP**.
2. Add a server (or merge [`mcp.json.example`](mcp.json.example) into `~/.cursor/mcp.json`):

```json
{
  "mcpServers": {
    "openproject": {
      "command": "node",
      "args": ["/absolute/path/to/openproject-mcp/server.mjs"],
      "env": {
        "OPENPROJECT_BASE_URL": "https://openproject.example.com",
        "OPENPROJECT_TOKEN": "your-api-token",
        "OPENPROJECT_PROJECT_ID_DEFAULT": ""
      }
    }
  }
}
```

3. Create an API token in OpenProject → **My account → Access tokens**.
4. Reload MCP servers. Smoke-test with `openproject.get_current_user`.

Auth is HTTP Basic: username `apikey`, password = token. Blank Cursor env values fall back to a gitignored `.env` (see [`.env.example`](.env.example)).

| Variable | Required | Notes |
|----------|----------|--------|
| `OPENPROJECT_BASE_URL` | yes | Origin only, e.g. `https://openproject.example.com` |
| `OPENPROJECT_TOKEN` | yes | Access token |
| `OPENPROJECT_PROJECT_ID_DEFAULT` | no | Numeric id or project identifier |

## Cursor Agent Skills

Copy or symlink the folders under [`skills/`](skills/) into your Cursor skills path (user or project):

```bash
# user-level (all projects)
cp -R skills/openproject-discover ~/.cursor/skills/
cp -R skills/openproject ~/.cursor/skills/
```

| Skill | Role |
|-------|------|
| [`openproject-discover`](skills/openproject-discover/SKILL.md) | **Run first.** Learn types, statuses, hierarchy, and conventions from the live instance. |
| [`openproject`](skills/openproject/SKILL.md) | Day-to-day tool usage after discovery. |

## MCP tools (OpenProject API v3)

| Tool | Method | Endpoint |
|------|--------|----------|
| `openproject.get_current_user` | GET | `/api/v3/users/me` |
| `openproject.list_projects` | GET | `/api/v3/projects` |
| `openproject.get_work_package` | GET | `/api/v3/work_packages/:id` |
| `openproject.list_work_packages` | GET | `/api/v3/projects/:id/work_packages` |
| `openproject.list_project_versions` | GET | `/api/v3/projects/:id/versions` |
| `openproject.list_types` | GET | `/api/v3/types` |
| `openproject.list_time_entries` | GET | `/api/v3/time_entries` |
| `openproject.get_time_entry_schema` | GET | `/api/v3/time_entries/schema` |
| `openproject.create_time_entry` | POST | `/api/v3/time_entries` |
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

## Keywords

`openproject` · `mcp` · `model-context-protocol` · `cursor` · `claude` · `ai-agent` · `project-management` · `work-packages` · `time-tracking` · `openproject-api` · `stdio-mcp`

## Contributing

See [CONTRIBUTING.md](CONTRIBUTING.md). Keep this repo generic: no private hosts, tokens, or org-specific type maps.

## License

[MIT](LICENSE) © Sarthak Sawhney

## Links

- Repository: [github.com/sarthaksahni/openproject-mcp](https://github.com/sarthaksahni/openproject-mcp)
- OpenProject: [openproject.org](https://www.openproject.org/)
- Model Context Protocol: [modelcontextprotocol.io](https://modelcontextprotocol.io/)
