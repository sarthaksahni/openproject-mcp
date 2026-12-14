# Agent playbooks

Short instructions that teach an AI model **when** and **how** to use the OpenProject MCP tools. They are **not** required for the server to run and are **not** tied to a single vendor.

Use them with Claude, Gemini, Grok, ChatGPT, Cursor, or any other agent that accepts system/project instructions.

| Folder | Purpose |
|--------|---------|
| `openproject-discover/` | First-contact discovery of types, hierarchy, and conventions |
| `openproject/` | Everyday create / list / update / time-entry usage |

## How to use in any client

1. Open the relevant `SKILL.md`.
2. Paste the body into:
   - a system / custom instruction,
   - a project rule or AGENTS file, or
   - your client’s skill / prompt library mechanism.
3. Ensure the OpenProject MCP server is connected (see [docs/clients.md](../docs/clients.md)).

## Extending later

Add new folders here in later commits, for example:

- Sprint / version reporting
- Burndown or time-spent summaries
- Org-specific conventions (keep those private if they contain internal process)

Keep each playbook self-contained with YAML frontmatter `name` and `description` when your client supports that format.
