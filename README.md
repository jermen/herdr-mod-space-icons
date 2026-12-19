# Space icons for the new Herdr

Herdr App marks each space in the Spaces list with its first letter on a colored square. With this mod, a space whose name matches an image file in Herdr App's folder shows that image instead.

<img src="docs/screenshots/spaces-letters.png" width="268" alt="Herdr's Spaces list with letter marks"> <img src="docs/screenshots/spaces-with-icons.png" width="268" alt="The same list with icons from the space-icons folder">

*Before and after, rendered from Herdr's Spaces mod and this mod's code with sample spaces, not captured from Herdr App. `Acme | On-call` gets `on-call.svg` rather than `acme.svg` because the longer name wins; `scratch` has no file and keeps its letter. The five icons are in [`docs/screenshots/sample-icons/`](docs/screenshots/sample-icons) if you want a start.*

- **Where:** `~/.config/herdr-app/space-icons/` (or `$HERDR_APP_HOME/space-icons/`). The installer creates the folder.
- **Which file:** one whose name **without its extension** is part of the space's name. Case is ignored, and a space, `-` and `_` count as the same separator (a run of them as one), so `globex-labs.png`, `Globex_Labs.svg` and `globex labs.png` all fit the space `Globex Labs`. Other characters are taken literally: `.` or `+` are not wildcards.
- **Several fit:** the longest name wins, then name order with case ignored. For the space `Acme Corp | On-call`, `acme.png` fits, `on-call.png` fits better, and `acme-corp.png` would beat both. One `acme.png` thus covers every space with "acme" in its name until a longer name picks out one of them. A short file name fits a lot: `ag.png` also fits `Imagine`.
- **Formats:** `.svg` (drawn in full color), `.png`, `.jpg`/`.jpeg`, `.gif`, `.webp`. Hidden files and anything else are ignored. The icon is drawn at the letter mark's size (18 px) with its rounded corners; a square image looks best.
- **Fallback:** a space with no matching file keeps Herdr's letter and color, or its leading emoji. A matching file wins over a leading emoji too.
- **Changes:** the mod watches the folder, so a new, renamed or removed file shows at once. A missing folder is looked for again every 30 seconds. Herdr may keep a replaced image under the same file name until it restarts: rename the file to see it at once.

The collapsed rail (numbers) and other mods that draw spaces, such as the picker, are unchanged.

## How it works

Herdr App rewrites its own mods on every update, so this release doesn't change them. The installer builds a mod `spaces-with-icons` from the Spaces mod that Herdr App installed (`mods/spaces`) and points the Spaces block of a personal layout at it. The build adds three lines to Herdr's `main.js` and the file `space-icons.js`: an import, `this.spaceIcons = new SpaceIcons(cx)` in `init`, and `this.spaceIcons.mark(w.name, 18) ?? ` in front of the row's letter mark. Each insertion must fit exactly one place. If a newer Herdr App's Spaces mod has a different shape, the installer stops and changes nothing.

The folder is read with `ls` on the UI computer (Linux or macOS).

The new copy has its own `localStorage`, so machines you had folded in Spaces open once more after the install.

Built and tested against Herdr App 0.1.18. Herdr's next layout draws Spaces with `sheet-side`, not `spaces`; this release refuses such a layout.

## Install

On the **UI computer** (where [Herdr App](https://github.com/herdrdev/herdr-app) runs, Python 3.9+), with Herdr App open on a **personal layout**:

```sh
curl -fLO https://github.com/jermen/herdr-mod-space-icons/releases/latest/download/herdr-mod-space-icons.pyz
python3 herdr-mod-space-icons.pyz install
mkdir -p ~/.config/herdr-app/space-icons    # the installer creates it too; put your icons here
```

**On Windows**, install it in PowerShell with Herdr App open and Python 3.9+ (`winget install Python.Python.3.13`, for instance). The icons go in `%USERPROFILE%\.config\herdr-app\space-icons`; `HERDR_SPACE_ICONS` names a folder to copy them from:

```powershell
$env:HERDR_SPACE_ICONS = "$HOME\Pictures\space-icons"    # optional
irm https://raw.githubusercontent.com/jermen/herdr-mod-space-icons/main/install.ps1 | iex
```

[`install.ps1`](install.ps1) downloads the latest release and runs `install`, or `upgrade` once installed: run it again to upgrade, also after a Herdr App update. When the window shows one of Herdr's own layouts, it installs into the personal layout `personal` (`$env:HERDR_LAYOUT` names another), cloned from Herdr's layout if there is none yet. Herdr's layout draws Spaces with `sheet-side` since Herdr App 0.1.20, so the script switches that block back to Herdr's classic `spaces` mod first and keeps the previous layout as a backup.

To upgrade, download it again and run `python3 herdr-mod-space-icons.pyz` with no action. Every [release](https://github.com/jermen/herdr-mod-space-icons/releases) has that file, the same file with the version in its name, and a `.deb`. GitHub Actions tests and builds them on every push (`.github/workflows/build.yml`) and publishes a release when `VERSION` on `main` has none yet.

A release comes as two packages with the same files. `python3 build.py` writes both to `dist/`:

- **`herdr-mod-space-icons-<version>.pyz`**: one file for any machine with Python 3.9+, **no root needed**. `python3 herdr-mod-space-icons-<version>.pyz <action>` unpacks the release to `~/.local/share/herdr-mod-space-icons/` and runs the action from there.
- **`herdr-mod-space-icons_<version>-1_all.deb`**: `sudo apt install ./herdr-mod-space-icons_<version>-1_all.deb` puts the `herdr-space-icons` command in `/usr/bin` and changes no user's settings.

On the UI computer, with Herdr App open on a **personal layout**:

```sh
python3 herdr-mod-space-icons-<version>.pyz install      # or: herdr-space-icons install
```

It builds the mod, has `herdr-app check` load it (from a copy beside `mods/`, so a failed check changes nothing), puts it in `mods/spaces-with-icons/`, then points the layout's Spaces block at it and prints the backup of the previous layout. `--layout NAME` picks another personal layout. On a shipped layout (`main`, `terminals`, `win98`), clone it first: `herdr-app do layout.clone '{"name":"main","as":"my-layout"}'`.

**After a Herdr App update**, run the release again with no action (`upgrade`): it rebuilds the mod from the Spaces mod installed now, checks it and replaces it, keeping the previous files as a backup. The layout stays. Until then the earlier copy keeps working.

**Uninstall:** `… uninstall` points the block back at Herdr's `spaces` and sets the mod folder aside. The icons stay.

## Development

```sh
node --test tests/                      # the helper and Herdr's 0.1.18 Spaces as rebuilt, under Node stand-ins
python3 -m unittest discover -s tests   # build, layout edits, actions, packages
python3 build.py
```

`tests/fixtures/spaces-0.1.18/` is Herdr App's own Spaces mod from [herdrdev/herdr-app](https://github.com/herdrdev/herdr-app) v0.1.18 (Apache-2.0), unchanged.
