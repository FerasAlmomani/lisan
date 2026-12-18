#include "gestures.h"

static const uint8_t ARROW_KEYS[PAD_COUNT] = {KEY_UP, KEY_DOWN, KEY_LEFT, KEY_RIGHT};
static const int8_t DIR[PAD_COUNT][2] = {{0, -1}, {0, 1}, {-1, 0}, {1, 0}};

void GestureEngine::reset() {
  chordActive_ = false;
  chordStart_ = 0;
  longFired_ = false;
  lastTapAt_ = 0;
  lockUntilRelease_ = false;
  for (uint8_t i = 0; i < PAD_COUNT; i++) {
    dirStart_[i] = 0;
    fired_[i] = false;
    nextRepeat_[i] = 0;
  }
  accX_ = accY_ = 0;
}

void GestureEngine::setMode(Mode m) {
  if (m >= MODE_COUNT || m == mode_) return;
  mode_ = m;
  reset();
  sink_.onMode(mode_);
}

void GestureEngine::runAction(uint8_t which) {
  const Action& a = ACTIONS[mode_][which];
  if (a.type == ACT_CLICK) sink_.onClick(a.code);
  else if (a.type == ACT_KEY) sink_.onKey(a.code);
}

void GestureEngine::update(uint8_t mask, uint32_t now) {
  const bool chord = (mask & CHORD_MASK) == CHORD_MASK;

  // After a chord, wait until the tongue lifts off completely.
  if (lockUntilRelease_) {
    if (mask == 0) lockUntilRelease_ = false;
    return;
  }

  if (chord) {
    if (!chordActive_) {
      chordActive_ = true;
      chordStart_ = now;
      longFired_ = false;
      for (uint8_t i = 0; i < PAD_COUNT; i++) {
        dirStart_[i] = 0;
        fired_[i] = false;
      }
      sink_.onGesture("press");
    }
    if (!longFired_ && now - chordStart_ >= params.longPressMs) {
      longFired_ = true;
      sink_.onGesture("long");
      mode_ = (Mode)((mode_ + 1) % MODE_COUNT);
      sink_.onMode(mode_);
    }
    return;
  }

  if (chordActive_) {
    chordActive_ = false;
    const uint32_t d = now - chordStart_;
    lockUntilRelease_ = mask != 0;
    if (longFired_) return;
    if (d >= params.holdMs) {
      sink_.onGesture("hold");
      runAction(0);
      lastTapAt_ = 0;
    } else if (d <= params.tapMaxMs) {
      if (lastTapAt_ && now - lastTapAt_ <= params.doubleTapGapMs) {
        sink_.onGesture("double");
        runAction(1);
        lastTapAt_ = 0;
      } else {
        // A single tap does nothing on purpose: speaking and swallowing brush the palate.
        sink_.onGesture("tap");
        lastTapAt_ = now;
      }
    }
    return;
  }

  float vx = 0, vy = 0;
  for (uint8_t i = 0; i < PAD_COUNT; i++) {
    const uint8_t bit = 1 << i;
    const bool isChordPad = (CHORD_MASK & bit) != 0;
    if (mask & bit) {
      if (!dirStart_[i]) dirStart_[i] = now ? now : 1;
      const uint32_t held = now - dirStart_[i];
      if (isChordPad && held < CHORD_WINDOW_MS) continue;
      if (mode_ == MODE_MOUSE) {
        const float v = min(params.maxSpeed, params.speed * (1.0f + params.accel * held / 1000.0f));
        vx += DIR[i][0] * v;
        vy += DIR[i][1] * v;
        fired_[i] = true;
      } else if (!fired_[i]) {
        fired_[i] = true;
        nextRepeat_[i] = now + REPEAT_DELAY_MS;
        sink_.onKey(ARROW_KEYS[i]);
      } else if (mode_ == MODE_ARROWS && (int32_t)(now - nextRepeat_[i]) >= 0) {
        nextRepeat_[i] += REPEAT_INTERVAL_MS;
        sink_.onKey(ARROW_KEYS[i]);
      }
    } else if (dirStart_[i]) {
      // Quick side-pad tap that ended inside the chord window still counts as one step.
      if (!fired_[i]) {
        if (mode_ == MODE_MOUSE) {
          vx += DIR[i][0] * params.speed;
          vy += DIR[i][1] * params.speed;
        } else {
          sink_.onKey(ARROW_KEYS[i]);
        }
      }
      dirStart_[i] = 0;
      fired_[i] = false;
    }
  }

  if (vx != 0 || vy != 0) {
    accX_ += vx;
    accY_ += vy;
    const int dx = (int)accX_;
    const int dy = (int)accY_;
    accX_ -= dx;
    accY_ -= dy;
    if (dx || dy) sink_.onMove(dx, dy);
  }
}
