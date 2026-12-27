import { lstatSync, readFileSync } from "node:fs";
import { glob } from "node:fs/promises";
import { join, matchesGlob } from "node:path";

import type { Inputs } from "./inputs.ts";

export interface Post {
  path: string;
  source: string;
}

const EVERY_POST = ["**/*.md", "**/*.mdx"];
const FRONTMATTER = /^\uFEFF?(?:---|\+\+\+)[ \t]*\r?\n/;

/** Reads the posts to check. Without `paths`, a README and other files with no frontmatter are left out. */
export async function readPosts(root: string, env: NodeJS.ProcessEnv, inputs: Inputs): Promise<Post[]> {
  const wanted = inputs.paths.length > 0 ? inputs.paths : EVERY_POST;
  const matches = (path: string, globs: string[]) => globs.some((g) => matchesGlob(path, g));
  const changed = inputs.changedOnly ? await changedFiles(env, inputs.token) : null;
  const paths = changed?.filter((path) => matches(path, wanted)) ?? (await allFiles(root, wanted));
  return paths
    .filter((path) => /\.mdx?$/i.test(path) && !matches(path, inputs.exclude))
    .sort()
    .flatMap((path) => {
      const file = join(root, path);
      const stat = lstatSync(file, { throwIfNoEntry: false });
      if (!stat) {
        throw new Error(`${path} is not in the workspace. Run actions/checkout before this action.`);
      }
      // A link in a pull request could point to any file of the runner.
      if (!stat.isFile()) return [];
      const source = readFileSync(file, "utf8");
      return inputs.paths.length > 0 || FRONTMATTER.test(source) ? [{ path, source }] : [];
    });
}

async function allFiles(root: string, globs: string[]): Promise<string[]> {
  const found = new Set<string>();
  const exclude = (path: string) => /(?:^|[\\/])(?:node_modules|\.git)$/.test(path);
  for await (const path of glob(globs, { cwd: root, exclude })) found.add(path.replaceAll("\\", "/"));
  return [...found];
}

/** The files that a pull request adds or changes. `null` when the event has no pull request. */
async function changedFiles(env: NodeJS.ProcessEnv, token: string): Promise<string[] | null> {
  if (!env.GITHUB_EVENT_PATH) return null;
  const event = JSON.parse(readFileSync(env.GITHUB_EVENT_PATH, "utf8")) as {
    pull_request?: { number: number };
  };
  if (!event.pull_request) return null;
  const files: string[] = [];
  // GitHub lists 3,000 files at most.
  for (let page = 1; page <= 30; page++) {
    const url = `${env.GITHUB_API_URL}/repos/${env.GITHUB_REPOSITORY}/pulls/${event.pull_request.number}/files?per_page=100&page=${page}`;
    const response = await fetch(url, {
      headers: {
        accept: "application/vnd.github+json",
        ...(token && { authorization: `Bearer ${token}` }),
      },
    });
    if (!response.ok) {
      throw new Error(
        `GitHub answered ${response.status} to the list of changed files. The job needs the permission \`pull-requests: read\`.`,
      );
    }
    const batch = (await response.json()) as { filename: string; status: string }[];
    files.push(...batch.filter((f) => f.status !== "removed").map((f) => f.filename));
    if (batch.length < 100) break;
  }
  return files;
}
