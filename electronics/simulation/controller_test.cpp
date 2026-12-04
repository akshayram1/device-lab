#include <cassert>
#include <cstdint>
#include <cstdio>

#include "../firmware/motion_lamp/controller.h"

using namespace motion_lamp;

int main() {
  Controller lamp(0);
  assert(!lamp.update(59999, true, 70));     // PIR warm-up
  assert(!lamp.update(60000, true, 1700));   // Daylight and motion
  assert(!lamp.update(60025, true, 900));    // Hysteresis starts in daylight
  assert(!lamp.update(60050, false, 70));    // Dark room with no motion
  assert(lamp.update(60075, true, 900));     // Hysteresis retains darkness
  assert(lamp.update(100000, false, 1700));  // Light from lamp hits LDR
  assert(lamp.update(140000, true, 1700));   // New PIR activity extends timer
  assert(lamp.update(259999, false, 1700));
  assert(!lamp.update(260000, false, 1700));  // Exact timeout
  assert(!lamp.update(260025, true, 1700));  // Daylight remains locked out
  assert(lamp.update(260050, true, 70));     // Reactivates in darkness

  Controller rollover(UINT32_MAX - 60001);
  assert(!rollover.update(UINT32_MAX - 2, true, 70));
  assert(rollover.update(UINT32_MAX - 1, true, 70));
  assert(rollover.update(119997, false, 1700));
  assert(!rollover.update(119998, false, 1700));
  std::puts("Controller assertions passed, including 32-bit timer rollover");
}
