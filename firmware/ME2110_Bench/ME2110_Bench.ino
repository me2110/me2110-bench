// ME2110_Bench.ino
// Bench firmware for me2110 library release tests. Upload it to the robot's Teensy, then run the
// tests from the me2110 bench runner (https://me2110.martinjacobson.com/me2110-bench/). The runner switches
// modes over USB serial, prompts for each action, and checks what this sketch reports.
// Needs the me2110 library under test (v1.3.0 or later).
//
// Start-up: this sketch makes no library call until the runner sends START. The library checks
// for an SD card during its first call, so the runner always sees that check's message. Until
// then it announces itself with a HELLO line every 500 ms while a program has the port open, so
// the runner never has to send anything first. (A plain-text byte sent to a sketch that does not
// read Serial stays in its buffer and blocks the library's telemetry commands.)
//
// Safety: any output the runner turned on goes off if the runner goes quiet for 600 ms
// (a closed tab, a pulled cable). Competition mode keeps its usual track gate on top of that.
//
// Protocol: one command per line from the runner, one report per line back. Commands never start
// with the telemetry byte 0x1E. Lines that do start with it belong to the library's telemetry and
// are left for the library to read.
//
//   ?                         -> HELLO ME2110-BENCH (also sent unasked every 500 ms before START):
//                                 1 lib=<ver> fast=<0|1|none> tel=<0|1> sdlog=<0|1> built=<stamp>
//   START                     -> first library call (SD card check), then READY
//   HB                        heartbeat, keeps runner-commanded outputs on
//   RESTART                   outputs off, restart the Teensy
//   MODE <name>               IDLE IN COUNT RESYNC ENC US LIDAR OUT GATE FALLBACK TM NEW ISR TWICE  -> OK MODE <name>
//   DEB <ms>                  robot.debounceInputs(ms)
//   SLOW <ms>                 delay() added to every pass, to imitate a slow loop()
//   PIN <n>                   input for COUNT, TWICE and RESYNC (1 to 9)
//   SENS <us 0|1> <lidar 0|1> range sensors read on every pass in IN mode
//   ZERO                      reset counts and the encoder reference
//   M <motor> <dir> <spd>     command a motor (moveMotor on every pass, so the reverse blink runs)
//   D <n> <0|1>               command a MOSFET output
//   COMP <0|1>                robot.competitionMode()
//   COMPLOOP <0|1>            also call competitionMode(true) on every pass (repeat-call check)
//   PUMP <0|1>                FALLBACK: call moveMotor() on every pass (services the fallback gate)
//   R                         RESYNC: one robot.readButton(PIN) now -> R <pin> <value>
//   ISR <0|1>                 ISR: start or stop a 1 kHz timer interrupt that calls the library and
//                             switches DO1 every 200 ms. Stopping it sends the I report.
//   TEL <0|1>                 robot.telemetry(); then the runner can ask the library to stream
//
// Reports (t = millis()):
//   E <t> <n> <0|1>           IN: readButton(n) changed
//   W <t> <n> <0|1>           raw pin level of PIN changed (digitalRead, no library call), 1 = closed
//   T <t> <0|1>               raw track pin changed (1 = closed)
//   O <t> <m1> <m2> <l1> <l2> <d1..d4>   output pins: motor F, R or 0 from the direction pins,
//                             motor LEDs, MOSFETs. Sent on every change.
//   S <t> <pot> <enc>         IN: every 100 ms
//   U <t> <cm> <us>           ultrasonic reading and how long readUltrasonic() took
//   L <t> <mm> <us>           LIDAR reading and how long readLIDAR() took
//   G <t> <us> <us misses> <lidar> <lidar misses>   NEW: how many times ultrasonicReady() and
//                             lidarReady() were true in the last second, and how many read -1
//   I <t> <ticks> <flips> <switches> <calls>   ISR stopped: last value of the watched counter,
//                             changes of the watched bool, changes of DO1, library calls made
//                             from the interrupt
//   C <presses> <edges>       COUNT: presses from readButton(PIN), raw edges by interrupt
//   C <first> <edges> <second>  TWICE: the input is read twice in a row on every pass, and each
//                             read counts its own presses
//   N <count> <dir>           ENC: encoder count changed (at most 10 per second)
//   P <passes>                passes of loop() in the last second
//   TM <n>                    FALLBACK: IntervalTimers this sketch holds
//   WD                        the watchdog turned the outputs off

