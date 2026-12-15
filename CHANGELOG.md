# Changelog

## 0.2.0 (2026-12-03)

- The other way round: a file fits a space when the space's name contains the file's name (without its extension), so `acme.png` covers every Acme space.
- A space, `-` and `_` count as the same separator, a run of them as one: `globex-labs.png` fits `Globex Labs`.
- When several files fit, the longest name wins, then name order.
- A matching file now also replaces a leading emoji.

## 0.1.0 (2026-12-03)

- The Spaces list shows an image from `<app home>/space-icons/` in place of a space's letter mark: the first file, by name with case ignored, whose name without its extension contains the space's name (case ignored).
- The folder is watched; a missing one is looked for every 30 seconds.
- `install`, `upgrade` and `uninstall` on the UI computer; `.pyz` and `.deb` packages. Built against Herdr App 0.1.18.
