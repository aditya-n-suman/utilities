// Release helper for everything under extensions/. Used by the extension workflows; see extensions/RELEASING.md.
//   node .github/scripts/extensions.mjs changed <base-sha|"">   names of extensions changed since base, as JSON
//   node .github/scripts/extensions.mjs plan <name|tag>         validates a release and prints key=value outputs
//   node .github/scripts/extensions.mjs notes <name>            release notes in Markdown
//   node .github/scripts/extensions.mjs pending                 releases due from commit messages, as JSON
//   node .github/scripts/extensions.mjs summary                 the same, explained in Markdown
import { execFileSync } from "node:child_process";
import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

export const ROOT = fileURLToPath(new URL("../..", import.meta.url));
const REPO = process.env.GITHUB_REPOSITORY ?? "aditya-n-suman/utilities";
const json = (...path) => JSON.parse(readFileSync(join(ROOT, ...path), "utf8"));
const git = (...args) => execFileSync("git", args, { cwd: ROOT, encoding: "utf8" }).trim();

/** Every folder in extensions/ that has a release.json. */
export function listExtensions() {
  return readdirSync(join(ROOT, "extensions")).filter((name) => existsSync(join(ROOT, "extensions", name, "release.json")));
}

/** Extensions affected by these changed files. A pipeline change affects all of them. */
export function affected(files, names) {
  if (files.some((f) => /^\.github\/(workflows\/extension|scripts\/)/.test(f))) return names;
  return names.filter((name) => files.some((f) => f.startsWith(`extensions/${name}/`)));
}

/** Accepts "name" or "name-v1.2.3". */
export function parseTarget(target, names) {
  const [, name, tagged] = /^(.+?)(?:-v(\d+\.\d+\.\d+))?$/.exec(target) ?? [];
  if (!names.includes(name)) throw new Error(`"${target}" doesn't name an extension. Known: ${names.join(", ")}`);
  return { name, tagged };
}

export function checkVersion(name, version, tagged) {
  if (!/^\d+\.\d+\.\d+$/.test(version)) throw new Error(`${name}: version "${version}" must be plain x.y.z`);
  if (tagged && tagged !== version) throw new Error(`Tag says ${tagged} but ${name}/package.json says ${version}`);
}

export function plan(target) {
  const { name, tagged } = parseTarget(target, listExtensions());
  const { version, name: packageName } = json("extensions", name, "package.json");
  checkVersion(name, version, tagged);
  const { title, stores } = json("extensions", name, "release.json");
  if (![null, "listed", "unlisted"].includes(stores.firefoxChannel)) {
    throw new Error(`${name}/release.json: firefoxChannel must be "listed", "unlisted" or null`);
  }
  return {
    name,
    version,
    title,
    tag: `${name}-v${version}`,
    files: `${packageName}-${version}`,
    chrome_id: stores.chromeExtensionId ?? "",
    edge_id: stores.edgeProductId ?? "",
    firefox_channel: stores.firefoxChannel ?? "",
    stores: JSON.stringify(
      [stores.chromeExtensionId && "chrome", stores.edgeProductId && "edge", stores.firefoxChannel && "firefox"].filter(Boolean),
    ),
  };
}

const LEVELS = ["patch", "minor", "major"];
const TYPES = { feat: "minor", fix: "patch", perf: "patch", revert: "patch" };

/** Reads a Conventional Commits message. `level` is null when it shouldn't cause a release. */
export function parseCommit(message) {
  const [subject, ...body] = message.trim().split("\n");
  const [, type, scope, bang, text] = /^([a-z]+)(?:\(([^)]+)\))?(!)?: +(.+)$/i.exec(subject) ?? [];
  if (!type) return { subject, text: subject, level: null };
  const breaking = !!bang || body.some((line) => /^BREAKING[ -]CHANGE: /.test(line));
  return { subject, type: type.toLowerCase(), scope, text, level: breaking ? "major" : (TYPES[type.toLowerCase()] ?? null) };
}

export function bump(version, level) {
  const [major, minor, patch] = version.split(".").map(Number);
  if (level === "major") return `${major + 1}.0.0`;
  return level === "minor" ? `${major}.${minor + 1}.0` : `${major}.${minor}.${patch + 1}`;
}

const compare = (a, b) => a.split(".").reduce((d, n, i) => d || n - b.split(".")[i], 0);

/**
 * The version to release, or null. `released` is the last released version (null if none) and `current` the one in
 * package.json. A higher version already in package.json wins: it was bumped by hand, or by a run that failed later.
 */
export function nextVersion(released, current, levels) {
  const level = LEVELS.findLast((l) => levels.includes(l));
  if (!level) return null;
  if (!released) return current;
  const next = bump(released, level);
  return compare(current, next) >= 0 ? current : next;
}

