// Lisan: tongue-controlled BLE assistive controller.
//
// Prototype designed and built by our team during the INJAZ × MIT workshop (2025);
// this is an open-source rebuild of the firmware. Not a medical device.
//
// Loop at 100 Hz: read pads -> debounce -> gestures -> BLE HID mouse/keyboard.
// Serial (115200) prints a debug stream the companion app understands and accepts
// commands; send "?" for the list.

#include <Arduino.h>
#include <Preferences.h>

#include "ble_hid.h"
#include "config.h"
#include "gestures.h"
#include "pads.h"

static Pads pads;
static Preferences prefs;
static bool streamOn = STREAM_ON_BOOT;
static const char* const MODE_NAMES[MODE_COUNT] = {"mouse", "arrows", "chess"};

// Sends gestures to BLE HID and mirrors them on serial as "E," lines.
class Output : public GestureSink {
 public:
  void onMove(int dx, int dy) override { BleHid::mouseMove(dx, dy); }
  void onKey(uint8_t k) override {
    BleHid::keyTap(k);
    Serial.printf("E,key,0x%02X\n", k);
  }
  void onClick(uint8_t b) override {
    BleHid::click(b);
    Serial.printf("E,click,%s\n", b == MOUSE_RIGHT ? "right" : "left");
  }
  void onMode(Mode m) override { Serial.printf("E,mode,%s\n", MODE_NAMES[m]); }
  void onGesture(const char* name) override { Serial.printf("E,gesture,%s\n", name); }
};

static Output output;
static GestureEngine engine(output);

static void publishCalibration() {
  uint16_t base[PAD_COUNT], thr[PAD_COUNT];
  for (uint8_t i = 0; i < PAD_COUNT; i++) {
    base[i] = (uint16_t)lroundf(pads.baseline(i));
    thr[i] = (uint16_t)lroundf(max(0.0f, pads.threshold(i)));
  }
  BleHid::publishCalib(base, thr);
  Serial.printf("# baseline %u %u %u %u  threshold %u %u %u %u\n", base[0], base[1], base[2], base[3], thr[0],
                thr[1], thr[2], thr[3]);
}

// Saved settings: per-pad press deltas and gesture timings (written with "w").
static void loadSettings() {
  prefs.begin("lisan", true);
  if (prefs.getBool("saved", false)) {
    for (uint8_t i = 0; i < PAD_COUNT; i++) {
      char key[4] = {'d', (char)('0' + i), 0};
      const float d = prefs.getFloat(key, 0);
      if (d > 0) pads.setDelta(i, d);
    }
    engine.params.holdMs = prefs.getUShort("hold", HOLD_MS);
    engine.params.longPressMs = prefs.getUShort("long", LONG_PRESS_MS);
    engine.params.doubleTapGapMs = prefs.getUShort("gap", DOUBLE_TAP_GAP_MS);
    engine.params.tapMaxMs = prefs.getUShort("tap", TAP_MAX_MS);
    engine.params.speed = prefs.getFloat("speed", MOUSE_SPEED);
    engine.params.accel = prefs.getFloat("accel", MOUSE_ACCEL);
    Serial.println("# loaded saved thresholds and timings");
  }
  prefs.end();
}

static void saveSettings() {
  prefs.begin("lisan", false);
  for (uint8_t i = 0; i < PAD_COUNT; i++) {
    char key[4] = {'d', (char)('0' + i), 0};
    prefs.putFloat(key, pads.delta(i));
  }
  prefs.putUShort("hold", engine.params.holdMs);
  prefs.putUShort("long", engine.params.longPressMs);
  prefs.putUShort("gap", engine.params.doubleTapGapMs);
  prefs.putUShort("tap", engine.params.tapMaxMs);
  prefs.putFloat("speed", engine.params.speed);
  prefs.putFloat("accel", engine.params.accel);
  prefs.putBool("saved", true);
  prefs.end();
  Serial.println("# saved");
}

static void printHelp() {
  Serial.println("# Lisan commands:");
  Serial.println("#   ?            status and help");
  Serial.println("#   c            recalibrate (keep the tongue off the pads)");
  Serial.println("#   m / M<n>     next mode / set mode (0 mouse, 1 arrows, 2 chess)");
  Serial.println("#   s            toggle the D, debug stream");
  Serial.println("#   T<i>=<v>     set pad i press threshold to reading v");
  Serial.println("#   set <k> <v>  k = hold | long | gap | tap | speed | accel | max");
  Serial.println("#   + / -        mouse speed up / down");
  Serial.println("#   w / x        save settings to flash / clear saved settings");
  Serial.printf("# mode=%s ble=%s stream=%d speed=%.1f accel=%.2f hold=%u long=%u gap=%u\n", MODE_NAMES[engine.mode()],
                BleHid::connected() ? "connected" : "advertising", streamOn, engine.params.speed, engine.params.accel,
                engine.params.holdMs, engine.params.longPressMs, engine.params.doubleTapGapMs);
  publishCalibration();
}

