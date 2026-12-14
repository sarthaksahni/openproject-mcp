#!/usr/bin/env node
/**
 * OpenProject API v3 MCP server (stdio).
 *
 * Product versions (OpenProject 10–18+) all speak the same API protocol path `/api/v3`.
 * This server detects the instance core version (or probes capabilities) and routes
 * endpoints/fields that changed across releases (e.g. workspaces in 17+, time-entry
 * `entity` vs deprecated `workPackage`).
 *
 * Env (MCP client env, process env, or gitignored .env in this folder):
 *   OPENPROJECT_BASE_URL            required  origin only, no trailing path
 *   OPENPROJECT_TOKEN               required  API token (HTTP Basic user "apikey")
 *   OPENPROJECT_PROJECT_ID_DEFAULT  optional  project/workspace id or identifier
 *   OPENPROJECT_CORE_VERSION        optional  e.g. 18.0.2 — skips/overrides root detection
 *   OPENPROJECT_API_PATH            optional  default /api/v3
 */
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { randomUUID } from "node:crypto";
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { z } from "zod";

const here = dirname(fileURLToPath(import.meta.url));

/** OpenProject 17+ prefers /workspaces/:id/... (projects routes still work but are deprecated). */
const WORKSPACES_MAJOR = 17;
/** Prefer time-entry `_links.entity` when schema/version indicates it (workPackage is deprecated). */
const TIME_ENTRY_ENTITY_MAJOR = 14;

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
      `Missing ${name}. Set it in your MCP client env (see docs/clients.md) or in a local .env file.`,
    );
  }
  return value;
}

class HttpError extends Error {
  constructor(message, { status, bodySnippet } = {}) {
    super(message);
    this.name = "HttpError";
    this.status = status;
    this.bodySnippet = bodySnippet;
  }
}

function joinUrl(base, path) {
  const root = base.replace(/\/+$/, "");
  const suffix = path.startsWith("/") ? path : `/${path}`;
  return `${root}${suffix}`;
}

function apiPathPrefix() {
  const raw = process.env.OPENPROJECT_API_PATH?.trim() || "/api/v3";
  return raw.startsWith("/") ? raw.replace(/\/+$/, "") || "/api/v3" : `/${raw.replace(/\/+$/, "")}`;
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
  return joinUrl(requireEnv("OPENPROJECT_BASE_URL"), apiPathPrefix());
}

/** HAL href values are path-only (e.g. `/api/v3/projects/1`). */
function apiHref(path) {
  const prefix = apiPathPrefix();
  const p = path.startsWith("/") ? path : `/${path}`;
  return p.startsWith(prefix) ? p : `${prefix}${p}`;
}

function defaultProjectId() {
  const value = process.env.OPENPROJECT_PROJECT_ID_DEFAULT?.trim();
  return value || undefined;
}

