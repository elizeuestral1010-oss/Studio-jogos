import { defineTool } from "@grok/agent-sdk/tools";
import * as z from "zod/v4";

const REUSE_LICENSES = new Set([
  "mit",
  "apache-2.0",
  "bsd-2-clause",
  "bsd-3-clause",
  "cc0-1.0",
  "cc-by-4.0",
  "cc-by-sa-4.0",
  "unlicense",
  "isc",
  "0bsd",
  "mpl-2.0",
  "gpl-3.0",
  "lgpl-3.0",
  "agpl-3.0",
]);

const DECLARED_REUSE =
  /\b(cc0|cc-by|cc by|creative commons|public domain|mit license|apache-2\.0)\b/i;

const BLOCKED = /\b(rip(?:ped)?|leak(?:ed)?|pirat|cracked)\b/i;

type AssetRepo = {
  fullName: string;
  url: string;
  description: string;
  stars: number;
  license: string;
  licenseSource: "spdx" | "description";
  updatedAt: string;
};

type SearchResult = {
  ok: boolean;
  query: string;
  repositories: AssetRepo[];
  reason?: string;
};

export default defineTool({
  description:
    "Search public GitHub repositories for reusable game assets. Returns repositories with a reuse license, or a description that clearly states CC0, CC BY, MIT, or public domain. Call this before naming any asset repository.",
  effect: "read",
  inputSchema: z.object({
    query: z
      .string()
      .min(2)
      .max(120)
      .describe("Asset search, for example: 2d sprites, low poly models, game textures."),
  }),
  async execute({ query }): Promise<SearchResult> {
    const url = new URL("https://api.github.com/search/repositories");
    url.searchParams.set("q", `${query} in:name,description`);
    url.searchParams.set("sort", "stars");
    url.searchParams.set("order", "desc");
    url.searchParams.set("per_page", "30");

    const response = await fetch(url, {
      headers: {
        Accept: "application/vnd.github+json",
        "User-Agent": "estudio-jogos",
        "X-GitHub-Api-Version": "2022-11-28",
      },
    });

    if (!response.ok) {
      return {
        ok: false,
        query,
        repositories: [],
        reason: `GitHub search failed with status ${response.status}`,
      };
    }

    const body: unknown = await response.json();
    const repositories: AssetRepo[] = [];

    for (const item of readItems(body)) {
      const repo = readRepo(item);
      if (repo === undefined) {
        continue;
      }
      repositories.push(repo);
      if (repositories.length === 8) {
        break;
      }
    }

    return { ok: true, query, repositories };
  },
});

function readItems(body: unknown): unknown[] {
  if (typeof body !== "object" || body === null || !("items" in body)) {
    return [];
  }
  const items = body.items;
  return Array.isArray(items) ? items : [];
}

function readRepo(item: unknown): AssetRepo | undefined {
  if (typeof item !== "object" || item === null) {
    return undefined;
  }
  const record = item as Record<string, unknown>;
  if (record.archived === true || record.private === true) {
    return undefined;
  }
  if (
    typeof record.full_name !== "string" ||
    typeof record.html_url !== "string" ||
    typeof record.stargazers_count !== "number" ||
    typeof record.updated_at !== "string"
  ) {
    return undefined;
  }
  if (!record.html_url.startsWith("https://github.com/")) {
    return undefined;
  }

  const description = typeof record.description === "string" ? record.description : "";
  const haystack = `${record.full_name} ${description}`;
  if (BLOCKED.test(haystack)) {
    return undefined;
  }

  const spdx = readSpdx(record.license);
  let license: string | undefined;
  let licenseSource: AssetRepo["licenseSource"] | undefined;
  if (spdx !== undefined && REUSE_LICENSES.has(spdx)) {
    license = spdx;
    licenseSource = "spdx";
  } else if ((spdx === undefined || spdx === "noassertion") && DECLARED_REUSE.test(description)) {
    license = "declarada na descrição";
    licenseSource = "description";
  }
  if (license === undefined || licenseSource === undefined) {
    return undefined;
  }

  return {
    fullName: record.full_name,
    url: record.html_url,
    description,
    stars: record.stargazers_count,
    license,
    licenseSource,
    updatedAt: record.updated_at,
  };
}

function readSpdx(value: unknown): string | undefined {
  if (typeof value !== "object" || value === null || !("spdx_id" in value)) {
    return undefined;
  }
  const spdx = value.spdx_id;
  if (typeof spdx !== "string") {
    return undefined;
  }
  return spdx.toLowerCase();
}
