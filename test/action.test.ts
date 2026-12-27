import assert from "node:assert/strict";
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import type { AddressInfo } from "node:net";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test, type TestContext } from "node:test";
import { fileURLToPath } from "node:url";

const entry = fileURLToPath(new URL("../dist/index.cjs", import.meta.url));
const action = readFileSync(new URL("../action.yml", import.meta.url), "utf8");
// The runner gives the default of each input that the workflow leaves out.
const defaults = Object.fromEntries(
  [...action.split("\noutputs:")[0]!.matchAll(/^  ([\w-]+):\n[\s\S]*?^    default: (.*)$/gm)].map((m) => [
    m[1]!,
    m[2] === '""' || m[2]!.startsWith("$") ? "" : m[2]!,
  ]),
);

const head = (title: string) =>
  `---\ntitle: ${title}\ndescription: Measure the room first. Then compare the depth, the height and the noise of the motor.\n---\n\n`;
const FILES = {
  "README.md": "# Read me\n\n### Deep\n",
  "blog/bad.md": `${head("Bad")}See [a](./gone.md), [b](./good.md) and [c](/about). ![d](./d.png) ![e](/e.png)\n\n### Deep | \\<b> @all\n\nIt grew 40% in 2025.\n`,
  "blog/good.md": `${head("Good")}Text.\n`,
  "blog/100%, a.mdx": `${head("Odd")}import A from "a";\n\n<img src={a} />\n`,
  "node_modules/x/post.md": `${head("X")}### Deep\n`,
};

async function run(t: TestContext, inputs: Record<string, string>, changed?: object[], status = 200) {
  const root = mkdtempSync(join(tmpdir(), "action-"));
  t.after(() => rmSync(root, { recursive: true }));
  for (const [path, text] of Object.entries(FILES)) {
    mkdirSync(dirname(join(root, path)), { recursive: true });
    writeFileSync(join(root, path), text);
  }
  symlinkSync("/etc/hosts", join(root, "blog/link.md"));
  const requests: string[] = [];
  const api = createServer((request, response) => {
    requests.push(`${request.url} ${request.headers.authorization}`);
    response.writeHead(status).end(JSON.stringify(changed));
  }).listen(0, "127.0.0.1");
  t.after(() => api.close());
  await new Promise((resolve) => api.once("listening", resolve));

  const file = (name: string, text = "") => (writeFileSync(join(root, name), text), join(root, name));
  const env = {
    PATH: process.env.PATH,
    GITHUB_WORKSPACE: root,
    GITHUB_REPOSITORY: "acme/site",
    GITHUB_SERVER_URL: "https://github.com",
    GITHUB_SHA: "abc",
    GITHUB_API_URL: `http://127.0.0.1:${(api.address() as AddressInfo).port}`,
    GITHUB_EVENT_PATH: file("event.json", JSON.stringify(changed ? { pull_request: { number: 7 } } : {})),
    GITHUB_STEP_SUMMARY: file("summary.txt"),
    GITHUB_OUTPUT: file("output.txt"),
    ...Object.fromEntries(
      Object.entries({ ...defaults, token: "secret", ...inputs }).map(([k, v]) => [`INPUT_${k.toUpperCase()}`, v]),
    ),
  };
  const { code, stdout } = await new Promise<{ code: number; stdout: string }>((resolve) => {
    execFile(process.execPath, [entry], { env, cwd: root }, (error, stdout, stderr) =>
      resolve({ code: error ? Number(error.code) : 0, stdout: stdout + stderr }),
    );
  });
  const read = (name: string) => readFileSync(join(root, name), "utf8");
  return { code, lines: stdout.trim().split("\n"), summary: read("summary.txt"), output: read("output.txt"), requests };
}

test("a pull request", async (t) => {
  const changed = [
    { filename: "blog/bad.md", status: "modified" },
    { filename: "blog/link.md", status: "added" },
    { filename: "blog/old.md", status: "removed" },
    { filename: "README.md", status: "modified" },
    { filename: "a.js", status: "added" },
  ];
  const { code, lines, summary, output, requests } = await run(t, {}, changed);
  assert.equal(code, 1);
  assert.deepEqual(requests, ["/repos/acme/site/pulls/7/files?per_page=100&page=1 Bearer secret"]);
  assert.deepEqual(lines, [
    '::error file=blog/bad.md,line=6,col=5,title=link-broken::The link to "./gone.md" goes to a page that does not exist.',
    '::error file=blog/bad.md,line=6,col=53,title=link-broken::The image "./d.png" does not exist.',
    '::warning file=blog/bad.md,line=8,col=1,title=heading-order::"Deep | <b> @all" is an h3 after an h1. Use an h2.',
    '::warning file=blog/bad.md,line=10,col=1,title=figure-source::No source link for "It grew 40%25 in 2025."',
    "Checked 1 post: 2 errors, 2 warnings, 0 notices.",
  ]);
  assert.equal(output, "errors=2\nwarnings=2\nnotices=0\n");
  assert.ok(summary.includes("| [8](https://github.com/acme/site/blob/abc/blog/bad.md?plain=1#L8) | warning |"));
  assert.ok(summary.includes('"Deep \\| &lt;b\\> &#64;all"'), summary);
});

test("all files", async (t) => {
  const { code, lines } = await run(t, { "fail-on": "never", rules: "link-broken: off\nheading-order: off\nfigure-source: off" });
  assert.equal(code, 0);
  assert.deepEqual(lines, [
    '::error file=blog/100%25%2C a.mdx,line=8,col=1,title=image-alt::The image "{...}" has no alt text.',
    "Checked 3 posts: 1 error, 0 warnings, 0 notices.",
  ]);
});

test("paths, exclude and severities", async (t) => {
  const { code, lines } = await run(t, { paths: "*.md\nblog/*.md", exclude: "blog/bad.md", "fail-on": "warning" });
  assert.equal(code, 1);
  assert.equal(lines.at(-1), "Checked 2 posts: 1 error, 1 warning, 0 notices.");
  assert.ok(lines.some((line) => line.includes("file=README.md,line=3")));
});

test("wrong inputs and answers say what to do", async (t) => {
  const last = async (...args: [Record<string, string>, object[]?, number?]) => {
    const { code, lines } = await run(t, ...args);
    assert.equal(code, 1);
    return lines.at(-1)!;
  };
  assert.match(await last({ rules: "nope: off" }), /^::error::"nope" is not a rule/);
  assert.match(await last({ rules: "h1-missing: high" }), /needs a severity/);
  assert.match(await last({ "fail-on": "always" }), /`fail-on` is "always"/);
  assert.match(await last({}, [], 403), /GitHub answered 403.*pull-requests: read/);
  assert.match(await last({}, [{ filename: "x.md", status: "added" }]), /actions\/checkout/);
});
