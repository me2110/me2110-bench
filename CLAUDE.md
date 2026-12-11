# Working in this repo

- Bench test runner for me2110 firmware releases. One protocol per release in `protocols/`, file name `<id>.json`.
- Rebuild with `node build.js` before committing so `index.html` and `dist/` match `src/` and `protocols/`. Run `npm test`.
- Never edit a released protocol's test ids. Saved results are keyed by protocol id and test id, and renaming either orphans a bench run in progress. Add tests with new ids instead.
- Keep the localStorage keys (`bench:runs`, `bench:pid`, `bench:protos`) and the results JSON shape stable. Results must survive page updates.
- Text: no en or em dashes, sentence case, manual-like and concise. Minimize "you".
- One self-contained HTML file. No libraries beyond Google Fonts. Values from protocol files are escaped before they reach the page.
- Automation: routines live in `src/auto.js`, the stand-in Teensy in `src/sim.js`, the firmware in `firmware/ME2110_Bench/`. A change to the firmware protocol changes all three. After any change, `node build.js`, `npm test`, then `python3 tests/e2e_sim.py` (and `FAST=0` for comparison fields).
- The runner must never send a plain-text byte before the bench firmware's HELLO: other sketches never read Serial, and a stray byte blocks the library's telemetry commands.
- The simulated Teensy mirrors the library's documented behavior. It is for rehearsal and tests, never a stand-in for a hardware result.
- Wiring drawings: `src/board.js`, from the driver board connector map. Pin order and connector positions must match the board silkscreen. A test that changes wiring names a guide with a board drawing.
- Course boards: the Teensy runs from #2 only (USB power trace cut, USB is data only), so a power cut is #3 OFF. The encoder takes no VCC. The LIDAR grounds to any GND, #11 by habit.
- Files a bench run needs are downloadable from the runner: repo files are embedded at build time (`files` source `embed`), everything else is linked. A new file a test needs goes into the protocol's `files` and the test's `files`.
- Served at `https://me2110.martinjacobson.com/me2110-bench/` through the org site repo `me2110/me2110.github.io`, which owns the custom domain. Never add a `CNAME` file or a custom domain to this repo: every ME2110 tool must stay on that one origin, because the State Builder and Logic Sandbox hand sketches to each other through shared browser storage. Link the other tools at `https://me2110.martinjacobson.com/<repo>/`, never `me2110.github.io`.
