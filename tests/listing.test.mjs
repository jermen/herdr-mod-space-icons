// The icon folder as this system really lists it: ls, or Windows PowerShell on Windows. The
// other tests stand in for both. Herdr starts a program the way execFile does here: directly,
// with no shell in between.

import { registerHooks } from "node:module";
import { execFile } from "node:child_process";
import { mkdirSync, mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";

const here = new URL(".", import.meta.url);
const STUBS = { "gpui-kit": new URL("stubs/gpui.mjs", here).href, herdr: new URL("stubs/herdr.mjs", here).href };
registerHooks({
  resolve(specifier, context, nextResolve) {
    return STUBS[specifier] ? { url: STUBS[specifier], shortCircuit: true } : nextResolve(specifier, context);
  },
});
const { SpaceIcons } = await import(new URL("../mods/spaces-with-icons/space-icons.js", here).href);

const exec = (command, args, options = {}) => new Promise((resolve, reject) => {
  execFile(command, args, { timeout: options.timeout, encoding: "utf8", windowsHide: true }, (error, stdout, stderr) => {
    if (error && typeof error.code !== "number") reject(new Error(`cannot run ${command}: ${error.message}`));
    else resolve({ code: error ? error.code : 0, stdout, stderr });
  });
});

test("the folder's images as the system lists them", async () => {
  // A quote and a space in the path, as a Windows user name may have.
  const home = mkdtempSync(join(tmpdir(), "space icons o'b "));
  const folder = join(home, "space-icons");
  mkdirSync(folder);
  for (const name of ["acme.png", "O'Brien.svg", "žluťoučký kůň.png", "On  Call.PNG", "notes.txt", ".hidden.png"]) {
    writeFileSync(join(folder, name), "");
  }
  // Get-ChildItem -File leaves folders out.
  if (process.platform === "win32") mkdirSync(join(folder, "folder.png"));
  mkdirSync(join(home, "empty"));

  globalThis.herdrStub = { appHome: home, checking: true, settings: {}, exec };
  const icons = new SpaceIcons({});
  assert.equal(icons.windows, process.platform === "win32");
  assert.equal(icons.dir, folder);
  assert.deepEqual((await icons.list()).map((f) => f.file),
    ["žluťoučký kůň.png", "O'Brien.svg", "On  Call.PNG", "acme.png"]);

  icons.dir = join(home, "empty");
  assert.deepEqual(await icons.list(), []);
  icons.dir = join(home, "none");
  assert.equal(await icons.list(), null);
});
