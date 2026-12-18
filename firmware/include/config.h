// Lisan firmware configuration.
// Everything you are likely to tune lives here. The companion app's gesture tester
// can export the timing and speed values below.
#pragma once
#include <stdint.h>

// ---------------------------------------------------------------- device
#define DEVICE_NAME        "Lisan"
#define DEVICE_MANUFACTURER "Lisan open source"
#define SERIAL_BAUD        115200
#define LOOP_INTERVAL_MS   10      // 100 Hz sensing / gesture / HID loop
#define STREAM_INTERVAL_MS 20      // 50 Hz debug frames (serial "D," lines and BLE telemetry)
#define STREAM_ON_BOOT     1       // 1 = print D lines from boot (the companion app reads them)

// ---------------------------------------------------------------- sensing
// SENSOR_TOUCH: ESP32 capacitive touch pins. Reading DROPS when the tongue touches the pad.
// SENSOR_FSR:   force-sensing resistors on ADC1 pins. Reading RISES with pressure.
#define SENSOR_TOUCH 0
#define SENSOR_FSR   1
#define SENSOR_MODE  SENSOR_TOUCH

#define PAD_COUNT 4
// Pad order everywhere: UP, DOWN, LEFT, RIGHT.
#if SENSOR_MODE == SENSOR_TOUCH
// GPIO4 = T0, GPIO27 = T7, GPIO33 = T8, GPIO32 = T9 (avoids the strapping pins 2, 12 and 15).
static const uint8_t PAD_PINS[PAD_COUNT] = {4, 27, 33, 32};
#else
// ADC1 only (ADC2 is unavailable while the radio is on). 10 kΩ pull-down on each.
static const uint8_t PAD_PINS[PAD_COUNT] = {32, 33, 34, 35};
#endif

#define CAL_SAMPLES        80      // samples per pad for the resting baseline
#define CAL_SAMPLE_MS      15      // gap between calibration samples (~1.2 s total)
#define TOUCH_RATIO        0.25f   // threshold sits this fraction of the baseline away from it...
#define NOISE_MULT         4.0f    // ...or this many times the resting noise, whichever is larger...
#define MIN_DELTA          6       // ...and never closer than this many counts
#define HYSTERESIS         0.70f   // release when the reading recovers past this fraction of the delta
#define DEBOUNCE_MS        25      // a state change must hold this long
#define FILTER_ALPHA       0.40f   // EMA on raw readings
#define DRIFT_ALPHA        0.002f  // slow baseline tracking while idle (saliva, temperature)

// ---------------------------------------------------------------- gestures
// The "flat press" (both side pads together) is the action key.
#define CHORD_MASK         ((1 << 2) | (1 << 3))
#define CHORD_WINDOW_MS    70      // a side pad waits this long for its partner before acting alone
#define TAP_MAX_MS         300     // flat press shorter than this = tap (single taps are ignored)
#define HOLD_MS            450     // flat press held this long (and released) = hold
#define LONG_PRESS_MS      1500    // flat press held this long = switch mode
#define DOUBLE_TAP_GAP_MS  380     // second tap within this gap = double tap

// Arrow mode auto-repeat
#define REPEAT_DELAY_MS    400
#define REPEAT_INTERVAL_MS 110

// Mouse mode: pixels per 10 ms tick = min(MAX, SPEED * (1 + ACCEL * seconds_held))
#define MOUSE_SPEED        3
#define MOUSE_ACCEL        2.0
#define MOUSE_MAX_SPEED    16

// ---------------------------------------------------------------- actions
enum Mode : uint8_t { MODE_MOUSE = 0, MODE_ARROWS = 1, MODE_CHESS = 2, MODE_COUNT = 3 };
#define DEFAULT_MODE MODE_MOUSE

// HID usage IDs (keyboard page) and mouse buttons
#define KEY_ENTER  0x28
#define KEY_ESC    0x29
#define KEY_SPACE  0x2C
#define KEY_RIGHT  0x4F
#define KEY_LEFT   0x50
#define KEY_DOWN   0x51
#define KEY_UP     0x52
#define MOUSE_LEFT  0x01
#define MOUSE_RIGHT 0x02

enum ActionType : uint8_t { ACT_NONE, ACT_CLICK, ACT_KEY };
struct Action {
  ActionType type;
  uint8_t code;
};

// [mode][0 = hold, 1 = double tap]
static const Action ACTIONS[MODE_COUNT][2] = {
    {{ACT_CLICK, MOUSE_LEFT}, {ACT_CLICK, MOUSE_RIGHT}},  // mouse
    {{ACT_KEY, KEY_SPACE}, {ACT_KEY, KEY_ENTER}},         // arrows
    {{ACT_KEY, KEY_ENTER}, {ACT_KEY, KEY_ESC}},           // chess (chess.com keyboard play)
};

// ---------------------------------------------------------------- BLE telemetry (for Web Bluetooth)
#define TELEMETRY_SERVICE_UUID "4c495341-4e00-4000-8000-00000000a001"
#define TELEMETRY_FRAME_UUID   "4c495341-4e00-4000-8000-00000000a002"
#define TELEMETRY_CALIB_UUID   "4c495341-4e00-4000-8000-00000000a003"
#define TELEMETRY_CMD_UUID     "4c495341-4e00-4000-8000-00000000a004"
