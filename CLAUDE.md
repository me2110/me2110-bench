# Working in this repo

- Bench test runner for me2110 firmware releases. One protocol per release in `protocols/`, file name `<id>.json`.
- Rebuild with `node build.js` before committing so `index.html` and `dist/` match `src/` and `protocols/`. Run `npm test`.
- Never edit a released protocol's test ids. Saved results are keyed by protocol id and test id, and renaming either orphans a bench run in progress. Add tests with new ids instead.
- Keep the localStorage keys (`bench:runs`, `bench:pid`, `bench:protos`) and the results JSON shape stable. Results must survive page updates.
- Text: no en or em dashes, sentence case, manual-like and concise. Minimize "you".
- One self-contained HTML file. No libraries beyond Google Fonts. Values from protocol files are escaped before they reach the page.
