import { appendFileSync } from "node:fs";

import type { Severity } from "@birchseek/checks";

import { checkPost } from "./check.ts";
import { readPosts } from "./files.ts";
import { readInputs } from "./inputs.ts";
import { annotation, count, failure, plural, summary, total } from "./output.ts";

const ORDER: Severity[] = ["error", "warning", "notice"];

async function run(env: NodeJS.ProcessEnv) {
  const inputs = readInputs(env);
  const root = env.GITHUB_WORKSPACE ?? process.cwd();
  const posts = await readPosts(root, env, inputs);
  const results = posts.flatMap((post) => checkPost(post, root, inputs));
  const counts = count(results);

  for (const result of results) console.log(annotation(result));
  console.log(`Checked ${plural(posts.length, "post")}: ${total(counts)}.`);

  const { GITHUB_SERVER_URL: server, GITHUB_REPOSITORY: repository, GITHUB_SHA: sha } = env;
  const blob = server && repository && sha ? `${server}/${repository}/blob/${sha}` : null;
  if (env.GITHUB_STEP_SUMMARY) {
    appendFileSync(env.GITHUB_STEP_SUMMARY, summary(results, posts.length, blob));
  }
  if (env.GITHUB_OUTPUT) {
    appendFileSync(env.GITHUB_OUTPUT, ORDER.map((s) => `${s}s=${counts[s]}\n`).join(""));
  }
  const failing = inputs.failOn === "never" ? [] : ORDER.slice(0, ORDER.indexOf(inputs.failOn) + 1);
  if (failing.some((severity) => counts[severity] > 0)) process.exitCode = 1;
}

run(process.env).catch((error: Error) => {
  console.log(failure(error.message));
  process.exitCode = 1;
});
