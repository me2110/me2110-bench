// Pulse_Generator.ino
// Bench helper for me2110 firmware tests. Runs on a SECOND Teensy, not the robot.
// Imitates a switch to ground: 200 closures of 10 ms, 500 ms apart.
//
// The robot's switch inputs use INPUT_PULLUP and read a press when the pin is
// pulled LOW. This sketch leaves PULSE_PIN floating (INPUT) between pulses, so
// the robot's own pull-up holds the line HIGH, then drives it LOW for 10 ms.
// It never drives the line HIGH, so the two boards never fight.
//
// Wiring (robot driver board):
//   Generator pin 2  -> connector #8, SCK pin (input 4, Teensy D27)
//   Generator GND    -> robot GND (connector #8 has no ground pin; use the GND
//                       pin on connector #7 Encoder or #11 Analog)
//   Use a 3.3 V board. Teensy 4.1 pins are not 5 V tolerant.
//
// Starts 5 s after power-up, which leaves time to close the track.
// LED on while pulsing, fast blink when done. Press the program button to rerun.

const int PULSE_PIN   = 2;
const int PULSE_COUNT = 200;
const int PULSE_MS    = 10;
const int PERIOD_MS   = 500;

void openSwitch() { pinMode(PULSE_PIN, INPUT); }            // floating: robot pull-up reads HIGH
void closeSwitch() { digitalWrite(PULSE_PIN, LOW); pinMode(PULSE_PIN, OUTPUT); }  // switch closed

void setup() {
  openSwitch();
  pinMode(LED_BUILTIN, OUTPUT);
  Serial.begin(115200);

  delay(5000);
  digitalWrite(LED_BUILTIN, HIGH);

  for (int i = 1; i <= PULSE_COUNT; i++) {
    elapsedMillis t;
    closeSwitch();
    delayMicroseconds(PULSE_MS * 1000);
    openSwitch();
    Serial.println(i);
    while (t < (unsigned long)PERIOD_MS) { }
  }

  digitalWrite(LED_BUILTIN, LOW);
  Serial.println("done: 200 closures sent");
}

void loop() {
  digitalWrite(LED_BUILTIN, !digitalRead(LED_BUILTIN));
  delay(100);
}