function parseMajor(version) {
  if (!version || typeof version !== "string") return null;
  const match = version.trim().match(/^(\d+)/);
  return match ? Number(match[1]) : null;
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
    throw new HttpError(`HTTP ${response.status} ${response.statusText} for ${method} ${url}`, {
      status: response.status,
      bodySnippet: text.slice(0, 500),
    });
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

/** @type {null | Promise<object> | object} */
let capabilityState = null;

async function probeWorkspacesAvailable() {
  try {
    await fetchJson(joinUrl(apiBase(), "/workspaces?pageSize=1"), { headers: openProjectHeaders() });
    return true;
  } catch (error) {
    if (error instanceof HttpError && (error.status === 404 || error.status === 405)) return false;
    // 401/403 mean the route likely exists but is denied — treat as available.
    if (error instanceof HttpError && (error.status === 401 || error.status === 403)) return true;
    return false;
  }
}

async function probeTimeEntryLinkMode() {
  try {
    const schema = await fetchJson(joinUrl(apiBase(), "/time_entries/schema"), {
      headers: openProjectHeaders(),
    });
    if (schema?.entity) return "entity";
    if (schema?.workPackage) return "workPackage";
  } catch {
    // fall through
  }
  return "workPackage";
}

/**
 * Detect OpenProject core version and API capabilities.
 * API protocol stays `/api/v3`; product major (10…18+) selects path/field variants.
 */
async function detectCapabilities({ force = false } = {}) {
  if (!force && capabilityState && typeof capabilityState.then !== "function") {
    return capabilityState;
  }
  if (!force && capabilityState && typeof capabilityState.then === "function") {
    return capabilityState;
  }

  capabilityState = (async () => {
    const envVersion = process.env.OPENPROJECT_CORE_VERSION?.trim() || null;
    let root = null;
    let instanceName = null;
    let coreVersion = envVersion;
    let detection = envVersion ? "env" : "unknown";

    try {
      root = await fetchJson(apiBase(), { headers: openProjectHeaders() });
      instanceName = root?.instanceName ?? null;
      if (!coreVersion && root?.coreVersion) {
        coreVersion = root.coreVersion;
        detection = "root";
      } else if (envVersion && root?.coreVersion && envVersion !== root.coreVersion) {
        detection = "env_override";
      } else if (envVersion) {
        detection = "env";
      }
    } catch (error) {
      if (!envVersion) {
        throw new Error(`Failed to read API root for version detection: ${errorMessage(error)}`);
      }
    }

    const coreMajor = parseMajor(coreVersion);
    let useWorkspaces;
    let workspaceDetection;

    if (coreMajor != null) {
      useWorkspaces = coreMajor >= WORKSPACES_MAJOR;
      workspaceDetection = "version";
    } else {
      useWorkspaces = await probeWorkspacesAvailable();
      workspaceDetection = "probe";
      detection = detection === "unknown" ? "probe" : detection;
    }

    let timeEntryLink;
    let timeEntryDetection;
    if (coreMajor != null && coreMajor < TIME_ENTRY_ENTITY_MAJOR) {
      timeEntryLink = "workPackage";
      timeEntryDetection = "version";
    } else if (coreMajor != null && coreMajor >= TIME_ENTRY_ENTITY_MAJOR) {
      // Prefer schema probe when possible; entity is the modern field.
      timeEntryLink = await probeTimeEntryLinkMode();
      timeEntryDetection = timeEntryLink === "entity" ? "schema" : "schema_fallback";
      if (timeEntryLink === "workPackage" && coreMajor >= TIME_ENTRY_ENTITY_MAJOR) {
        timeEntryLink = "entity";
        timeEntryDetection = "version";
      }
    } else {
      timeEntryLink = await probeTimeEntryLinkMode();
      timeEntryDetection = "schema";
    }

    const caps = {
      apiProtocol: "v3",
      apiBasePath: apiPathPrefix(),
      instanceName,
      coreVersion,
      coreMajor,
      detection,
      minSupportedMajor: 10,
      capabilities: {
        workspaceScopedPaths: useWorkspaces,
        workspaceDetection,
        timeEntryLink,
        timeEntryDetection,
        // Project list may include portfolios/programs on 17+.
        multiWorkspaceTypes: useWorkspaces || (coreMajor != null && coreMajor >= WORKSPACES_MAJOR),
      },
      notes: [
        "OpenProject product versions 10–18+ use API protocol path /api/v3 (not /api/v10 or /api/v18).",
        useWorkspaces
          ? `Using /workspaces/:id/... routes (OpenProject ${WORKSPACES_MAJOR}+); /projects/:id/... kept as fallback.`
          : "Using /projects/:id/... routes (pre-workspaces / OpenProject < 17).",
        timeEntryLink === "entity"
          ? "Creating time entries with _links.entity (preferred on modern OpenProject)."
          : "Creating time entries with _links.workPackage (compatible with older OpenProject).",
      ],
    };

    capabilityState = caps;
    return caps;
  })();

  return capabilityState;
}

async function getCapabilities() {
  return detectCapabilities();
}

/**
 * GET a scoped collection under workspaces or projects, with cross-version fallback.
 */
async function fetchScopedCollection(id, resource, queryString = "") {
  const caps = await getCapabilities();
  const primary = caps.capabilities.workspaceScopedPaths ? "workspaces" : "projects";
  const secondary = primary === "workspaces" ? "projects" : "workspaces";
  const qs = queryString ? (queryString.startsWith("?") ? queryString : `?${queryString}`) : "";

  const tryPath = async (scope) => {
    const path = `/${scope}/${encodeURIComponent(id)}/${resource}${qs}`;
    return fetchJson(joinUrl(apiBase(), path), { headers: openProjectHeaders() });
  };

  try {
    return { data: await tryPath(primary), scopeUsed: primary };
  } catch (error) {
    if (error instanceof HttpError && (error.status === 404 || error.status === 405)) {
      try {
        return { data: await tryPath(secondary), scopeUsed: secondary };
      } catch (fallbackError) {
        throw fallbackError;
      }
    }
    throw error;
  }
}

function timeEntryLinks(workPackageId, activityId, mode) {
  const links = {
    activity: { href: apiHref(`/time_entries/activities/${activityId}`) },
  };
  const wpHref = { href: apiHref(`/work_packages/${workPackageId}`) };
  if (mode === "entity") links.entity = wpHref;
  else links.workPackage = wpHref;
  return links;
}

const server = new McpServer({ name: "openproject-mcp", version: "1.1.0" });

server.tool(
  "openproject.get_server_info",
  "Detect OpenProject core version and API capabilities. API protocol is always v3; product version (10–18+) selects compatible routes/fields. Call this first on a new instance.",
  { refresh: z.boolean().optional() },
  async (args) => {
    const requestId = randomUUID();
    try {
      if (args.refresh) capabilityState = null;
      const data = await detectCapabilities({ force: Boolean(args.refresh) });
      return jsonOk(requestId, data);
    } catch (error) {
      return jsonErr(requestId, errorMessage(error));
    }
  },
);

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
  "GET /api/v3/projects. On OpenProject 17+ this may also include portfolios/programs (workspace types).",
  {
    pageSize: z.number().int().min(1).max(100).optional(),
    offset: z.number().int().min(0).optional(),
  },
  async (args) => {
    const requestId = randomUUID();
    try {
      await getCapabilities();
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
  "List work packages for a project/workspace. Uses /workspaces/:id/work_packages on OpenProject 17+ (falls back to /projects/:id/work_packages). filters is a JSON string of OpenProject query filter objects. pageSize up to 500.",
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
      const { data, scopeUsed } = await fetchScopedCollection(id, "work_packages", q.toString());
      return jsonOk(requestId, { ...data, _mcp: { scopeUsed } });
    } catch (error) {
      return jsonErr(requestId, errorMessage(error));
    }
  },
);

