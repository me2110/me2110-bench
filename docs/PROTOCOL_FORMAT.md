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
