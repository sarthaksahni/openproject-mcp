# Connect OpenProject MCP to your AI client

This server speaks **MCP over stdio**. Any client that can launch a local process (`node …/server.mjs`) with environment variables can use it. Cloud clients that only accept a public HTTPS MCP URL need a tunnel or a remote host first.

**Shared env (all clients):**

| Variable | Required | Notes |
|----------|----------|--------|
| `OPENPROJECT_BASE_URL` | yes | Origin only, e.g. `https://openproject.example.com` |
| `OPENPROJECT_TOKEN` | yes | Create at `{BASE}/my/access_tokens` — see [setup.md](setup.md) |
| `OPENPROJECT_PROJECT_ID_DEFAULT` | no | Numeric id or project identifier |
| `OPENPROJECT_CORE_VERSION` | no | Optional product version override (e.g. `18.0.2`) |

Auth to OpenProject is HTTP Basic: username `apikey` (literal, not your login), password = API token. Never commit tokens.

**Token URL:** `https://YOUR-HOST/my/access_tokens` · Docs: [Access tokens](https://www.openproject.org/docs/user-guide/account-settings/access-tokens/) · Full checklist: [setup.md](setup.md)

**Shared launch command:**

```bash
node /absolute/path/to/openproject-mcp/server.mjs
```

Replace the path with your clone. Run `npm install` in the repo first.

After connecting, smoke-test with the tool `openproject.get_current_user`.

---

## Client quick links

| Client | Best fit for this repo | Official docs |
|--------|------------------------|---------------|
| [Claude Desktop](#claude-desktop) | Local stdio | [Connect to local MCP servers](https://modelcontextprotocol.io/docs/develop/connect-local-servers) · [Claude Desktop](https://claude.ai/download) |
| [Claude (web connectors)](#claude-web--custom-connectors) | Remote / tunneled HTTP MCP | [Custom connectors](https://support.anthropic.com/en/articles/11175166-getting-started-with-custom-connectors-using-remote-mcp) |
| [Gemini CLI](#gemini-cli) | Local stdio | [MCP servers with Gemini CLI](https://geminicli.com/docs/tools/mcp-server/) · [Gemini CLI](https://geminicli.com/) |
| [Grok (Build / Terminal)](#grok-build--terminal) | Local stdio | [MCP servers (Grok)](https://docs.grok.com/build/features/mcp-servers) · [Grok](https://grok.com/) |
| [Grok (web connectors)](#grok-web-connectors) | Remote / tunneled HTTP MCP | [Connectors](https://docs.grok.com/grok/connectors) · [grok.com/connectors](https://grok.com/connectors) |
| [Cursor](#cursor) | Local stdio | [Cursor MCP](https://docs.cursor.com/context/model-context-protocol) · [Cursor](https://cursor.com/) |
| [ChatGPT](#chatgpt) | Remote / tunneled HTTP MCP (Business / Enterprise) | [Custom MCP in ChatGPT](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt) · [Secure MCP Tunnel](https://developers.openai.com/api/docs/guides/secure-mcp-tunnels) |

> **Note:** This package ships **stdio only**. Claude Desktop, Gemini CLI, Grok Build, and Cursor can run it locally. ChatGPT and Grok/Claude *web* connectors expect a reachable HTTPS MCP endpoint — see [Remote / tunnel](#remote--tunnel-for-cloud-clients).

---

## Claude Desktop

1. Install [Claude Desktop](https://claude.ai/download).
2. Open **Settings → Developer → Edit Config** (opens `claude_desktop_config.json`).
3. Merge:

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

Config paths:

- macOS: `~/Library/Application Support/Claude/claude_desktop_config.json`
- Windows: `%APPDATA%\Claude\claude_desktop_config.json`
- Linux: `~/.config/Claude/claude_desktop_config.json`

4. Fully quit and restart Claude Desktop.
5. Confirm tools under connectors / developer tools, then call `openproject.get_current_user`.

Official walkthrough: [Connect to local MCP servers](https://modelcontextprotocol.io/docs/develop/connect-local-servers).

### Claude web / custom connectors

Claude on the web uses **remote** MCP connectors (HTTPS), not local stdio. Host or tunnel this server first ([Remote / tunnel](#remote--tunnel-for-cloud-clients)), then add the URL under Claude **Settings → Connectors**.

---

## Gemini CLI

1. Install [Gemini CLI](https://geminicli.com/).
2. Edit user config `~/.gemini/settings.json` (or project `.gemini/settings.json`).
3. Add:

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

4. Restart Gemini CLI and verify the server is connected (see Gemini’s `/mcp` or docs).
5. Ask Gemini to call `openproject.get_current_user`.

Docs: [MCP servers with Gemini CLI](https://geminicli.com/docs/tools/mcp-server/).

---

## Grok Build / Terminal

Grok’s coding client can spawn local stdio MCP servers.

**CLI:**

```bash
grok mcp add openproject \
  -e OPENPROJECT_BASE_URL=https://openproject.example.com \
  -e OPENPROJECT_TOKEN=your-api-token \
  -e OPENPROJECT_PROJECT_ID_DEFAULT= \
  -- node /absolute/path/to/openproject-mcp/server.mjs
```

**Or** in `~/.grok/config.toml`:

```toml
[mcp_servers.openproject]
command = "node"
args = ["/absolute/path/to/openproject-mcp/server.mjs"]
env = { OPENPROJECT_BASE_URL = "https://openproject.example.com", OPENPROJECT_TOKEN = "your-api-token", OPENPROJECT_PROJECT_ID_DEFAULT = "" }
```

Then:

```bash
grok mcp list
grok mcp doctor openproject
```

Docs: [MCP servers (Grok)](https://docs.grok.com/build/features/mcp-servers).

### Grok web connectors

On [grok.com/connectors](https://grok.com/connectors) → **New Connector → Custom**, paste a **public HTTPS** MCP URL. Localhost is rejected; use a tunnel ([below](#remote--tunnel-for-cloud-clients)). Overview: [Grok connectors](https://docs.grok.com/grok/connectors).

---

## Cursor

1. Open **Cursor Settings → MCP**.
2. Add a server, or merge [`mcp.json.example`](../mcp.json.example) into `~/.cursor/mcp.json` / project `.cursor/mcp.json`:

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

3. Reload MCP servers and run `openproject.get_current_user`.

Docs: [Cursor — Model Context Protocol](https://docs.cursor.com/context/model-context-protocol).

Optional agent playbooks live under [`skills/`](../skills/) (usable as Agent Skills or as plain prompts in any client).

---

## ChatGPT

ChatGPT connects to **custom MCP servers over HTTPS** (or OpenAI’s Secure MCP Tunnel), not raw local stdio. Availability and permissions depend on **Business / Enterprise** workspace settings.

1. Expose this server via a [Secure MCP Tunnel](https://developers.openai.com/api/docs/guides/secure-mcp-tunnels) or another HTTPS MCP front-end that wraps stdio.
2. In ChatGPT: **Plugins → + → Add custom MCP server**.
3. Enter the public MCP URL (or tunnel id), configure auth, accept the risk prompt, create the plugin.
4. Install the plugin and `@`-mention it; smoke-test with `openproject.get_current_user`.

Docs:

- [Connecting custom MCP servers in ChatGPT](https://help.openai.com/en/articles/12584461-connecting-custom-mcp-servers-in-chatgpt)
- [Connect and test your plugin](https://developers.openai.com/plugins/deploy/connect-chatgpt)

---

## Remote / tunnel for cloud clients

This repo is a **stdio** process. Cloud UIs (ChatGPT, Grok.com connectors, Claude.com custom connectors) need an HTTPS MCP endpoint.

Options:

1. **OpenAI Secure MCP Tunnel** — for ChatGPT; see [Secure MCP Tunnel](https://developers.openai.com/api/docs/guides/secure-mcp-tunnels).
2. **Generic tunnel + MCP HTTP bridge** — run a streamable-HTTP / SSE wrapper in front of `server.mjs`, then expose it with ngrok (or similar). Prefer bridges that speak current MCP HTTP transports; SSE-only tunnels can break some clients.
3. **Self-host** — deploy a small HTTP MCP gateway on a VPS that spawns or proxies to this server, with secrets in the host environment.

Until a bridge is running, use a **local** client: Claude Desktop, Gemini CLI, Grok Build, or Cursor.

---

## Agent playbooks (`skills/`)

The [`skills/`](../skills/) folders are short instructions for any agent (Claude, Gemini, Grok, Cursor, ChatGPT, etc.):

| Playbook | Use when |
|----------|----------|
| [`openproject-discover`](../skills/openproject-discover/SKILL.md) | First contact with an instance — learn types, statuses, hierarchy |
| [`openproject`](../skills/openproject/SKILL.md) | Day-to-day list / create / update / time entry |

Paste the `SKILL.md` body into the system prompt, project instructions, or the client’s skill/rules mechanism. They are **not** required for the MCP server to run.

---

## Generic MCP client checklist

1. `git clone` + `npm install`
2. Absolute path to `server.mjs`
3. Pass the three `OPENPROJECT_*` env vars
4. Restart / reload the client
5. Call `openproject.get_current_user`

If your client isn’t listed, use its docs for “add local MCP server” / “stdio MCP” and the same command + env block above. Protocol overview: [modelcontextprotocol.io](https://modelcontextprotocol.io/).
