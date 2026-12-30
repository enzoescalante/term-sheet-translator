# Term Sheet Translator: licenses

Copyright 2026 The Term Sheet Translator authors

This repository holds material under more than one license.

## Code

The original source code is licensed under the Apache License, Version 2.0. See [LICENSE.md](LICENSE.md).

## Words and art

The lessons, sample clauses, other visitor-facing words, documentation and pictures are licensed under the Creative Commons Attribution-NonCommercial-ShareAlike 4.0 International License (CC BY-NC-SA 4.0). See [LICENSE-CONTENT.md](LICENSE-CONTENT.md). This covers `content/`, `docs/`, `README.md`, `public/share.png` and `.github/media/`.

Credit: The Term Sheet Translator authors.

## Parts made by others

These ship in the built site under their own licenses. The two licenses above do not cover them.

| Part | Version | License | Text |
|---|---|---|---|
| Instrument Sans, from `@fontsource-variable/instrument-sans` | 6.0.0 | SIL Open Font License 1.1 | [instrument-sans-OFL.txt](public/licenses/instrument-sans-OFL.txt) |
| Source Serif 4, from `@fontsource-variable/source-serif-4` | 6.0.2 | SIL Open Font License 1.1 | [source-serif-4-OFL.txt](public/licenses/source-serif-4-OFL.txt) |
| Preact, from `preact` | 11.3.0 | MIT | [preact-MIT.txt](public/licenses/preact-MIT.txt) |
| A small loading helper that `vite` adds to the build | 8.4.6 | MIT | [vite-MIT.txt](public/licenses/vite-MIT.txt) |

The first three are everything that `npm ls --omit=dev` lists. Vite is a development tool, and only that helper reaches the site.

The license texts are copied from the packages. The build puts them in the site's `licenses/` folder. Other development tools do not ship with the site. They are listed with their licenses in `package-lock.json`.

The pictures `public/share.png` and `.github/media/preview.png` show text set in the two fonts.

The official Y Combinator and NVCA forms are linked, not included. They belong to their owners, who have no part in this project.
