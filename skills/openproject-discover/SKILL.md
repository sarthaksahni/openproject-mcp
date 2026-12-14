---
name: openproject-discover
description: >-
  Discover how an OpenProject instance organizes work before creating or
  restructuring packages. Use when onboarding to a new OpenProject project,
  when hierarchy/types/statuses are unknown, or before bulk planning.
---

# Discover OpenProject structure

Do **not** assume Epic → Story → Task or any fixed type ids. Every OpenProject instance configures types, statuses, and parent/child conventions differently. Learn from the live API first; only then create or reorganize work.

## When to run

- First session against a project (or after `OPENPROJECT_*` env changes)
- User asks how work is organized, what types exist, or how to add items
- Before creating a tree of work packages or changing status at scale

## Procedure

0. **Setup** — If env/auth is missing or unknown, run **setup-open-project** first (`{BASE}/my/access_tokens` for the API token).

1. **Version** — `openproject.get_server_info`. Note `coreVersion` / capabilities (workspaces vs projects, time-entry link mode). API protocol is always v3.

2. **Auth** — `openproject.get_current_user`. If env is missing, stop and run **setup-open-project** (see `docs/setup.md`). Never ask them to paste the token into chat.

3. **Project** — If `projectId` is unknown, `openproject.list_projects`. Prefer the user’s named project or `OPENPROJECT_PROJECT_ID_DEFAULT`. On OpenProject 17+ the list may include portfolios/programs.

4. **Types** — `openproject.list_types`. Record id → name for every type. Note which types appear as parents vs leaves in practice (do not invent a hierarchy from names alone).

5. **Sample work packages** — `openproject.list_work_packages` with a modest `pageSize` (e.g. 50–100). For several packages that look like roots and children, `openproject.get_work_package` and inspect:
   - `_links.type`, `_links.status`, `_links.parent`, `_links.children`
   - `subject` patterns (prefixes, naming)
   - `description` conventions (acceptance sections, estimates)
   - `estimatedTime` / derived fields if present

6. **Versions / sprints** — `openproject.list_project_versions` when the user mentions sprints, versions, or roadmaps.

7. **Time logging (optional)** — `openproject.get_time_entry_schema` only if the user will log time; cache activity ids for later.

## Summarize for the user

Produce a short **instance map** (chat only unless they ask to save a file):

- Project id / identifier
- Types in use (id + name) and observed parent→child patterns
- Common statuses seen
- Subject / description conventions
- Whether estimates live on leaves only
- Gaps: what you still need them to confirm

Ask before creating packages if the hierarchy is ambiguous.

## Hard rules

- Never hardcode type or status ids from another org’s docs.
- Prefer parent/child links over inventing “relations as structure.”
- Re-fetch a work package before status updates when `lockVersion` might be stale (the status tool can do this if lockVersion is omitted).
- Live API data wins over any cached notes from earlier chats.
