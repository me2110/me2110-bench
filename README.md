# me2110 bench test runner

A step-by-step runner for hardware bench tests of the `me2110` Teensy library. Each firmware release has one protocol: parts, tests, steps, pass criteria and the values to record. The page walks the bench through every test, flags recorded values outside their limits, keeps results in the browser, and exports them as a Markdown table.

Live page: https://me2110.github.io/me2110-bench/

## Running a bench test

1. Open the page in Chrome or Edge on the bench computer. Use one browser for the whole run.
2. **Setup** lists the files, wiring and sessions, and holds the run details (tester, board, library commit).
3. **Run** shows one test at a time. Tick steps and pass lines, fill in the record fields, then mark Pass, Fail or Skip. Timed tests have a countdown.
4. **Results** copies the run as Markdown or JSON. Copy the JSON before clearing browser data or changing computers. **Load results JSON** restores it in any browser.

Results live only in that browser's storage. Nothing is sent anywhere.

## Adding a protocol for a new release

1. Copy the newest file in `protocols/` to `protocols/me2110-<version>.json`.
2. Set `id` to match the file name, and update `title`, `library` and `date`.
3. Edit parts and tests. Keep test ids unique. See `docs/PROTOCOL_FORMAT.md`.
4. `npm test`, then `node build.js`. Commit `protocols/`, `index.html` and `dist/`.

The page opens on the release with the latest `date`. Earlier releases stay in the Release menu with their own results.

A protocol can also be tried without a rebuild: **Protocols > Load protocol file** adds it to that browser only.

## Files

| Path | Purpose |
|---|---|
| `src/template.html` | The page. `build.js` inserts every protocol at `/*__PROTOCOLS__*/`. |
| `protocols/*.json` | One protocol per release |
| `build.js` | Writes `dist/me2110-bench.html` and `index.html` |
| `tests/test_protocols.js` | Structure, ids, limits, sessions, house style, and a parse check of the page script |
| `docs/PROTOCOL_FORMAT.md` | Every field in a protocol file |
| `sketches/` | Bench helper sketches, such as the pulse generator for a second Teensy |

## Related

- Library: https://github.com/me2110/me2110
- Logic Sandbox: https://github.com/me2110/me2110-logic-sandbox
- Mechatronics Trainer: https://github.com/me2110/me2110-tasks
