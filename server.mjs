#!/usr/bin/env node
/**
 * OpenProject API v3 MCP server (stdio).
 *
 * Env (Cursor MCP env, process env, or gitignored .env in this folder):
 *   OPENPROJECT_BASE_URL            required  origin only, no trailing path
 *   OPENPROJECT_TOKEN               required  API token (HTTP Basic user "apikey")
 *   OPENPROJECT_PROJECT_ID_DEFAULT  optional  project id or identifier
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const here = dirname(fileURLToPath(import.meta.url));

function loadDotEnv(file) {
  let text;
  try {
    text = readFileSync(file, "utf8");
  } catch {
    return;
  }
  for (const line of text.split("\n")) {
    const trimmed = line.trim();
    if (!trimmed || trimmed.startsWith("#")) continue;
    const eq = trimmed.indexOf("=");
    if (eq <= 0) continue;
    const key = trimmed.slice(0, eq).trim();
    let value = trimmed.slice(eq + 1).trim();
    if (
      (value.startsWith('"') && value.endsWith('"')) ||
      (value.startsWith("'") && value.endsWith("'"))
    ) {
      value = value.slice(1, -1);
    }
    if (!process.env[key]?.trim()) process.env[key] = value;
  }
}

loadDotEnv(join(here, ".env"));

function requireEnv(name) {
  const value = process.env[name]?.trim();
  if (!value) {
    throw new Error(
      `Missing ${name}. Set it in your MCP client env (e.g. Cursor Settings → MCP → openproject) or in a local .env file.`,
    );
  }
  return value;
}

class HttpError extends Error {
  constructor(message, bodySnippet) {
    super(message);
    this.name = "HttpError";
    this.bodySnippet = bodySnippet;
  }
}

function joinUrl(base, path) {
  const root = base.replace(/\/+$/, "");
  const suffix = path.startsWith("/") ? path : `/${path}`;
  return `${root}${suffix}`;
}

function openProjectHeaders() {
  const token = requireEnv("OPENPROJECT_TOKEN");
  const basic = Buffer.from(`apikey:${token}`, "utf8").toString("base64");
  return {
    Authorization: `Basic ${basic}`,
    Accept: "application/hal+json",
  };
}

function apiBase() {
  return joinUrl(requireEnv("OPENPROJECT_BASE_URL"), "/api/v3");
}

/** HAL href values are path-only (e.g. `/api/v3/projects/1`). */
function apiHref(path) {
  const p = path.startsWith("/") ? path : `/${path}`;
  return p.startsWith("/api/v3") ? p : `/api/v3${p}`;
}

function defaultProjectId() {
  const value = process.env.OPENPROJECT_PROJECT_ID_DEFAULT?.trim();
  return value || undefined;
}

