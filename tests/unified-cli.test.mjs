import test from "node:test";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { mkdtemp, rm } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

test("统一入口只切换本插件命令的展示，独立帮助和参数仍可直接使用", async (t) => {
  const home = await mkdtemp(path.join(tmpdir(), "diagram-cli-"));
  t.after(() => rm(home, { recursive: true, force: true }));
  const prefix = "dashbear plugin diagram";
  const run = (value, ...args) => JSON.parse(execFileSync(
    process.execPath, ["dist/cli/main.js", ...args, "--json"],
    {
      encoding: "utf8", windowsHide: true,
      env: {
        ...process.env, DASHBEAR_HOME: home, DASHBEAR_CLI_PREFIX: value,
        DASHBEAR_DIAGRAM_GUIDANCE_OVERRIDES_PATH: path.join(home, "overrides.json"),
      },
    },
  ));
  const hosted = run(prefix, "--help").catalog.commands;
  const original = run(undefined, "--help").catalog.commands;
  const forged = run(prefix + " && extra", "--help").catalog.commands;
  assert.deepEqual(forged, original);
  assert.deepEqual(hosted, original.map((row) => ({
    ...row, examples: row.examples.map((s) => s.replace(/^dashbear-diagram /, prefix + " ")),
  })));
  const guide = run(prefix, "guide");
  assert.equal(guide.cli.help, prefix + " --help --json");
  assert.deepEqual(guide.cli.commands, hosted.map((row) => row.command));
  assert.doesNotMatch(JSON.stringify(guide), /dashbear-diagram\s|DASHBEAR_EXPERT_CLI/);
  const topic = run(prefix, "guide", "entry", "general-review-workflow");
  assert.ok(topic.entry.content.includes(prefix + " "));
  assert.doesNotMatch(topic.entry.content, /dashbear-diagram\s/);
  const schema = run(prefix, "schema", "variant", "add");
  assert.deepEqual(schema, run(undefined, "schema", "variant", "add"));
});