server.tool(
  "openproject.list_project_versions",
  "List versions for a project/workspace. Uses /workspaces/:id/versions on OpenProject 17+ (falls back to /projects/:id/versions). projectId may be a numeric id or an identifier.",
  { projectId: z.string().optional() },
  async (args) => {
    const requestId = randomUUID();
    const id = args.projectId ?? defaultProjectId();
    if (!id) return jsonErr(requestId, "projectId required (or set OPENPROJECT_PROJECT_ID_DEFAULT)");
    try {
      const { data, scopeUsed } = await fetchScopedCollection(id, "versions");
      return jsonOk(requestId, { ...data, _mcp: { scopeUsed } });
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
  "GET /api/v3/time_entries. filters is a JSON string of OpenProject query filter objects. Prefer entity_type/entity_id filters on modern OpenProject; older instances used work_package.",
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
  "POST /api/v3/time_entries. hours is an ISO-8601 duration (PT1H, PT30M, PT1H30M). activityId comes from get_time_entry_schema. Uses _links.entity or _links.workPackage based on detected OpenProject version.",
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
      const caps = await getCapabilities();
      const mode = caps.capabilities.timeEntryLink;
      const body = {
        hours: args.hours,
        _links: timeEntryLinks(args.workPackageId, args.activityId, mode),
      };
      if (args.spentOn !== undefined) body.spentOn = args.spentOn;
      if (args.commentRaw !== undefined) body.comment = { raw: args.commentRaw };

      try {
        const data = await fetchJson(joinUrl(apiBase(), "/time_entries"), {
          method: "POST",
          headers: openProjectHeaders(),
          body,
        });
        return jsonOk(requestId, { ...data, _mcp: { timeEntryLink: mode } });
      } catch (error) {
        // Retry once with the alternate link shape if the server rejects the chosen field.
        if (error instanceof HttpError && (error.status === 422 || error.status === 400)) {
          const alt = mode === "entity" ? "workPackage" : "entity";
          const retryBody = {
            ...body,
            _links: timeEntryLinks(args.workPackageId, args.activityId, alt),
          };
          const data = await fetchJson(joinUrl(apiBase(), "/time_entries"), {
            method: "POST",
            headers: openProjectHeaders(),
            body: retryBody,
          });
          capabilityState = {
            ...caps,
            capabilities: { ...caps.capabilities, timeEntryLink: alt, timeEntryDetection: "retry" },
          };
          return jsonOk(requestId, { ...data, _mcp: { timeEntryLink: alt, retried: true } });
        }
        throw error;
      }
    } catch (error) {
      return jsonErr(requestId, errorMessage(error));
    }
  },
);

server.tool(
  "openproject.create_work_package",
  "POST /api/v3/work_packages. Requires a numeric typeId from list_types. _links.project accepts project/workspace ids across versions.",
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
      await getCapabilities();
      const body = {
        subject: args.subject,
        _links: {
          // Link name stays "project" even when the href is a portfolio/program/workspace (OP 17+).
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
