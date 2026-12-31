// node --test .github/scripts/extensions.test.mjs
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join } from "node:path";
import { test } from "node:test";
import { affected, checkVersion, listExtensions, nextVersion, notes, parseCommit, parseTarget, plan, ROOT } from "./extensions.mjs";

const names = ["playlist-bridge", "ultrawide-fullscreen"];

test("only changed extensions are built, unless the pipeline changed", () => {
  assert.deepEqual(affected(["extensions/playlist-bridge/a.ts", "apps/x/y.ts"], names), ["playlist-bridge"]);
  assert.deepEqual(affected(["extensions/RELEASING.md"], names), []);
  assert.deepEqual(affected([".github/workflows/extension-build.yml"], names), names);
});

test("targets can be a name or a tag", () => {
  assert.deepEqual(parseTarget("playlist-bridge", names), { name: "playlist-bridge", tagged: undefined });
  assert.deepEqual(parseTarget("playlist-bridge-v1.2.0", names), { name: "playlist-bridge", tagged: "1.2.0" });
  assert.throws(() => parseTarget("other-v1.0.0", names), /doesn't name an extension/);
});

test("version must be x.y.z and match the tag", () => {
  checkVersion("a", "1.2.3", "1.2.3");
  assert.throws(() => checkVersion("a", "1.2.3", "1.2.4"), /Tag says 1.2.4/);
  assert.throws(() => checkVersion("a", "1.2.3-beta"), /plain x.y.z/);
});

test("notes list the changes and link the install guide at the tag", () => {
  const text = notes({ name: "a", version: "1.0.0", tag: "a-v1.0.0", files: "a-extension-1.0.0" }, "README.md", [parseCommit("a: first")]);
  assert.match(text, /blob\/a-v1\.0\.0\/extensions\/a\/README\.md/);
  assert.match(text, /- a: first/);
  const grouped = notes({ name: "a", version: "1.1.0", tag: "a-v1.1.0", files: "a" }, "README.md", ["feat(a): zoom", "fix: crash", "docs: x"].map(parseCommit));
  assert.match(grouped, /### New\n- zoom\n\n### Fixed and improved\n- crash/);
  assert.doesNotMatch(grouped, /docs/);
});

test("the commit type sets the release level", () => {
  const level = (m) => parseCommit(m).level;
  assert.equal(level("fix(a): x"), "patch");
  assert.equal(level("perf: x"), "patch");
  assert.equal(level("feat(a): x"), "minor");
  assert.equal(level("feat(a)!: x"), "major");
  assert.equal(level("refactor: x\n\nBREAKING CHANGE: y"), "major");
  for (const m of ["docs: x", "chore(deps): x", "test: x", "ultrawide-fullscreen: x", "Merge branch x", "fix x", "feature: x"]) assert.equal(level(m), null, m);
});

test("next version", () => {
  assert.equal(nextVersion("1.2.3", "1.2.3", ["patch", null]), "1.2.4");
  assert.equal(nextVersion("1.2.3", "1.2.3", ["patch", "minor"]), "1.3.0");
  assert.equal(nextVersion("1.2.3", "1.2.3", ["major", "patch"]), "2.0.0");
  assert.equal(nextVersion("1.9.0", "1.9.0", ["minor"]), "1.10.0");
  assert.equal(nextVersion("1.2.3", "1.2.3", [null]), null);
  assert.equal(nextVersion(null, "1.0.0", ["minor"]), "1.0.0", "a first release uses package.json as it is");
  assert.equal(nextVersion("1.2.3", "1.2.4", ["patch"]), "1.2.4", "already bumped by a run that failed later");
  assert.equal(nextVersion("1.2.3", "2.0.0", ["patch"]), "2.0.0", "bumped by hand");
});

test("pending releases in a real repository", () => {
  const dir = mkdtempSync(join(tmpdir(), "ext-release-"));
  const git = (...args) => execFileSync("git", ["-c", "user.name=t", "-c", "user.email=t@example.com", ...args], { cwd: dir, encoding: "utf8" });
  const commit = (message, file) => {
    mkdirSync(dirname(join(dir, file)), { recursive: true });
    writeFileSync(join(dir, file), message);
    git("add", "-A");
    git("commit", "-qm", message);
  };
  const pending = () => JSON.parse(execFileSync("node", [join(dir, ".github/scripts/extensions.mjs"), "pending"], { encoding: "utf8" }));
  try {
    git("init", "-q");
    cpSync(join(ROOT, ".github/scripts/extensions.mjs"), join(dir, ".github/scripts/extensions.mjs"));
    for (const name of ["a", "b"]) {
      mkdirSync(join(dir, "extensions", name), { recursive: true });
      writeFileSync(join(dir, "extensions", name, "package.json"), JSON.stringify({ name, version: "1.0.0" }));
      writeFileSync(join(dir, "extensions", name, "release.json"), "{}");
    }
    commit("a, b: first", "extensions/a/src/x.ts");
    assert.deepEqual(pending(), [], "old-style messages release nothing");
    git("tag", "a-v1.0.0");
    git("tag", "b-v1.0.0");
    commit("fix(a): only a test", "extensions/a/tests/x.test.ts");
    commit("feat(a): only docs", "extensions/a/README.md");
    commit("chore(a): tidy", "extensions/a/src/y.ts");
    commit("feat: another app", "apps/x/y.ts");
    commit("feat(a): touches b too", "extensions/b/src/x.ts");
    assert.deepEqual(pending(), []);
    commit("fix(a): real", "extensions/a/src/x.ts");
    assert.deepEqual(pending(), [{ name: "a", version: "1.0.1" }]);
    git("tag", "a-v1.0.1");

    // One commit that changes both extensions.
    const both = (message) => {
      writeFileSync(join(dir, "extensions/a/src/x.ts"), message);
      commit(message, "extensions/b/src/x.ts");
    };
    both("fix(a): changes b as well");
    assert.deepEqual(pending(), [{ name: "a", version: "1.0.2" }], "only the named extension");
    git("tag", "a-v1.0.2");
    both("fix: names neither");
    assert.deepEqual(pending(), [], "never everything at once by accident");
    both("fix(a,b): names both");
    assert.deepEqual(pending(), [{ name: "a", version: "1.0.3" }, { name: "b", version: "1.0.1" }]);
    git("tag", "a-v1.0.3");
    git("tag", "b-v1.0.1");
    commit("feat: names none, changes one", "extensions/b/src/z.ts");
    assert.deepEqual(pending(), [{ name: "b", version: "1.1.0" }]);
  } finally {
    rmSync(dir, { recursive: true, force: true, maxRetries: 5 });
  }
});

test("every extension has what the pipeline needs", () => {
  const workflow = readFileSync(join(ROOT, ".github/workflows/extension-release.yml"), "utf8");
  const options = /options:\n((?: +- .+\r?\n)+)/.exec(workflow)[1].match(/[\w-]+$/gm);
  assert.deepEqual(options, listExtensions(), "the release workflow's dropdown must list every extension");
  for (const name of listExtensions()) {
    const p = plan(name);
    assert.equal(p.tag, `${name}-v${p.version}`);
    const dir = join(ROOT, "extensions", name);
    const { scripts } = JSON.parse(readFileSync(join(dir, "package.json"), "utf8"));
    for (const script of ["test", "typecheck", "zip", "zip:firefox", "lint:firefox"]) assert.ok(scripts[script], `${name}: npm script "${script}"`);
    const { installDoc } = JSON.parse(readFileSync(join(dir, "release.json"), "utf8"));
    assert.ok(existsSync(join(dir, installDoc)), `${name}: ${installDoc}`);
  }
});
