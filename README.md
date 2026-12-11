# me2110 bench test runner

A step-by-step runner for hardware bench tests of the `me2110` Teensy library. Each firmware release has one protocol: parts, tests, steps, pass criteria and the values to record. The page walks the bench through every test, flags recorded values outside their limits, keeps results in the browser, and exports them as a Markdown table.

Most tests run automated over USB. With `firmware/ME2110_Bench/ME2110_Bench.ino` on the robot's Teensy, the runner prompts each action (close the track, tap switch 4, place the target at 50 cm), checks what the firmware reports, fills in the record fields and ticks the pass lines it can check. Tests on generated sketches read the library's own telemetry. SD card values come straight from the RUN files. The tester still marks each result.

Live page: https://me2110.martinjacobson.com/me2110-bench/

## Running a bench test

1. Open the page in Chrome or Edge on the bench computer. Use one browser for the whole run.
2. **Setup** lists the files, wiring and sessions, and holds the run details (tester, board, library commit).
3. **Run** shows one test at a time. Tick steps and pass lines, fill in the record fields, then mark Pass, Fail or Skip. Timed tests have a countdown.
4. **Results** copies the run as Markdown or JSON. Copy the JSON before clearing browser data or changing computers. **Load results JSON** restores it in any browser.

Results live only in that browser's storage. Nothing is sent anywhere.

## Automated tests

1. Upload `ME2110_Bench.ino` with the library under test. Both download from Setup > Files. Close the Arduino Serial Monitor.
2. Open the page from GitHub Pages in Chrome or Edge (Web Serial). Press **Connect Teensy** on the Run page. The bar shows the library version, the fast inputs setting and the build time.
3. Open a test with an **Automated steps** card and press **Run automated steps**. Follow the prompts. **Stop** turns every output off.

The firmware never speaks first to anything but the runner, and the runner never sends a byte until the firmware announces itself. A stray plain-text byte would block the library's telemetry in any other sketch.

On a build with `ME2110_FAST_INPUTS 0`, tests with v1.2.0 comparison fields record only those fields and leave the default build's results alone.

**Simulated Teensy** (link bar) runs every automated test against a stand-in for the firmware and library, with a panel for the track, switches, encoder, pot, range targets, SD card and pulse generator. Use it to rehearse; its results are labelled as simulated everywhere they show, and **Results > Clear simulated results** removes them before a bench run. `tests/e2e_sim.py` drives the same simulation headless to check the routines after a change.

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
| `src/template.html` | The page. `build.js` inserts every protocol at `/*__PROTOCOLS__*/` and the automation at `/*__AUTO__*/`. |
| `src/link.js` | Web Serial link to the Teensy |
| `src/auto.js` | Automation engine, routines, RUN file reader, Simulated bench panel |
| `src/sim.js` | Simulated Teensy: the bench firmware on the library, or a Timeline sketch |
| `firmware/ME2110_Bench/` | Bench firmware and its USB protocol (header comment) |
| `tests/e2e_sim.py` | Headless end-to-end run of the automated tests against the simulation |
| `protocols/*.json` | One protocol per release |
| `build.js` | Writes `dist/me2110-bench.html` and `index.html` |
| `tests/test_protocols.js` | Structure, ids, limits, sessions, house style, and a parse check of the page script |
| `docs/PROTOCOL_FORMAT.md` | Every field in a protocol file |
| `sketches/` | Bench helper sketches, such as the pulse generator for a second Teensy |

## Related

- Library: https://github.com/me2110/me2110
- Logic Sandbox: https://github.com/me2110/me2110-logic-sandbox
- Mechatronics Trainer: https://github.com/me2110/me2110-tasks
