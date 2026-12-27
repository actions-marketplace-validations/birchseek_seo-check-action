import type { Severity } from "@birchseek/checks";

import type { Result } from "./check.ts";

export type Counts = Record<Severity, number>;

export function count(results: Result[]): Counts {
  const counts: Counts = { error: 0, warning: 0, notice: 0 };
  for (const { finding } of results) counts[finding.severity]++;
  return counts;
}

export const plural = (n: number, word: string) => `${n} ${word}${n === 1 ? "" : "s"}`;

export function total(counts: Counts): string {
  return (Object.entries(counts) as [Severity, number][])
    .map(([severity, n]) => plural(n, severity))
    .join(", ");
}

const escapeData = (text: string) =>
  text.replace(/%/g, "%25").replace(/\r/g, "%0D").replace(/\n/g, "%0A");
const escapeProperty = (text: string) =>
  escapeData(text).replace(/:/g, "%3A").replace(/,/g, "%2C");

/** The command that makes GitHub show a finding on its line. */
export function annotation({ path, line, column, finding }: Result): string {
  const place = `file=${escapeProperty(path)},line=${line},col=${column}`;
  return `::${finding.severity} ${place},title=${finding.rule}::${escapeData(finding.message)}`;
}

export const failure = (message: string) => `::error::${escapeData(message)}`;

/** GitHub refuses a summary of more than 1 MB. */
const ROWS = 1000;

export function summary(results: Result[], checked: number, repository: string | null): string {
  const lines = ["## SEO check", ""];
  if (results.length === 0) {
    lines.push(checked === 0 ? "No posts to check." : `Checked ${plural(checked, "post")}. Nothing to fix.`);
    return `${lines.join("\n")}\n`;
  }
  lines.push(`Checked ${plural(checked, "post")}: ${total(count(results))}.`);
  let file = "";
  for (const { path, line, finding } of results.slice(0, ROWS)) {
    if (path !== file) {
      file = path;
      lines.push("", `### ${escapeMarkdown(path)}`, "", "| Line | | Finding |", "| ---: | --- | --- |");
    }
    const place = repository
      ? `[${line}](${repository}/${path.split("/").map(encodeURIComponent).join("/")}?plain=1#L${line})`
      : line;
    lines.push(`| ${place} | ${finding.severity} | ${escapeMarkdown(finding.message)} |`);
  }
  if (results.length > ROWS) lines.push("", `${results.length - ROWS} more are in the log.`);
  return `${lines.join("\n")}\n`;
}

/** The text of a post comes from anyone who can open a pull request. */
function escapeMarkdown(text: string): string {
  return text
    .replace(/\s+/g, " ")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/[\\`*_{}[\]()#!|~>]/g, "\\$&")
    .replace(/@/g, "&#64;")
    .replace(/:\/\//g, "&#58;//");
}
