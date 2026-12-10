# Changelog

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
