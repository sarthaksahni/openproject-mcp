# OpenProject MCP

stdio [MCP](https://modelcontextprotocol.io/) server for [OpenProject](https://www.openproject.org/) API v3. Works with self-hosted and cloud instances.

Ship this folder as its own GitHub repo. Clone it anywhere, `npm install`, point Cursor (or another MCP client) at `server.mjs`, and set your token locally — never commit secrets.

## Install

```bash
git clone https://github.com/sarthaksahni/openproject-mcp.git
cd openproject-mcp
npm install
```

### Cursor

1. Open **Cursor Settings → MCP**.
2. Add a server (or merge `mcp.json.example` into `~/.cursor/mcp.json`):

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

Auth is HTTP Basic: username `apikey`, password = token. Blank Cursor env values fall back to a gitignored `.env` (see `.env.example`).

| Variable | Required | Notes |
|----------|----------|--------|
| `OPENPROJECT_BASE_URL` | yes | Origin only, e.g. `https://openproject.example.com` |
| `OPENPROJECT_TOKEN` | yes | Access token |
| `OPENPROJECT_PROJECT_ID_DEFAULT` | no | Numeric id or project identifier |

## Skills (Cursor Agent Skills)

Copy or symlink the folders under [`skills/`](skills/) into your Cursor skills path (user or project), for example:

```bash
# user-level (all projects)
cp -R skills/openproject-discover ~/.cursor/skills/
cp -R skills/openproject ~/.cursor/skills/
```

| Skill | Role |
|-------|------|
| [`openproject-discover`](skills/openproject-discover/SKILL.md) | **Run first.** Learn types, statuses, hierarchy, and conventions from the live instance. Do not invent structure. |
| [`openproject`](skills/openproject/SKILL.md) | Day-to-day tool usage after discovery. |

Later commits can add reporting, sprint rollups, or org-specific playbooks under `skills/` without changing the MCP server.

## Tools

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

### Notes

- HAL `_links` use path-only `href` values (e.g. `/api/v3/projects/1`). The tools build those.
- `create_work_package` needs a numeric `typeId` from `list_types`.
- `list_work_packages` / `list_time_entries` `filters` is a **JSON string** of [query filter](https://www.openproject.org/docs/api/endpoints/queries/) objects. `pageSize` up to 500.
- `create_time_entry` `hours` is ISO-8601 duration (`PT1H`, `PT30M`, `PT1H30M`). Resolve `activityId` via `get_time_entry_schema`. Optional `spentOn` is `YYYY-MM-DD`.
- `update_work_package_status` needs `statusId`. If `lockVersion` is omitted, the tool GETs the work package first.

## Requirements

- Node.js 18+
- An OpenProject instance with API access

## License

MIT
