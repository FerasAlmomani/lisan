#pragma once
#include <Arduino.h>
#include "config.h"

// Where gestures go: the BLE HID device, plus serial logging.
class GestureSink {
 public:
  virtual ~GestureSink() = default;
  virtual void onMove(int dx, int dy) = 0;
  virtual void onKey(uint8_t hidKey) = 0;
  virtual void onClick(uint8_t buttons) = 0;
  virtual void onMode(Mode mode) = 0;
  virtual void onGesture(const char* name) = 0;
};

struct GestureParams {
  uint16_t tapMaxMs = TAP_MAX_MS;
  uint16_t holdMs = HOLD_MS;
  uint16_t longPressMs = LONG_PRESS_MS;
  uint16_t doubleTapGapMs = DOUBLE_TAP_GAP_MS;
  float speed = MOUSE_SPEED;
  float accel = MOUSE_ACCEL;
  float maxSpeed = MOUSE_MAX_SPEED;
};

// Turns the debounced pad mask into mouse moves, key taps, clicks and mode switches.
// web/src/core/gestures.js is a line-for-line port used by the simulator.
class GestureEngine {
 public:
  explicit GestureEngine(GestureSink& sink) : sink_(sink) {}
  void update(uint8_t mask, uint32_t now);
  void setMode(Mode m);
  void nextMode() { setMode((Mode)((mode_ + 1) % MODE_COUNT)); }
  Mode mode() const { return mode_; }
  GestureParams params;
  void reset();

 private:
  void runAction(uint8_t which);  // 0 = hold, 1 = double tap
  GestureSink& sink_;
  Mode mode_ = DEFAULT_MODE;
  bool chordActive_ = false;
  uint32_t chordStart_ = 0;
  bool longFired_ = false;
  uint32_t lastTapAt_ = 0;
  bool lockUntilRelease_ = false;
  uint32_t dirStart_[PAD_COUNT] = {0};
  bool fired_[PAD_COUNT] = {false};
  uint32_t nextRepeat_[PAD_COUNT] = {0};
  float accX_ = 0, accY_ = 0;
};
