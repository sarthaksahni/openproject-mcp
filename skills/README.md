# Skills

Agent Skills for Cursor (and compatible clients). They teach the model **when** and **how** to use the MCP tools — they are not required for the server to run.

| Folder | Purpose |
|--------|---------|
| `openproject-discover/` | First-contact discovery of types, hierarchy, and conventions |
| `openproject/` | Everyday create / list / update / time-entry usage |

## Install into Cursor

```bash
cp -R openproject-discover openproject ~/.cursor/skills/
```

Or copy into a project’s `.cursor/skills/` if you want skills only for that repo.

## Extending later

Add new skill folders here in later commits, for example:

- Sprint / version reporting
- Burndown or time-spent summaries
- Org-specific conventions (keep those private if they contain internal process)

Keep each skill self-contained with a `SKILL.md` frontmatter `name` and `description`.
