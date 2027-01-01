// Space icons for the Spaces list: image files in <app home>/space-icons, picked by the
// space's name. A file fits a space when the space's name contains the file's name without
// its extension, case ignored, with a space, "-" and "_" (or a run of them) counting as one
// separator: acme.png fits "Acme Corp | On-call", and so do on-call.png and on_call.png.
// The longest name that fits wins, so acme-corp.png beats acme.png; equal lengths go by
// name order. A space without one keeps Herdr's letter (or emoji) on its color.

import { image } from "gpui-kit";
import { appHome, checking, exec, settings, watchFolder } from "herdr";

export const FOLDER = "space-icons";
// What Herdr's image() draws: SVG in full color and the usual raster formats.
export const KINDS = /\.(svg|png|jpe?g|gif|webp)$/i;
// A folder made later, or a watch that ended in an error, is looked for again this often.
const RETRY = 30000;
// Herdr's folder on Windows: on a drive or a network share.
const WINDOWS = /^(?:[A-Za-z]:|\\\\)/;
// Windows has no ls: the files' names from Windows PowerShell, as Herdr's Files lists a
// folder there. UTF-8 out, which is what exec reads; hidden files and folders are left out.
const LIST = "[Console]::OutputEncoding = [System.Text.UTF8Encoding]::new($false); "
  + "& { param($p) Get-ChildItem -LiteralPath $p -File -Name -ErrorAction Stop } ";
// PowerShell reads curly single quotes as quotes too, so they are doubled like '.
const quoted = (text) => `'${text.replace(/['‘’‚‛]/g, "$&$&")}'`;

/** Text as it is compared: lower case, each run of spaces, "-" and "_" one "-", none at the ends. */
export const key = (text) => String(text ?? "").toLowerCase().replace(/[\s_-]+/g, "-").replace(/^-|-$/g, "");

const order = (a, b) => {
  if (a.key.length !== b.key.length) return b.key.length - a.key.length;
  const x = a.file.toLowerCase(), y = b.file.toLowerCase();
  return x < y ? -1 : x > y ? 1 : a.file < b.file ? -1 : a.file > b.file ? 1 : 0;
};

/** The image files in a listing of names, one a line, in the order they are tried: longest name first. */
export function iconFiles(listing) {
  return listing.split(/\r?\n/)
    .filter((n) => n && !n.startsWith(".") && KINDS.test(n))
    .map((file) => ({ file, key: key(file.replace(KINDS, "")) }))
    .filter((f) => f.key) // "-.png" would fit every space
    .sort(order);
}

/** The file a space with this name shows, or null. */
export function pick(icons, name) {
  const wanted = key(name);
  return wanted ? icons.find((f) => wanted.includes(f.key))?.file ?? null : null;
}

export class SpaceIcons {
  constructor(cx) {
    this.files = [];
    this.chosen = new Map(); // space name -> file or null, for this.files
    const home = appHome();
    this.windows = WINDOWS.test(home);
    this.dir = this.windows ? `${home.replace(/[\\/]+$/, "")}\\${FOLDER}` : `${home.replace(/\/+$/, "")}/${FOLDER}`;
    this.running = false;
    if (checking()) return;
    this.start(cx);
    cx.timer.every(RETRY, (cx) => this.start(cx));
  }

  // Lists the folder whenever it changes. The watch is set before each listing, so a file
  // added while the listing runs is not missed. Ends when the folder is gone, can't be watched, or
  // Herdr ends the watch ([]: reclaimed for another folder); the timer starts it again.
  start(cx) {
    if (this.running) return;
    this.running = true;
    cx.spawn(async (cx) => {
      try {
        for (;;) {
          const pending = watchFolder(this.dir);
          pending.catch(() => {});
          const files = await this.list();
          if (files === null) {
            pending.cancel();
            this.show([], cx);
            break;
          }
          this.show(files, cx);
          if (!(await pending).length) break;
        }
      } catch {}
      this.running = false;
    });
  }

  // The folder's image files, or null when it can't be listed (no such folder).
  async list() {
    let dir = this.dir;
    if (this.windows && !settings()?.wsl) {
      const r = await exec("powershell", ["-NoProfile", "-Command", LIST + quoted(dir)], { timeout: 15000 });
      return r.code === 0 ? iconFiles(r.stdout) : null;
    }
    if (this.windows) {
      // With WSL, Herdr runs programs in the distribution, while its folder stays on Windows.
      const r = await exec("wslpath", ["-u", dir], { timeout: 5000 });
      if (r.code !== 0) return null;
      dir = r.stdout.trim();
    }
    const r = await exec("ls", ["-1A", "--", dir], { timeout: 5000 });
    return r.code === 0 ? iconFiles(r.stdout) : null;
  }

  show(files, cx) {
    if (files.length === this.files.length && files.every((f, i) => f.file === this.files[i].file)) return;
    this.files = files;
    this.chosen.clear();
    cx.notify();
  }

  /** The space's icon at `size` px, or null to keep Herdr's own mark. */
  mark(name, size) {
    if (!this.files.length) return null;
    let file = this.chosen.get(name);
    if (file === undefined) {
      file = pick(this.files, name);
      this.chosen.set(name, file);
    }
    return file ? image(`${FOLDER}/${file}`).size(size).flex_none().rounded(5) : null;
  }
}
