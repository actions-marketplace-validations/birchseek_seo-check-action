import { existsSync } from "node:fs";
import { dirname, join } from "node:path";

import { check, position, type Finding } from "@birchseek/checks";
import { parseMarkdown } from "@birchseek/checks/markdown";

import type { Post } from "./files.ts";
import type { Inputs } from "./inputs.ts";

export interface Result {
  path: string;
  line: number;
  column: number;
  finding: Finding;
}

export function checkPost({ path, source }: Post, root: string, inputs: Inputs): Result[] {
  const document = parseMarkdown(source, {
    mdx: /\.mdx$/i.test(path),
    titleFields: inputs.titleFields,
    descriptionFields: inputs.descriptionFields,
    titleIsHeading: inputs.titleIsHeading,
  });
  const findings = check(document, {
    rules: inputs.rules,
    titleSuffix: inputs.titleSuffix,
    site: inputs.site,
    exists: (href) => existsInRepository(href, join(root, dirname(path))),
  });
  return findings
    .map((finding) => ({ path, finding, ...position(source, finding.at?.start ?? 0) }))
    .sort((a, b) => a.line - b.line || a.column - b.column);
}

/** Only a relative address of a file can be checked here. The site decides about all other addresses. */
function existsInRepository(href: string, folder: string): boolean | undefined {
  if (/^(?:\/|[a-z][a-z\d+.-]*:)/i.test(href) || !/\.(?:mdx?|png|jpe?g|webp|avif|gif|svg|pdf)$/i.test(href)) {
    return undefined;
  }
  try {
    return existsSync(join(folder, decodeURIComponent(href)));
  } catch {
    return false;
  }
}
