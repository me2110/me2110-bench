# Changelog

## 0.5.4, December 2026

- Text follows the ME2110 language and style guide. A.2 and B.12 name the State Builder example as its menu does, **Full robot: four machines**.
- Release checklist: robustness item 7 is off the list of items not shipped, because library PRs 9 and 10 fixed it. The README item now checks the library documents against the recorded results.
- No test id, record field, automation or firmware changed. Saved results are unaffected.

## 0.5.3, December 2026

- New test C.20, One switch read twice in a pass: with a 100 ms loop, both reads must count every short closure. It covers the switch-reading fix in library PR 13. No existing test changed.
- Bench firmware: MODE TWICE. Upload it again before running C.20.

## 0.5.2, December 2026

- New test C.19, Library calls from an interrupt: a 1 kHz timer calls the library while telemetry streams. Every telemetry line must arrive whole, and every output change must be reported. A watched number sends at most one event per 20 ms and its last value always follows. A watched bool sends every change.
- Bench firmware: MODE ISR, the ISR command and the I report. Upload it again before running C.19.
- D.5: the log growth line no longer points to unthrottled watches, which the library now limits. Existing test ids and record fields did not change.

## 0.5.1, December 2026

- New test C.18, New-reading checks: `ultrasonicReady()` and `lidarReady()` report each measurement once, misses included, at about 16 and 30 per second. No existing test changed.
- Bench firmware: MODE NEW and the G report. It needs a v1.3.0 library that has the two checks.

## 0.5.0, December 11, 2026

- Every file the protocol needs is downloadable from the runner. The bench firmware and the pulse generator are embedded in the page (Download and Copy). The library ZIP, the four library examples and the Logic Sandbox and State Builder sites are linked.
- Setup > Files has a Get column. Tests that need files show a Files box, and every automated test that runs on the bench firmware offers it on its Automated steps card.
- In the copy published in Claude, a sketch saves as a zip of its own sketch folder through the page's downloads permission (that copy cannot save .ino files). GitHub Pages saves the plain .ino.
- Library, Logic Sandbox and State Builder now point at their main branches, which carry the v1.3.0 work. The draft file names are gone from the steps.

## 0.4.1, December 11, 2026

- Power as the course boards are built: the whole board, Teensy included, runs from the 12 V DC supply on #2. The Teensy's USB power trace is cut, so USB carries data only and #3 OFF turns the Teensy off. Every power cut is #3 OFF (or the supply itself for a slower brown-out). #1 and #5 are no longer part of any instruction.
- LIDAR ground drawn to #11 GND (any GND works).
- The course encoder takes no VCC: #7 3.3V stays empty.
- Pulse generator drawing shows the 25 ms jumper.

## 0.4.0, December 10, 2026

- Wiring diagrams on every test that needs wired connections. One drawing of the driver board, from the connector map, with the connectors a test uses highlighted and the device on each pin. On phones each drawing becomes a list of pin-to-device runs.
- New guides: Bench wiring (the whole board, on the Setup page, B.12 and F.1), inputs, track and outputs, range sensors, competition power on 12 V DC, and the USB link with the #5 switch. 29 tests open at least one wiring guide.
- `npm test` checks that every build placeholder is in the template.

## 0.3.1, December 10, 2026

- v1.3.0 protocol follows the library's 15 ms debounce window: C.13, C.14 and C.17 use 15 ms, and C.12 uses 25 ms pulses (10 ms pulses count 0 with the window, by design). D.4 keeps 10 ms pulses on raw reads.
- Pulse generator: pulse length set by a jumper, 10 ms with pin 3 open or 25 ms with pin 3 to GND. The LED blinks the choice at power-up. Guide and diagram notes updated.
- Results from the Simulated Teensy are labelled on the test, on the Results page and in the Markdown export, and **Clear simulated results** removes them before a bench run.
- The simulated Teensy filters closures no longer than the debounce window, as the library does.

## 0.3.0, December 2026

- Automated steps over USB (Web Serial): the runner prompts each action, checks what the Teensy reports, fills in record fields and ticks pass lines. 29 of the 35 v1.3.0 tests are automated in whole or part: 25 with prompted steps, 5 with the RUN file reader (D.4 has both).
- Bench firmware `firmware/ME2110_Bench/ME2110_Bench.ino`: modes for inputs, outputs, gate, fallback, counting, resync, encoder, range sensors and telemetry, output pin readback, a 600 ms watchdog. It makes no library call until the runner starts it, so the SD card check is always seen.
- The runner sends nothing until a sketch announces itself, so connecting never leaves a stray byte in a sketch's serial buffer.
- Telemetry routines for generated sketches: Timeline dropout and brown-out (E.1), frame rate and call spacing (B.11, B.12).
- RUN file reader for Part D and F.2: open line, every #sd line, track closures, log growth.
- v1.2.0 comparison runs on a fast inputs 0 build record only the comparison fields.
- Simulated Teensy with a Simulated bench panel, and `tests/e2e_sim.py` to run every automated test headless.
- Bench firmware guide on the Setup page.

## 0.2.0, December 2026

- Guides: setup instructions with a wiring diagram, shown on the Setup page and opened inside the tests that use them.
- Pulse generator guide and diagram for C.12 and D.4: generator #7 A to robot #8 SCK, ground to #11 GND, with the input 4 waveform.
- Pulse generator sketch in `sketches/`, wired as a switch to ground, builds for a Teensy or any Arduino.

## 0.1.0, December 2026

- First version: Run, Setup, Results and Protocols views, traveler strip, record fields with limits, countdown timers, Markdown and JSON export, results import, protocol import.
- Protocol `me2110-1.3.0`: 35 tests in two sessions, from the v1.3.0 bench test, the v1.3.0 test protocol, and the v1.1.0 and v1.2.0 regression tests.
