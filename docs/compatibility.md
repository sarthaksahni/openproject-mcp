# OpenProject version compatibility

## API protocol vs product version

OpenProject’s **product** version (10, 14, 16, 17, 18, …) is **not** the same as the **API protocol** version.

| Concept | What it is | Path / value |
|---------|------------|--------------|
| API protocol | Stable hypermedia REST API | **`/api/v3`** (unchanged from OpenProject ~10 through 18+) |
| Product / core version | Server release (`coreVersion`) | e.g. `10.6.0`, `14.0.0`, `18.0.2` |

There is **no** `/api/v10` or `/api/v18`. Specs live at `/api/v3/spec.json` on each instance. Docs: [API introduction](https://www.openproject.org/docs/api/introduction/), [Root](https://www.openproject.org/docs/api/endpoints/root/).

This MCP server always talks **API v3**, then adapts **request shapes** to the detected product version.

## How detection works

1. Optional override: `OPENPROJECT_CORE_VERSION` (e.g. `18.0.2`).
2. Else `GET /api/v3` and read `coreVersion` when the token has admin privileges.
3. If version is still unknown, **probe** capabilities (e.g. `/workspaces` availability, time-entry schema).

Call tool **`openproject.get_server_info`** (optionally `{ "refresh": true }`) to see what was detected.

## Compatibility matrix (tools in this repo)

| Area | OpenProject &lt; 17 | OpenProject 17+ (incl. 18) |
|------|--------------------|----------------------------|
| Protocol | `/api/v3` | `/api/v3` |
| List WPs by project | `/projects/:id/work_packages` | `/workspaces/:id/work_packages` (preferred); projects route deprecated but often still works — **fallback both ways** |
| List versions | `/projects/:id/versions` | `/workspaces/:id/versions` (preferred); same fallback |
| Create WP `_links.project` | Project href | Same link name; href may be project, portfolio, or program ([workspaces](https://www.openproject.org/docs/api/endpoints/workspaces/)) |
| Time entry create | `_links.workPackage` | Prefer `_links.entity` ([time entries](https://www.openproject.org/docs/api/endpoints/time-entries/)); auto-retry alternate on 400/422 |
| Relations `delay` → `lag` | `delay` (pre-14) | `lag` (14+) — this server does not call relations yet |
| Auth | Basic `apikey:token` | Same (Bearer also supported by modern OP; this server uses Basic) |

**Supported target:** OpenProject **10+** with API v3 enabled. **Tested intent:** current stable (**18.x**) and older self-hosted **10–17** via adaptive routing.

## Environment

| Variable | Purpose |
|----------|---------|
| `OPENPROJECT_BASE_URL` | Origin only |
| `OPENPROJECT_TOKEN` | API token |
| `OPENPROJECT_PROJECT_ID_DEFAULT` | Optional default project/workspace id |
| `OPENPROJECT_CORE_VERSION` | Optional force product version (skips/overrides root) |
| `OPENPROJECT_API_PATH` | Optional API prefix (default `/api/v3`) |

## Official references

- [Release notes](https://www.openproject.org/docs/release-notes/) (14.0 delay→lag, 16 JWT scope, 17 workspaces, 18.x current)
- [Work packages — project vs workspace routes](https://www.openproject.org/docs/api/endpoints/work-packages/)
- [Versions — project vs workspace routes](https://www.openproject.org/docs/api/endpoints/versions/)
- [Time entries — entity vs workPackage](https://www.openproject.org/docs/api/endpoints/time-entries/)

OpenProject also ships a first-party [MCP surface](https://www.openproject.org/docs/api/) on some installs; this repo is a standalone stdio MCP connector for any MCP client.