#include <me2110.h>

me2110 robot(1);

#ifdef ME2110_FAST_INPUTS
#define BENCH_FAST_STR (ME2110_FAST_INPUTS ? "1" : "0")
#else
#define BENCH_FAST_STR "none"
#endif
#ifndef ME2110_SDLOG
#define ME2110_SDLOG 0
#endif

enum Mode { M_IDLE, M_IN, M_COUNT, M_RESYNC, M_ENC, M_US, M_LIDAR, M_OUT, M_GATE, M_FALLBACK, M_TM, M_NEW, M_ISR, M_TWICE };
const char *MODE_NAMES[] = { "IDLE", "IN", "COUNT", "RESYNC", "ENC", "US", "LIDAR", "OUT", "GATE", "FALLBACK", "TM", "NEW", "ISR", "TWICE" };
Mode mode = M_IDLE;

bool started = false, telOn = false;
unsigned long lastHello = 0;
char line[64];
int lineLen = 0;
unsigned long lastCmd = 0;
bool outputsLive = false;

int slowMs = 0, pinSel = 4;
bool senseUs = false, senseLidar = false, compLoop = false, pump = false;
int motDir[3] = {1, 1, 1}, motSpd[3] = {0, 0, 0}, dout[5] = {0, 0, 0, 0, 0};

int lastBtn[10];
int lastRaw = -1, lastTrack = -1;
char lastOut[24] = "";
unsigned long passes = 0, lastPassReport = 0, lastSens = 0, lastEncReport = 0;
long encRef = 0, lastEnc = 0x7fffffff;
int presses = 0, lastPressState = 0, presses2 = 0, lastPressState2 = 0;
volatile unsigned long edges = 0;
int lastReportedPresses = -1, lastReportedPresses2 = -1; unsigned long lastReportedEdges = 0xffffffff;
bool encAttached = false;
int newUs = 0, missUs = 0, newLidar = 0, missLidar = 0;
unsigned long lastNew = 0;
IntervalTimer hog[4];
int hogN = 0;
IntervalTimer isrTimer;
bool isrOn = false;
unsigned long ticks = 0, flips = 0, lastFlip = 0;   // ticks and flag are watched in ISR mode
bool flag = false;
volatile unsigned long isrCalls = 0, isrSwitches = 0;
volatile int isrDo1 = 0, isrMs = 0;

// Teensy pins, for raw reads and output readback (see me2110.cpp)
const int BTN_PIN[10] = { -1, 37, 2, 3, 27, 26, 1, 0, A0, A1 };
const int PIN_TRACK = 37;
const int M1_IN1 = 32, M1_IN2 = 28, M2_IN3 = 31, M2_IN4 = 30, M1_LED = 23, M2_LED = 22;
const int DIGI[5] = { -1, 7, 6, 5, 4 };

void encHandler() { robot.doEncoder(); }
void edgeISR() { edges++; }
void hogISR() {}

// ISR mode: library calls from an interrupt, once per ms, while loop() makes its own.
void isrCall() {
  if (++isrMs >= 200) { isrMs = 0; isrDo1 = !isrDo1; isrSwitches++; }
  robot.digital(1, isrDo1);
  robot.readButton(4);
  isrCalls += 2;
}

void say(const char *s) { Serial.println(s); }

void sayHello() {
  Serial.printf("HELLO ME2110-BENCH 1 lib=%s fast=%s tel=%d sdlog=%d built=%s_%s\n",
                ME2110_VERSION, BENCH_FAST_STR, ME2110_TELEMETRY, ME2110_SDLOG, __DATE__, __TIME__);
}

void reportOutputs(bool force) {
  char b[24];
  auto m = [](int a, int c) { return (a && !c) ? 'F' : (!a && c) ? 'R' : '0'; };
  snprintf(b, sizeof(b), "%c %c %d %d %d%d%d%d",
           m(digitalRead(M1_IN1), digitalRead(M1_IN2)), m(digitalRead(M2_IN3), digitalRead(M2_IN4)),
           digitalRead(M1_LED), digitalRead(M2_LED),
           digitalRead(DIGI[1]), digitalRead(DIGI[2]), digitalRead(DIGI[3]), digitalRead(DIGI[4]));
  if (force || strcmp(b, lastOut) != 0) {
    strcpy(lastOut, b);
    Serial.printf("O %lu %s\n", millis(), b);
  }
}