/** Markdown list of changes: features and fixes if the commits say which is which, otherwise every subject. */
export function changeList(commits) {
  const group = (title, list) => (list.length ? [`### ${title}`, ...list.map((c) => `- ${c.text}`), ""] : []);
  const releasing = commits.filter((c) => c.level);
  if (!releasing.length) return commits.filter((c) => c.type !== "chore").map((c) => `- ${c.subject}`);
  return [
    ...group("Breaking changes", releasing.filter((c) => c.level === "major")),
    ...group("New", releasing.filter((c) => c.level === "minor")),
    ...group("Fixed and improved", releasing.filter((c) => c.level === "patch")),
  ].slice(0, -1);
}

export function notes({ name, version, tag, files }, installDoc, commits) {
  const changes = changeList(commits);
  return [
    `**Install or update:** follow [${installDoc}](https://github.com/${REPO}/blob/${tag}/extensions/${name}/${installDoc}).`,
    "",
    `- **Chrome, Edge, Brave:** download \`${files}-chrome.zip\`. Already installed? Replace the files in the extension's folder with the new ones, then click ↻ on the extensions page.`,
    "- **Firefox:** use the signed `.xpi` if one is attached. The Firefox zip is the unsigned build.",
    "",
    `## Changes in ${version}`,
    ...(changes.length ? changes : ["- No changes to this extension's files."]),
    "",
    "SHA-256 checksums are in `SHA256SUMS.txt`.",
    "",
  ].join("\n");
}

/** Files in an extension's folder that don't end up in what users install. */
const NOT_SHIPPED = /^(tests|design|scripts)\/|\.md$|^(release\.json|instruction\.sh|\.gitignore)$/;

/** Extensions for which these files include something users install. */
export function shippedIn(files, names) {
  return names.filter((name) => {
    const prefix = `extensions/${name}/`;
    return files.some((f) => f.startsWith(prefix) && !NOT_SHIPPED.test(f.slice(prefix.length)));
  });
}

/**
 * How a commit counts for one extension: the commit, or null if it's none of its business. Only extensions the commit
 * names are released. A commit that names none may release the one extension it changes, but never several.
 */
export function commitFor(name, commit, files, names) {
  const changed = shippedIn(files, names);
  if (!changed.includes(name)) return null;
  const scopes = (commit.scope ?? "").split(",").map((s) => s.trim()).filter((s) => names.includes(s));
  if (scopes.length) return scopes.includes(name) ? commit : null;
  return commit.level && changed.length > 1 ? { ...commit, level: null, unclear: true } : commit;
}

/** Commits since this extension's last release that count for it, newest first. */
function commitsSincePrevious(name, tag) {
  const previous = git("tag", "--list", `${name}-v*`, "--sort=-v:refname", "--merged", "HEAD").split("\n").find((t) => t && t !== tag);
  const names = listExtensions();
  const log = git("log", "--format=%x1e%B%x1f", "--name-only", "--no-merges", previous ? `${previous}..HEAD` : "HEAD", "--", "extensions");
  const commits = log.split("\x1e").filter((entry) => entry.trim()).flatMap((entry) => {
    const [message, files] = entry.split("\x1f");
    return commitFor(name, parseCommit(message), files.trim().split("\n"), names) ?? [];
  });
  return { released: previous ? previous.slice(`${name}-v`.length) : null, commits };
}

function pending() {
  return listExtensions().map((name) => {
    const { version: current } = json("extensions", name, "package.json");
    const { released, commits } = commitsSincePrevious(name);
    return { name, released, commits, version: nextVersion(released, current, commits.map((c) => c.level)) };
  });
}

export function summary(items) {
  return items.flatMap(({ name, released, commits, version }) => [
    `### ${name}: ${version ? `releases ${version} when on master` : "no release"}`,
    `Last release: ${released ?? "none"}`,
    ...commits.map((c) => `- ${c.level ? `**${c.level}**` : c.unclear ? "⚠️ no release, name the extensions to release as in fix(a,b)" : "no release"}: ${c.subject}`),
    "",
  ]).join("\n");
}

function main([command, argument]) {
  if (command === "changed") {
    const names = listExtensions();
    let files = null;
    try {
      if (argument && !/^0+$/.test(argument)) files = git("diff", "--name-only", `${argument}...HEAD`).split("\n");
    } catch {
      // The base commit is gone (force push): check everything.
    }
    console.log(JSON.stringify(files ? affected(files, names) : names));
  } else if (command === "plan" && argument) {
    for (const [key, value] of Object.entries(plan(argument))) console.log(`${key}=${value}`);
  } else if (command === "notes" && argument) {
    const p = plan(argument);
    console.log(notes(p, json("extensions", p.name, "release.json").installDoc, commitsSincePrevious(p.name, p.tag).commits));
  } else if (command === "pending") {
    console.log(JSON.stringify(pending().filter((p) => p.version).map(({ name, version }) => ({ name, version }))));
  } else if (command === "summary") {
    console.log(summary(pending()));
  } else {
    throw new Error("Usage: extensions.mjs changed <base> | plan <name|tag> | notes <name> | pending | summary");
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? "").href) {
  try {
    main(process.argv.slice(2));
  } catch (error) {
    console.error(`::error::${error.message}`);
    process.exit(1);
  }
}
