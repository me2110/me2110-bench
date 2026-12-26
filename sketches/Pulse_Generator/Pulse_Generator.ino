// Pulse_Generator.ino
// Bench helper for me2110 firmware tests. Runs on a second board, not the robot:
// another Teensy, or any Arduino (Uno, Nano, Mega).
// Imitates a switch to ground: 200 closures, 500 ms apart, 10 ms or 25 ms long.
//
// Pulse length, chosen by a jumper read at power-up:
//   pin 3 open             10 ms   D.4: SD_Pulse_Count and the bench firmware with no filter
//   pin 3 jumpered to GND  25 ms   C.12, C.20: the 15 ms debounce window ignores anything 15 ms or
//                                  shorter, so 10 ms pulses count 0 there by design
// On a generator Teensy seated in a driver board, pin 3 is ENCB on its connector #7, between
// GND and ENCA: a jumper from ENCB to GND selects 25 ms.
//
// The robot's switch inputs use INPUT_PULLUP and read a press when the pin is pulled LOW. This
// sketch leaves PULSE_PIN floating (INPUT) between pulses, so the robot's own pull-up holds the
// line HIGH, then drives it LOW for one pulse. It never drives the line HIGH, so the two boards
// never fight, and a 5 V Arduino is safe here. Do not change openSwitch() to write HIGH.
//
// Wiring (robot driver board):
//   Generator PULSE_PIN -> robot connector #8, SCK1 pin (top pin; input 4, D27)
//   Generator GND       -> robot connector #7, GND pin (top pin). #8 has no ground pin;
//                          switches on #8 take ground from #7.
//   These are the same two places the input 4 switch was wired.
// Generator Teensy seated in a driver board: pin 2 is ENCA on that board's connector #7
// (top to bottom: GND, ENCB, ENCA, 3.3V). Power that board from 12 V on its #2 with #3 ON: the
// course boards take the Teensy's power from #2, and USB carries data only. Any other reachable
// pin works too: change PULSE_PIN. Avoid pin 13 on an Uno (the bootloader blinks it).
//
// Starts 5 s after power-up, which leaves time to close the track. The LED blinks once for
// 10 ms pulses or twice for 25 ms, stays on while pulsing, and blinks fast when done.
// Press the program or reset button to run again.

const int PULSE_PIN   = 2;
const int WIDTH_PIN   = 3;
const int PULSE_COUNT = 200;
const int PERIOD_MS   = 500;

void openSwitch()  { pinMode(PULSE_PIN, INPUT); }                                      // floating
void closeSwitch() { digitalWrite(PULSE_PIN, LOW); pinMode(PULSE_PIN, OUTPUT); }       // closed

void setup() {
  openSwitch();
  pinMode(WIDTH_PIN, INPUT_PULLUP);
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.begin(9600);
  delay(20);
  const int pulseMs = digitalRead(WIDTH_PIN) == LOW ? 25 : 10;
  Serial.print("Pulse length ms: ");
  Serial.println(pulseMs);
  for (int i = 0; i < (pulseMs == 25 ? 2 : 1); i++) {
    digitalWrite(LED_BUILTIN, HIGH); delay(250); digitalWrite(LED_BUILTIN, LOW); delay(250);
  }

  delay(4000);
  digitalWrite(LED_BUILTIN, HIGH);

  for (int i = 1; i <= PULSE_COUNT; i++) {
    unsigned long t0 = millis();
    closeSwitch();
    delay(pulseMs);
    openSwitch();
    Serial.println(i);
    while (millis() - t0 < (unsigned long)PERIOD_MS) { }
  }

  digitalWrite(LED_BUILTIN, LOW);
  Serial.println("done: 200 closures sent");
}

void loop() {
  digitalWrite(LED_BUILTIN, !digitalRead(LED_BUILTIN));
  delay(100);
}