void reportRaw() {
  int t = digitalRead(PIN_TRACK) == LOW ? 1 : 0;
  if (t != lastTrack) { lastTrack = t; Serial.printf("T %lu %d\n", millis(), t); }
  if (pinSel >= 1 && pinSel <= 9) {
    int r = digitalRead(BTN_PIN[pinSel]) == LOW ? 1 : 0;
    if (r != lastRaw) { lastRaw = r; Serial.printf("W %lu %d %d\n", millis(), pinSel, r); }
  }
}

void isrStop() {
  if (!isrOn) return;
  isrTimer.end(); isrOn = false;
  robot.readPOT();                       // reports the interrupt's last change before the next one
  if (isrDo1) { isrDo1 = 0; isrSwitches++; robot.digital(1, 0); }
  Serial.printf("I %lu %lu %lu %lu %lu\n", millis(), ticks, flips, isrSwitches, isrCalls);
}

void isrStart() {
  if (isrOn) return;
  flips = 0; lastFlip = millis(); isrCalls = 0; isrSwitches = 0; isrDo1 = 0; isrMs = 0;
  if (!isrTimer.begin(isrCall, 1000)) { say("ERR no free timer"); return; }
  isrOn = true; outputsLive = true;
}

void allOff() {
  isrStop();
  for (int m = 1; m <= 2; m++) { motSpd[m] = 0; robot.moveMotor(m, 1, 0); }
  for (int d = 1; d <= 4; d++) { dout[d] = 0; robot.digital(d, 0); }
  outputsLive = false;
}

void detachEdge() { if (pinSel >= 1 && pinSel <= 9) detachInterrupt(digitalPinToInterrupt(BTN_PIN[pinSel])); }

void setMode(Mode m) {
  detachEdge();
  if (mode == M_OUT || mode == M_GATE || mode == M_FALLBACK || mode == M_TM || mode == M_ISR) allOff();
  mode = m;
  for (int i = 0; i < 10; i++) lastBtn[i] = -1;
  lastRaw = -1; lastTrack = -1; lastOut[0] = 0; lastEnc = 0x7fffffff;
  presses = 0; edges = 0; lastPressState = 0; presses2 = 0; lastPressState2 = 0; lastReportedPresses = -1; lastReportedPresses2 = -1; lastReportedEdges = 0xffffffff;
  pump = false;
  newUs = missUs = newLidar = missLidar = 0; lastNew = millis();
  if ((m == M_COUNT || m == M_TWICE) && pinSel >= 1 && pinSel <= 9) attachInterrupt(digitalPinToInterrupt(BTN_PIN[pinSel]), edgeISR, FALLING);
  if (m == M_ENC && !encAttached) {
    attachInterrupt(digitalPinToInterrupt(2), encHandler, CHANGE);
    attachInterrupt(digitalPinToInterrupt(3), encHandler, CHANGE);
    encAttached = true;
  }
  if (m == M_ISR) { robot.watch("ticks", ticks); robot.watch("flag", flag); }
  if (m == M_FALLBACK) {
    // Take every free IntervalTimer before competition mode starts, so the gate has to fall back.
    while (hogN < 4 && hog[hogN].begin(hogISR, 100000)) hogN++;
    Serial.printf("TM %d\n", hogN);
  }
  Serial.printf("OK MODE %s\n", MODE_NAMES[m]);
  if (m == M_OUT || m == M_GATE || m == M_FALLBACK || m == M_ISR) reportOutputs(true);
}

