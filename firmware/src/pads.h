#pragma once
#include <Arduino.h>
#include "config.h"

// Four tongue pads: read, filter, auto-calibrate, threshold with hysteresis, debounce.
class Pads {
 public:
  void begin();
  // Blocks for ~CAL_SAMPLES * CAL_SAMPLE_MS. Keep the tongue off the pads.
  void calibrate();
  // Returns a bitmask of pressed pads (bit 0 = UP ... bit 3 = RIGHT).
  uint8_t update(uint32_t now);

  float raw(uint8_t i) const { return filtered_[i]; }
  float baseline(uint8_t i) const { return baseline_[i]; }
  float delta(uint8_t i) const { return delta_[i]; }
  // Absolute reading at which the pad counts as pressed.
  float threshold(uint8_t i) const { return baseline_[i] - kPolarity * delta_[i]; }
  void setThreshold(uint8_t i, float absolute);
  void setDelta(uint8_t i, float d);
  uint8_t mask() const { return mask_; }

 private:
  static uint32_t readPin(uint8_t i);
#if SENSOR_MODE == SENSOR_TOUCH
  static constexpr float kPolarity = 1.0f;   // touch: value drops when pressed
#else
  static constexpr float kPolarity = -1.0f;  // FSR: value rises when pressed
#endif
  float filtered_[PAD_COUNT] = {0};
  float baseline_[PAD_COUNT] = {0};
  float delta_[PAD_COUNT] = {0};
  bool state_[PAD_COUNT] = {false};
  bool candidate_[PAD_COUNT] = {false};
  uint32_t candidateSince_[PAD_COUNT] = {0};
  uint8_t mask_ = 0;
};
