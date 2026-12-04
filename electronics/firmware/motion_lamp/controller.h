#pragma once

#include <stdint.h>

namespace motion_lamp {

constexpr uint8_t kAmbientPin = 4;
constexpr uint8_t kMotionPin = 7;
constexpr uint8_t kLampPin = 10;
constexpr uint16_t kDarkThresholdMv = 800;
constexpr uint16_t kBrightThresholdMv = 1000;
constexpr uint32_t kWarmupMs = 60000;
constexpr uint32_t kHoldMs = 120000;
constexpr uint32_t kSampleMs = 25;

class Controller {
 public:
  explicit Controller(uint32_t boot_ms) : boot_ms_(boot_ms) {}

  bool update(uint32_t now_ms, bool motion, uint16_t ambient_mv) {
    if (!ready_) {
      ready_ = now_ms - boot_ms_ >= kWarmupMs;
      if (!ready_) return false;
    }

    if (on_) {
      // The lamp can illuminate the LDR. Ambient only gates activation.
      if (motion) last_motion_ms_ = now_ms;
      if (now_ms - last_motion_ms_ < kHoldMs) return true;
      on_ = false;
      dark_ = false;
    }

    if (ambient_mv <= kDarkThresholdMv) dark_ = true;
    if (ambient_mv >= kBrightThresholdMv) dark_ = false;
    if (motion && dark_) {
      last_motion_ms_ = now_ms;
      on_ = true;
    }
    return on_;
  }

 private:
  const uint32_t boot_ms_;
  uint32_t last_motion_ms_ = 0;
  bool ready_ = false;
  bool dark_ = false;
  bool on_ = false;
};

}  // namespace motion_lamp