void command(char *c) {
  lastCmd = millis();
  char *a = strtok(c, " ");
  if (!a) return;
  if (!strcmp(a, "?")) {
    sayHello();
    return;
  }
  if (!strcmp(a, "HB")) return;
  if (!strcmp(a, "START")) {
    if (!started) { started = true; robot.readButton(1); }   // first library call: SD card check
    say("READY");
    return;
  }
  if (!strcmp(a, "RESTART")) { if (started) allOff(); say("OK RESTART"); Serial.flush(); delay(50); SCB_AIRCR = 0x05FA0004; return; }
  if (!started) { say("ERR send START first"); return; }
  int v1 = 0, v2 = 0, v3 = 0;
  char *b = strtok(nullptr, " "), *c2 = strtok(nullptr, " "), *d = strtok(nullptr, " ");
  if (b) v1 = atoi(b);
  if (c2) v2 = atoi(c2);
  if (d) v3 = atoi(d);
  if (!strcmp(a, "MODE") && b) {
    for (int i = 0; i <= M_TWICE; i++) if (!strcmp(b, MODE_NAMES[i])) { setMode((Mode)i); return; }
    say("ERR mode");
  }
  else if (!strcmp(a, "DEB")) { robot.debounceInputs(v1); say("OK DEB"); }
  else if (!strcmp(a, "SLOW")) { slowMs = constrain(v1, 0, 2000); say("OK SLOW"); }
  else if (!strcmp(a, "PIN")) { detachEdge(); pinSel = constrain(v1, 1, 9); lastRaw = -1; if (mode == M_COUNT || mode == M_TWICE) setMode(mode); say("OK PIN"); }
  else if (!strcmp(a, "SENS")) { senseUs = v1; senseLidar = v2; say("OK SENS"); }
  else if (!strcmp(a, "ZERO")) { presses = 0; presses2 = 0; edges = 0; encRef = robot.encoderCount(); lastEnc = 0x7fffffff; say("OK ZERO"); }
  else if (!strcmp(a, "M") && (v1 == 1 || v1 == 2)) { motDir[v1] = v2; motSpd[v1] = v3; outputsLive = true; robot.moveMotor(v1, v2, v3); }
  else if (!strcmp(a, "M")) { robot.moveMotor(v1, v2, v3); say("OK M ignored"); }   // argument check: out-of-range motor
  else if (!strcmp(a, "D") && v1 >= 1 && v1 <= 4) { dout[v1] = v2; outputsLive = true; robot.digital(v1, v2); }
  else if (!strcmp(a, "D")) { robot.digital(v1, v2); say("OK D ignored"); }        // argument check: out-of-range pin
  else if (!strcmp(a, "COMP")) { robot.competitionMode(v1 != 0); say("OK COMP"); }
  else if (!strcmp(a, "COMPLOOP")) { compLoop = v1 != 0; say("OK COMPLOOP"); }
  else if (!strcmp(a, "PUMP")) { pump = v1 != 0; say("OK PUMP"); }
  else if (!strcmp(a, "R")) { Serial.printf("R %d %d\n", pinSel, robot.readButton(pinSel)); }
  else if (!strcmp(a, "ISR") && mode == M_ISR) { if (v1) isrStart(); else { isrStop(); outputsLive = false; } say("OK ISR"); }
  else if (!strcmp(a, "TEL")) { telOn = v1 != 0; robot.telemetry(telOn); say("OK TEL"); }
  else say("ERR unknown");
}

void readCommands() {
  // A line starting with 0x1E is a telemetry command for the library: leave it unread while
  // telemetry is on. With telemetry off nothing else would read it, so drop it.
  while (Serial.available() > 0) {
    if (lineLen == 0 && Serial.peek() == 0x1E) {
      if (telOn) return;
      int ch;
      while ((ch = Serial.read()) >= 0 && ch != '\n') {}
      continue;
    }
    int ch = Serial.read();
    if (ch == '\n' || ch == '\r') { if (lineLen) { line[lineLen] = 0; lineLen = 0; command(line); } }
    else if (lineLen < (int)sizeof(line) - 1) line[lineLen++] = (char)ch;
  }
}

void setup() {
  Serial.begin(115200);
  for (int i = 0; i < 10; i++) lastBtn[i] = -1;
}

