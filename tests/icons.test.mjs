// The icon helper alone, then Herdr's Spaces mod (0.1.18, tests/fixtures) as install.py
// rebuilds it, loaded under Node with the stand-ins in stubs/.

import { registerHooks } from "node:module";
import { execFileSync } from "node:child_process";
import { cpSync, mkdtempSync, mkdirSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import test from "node:test";
import assert from "node:assert/strict";

const here = new URL(".", import.meta.url);
const ROOT = fileURLToPath(new URL("..", here));
const STUBS = {
  "gpui-kit": new URL("stubs/gpui.mjs", here).href,
  "gpui-base": new URL("stubs/gpui.mjs", here).href,
  herdr: new URL("stubs/herdr.mjs", here).href,
};
registerHooks({
  resolve(specifier, context, nextResolve) {
    return STUBS[specifier] ? { url: STUBS[specifier], shortCircuit: true } : nextResolve(specifier, context);
  },
});

// The mod the installer builds, from an app home whose mods/spaces is the fixture.
function built() {
  const app = mkdtempSync(join(tmpdir(), "space-icons-"));
  mkdirSync(join(app, "mods"));
  cpSync(join(ROOT, "tests/fixtures/spaces-0.1.18"), join(app, "mods/spaces"), { recursive: true });
  const script = "import importlib.util, json, sys, pathlib\n"
    + "spec = importlib.util.spec_from_file_location('install', sys.argv[1] + '/install.py')\n"
    + "m = importlib.util.module_from_spec(spec); spec.loader.exec_module(m)\n"
    + "out = pathlib.Path(sys.argv[2]) / 'built'; out.mkdir()\n"
    + "for name, data in m.build(pathlib.Path(sys.argv[2])).items(): (out / name).write_bytes(data)\n";
  execFileSync("python3", ["-c", script, ROOT, app]);
  return join(app, "built");
}
const MOD = built();
const { SpaceIcons, iconFiles, pick } = await import(pathToFileURL(join(MOD, "space-icons.js")).href);
const { default: Spaces } = await import(pathToFileURL(join(MOD, "main.js")).href);

/** A folder watch the test settles by hand. */
function watches() {
  const all = [];
  const make = (path) => {
    let settle;
    const p = new Promise((resolve) => { settle = resolve; });
    p.path = path;
    p.cancelled = false;
    p.fire = (paths) => settle(paths);
    p.cancel = () => { p.cancelled = true; settle([]); };
    all.push(p);
    return p;
  };
  return { all, make };
}

function herdr({ listing = null, checking = false, spaces = [], appHome = "/home/me/.config/herdr-app/", settings = {} } = {}) {
  const w = watches();
  const calls = [];
  const stub = {
    appHome,
    settings,
    checking,
    listing,
    spaces,
    shared: {},
    ran: [],
    calls,
    watches: w.all,
    watchFolder: w.make,
    exec: async (command, args, options) => {
      calls.push([command, ...args]);
      if (command === "wslpath") {
        const [, drive, rest] = /^([A-Z]):(.*)$/.exec(args[1]);
        return { code: 0, stdout: `/mnt/${drive.toLowerCase()}${rest.replaceAll("\\", "/")}\n`, stderr: "" };
      }
      // Windows has no ls, and only Windows (without WSL) is asked for its PowerShell.
      const windows = /^[A-Z]:/.test(stub.appHome) && !stub.settings.wsl;
      if (command !== (windows ? "powershell" : "ls")) throw new Error(`cannot run ${command}: program not found`);
      if (stub.listing === null) return { code: windows ? 1 : 2, stdout: "", stderr: "no such folder" };
      return { code: 0, stdout: windows ? stub.listing.replaceAll("\n", "\r\n") : stub.listing, stderr: "" };
    },
  };
  globalThis.herdrStub = stub;
  const kept = new Map();
  globalThis.localStorage = { getItem: (k) => kept.get(k) ?? null, setItem: (k, v) => kept.set(k, String(v)) };
  return stub;
}

function context() {
  const cx = {
    notified: 0,
    timers: [],
    notify() { cx.notified += 1; },
    spawn(task) { task(cx); },
    timer: { every(ms, tick) { cx.timers.push({ ms, tick }); } },
  };
  return cx;
}

const settle = async () => { for (let i = 0; i < 20; i += 1) await new Promise((r) => setImmediate(r)); };

function walk(node, visit) {
  if (node == null || typeof node !== "object") return;
  visit(node);
  for (const kid of node.kids ?? []) walk(kid, visit);
}

function byId(tree, wanted) {
  let match = null;
  walk(tree, (n) => { if (n.props?.id === wanted) match = n; });
  return match;
}

/** What a space's row starts with: its icon's file, or the letter Herdr draws. */
function markOf(tree, id) {
  const row = byId(tree, `space-${id}`);
  assert.ok(row, `no row for space ${id}`);
  const line = row.kids.find((k) => k.kind === "h_flex");
  const mark = line.kids[0];
  if (mark.kind === "image") return mark.source;
  return mark.kids.find((k) => typeof k === "string");
}

test("files: images only, hidden ones left out, longest name first, then name order ignoring case", () => {
  const names = (listing) => iconFiles(listing).map((f) => f.file);
  assert.deepEqual(names("b.svg\nREADME.md\n.hidden.png\nA.PNG\na.jpg\nc.jpeg\nd.webp\ne.gif\nf.ico\n-.png\n__.svg\n\n"),
    ["a.jpg", "A.PNG", "b.svg", "c.jpeg", "d.webp", "e.gif"]);
  assert.deepEqual(names("acme.png\non-call.png\nacme-corp.png\nzz.png\n"),
    ["acme-corp.png", "on-call.png", "acme.png", "zz.png"]);
  assert.deepEqual(iconFiles("On  Call.PNG\n")[0], { file: "On  Call.PNG", key: "on-call" });
});

test("files: a listing with Windows line endings", () => {
  assert.deepEqual(iconFiles("acme.png\r\nnotes.txt\r\nOn Call.svg\r\n").map((f) => f.file), ["On Call.svg", "acme.png"]);
});

test("pick: a file fits when the space's name contains its name; space, - and _ are one separator", () => {
  const icons = iconFiles("acme.png\non-call.png\nGlobex-Labs.png\nc++.svg\nsvg.png\na.b.png\n");
  assert.equal(pick(icons, "Acme Corp | On-call"), "on-call.png"); // longer than acme
  assert.equal(pick(icons, "Acme Corp"), "acme.png");
  assert.equal(pick(icons, "acme corp  -  on_call"), "on-call.png");
  assert.equal(pick(icons, "Globex Labs"), "Globex-Labs.png");
  assert.equal(pick(icons, "globex_labs"), "Globex-Labs.png");
  assert.equal(pick(icons, "Labs"), null); // the file's name is longer
  assert.equal(pick(icons, "C++ tools"), "c++.svg");
  assert.equal(pick(icons, "a.b test"), "a.b.png");
  assert.equal(pick(icons, "axb"), null); // "." is not a wildcard
  assert.equal(pick(icons, "svg"), "svg.png"); // the extension doesn't count
  assert.equal(pick(icons, "png"), null);
  assert.equal(pick(icons, ""), null);
  assert.equal(pick(icons, " - "), null);
  // The longest name that fits wins.
  assert.equal(pick(iconFiles("acme.png\non-call.png\nacme-corp.png\n"), "Acme Corp | On-call"), "acme-corp.png");
});

test("the rebuilt Spaces list shows icons where a file matches and letters elsewhere", async () => {
  const stub = herdr({
    listing: "initech.png\nherdr.svg\nnotes.txt\nacme.svg\non-call.png\n",
    spaces: [
      { id: "1", name: "initech", active: true, tabs: [], folder: "/w/initech", status: "idle" },
      { id: "2", name: "Herdr", active: false, tabs: [], folder: "/w/herdr", status: "idle" },
      { id: "3", name: "other", active: false, tabs: [], folder: "/w/other", status: "idle" },
      { id: "4", name: "🚀 herdr", active: false, tabs: [], folder: "/w/rocket", status: "idle" },
      { id: "5", name: "Acme Corp | On-call", active: false, tabs: [], folder: "/w/oncall", status: "idle" },
      { id: "6", name: "Acme Corp", active: false, tabs: [], folder: "/w/acme", status: "idle" },
    ],
  });
  const cx = context();
  const view = new Spaces();
  view.init(null, cx);
  await settle();
  assert.deepEqual(stub.calls, [["ls", "-1A", "--", "/home/me/.config/herdr-app/space-icons"]]);
  assert.equal(stub.watches.length, 1);
  assert.equal(stub.watches[0].path, "/home/me/.config/herdr-app/space-icons");
  const tree = view.render(cx);
  assert.equal(markOf(tree, "1"), "space-icons/initech.png");
  assert.equal(markOf(tree, "2"), "space-icons/herdr.svg");
  assert.equal(markOf(tree, "3"), "O");
  assert.equal(markOf(tree, "4"), "space-icons/herdr.svg"); // an icon wins over a leading emoji too
  assert.equal(markOf(tree, "5"), "space-icons/on-call.png");
  assert.equal(markOf(tree, "6"), "space-icons/acme.svg");
  // Same size and corners as the letter mark.
  const icon = byId(tree, "space-1").kids[0].kids[0];
  assert.deepEqual([icon.args.size, icon.args.rounded], [[18], [5]]);
});

const LIST = "[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false); "
  + "& { param($p) Get-ChildItem -LiteralPath $p -File -Name -ErrorAction Stop } ";

test("on Windows the folder is listed with PowerShell, its path quoted", async () => {
  const one = [{ id: "1", name: "Acme", active: true, tabs: [], folder: "C:\\w", status: "idle" }];
  const stub = herdr({ listing: "acme.png\nnotes.txt\n", spaces: one, appHome: "C:\\Users\\O'Brien\\.config\\herdr-app" });
  const cx = context();
  const view = new Spaces();
  view.init(null, cx);
  await settle();
  assert.deepEqual(stub.calls,
    [["powershell", "-NoProfile", "-Command", LIST + "'C:\\Users\\O''Brien\\.config\\herdr-app\\space-icons'"]]);
  assert.equal(stub.watches[0].path, "C:\\Users\\O'Brien\\.config\\herdr-app\\space-icons");
  assert.equal(markOf(view.render(cx), "1"), "space-icons/acme.png");

  // No folder yet: letters, and no watch left behind.
  const none = herdr({ spaces: one, appHome: "C:\\Users\\me\\.config\\herdr-app\\" });
  const other = new Spaces();
  other.init(null, cx);
  await settle();
  assert.equal(none.calls.length, 1);
  assert.equal(none.watches[0].path, "C:\\Users\\me\\.config\\herdr-app\\space-icons");
  assert.equal(none.watches[0].cancelled, true);
  assert.equal(markOf(other.render(cx), "1"), "A");
});

test("on Windows with WSL the folder is listed inside the distribution", async () => {
  const stub = herdr({
    listing: "acme.png\n", appHome: "C:\\Users\\me\\.config\\herdr-app", settings: { wsl: "Ubuntu" },
    spaces: [{ id: "1", name: "Acme", active: true, tabs: [], folder: "/w", status: "idle" }],
  });
  const cx = context();
  const view = new Spaces();
  view.init(null, cx);
  await settle();
  assert.deepEqual(stub.calls, [
    ["wslpath", "-u", "C:\\Users\\me\\.config\\herdr-app\\space-icons"],
    ["ls", "-1A", "--", "/mnt/c/Users/me/.config/herdr-app/space-icons"],
  ]);
  assert.equal(markOf(view.render(cx), "1"), "space-icons/acme.png");
});

test("a change in the folder is listed again and redrawn", async () => {
  const stub = herdr({ listing: "", spaces: [{ id: "1", name: "acme", active: true, tabs: [], folder: "/w" }] });
  const cx = context();
  const view = new Spaces();
  view.init(null, cx);
  await settle();
  assert.equal(markOf(view.render(cx), "1"), "A");
  const before = cx.notified;
  stub.listing = "acme.png\n";
  stub.watches[0].fire(["/home/me/.config/herdr-app/space-icons/acme.png"]);
  await settle();
  assert.ok(cx.notified > before);
  assert.equal(stub.watches.length, 2); // watching again
  assert.equal(markOf(view.render(cx), "1"), "space-icons/acme.png");
  // Removed again: back to the letter.
  stub.listing = "";
  stub.watches[1].fire(["/home/me/.config/herdr-app/space-icons/acme.png"]);
  await settle();
  assert.equal(markOf(view.render(cx), "1"), "A");
});

test("no folder: letters, no watch left behind, looked for again by the timer", async () => {
  const stub = herdr({ spaces: [{ id: "1", name: "acme", active: true, tabs: [], folder: "/w" }] });
  const cx = context();
  const icons = new SpaceIcons(cx);
  await settle();
  assert.equal(stub.watches.length, 1);
  assert.equal(stub.watches[0].cancelled, true);
  assert.equal(icons.mark("acme", 18), null);
  const retry = cx.timers.find((t) => t.ms === 30000);
  assert.ok(retry);
  stub.listing = "acme.svg\n";
  retry.tick(cx);
  await settle();
  assert.equal(icons.mark("acme", 18).source, "space-icons/acme.svg");
  // Already watching: the timer starts nothing more.
  retry.tick(cx);
  await settle();
  assert.equal(stub.calls.length, 2);
});

test("a watch Herdr ends ([]) or a failing ls stops the loop until the timer", async () => {
  const stub = herdr({ listing: "acme.svg\n" });
  const cx = context();
  const icons = new SpaceIcons(cx);
  await settle();
  stub.watches[0].fire([]);
  await settle();
  assert.equal(icons.running, false);
  assert.equal(stub.calls.length, 1);
  stub.exec = async () => { throw new Error("cannot start ls"); };
  cx.timers[0].tick(cx);
  await settle();
  assert.equal(icons.running, false);
  assert.equal(icons.mark("acme", 18).source, "space-icons/acme.svg"); // keeps what it had
});

test("during herdr-app check nothing is run", async () => {
  const stub = herdr({ listing: "acme.svg\n", checking: true, spaces: [{ id: "1", name: "acme", active: true, tabs: [], folder: "/w" }] });
  const cx = context();
  const view = new Spaces();
  view.init(null, cx);
  await settle();
  assert.deepEqual([stub.calls.length, stub.watches.length], [0, 0]);
  assert.equal(markOf(view.render(cx), "1"), "A");
});
