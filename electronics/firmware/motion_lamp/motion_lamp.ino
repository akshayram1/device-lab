#include <Arduino.h>

#include "controller.h"

using namespace motion_lamp;

Controller controller(0);
bool output_on = false;

void setup() {
  pinMode(kLampPin, OUTPUT);
  digitalWrite(kLampPin, LOW);
  pinMode(kMotionPin, INPUT_PULLDOWN);
  analogSetPinAttenuation(kAmbientPin, ADC_11db);
}

void loop() {
  // Average four calibrated readings across the same sample window.
  uint32_t ambient_sum = 0;
  for (int sample = 0; sample < 4; ++sample) {
    ambient_sum += analogReadMilliVolts(kAmbientPin);
  }
  const bool motion = digitalRead(kMotionPin) == HIGH;
  const bool next_output = controller.update(millis(), motion, ambient_sum / 4);
  if (next_output != output_on) {
    digitalWrite(kLampPin, next_output ? HIGH : LOW);
    output_on = next_output;
  }
  delay(kSampleMs);
}
