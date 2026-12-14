---
name: openproject
description: >-
  Use the OpenProject MCP to list projects, work packages, versions, types, and
  time entries, and to create or update work packages, comments, and time
  entries. Use when the user mentions OpenProject, work packages, sprints,
  versions, or logging time.
---

# OpenProject (day-to-day)

Call the `openproject.*` MCP tools. Do not invent a second HTTP client.

If credentials or the MCP client are not configured yet, run **setup-open-project**
first (token URL: `{BASE}/my/access_tokens`). If the project’s types, statuses, or
hierarchy are unknown, run **openproject-discover** next.

## Configuration

Set in your MCP client’s environment for this server (see repo `docs/setup.md` and `docs/clients.md`):

- `OPENPROJECT_BASE_URL` — origin only
- `OPENPROJECT_TOKEN` — API token from `{BASE}/my/access_tokens` (Basic auth user `apikey`)
- `OPENPROJECT_PROJECT_ID_DEFAULT` — optional project id or identifier

If a tool returns `Missing OPENPROJECT_BASE_URL` or `Missing OPENPROJECT_TOKEN`, stop and run **setup-open-project**. Do not ask them to paste the token into chat.

## Tool order

1. `openproject.get_server_info` once per instance (API is always v3; product version selects routes).
2. `openproject.get_current_user` to confirm the token works.
3. `openproject.list_projects` when the project id is unknown.
4. `openproject.list_types` before `openproject.create_work_package` (`typeId` is numeric).
5. `openproject.get_time_entry_schema` before `openproject.create_time_entry` (`activityId` is instance-specific).
6. `openproject.list_project_versions` before filtering by sprint/version.

`projectId` may be omitted when `OPENPROJECT_PROJECT_ID_DEFAULT` is set. It accepts a numeric id or an identifier.

## Request rules

- `hours` is an ISO-8601 duration: `PT1H`, `PT30M`, `PT1H30M`.
- `spentOn` is `YYYY-MM-DD`.
- `filters` is a JSON **string** of OpenProject query filter objects, not a parsed array.
- `list_work_packages` `pageSize` max is 500.
- Status updates need `statusId`. Omit `lockVersion` only when the tool should read it first.
- HAL link hrefs are path-only (`/api/v3/projects/1`). The tools build those; do not send absolute URLs.

## Creating work

- Use type ids discovered for **this** instance.
- Match existing subject and description conventions.
- Prefer attaching new items under the correct parent when the instance uses hierarchy.
- After create, return the new work package id and a link shaped like `{BASE}/projects/{identifier}/work_packages/{id}` when the base URL is known.
