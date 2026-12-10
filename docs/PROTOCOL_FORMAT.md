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
| `files` | no | `[["file", "purpose"], ...]` |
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

Diagrams are drawn in the template, not in protocol files, so protocol text is always escaped and never becomes markup. To add one, add an entry to `DIAGRAMS` with a `label` (read by screen readers), a `wide` SVG and a `nar` SVG for screens under 600 px. `npm test` fails if a guide names a diagram that does not exist.
