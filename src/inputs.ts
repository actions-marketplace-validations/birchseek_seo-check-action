import { RULES, type RuleId, type Severity } from "@birchseek/checks";

export interface Inputs {
  paths: string[];
  exclude: string[];
  changedOnly: boolean;
  failOn: Severity | "never";
  rules: Partial<Record<RuleId, Severity | "off">>;
  titleSuffix: string;
  titleIsHeading: boolean | undefined;
  titleFields: string[] | undefined;
  descriptionFields: string[] | undefined;
  site: string | undefined;
  token: string;
}

const SEVERITIES = ["error", "warning", "notice"] as const;

export function readInputs(env: NodeJS.ProcessEnv): Inputs {
  // The runner does not trim an input, and a suffix can start with a space.
  const raw = (name: string) => env[`INPUT_${name.toUpperCase()}`] ?? "";
  const lines = (name: string) =>
    raw(name)
      .split("\n")
      .map((line) => line.trim())
      .filter(Boolean);
  const choice = <T extends string>(name: string, allowed: readonly T[]): T => {
    const value = raw(name).trim();
    if (!allowed.includes(value as T)) {
      throw new Error(`\`${name}\` is "${value}". Use one of: ${allowed.join(", ")}.`);
    }
    return value as T;
  };
  const heading = raw("title-is-h1").trim() && choice("title-is-h1", ["true", "false"]);
  const list = (name: string) => (lines(name).length > 0 ? lines(name) : undefined);
  return {
    paths: lines("paths"),
    exclude: lines("exclude"),
    changedOnly: choice("files", ["changed", "all"]) === "changed",
    failOn: choice("fail-on", [...SEVERITIES, "never"]),
    rules: Object.fromEntries(lines("rules").map(readRule)),
    titleSuffix: raw("title-suffix").trimEnd(),
    titleIsHeading: heading === "" ? undefined : heading === "true",
    titleFields: list("title-fields"),
    descriptionFields: list("description-fields"),
    site: raw("site").trim() || undefined,
    token: raw("token").trim(),
  };
}

function readRule(line: string): [RuleId, Severity | "off"] {
  const [rule = "", severity = ""] = line.split(":").map((part) => part.trim());
  if (!Object.hasOwn(RULES, rule)) {
    throw new Error(`"${rule}" is not a rule. Use one of: ${Object.keys(RULES).join(", ")}.`);
  }
  if (![...SEVERITIES, "off"].includes(severity)) {
    throw new Error(`"${line}" needs a severity: error, warning, notice or off.`);
  }
  return [rule as RuleId, severity as Severity | "off"];
}