void loop() {
  readCommands();
  if (!started) {
    if (Serial.dtr() && millis() - lastHello >= 500) { lastHello = millis(); sayHello(); }
    return;
  }

  const unsigned long now = millis();
  if (outputsLive && now - lastCmd > 600) { allOff(); say("WD"); }

  switch (mode) {
    case M_IN: {
      for (int i = 1; i <= 9; i++) {
        if (encAttached && (i == 2 || i == 3)) continue;
        int v = robot.readButton(i);
        if (v != lastBtn[i]) { lastBtn[i] = v; Serial.printf("E %lu %d %d\n", now, i, v); }
      }
      if (senseUs) { unsigned long t0 = micros(); int cm = robot.readUltrasonic(); unsigned long dt = micros() - t0;
        static unsigned long lu = 0; if (now - lu >= 100) { lu = now; Serial.printf("U %lu %d %lu\n", now, cm, dt); } }
      if (senseLidar) { unsigned long t0 = micros(); int mm = robot.readLIDAR(); unsigned long dt = micros() - t0;
        static unsigned long ll = 0; if (now - ll >= 100) { ll = now; Serial.printf("L %lu %d %lu\n", now, mm, dt); } }
      if (now - lastSens >= 100) { lastSens = now; Serial.printf("S %lu %d %d\n", now, robot.readPOT(), robot.encoderCount() - (int)encRef); }
      break;
    }
    case M_COUNT: {
      int v = robot.readButton(pinSel);
      if (v && !lastPressState) presses++;
      lastPressState = v;
      unsigned long e = edges;
      if (presses != lastReportedPresses || e != lastReportedEdges) { lastReportedPresses = presses; lastReportedEdges = e; Serial.printf("C %d %lu\n", presses, e); }
      break;
    }
    case M_TWICE: {   // two reads of one input in the same pass, as in a sketch that checks a switch in two places
      int v1 = robot.readButton(pinSel);
      int v2 = robot.readButton(pinSel);
      if (v1 && !lastPressState) presses++;
      if (v2 && !lastPressState2) presses2++;
      lastPressState = v1; lastPressState2 = v2;
      unsigned long e = edges;
      if (presses != lastReportedPresses || presses2 != lastReportedPresses2 || e != lastReportedEdges) {
        lastReportedPresses = presses; lastReportedPresses2 = presses2; lastReportedEdges = e;
        Serial.printf("C %d %lu %d\n", presses, e, presses2);
      }
      break;
    }
    case M_RESYNC:
      reportRaw();   // no library call: the input is read only when the runner sends R
      break;
    case M_ENC: {
      long c = robot.encoderCount() - encRef;
      if (c != lastEnc && now - lastEncReport >= 100) { lastEnc = c; lastEncReport = now; Serial.printf("N %ld %d\n", c, robot.encoderDir()); }
      break;
    }
    case M_US: { unsigned long t0 = micros(); int cm = robot.readUltrasonic(); unsigned long dt = micros() - t0;
      static unsigned long lu = 0; if (now - lu >= 100) { lu = now; Serial.printf("U %lu %d %lu\n", now, cm, dt); } break; }
    case M_LIDAR: { unsigned long t0 = micros(); int mm = robot.readLIDAR(); unsigned long dt = micros() - t0;
      static unsigned long ll = 0; if (now - ll >= 100) { ll = now; Serial.printf("L %lu %d %lu\n", now, mm, dt); } break; }
    case M_NEW:   // the checks alone keep both sensors measuring; read only when one is new
      if (robot.ultrasonicReady()) { newUs++; if (robot.readUltrasonic() < 0) missUs++; }
      if (robot.lidarReady()) { newLidar++; if (robot.readLIDAR() < 0) missLidar++; }
      if (now - lastNew >= 1000) {
        lastNew = now;
        Serial.printf("G %lu %d %d %d %d\n", now, newUs, missUs, newLidar, missLidar);
        newUs = missUs = newLidar = missLidar = 0;
      }
      break;
    case M_OUT:
    case M_GATE:
    case M_TM:
      if (compLoop) robot.competitionMode(true);
      for (int m = 1; m <= 2; m++) robot.moveMotor(m, motDir[m], motSpd[m]);
      if (mode == M_TM) { robot.readButton(1); robot.readButton(4); robot.readPOT(); }
      reportRaw();
      reportOutputs(false);
      break;
    case M_ISR:   // the counter changes on every pass, the bool every 10 ms
      if (isrOn) {
        ticks++;
        if (now - lastFlip >= 10) { lastFlip = now; flag = !flag; flips++; }
      }
      robot.moveMotor(1, 1, 0);
      robot.readPOT();
      reportOutputs(false);
      break;
    case M_FALLBACK:
      if (pump) robot.moveMotor(1, motDir[1], motSpd[1]);
      for (int i = 4; i <= 9; i++) {   // switch reads while every timer is taken
        int v = robot.readButton(i);
        if (v != lastBtn[i]) { lastBtn[i] = v; Serial.printf("E %lu %d %d\n", now, i, v); }
      }
      reportRaw();
      reportOutputs(false);
      break;
    default: break;
  }

  passes++;
  if (now - lastPassReport >= 1000) { Serial.printf("P %lu\n", passes); passes = 0; lastPassReport = now; }
  if (slowMs) delay(slowMs);
}
