#include "pads.h"

void Pads::begin() {
#if SENSOR_MODE == SENSOR_FSR
  analogReadResolution(12);
  for (uint8_t i = 0; i < PAD_COUNT; i++) pinMode(PAD_PINS[i], INPUT);
#endif
}

uint32_t Pads::readPin(uint8_t i) {
#if SENSOR_MODE == SENSOR_TOUCH
  return touchRead(PAD_PINS[i]);
#else
  return analogRead(PAD_PINS[i]);
#endif
}

void Pads::calibrate() {
  float sum[PAD_COUNT] = {0};
  float minV[PAD_COUNT];
  float maxV[PAD_COUNT];
  for (uint8_t i = 0; i < PAD_COUNT; i++) {
    minV[i] = 1e9f;
    maxV[i] = -1e9f;
  }
  for (uint16_t n = 0; n < CAL_SAMPLES; n++) {
    for (uint8_t i = 0; i < PAD_COUNT; i++) {
      const float v = (float)readPin(i);
      sum[i] += v;
      minV[i] = min(minV[i], v);
      maxV[i] = max(maxV[i], v);
    }
    delay(CAL_SAMPLE_MS);
  }
  for (uint8_t i = 0; i < PAD_COUNT; i++) {
    const float mean = sum[i] / CAL_SAMPLES;
    const float noise = max(mean - minV[i], maxV[i] - mean);
    baseline_[i] = mean;
    filtered_[i] = mean;
    // FSRs rest near zero, so a ratio of the baseline is meaningless there; noise and MIN_DELTA rule.
    const float ratio = (kPolarity > 0) ? mean * TOUCH_RATIO : 0.0f;
    delta_[i] = max(max(ratio, noise * NOISE_MULT), (float)MIN_DELTA);
    state_[i] = candidate_[i] = false;
  }
  mask_ = 0;
}

void Pads::setThreshold(uint8_t i, float absolute) {
  if (i < PAD_COUNT) setDelta(i, kPolarity * (baseline_[i] - absolute));
}

void Pads::setDelta(uint8_t i, float d) {
  if (i < PAD_COUNT) delta_[i] = max(d, (float)MIN_DELTA);
}

uint8_t Pads::update(uint32_t now) {
  uint8_t mask = 0;
  for (uint8_t i = 0; i < PAD_COUNT; i++) {
    filtered_[i] += ((float)readPin(i) - filtered_[i]) * FILTER_ALPHA;
    const float d = kPolarity * (baseline_[i] - filtered_[i]);
    // Hysteresis: easier to stay pressed than to become pressed.
    const bool want = state_[i] ? d > delta_[i] * HYSTERESIS : d > delta_[i];
    if (want != candidate_[i]) {
      candidate_[i] = want;
      candidateSince_[i] = now;
    }
    if (candidate_[i] != state_[i] && now - candidateSince_[i] >= DEBOUNCE_MS) {
      state_[i] = candidate_[i];
    }
    // Track slow drift only while clearly idle.
    if (!state_[i] && !candidate_[i] && fabsf(d) < delta_[i] * 0.5f) {
      baseline_[i] += (filtered_[i] - baseline_[i]) * DRIFT_ALPHA;
    }
    if (state_[i]) mask |= (1 << i);
  }
  mask_ = mask;
  return mask;
}