static void handleCommand(char* line) {
  while (*line == ' ') line++;
  size_t n = strlen(line);
  while (n && (line[n - 1] == '\r' || line[n - 1] == '\n' || line[n - 1] == ' ')) line[--n] = '\0';
  if (!n) return;

  if (!strcmp(line, "?")) {
    printHelp();
  } else if (!strcmp(line, "c")) {
    Serial.println("# calibrating, keep the tongue off the pads");
    pads.calibrate();
    publishCalibration();
  } else if (!strcmp(line, "m")) {
    engine.nextMode();
  } else if (line[0] == 'M' && n == 2) {
    engine.setMode((Mode)(line[1] - '0'));
  } else if (!strcmp(line, "s")) {
    streamOn = !streamOn;
  } else if (line[0] == 'T' && n > 3 && line[2] == '=') {
    pads.setThreshold(line[1] - '0', atof(line + 3));
    publishCalibration();
  } else if (!strncmp(line, "set ", 4)) {
    char key[12] = {0};
    float v = 0;
    if (sscanf(line + 4, "%11s %f", key, &v) == 2) {
      GestureParams& p = engine.params;
      if (!strcmp(key, "hold")) p.holdMs = (uint16_t)v;
      else if (!strcmp(key, "long")) p.longPressMs = (uint16_t)v;
      else if (!strcmp(key, "gap")) p.doubleTapGapMs = (uint16_t)v;
      else if (!strcmp(key, "tap")) p.tapMaxMs = (uint16_t)v;
      else if (!strcmp(key, "speed")) p.speed = v;
      else if (!strcmp(key, "accel")) p.accel = v;
      else if (!strcmp(key, "max")) p.maxSpeed = v;
      else Serial.printf("# unknown setting %s\n", key);
    }
  } else if (!strcmp(line, "+")) {
    engine.params.speed = min(engine.params.speed + 0.5f, 12.0f);
  } else if (!strcmp(line, "-")) {
    engine.params.speed = max(engine.params.speed - 0.5f, 0.5f);
  } else if (!strcmp(line, "w")) {
    saveSettings();
  } else if (!strcmp(line, "x")) {
    prefs.begin("lisan", false);
    prefs.clear();
    prefs.end();
    Serial.println("# cleared saved settings");
  } else {
    Serial.printf("# unknown command: %s (send ? for help)\n", line);
  }
}

static void pollSerial() {
  static char buf[64];
  static size_t len = 0;
  while (Serial.available()) {
    const char ch = (char)Serial.read();
    if (ch == '\n' || ch == '\r') {
      buf[len] = '\0';
      if (len) handleCommand(buf);
      len = 0;
    } else if (len < sizeof(buf) - 1) {
      buf[len++] = ch;
    }
  }
  char cmd[64];
  if (BleHid::takeCommand(cmd, sizeof(cmd))) handleCommand(cmd);
}

static void stream(uint32_t now) {
  uint16_t raw[PAD_COUNT];
  for (uint8_t i = 0; i < PAD_COUNT; i++) raw[i] = (uint16_t)lroundf(pads.raw(i));
  BleHid::publishFrame(raw, pads.mask(), engine.mode());
  if (!streamOn) return;
  // D,ms,raw0..3,base0..3,thr0..3,mask,mode
  Serial.printf("D,%lu,%u,%u,%u,%u,%.0f,%.0f,%.0f,%.0f,%.0f,%.0f,%.0f,%.0f,%u,%u\n", (unsigned long)now, raw[0],
                raw[1], raw[2], raw[3], pads.baseline(0), pads.baseline(1), pads.baseline(2), pads.baseline(3),
                pads.threshold(0), pads.threshold(1), pads.threshold(2), pads.threshold(3), pads.mask(),
                engine.mode());
}

void setup() {
  Serial.begin(SERIAL_BAUD);
  delay(200);
  Serial.println("# Lisan: tongue-controlled BLE assistive controller");
  Serial.println("# calibrating, keep the tongue off the pads");
  pads.begin();
  pads.calibrate();
  loadSettings();
  BleHid::begin();
  publishCalibration();
  Serial.printf("# advertising as \"%s\", mode=%s. Send ? for commands.\n", DEVICE_NAME, MODE_NAMES[engine.mode()]);
}

void loop() {
  static uint32_t lastTick = 0;
  static uint32_t lastStream = 0;
  const uint32_t now = millis();
  pollSerial();
  if (now - lastTick < LOOP_INTERVAL_MS) return;
  lastTick = now;

  const uint8_t mask = pads.update(now);
  engine.update(mask, now);

  if (now - lastStream >= STREAM_INTERVAL_MS) {
    lastStream = now;
    stream(now);
  }
}
