# Changelog

## 0.3.2 (2027-01-01)

- **The icons show on Windows.** The mod read the icon folder with `ls`, which Windows does not have, so it never saw a file and every space kept its letter. On Windows it now asks Windows PowerShell for the files' names (`Get-ChildItem`), as Herdr's own Files panel lists a folder there. When Herdr uses WSL it runs programs inside the distribution, so the folder's path is translated with `wslpath` and listed with `ls` there.
- The tests now list a real folder with the system's own program, and GitHub Actions runs that test on Windows too, before a release is published.
- To get it, run `install.ps1` again (or the `.pyz` with no action): the upgrade rebuilds the mod.

## 0.3.1 (2027-01-01)

- **Installs on Herdr App for Windows.** That build ships its mods with CRLF line endings, and the installer looked for the three places it extends in Herdr's Spaces mod with LF only, so `install` stopped with "Herdr's Spaces mod has 0 places for its import from "herdr"" and changed nothing. It now reads either; the mod it builds has LF. After the failed run the personal layout already shows Herdr's classic `spaces` mod, so running `install.ps1` again finishes the install.

## 0.3.0 (2026-12-19)

- **Every file is read and written as UTF-8.** Python on Windows otherwise uses the system code page (cp1250 on Czech Windows), while Herdr reads mods and layouts as UTF-8. The installer read Herdr's Spaces mod as bytes already, but its version, its own mod's marker, `herdr-app check`'s output and the layout it rewrites went through the code page, so a layout with characters outside ASCII would have come out unreadable (Herdr's own layout has none). A test checks that every text read and write in the release names UTF-8.
- **`install.ps1` installs on Windows** in one line of PowerShell: `irm https://raw.githubusercontent.com/jermen/herdr-mod-space-icons/main/install.ps1 | iex`, with `$env:HERDR_SPACE_ICONS` naming a folder of icons to copy in. It downloads the latest release and runs `install`, or `upgrade` once installed. When the window shows one of Herdr's own layouts, it uses the personal layout `personal` (or `$env:HERDR_LAYOUT`), cloned from Herdr's layout if there is none yet. Herdr's layout draws Spaces with `sheet-side` since Herdr App 0.1.20, which the installer refuses; the script switches that block back to Herdr's classic `spaces` mod, keeping the previous layout as a backup.
- The icons are drawn as in 0.2.0.

## 0.2.0 (2026-12-03)

- The other way round: a file fits a space when the space's name contains the file's name (without its extension), so `acme.png` covers every Acme space.
- A space, `-` and `_` count as the same separator, a run of them as one: `globex-labs.png` fits `Globex Labs`.
- When several files fit, the longest name wins, then name order.
- A matching file now also replaces a leading emoji.

## 0.1.0 (2026-12-03)

- The Spaces list shows an image from `<app home>/space-icons/` in place of a space's letter mark: the first file, by name with case ignored, whose name without its extension contains the space's name (case ignored).
- The folder is watched; a missing one is looked for every 30 seconds.
- `install`, `upgrade` and `uninstall` on the UI computer; `.pyz` and `.deb` packages. Built against Herdr App 0.1.18.
