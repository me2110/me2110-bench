# Protocol format

One JSON file per release in `protocols/`. `tests/test_protocols.js` checks every rule below.

## Top level

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Matches the file name, for example `me2110-1.4.0`. Results are stored under it. |
| `title` | yes | Shown in the header and Release menu, for example `v1.4.0` |
| `library` | yes | Library version under test |
| `date` | yes | `YYYY-MM-DD`. The newest date opens by default. |
| `intro` | no | One paragraph on the Setup page |
| `files` | no | `[["name", "purpose", source], ...]`. Source: `{ "embed": "repo/path" }` puts the file in the page with Download and Copy buttons; `{ "url": "https://...", "label": "Open" }` is a link; `{ "lib": "examples/X/X.ino" }` links the file in the me2110 library repo. Shown with its buttons in Setup > Files. |
| `wiring` | no | `[["connector", "connect"], ...]` |
| `extras` | no | Other bench items, one string each |
| `sessions` | no | `[{ "name": "Session 1, about 2.5 h", "parts": ["A", "C"] }]`. Sets run order. Every part must be in a session when any are given. |
| `parts` | yes | See below |
| `guides` | no | Setup guides with an optional diagram, see below |
| `release` | no | Before-release checklist on the Results page |

## Part

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Short and unique, for example `A` |
| `title` | yes | |
| `intro` | no | One line |
| `tests` | yes | See below |

## Test

| Field | Required | Meaning |
|---|---|---|
| `id` | yes | Unique in the protocol, for example `C.12`. Never rename after a run starts. |
| `title` | yes | |
| `min` | no | Minutes, for the time estimate |
| `why` | no | What the test proves, shown under the title |
| `warn` | no | Red box above the steps |
| `changed` | no | Gold note: behavior that differs from the last release |
| `steps` | yes | One action per string |
| `pass` | no | Pass criteria, one per string |
| `timers` | no | `[{ "l": "Card run", "s": 120 }]` countdowns under the steps |
| `rec` | no | Values to record, see below |
| `guides` | no | Guide ids, for example `["pulsegen"]`. Each opens above the steps. |
| `files` | no | File names from the protocol's `files`, shown with their download buttons in a Files box above the steps |
| `auto` | no | Automated steps: `{ "r": "<routine>", ...parameters }`. See below. |
| `sdfile` | no | RUN file reader: `{ "files": [{ "button", "label", "map", "pass" }] }`. See below. |

## Record field

| Field | Meaning |
|---|---|
| `k` | Key, unique in the test. Never rename after a run starts. |
| `l` | Label |
| `u` | Unit shown after the box |
| `min`, `max` | Inclusive limits |
| `eq` | Exact target |
| `text` | `true` for free text with no limit check |

A field with no limit only records. A value outside a limit turns red and is marked in the export, but the result stays the tester's call.

## Guide

A guide explains a bench setup used by one or more tests. It shows on the Setup page and opens above the steps of every test that names it.

| Field | Meaning |
|---|---|
| `id` | Unique in the protocol. Tests name it in `guides`. |
| `title` | Summary line |
| `intro` | One paragraph |
| `diagram` | Name of a built-in diagram in `src/template.html` (`DIAGRAMS`), for example `pulsegen`. Optional. |
| `caption` | Line under the diagram |
| `tableHead`, `table` | Optional connection table: `tableHead` is a list of column names, `table` a list of rows |
| `steps` | Numbered setup steps |
| `notes` | Side notes: safety, alternatives, troubleshooting |

Built-in diagrams: `pulsegen` (in `src/template.html`), and the driver board drawings in `src/board.js`: `bench` (the whole bench), `usb` (USB and #5), `power12` (12 V DC competition power), `inputs`, `outputs` and `sensors`. A board drawing is one call, `board({ on, usb, sw5, sw3, sd })`, that highlights connectors and names the device on each used pin. Pin order comes from the driver board connector map.

Diagrams are drawn in the template, not in protocol files, so protocol text is always escaped and never becomes markup. To add one, add an entry to `DIAGRAMS` with a `label` (read by screen readers), a `wide` SVG and a `nar` SVG for screens under 600 px. `npm test` fails if a guide names a diagram that does not exist.

## Automated steps

`auto.r` names a routine in `src/auto.js` (the `R` table). The other fields are that routine's parameters. Values a routine records go to the test's `rec` fields by key, and pass lines are ticked by index. `npm test` fails if a routine, field or pass line does not exist.

| Routine | Needs | What it does | Parameters |
|---|---|---|---|
| `inputs` | bench | Each input closed and released, encoder lines, pot sweep | |
| `outputs` | bench | Each motor and MOSFET, with pin readback and a yes or no from the tester | |
| `args` | bench | Out-of-range motor, pin, direction and speed | |
| `gate` | bench | Competition gate: blocked start, follows the track, flicks, restores the last command | `c17`, `closures`, `deb` |
| `fallback` | bench | Every IntervalTimer taken: gate and switch filter fall back to library calls | |
| `count` | bench | Presses or pulses on one input with a set filter and loop delay | `phases`: `say`, `pin`, `deb`, `slow`, `k`, `k0`, `raw`, `target`, `auto`, `optional`, `card`, `fast`, `pass`, `eq` / `gt` / `lt`, `label`. For two reads per pass: `mode` `TWICE`, with `k2` and `pass2` for the second read |
| `resync` | bench | First read after a long gap returns the current state | |
| `encoder` | bench | Counts per revolution, direction, no lost counts | |
| `rate` | bench | Passes of loop() per second with both range sensors read | |
| `isr` | bench | Library calls from a 1 kHz interrupt during streaming: whole telemetry lines, every output change reported, and the 20 ms limit on watched numbers | `secs` |
| `range` | bench | Ultrasonic or LIDAR at set distances, open space, unplugged, recovery | `sensor`, `points`, `open`, `rt`, `lr`, `ps`, `ps0`, `unplug`, `cold`, `restart` |
| `sdboot` | bench | Restart and read the SD card check message | `prompt`, `expect` (`none`, `exfat`), `k` |
| `sdfull` | bench | Time until the file-full message, robot keeps running | |
| `cardpull` | bench | Largest gap between library calls after pulling or tapping the card | |
| `timeline` | telemetry | Generated Timeline sketch: flick, hold open, brown-out | |
| `telemon` | telemetry | Frame rate, dropped frames, call spacing | `phases` (`say`, `a`), `fps`, `drop` |

`k0` and `ps0` name v1.2.0 comparison fields. On a build that reports fast inputs 0, only those are recorded and no pass line changes.

A new routine goes in `src/auto.js`, a matching behavior in `src/sim.js`, and a prompt handler in `tests/e2e_sim.py`.

## RUN file reader

Each entry in `sdfile.files` adds a button that reads a RUN file. `map` sends parsed values to record fields: `mount_ms`, `erase_ms`, `wmax_us` (largest), `gapmax` (largest), `hi` (largest), `busy`, `over`, `trimmed` (size from the open line), `growth` (KB/s), `closures` (track closures in the snapshots), `seconds`, `bytes`. `pass` entries tick a pass line: `{ "i": 0, "f": "over", "eq": 0 }`, with `max` or presence instead of `eq`.