async function fetchJson(url, { method = "GET", headers = {}, body } = {}) {
  const response = await fetch(url, {
    method,
    headers: {
      ...headers,
      ...(body !== undefined ? { "Content-Type": "application/json" } : {}),
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await response.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  if (!response.ok) {
    const snippet = text.slice(0, 500);
    throw new HttpError(`HTTP ${response.status} ${response.statusText} for ${method} ${url}`, snippet);
  }
  return data;
}

function jsonOk(requestId, data) {
  return {
    content: [{ type: "text", text: JSON.stringify({ requestId, ok: true, data }, null, 2) }],
  };
}

function jsonErr(requestId, message) {
  return {
    isError: true,
    content: [{ type: "text", text: JSON.stringify({ requestId, ok: false, error: message }) }],
  };
}

function errorMessage(error) {
  if (error instanceof HttpError) {
    return error.bodySnippet ? `${error.message}: ${error.bodySnippet}` : error.message;
  }
  return String(error);
}

const server = new McpServer({ name: "openproject-mcp", version: "1.0.0" });

server.tool("openproject.get_current_user", "GET /api/v3/users/me", {}, async () => {
  const requestId = randomUUID();
  try {
    const data = await fetchJson(joinUrl(apiBase(), "/users/me"), { headers: openProjectHeaders() });
    return jsonOk(requestId, data);
  } catch (error) {
    return jsonErr(requestId, errorMessage(error));
  }
});

server.tool(
  "openproject.list_projects",
  "GET /api/v3/projects",
  {
    pageSize: z.number().int().min(1).max(100).optional(),
    offset: z.number().int().min(0).optional(),
  },
  async (args) => {
    const requestId = randomUUID();
    try {
      const q = new URLSearchParams();
      if (args.pageSize) q.set("pageSize", String(args.pageSize));
      if (args.offset !== undefined) q.set("offset", String(args.offset));
      const path = `/projects${q.toString() ? `?${q}` : ""}`;
      const data = await fetchJson(joinUrl(apiBase(), path), { headers: openProjectHeaders() });
      return jsonOk(requestId, data);
    } catch (error) {
      return jsonErr(requestId, errorMessage(error));
    }
  },
);

server.tool(
  "openproject.get_work_package",
  "GET /api/v3/work_packages/:id",
  { workPackageId: z.number().int().positive() },
  async (args) => {
    const requestId = randomUUID();
    try {
      const data = await fetchJson(joinUrl(apiBase(), `/work_packages/${args.workPackageId}`), {
        headers: openProjectHeaders(),
      });
      return jsonOk(requestId, data);
    } catch (error) {
      return jsonErr(requestId, errorMessage(error));
    }
  },
);

server.tool(
  "openproject.list_work_packages",
  "GET /api/v3/projects/:id/work_packages. filters is a JSON string of OpenProject query filter objects. pageSize up to 500.",
  {
    projectId: z.string().optional(),
    pageSize: z.number().int().min(1).max(500).optional(),
    offset: z.number().int().min(0).optional(),
    filters: z.string().optional(),
  },
  async (args) => {
    const requestId = randomUUID();
    const id = args.projectId ?? defaultProjectId();
    if (!id) return jsonErr(requestId, "projectId required (or set OPENPROJECT_PROJECT_ID_DEFAULT)");
    try {
      const q = new URLSearchParams();
      if (args.pageSize) q.set("pageSize", String(args.pageSize));
      if (args.offset !== undefined) q.set("offset", String(args.offset));
      if (args.filters) q.set("filters", args.filters);
      const path = `/projects/${encodeURIComponent(id)}/work_packages${q.toString() ? `?${q}` : ""}`;
      const data = await fetchJson(joinUrl(apiBase(), path), { headers: openProjectHeaders() });
      return jsonOk(requestId, data);
    } catch (error) {
      return jsonErr(requestId, errorMessage(error));
    }
  },
);

server.tool(
  "openproject.list_project_versions",
  "GET /api/v3/projects/:id/versions. projectId may be a numeric id or an identifier.",
  { projectId: z.string().optional() },
  async (args) => {
    const requestId = randomUUID();
    const id = args.projectId ?? defaultProjectId();
    if (!id) return jsonErr(requestId, "projectId required (or set OPENPROJECT_PROJECT_ID_DEFAULT)");
    try {
      const data = await fetchJson(joinUrl(apiBase(), `/projects/${encodeURIComponent(id)}/versions`), {
        headers: openProjectHeaders(),
      });
      return jsonOk(requestId, data);
    } catch (error) {
      return jsonErr(requestId, errorMessage(error));
    }
  },
);

server.tool(
  "openproject.list_types",
  "GET /api/v3/types — work package type ids for create_work_package",
  {
    pageSize: z.number().int().min(1).max(200).optional(),
    offset: z.number().int().min(0).optional(),
  },
  async (args) => {
    const requestId = randomUUID();
    try {
      const q = new URLSearchParams();
      if (args.pageSize) q.set("pageSize", String(args.pageSize));
      if (args.offset !== undefined) q.set("offset", String(args.offset));
      const path = `/types${q.toString() ? `?${q}` : ""}`;
      const data = await fetchJson(joinUrl(apiBase(), path), { headers: openProjectHeaders() });
      return jsonOk(requestId, data);
    } catch (error) {
      return jsonErr(requestId, errorMessage(error));
    }
  },
);

server.tool(
  "openproject.list_time_entries",
  "GET /api/v3/time_entries. filters is a JSON string of OpenProject query filter objects.",
  {
    pageSize: z.number().int().min(1).max(500).optional(),
    offset: z.number().int().min(1).optional(),
    sortBy: z.string().optional(),
    filters: z.string().optional(),
  },
  async (args) => {
    const requestId = randomUUID();
    try {
      const q = new URLSearchParams();
      if (args.pageSize) q.set("pageSize", String(args.pageSize));
      if (args.offset !== undefined) q.set("offset", String(args.offset));
      if (args.sortBy) q.set("sortBy", args.sortBy);
      if (args.filters) q.set("filters", args.filters);
      const path = `/time_entries${q.toString() ? `?${q}` : ""}`;
      const data = await fetchJson(joinUrl(apiBase(), path), { headers: openProjectHeaders() });
      return jsonOk(requestId, data);
    } catch (error) {
      return jsonErr(requestId, errorMessage(error));
    }
  },
);

server.tool(
  "openproject.get_time_entry_schema",
  "GET /api/v3/time_entries/schema — allowed activities and fields for logging time",
  {},
  async () => {
    const requestId = randomUUID();
    try {
      const data = await fetchJson(joinUrl(apiBase(), "/time_entries/schema"), {
        headers: openProjectHeaders(),
      });
      return jsonOk(requestId, data);
    } catch (error) {
      return jsonErr(requestId, errorMessage(error));
    }
  },
);

server.tool(
  "openproject.create_time_entry",
  "POST /api/v3/time_entries. hours is an ISO-8601 duration (PT1H, PT30M, PT1H30M). activityId comes from get_time_entry_schema.",
  {
    workPackageId: z.number().int().positive(),
    activityId: z.number().int().positive(),
    hours: z.string().min(1),
    spentOn: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/)
      .optional(),
    commentRaw: z.string().optional(),
  },
  async (args) => {
    const requestId = randomUUID();
    try {
      const body = {
        hours: args.hours,
        _links: {
          entity: { href: apiHref(`/work_packages/${args.workPackageId}`) },
          activity: { href: apiHref(`/time_entries/activities/${args.activityId}`) },
        },
      };
      if (args.spentOn !== undefined) body.spentOn = args.spentOn;
      if (args.commentRaw !== undefined) body.comment = { raw: args.commentRaw };
      const data = await fetchJson(joinUrl(apiBase(), "/time_entries"), {
        method: "POST",
        headers: openProjectHeaders(),
        body,
      });
      return jsonOk(requestId, data);
    } catch (error) {
      return jsonErr(requestId, errorMessage(error));
    }
  },
);

server.tool(
  "openproject.create_work_package",
  "POST /api/v3/work_packages. Requires a numeric typeId from list_types.",
  {
    projectId: z.string().optional(),
    typeId: z.number().int().positive(),
    subject: z.string().min(1),
    descriptionRaw: z.string().optional(),
  },
  async (args) => {
    const requestId = randomUUID();
    const projectId = args.projectId ?? defaultProjectId();
    if (!projectId) return jsonErr(requestId, "projectId required (or set OPENPROJECT_PROJECT_ID_DEFAULT)");
    try {
      const body = {
        subject: args.subject,
        _links: {
          project: { href: apiHref(`/projects/${encodeURIComponent(String(projectId))}`) },
          type: { href: apiHref(`/types/${args.typeId}`) },
        },
      };
      if (args.descriptionRaw !== undefined) {
        body.description = { format: "markdown", raw: args.descriptionRaw };
      }
      const data = await fetchJson(joinUrl(apiBase(), "/work_packages"), {
        method: "POST",
        headers: openProjectHeaders(),
        body,
      });
      return jsonOk(requestId, data);
    } catch (error) {
      return jsonErr(requestId, errorMessage(error));
    }
  },
);

server.tool(
  "openproject.comment_work_package",
  "POST /api/v3/work_packages/:id/activities",
  {
    workPackageId: z.number().int().positive(),
    commentRaw: z.string().min(1),
  },
  async (args) => {
    const requestId = randomUUID();
    try {
      const data = await fetchJson(joinUrl(apiBase(), `/work_packages/${args.workPackageId}/activities`), {
        method: "POST",
        headers: openProjectHeaders(),
        body: { comment: { raw: args.commentRaw } },
      });
      return jsonOk(requestId, data);
    } catch (error) {
      return jsonErr(requestId, errorMessage(error));
    }
  },
);

server.tool(
  "openproject.update_work_package_status",
  "PATCH /api/v3/work_packages/:id. Sets status by statusId. Reads lockVersion first when omitted.",
  {
    workPackageId: z.number().int().positive(),
    statusId: z.number().int().positive(),
    lockVersion: z.number().int().min(0).optional(),
  },
  async (args) => {
    const requestId = randomUUID();
    try {
      let lockVersion = args.lockVersion;
      if (lockVersion === undefined) {
        const workPackage = await fetchJson(joinUrl(apiBase(), `/work_packages/${args.workPackageId}`), {
          headers: openProjectHeaders(),
        });
        if (workPackage?.lockVersion === undefined) {
          return jsonErr(requestId, "Could not read lockVersion from work package; pass lockVersion explicitly");
        }
        lockVersion = workPackage.lockVersion;
      }
      const data = await fetchJson(joinUrl(apiBase(), `/work_packages/${args.workPackageId}`), {
        method: "PATCH",
        headers: openProjectHeaders(),
        body: {
          lockVersion,
          _links: { status: { href: apiHref(`/statuses/${args.statusId}`) } },
        },
      });
      return jsonOk(requestId, data);
    } catch (error) {
      return jsonErr(requestId, errorMessage(error));
    }
  },
);

const transport = new StdioServerTransport();
await server.connect(transport);
