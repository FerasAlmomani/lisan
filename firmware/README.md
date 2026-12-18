# Firmware

ESP32 firmware for Lisan, built with PlatformIO and the Arduino framework.

> Prototype designed and built by our team during the INJAZ × MIT workshop (2025); this is an open-source rebuild of the firmware. The original workshop firmware is not available.

## What it does

- **Four touch pads** on ESP32 capacitive touch pins (or FSRs on ADC1, see `SENSOR_MODE`).
- **Auto-calibration** at boot: about 1.2 s of resting samples per pad, then baseline + threshold (the larger of a fraction of the baseline, a multiple of the measured noise, and a minimum delta), EMA filtering, hysteresis, 25 ms debounce and slow baseline drift tracking while idle.
- **Gesture engine**: single pads point; the flat press (both side pads) is the action key.

  | Gesture | Mouse | Arrows | Chess |
  |---|---|---|---|
  | Press a pad | move pointer, accelerating | arrow key, auto-repeat | arrow key, one per press |
  | Flat press, hold (≥ 450 ms) | left click | Space | Enter |
  | Flat press, double tap | right click | Enter | Escape |
  | Flat press, long (≥ 1.5 s) | next mode | next mode | next mode |

  A single tap of the flat press is ignored on purpose, so talking and swallowing do not click.
- **BLE HID composite device** (keyboard + mouse) on [NimBLE-Arduino](https://github.com/h2zero/NimBLE-Arduino), pinned to `2.6.0`. Pairs like any Bluetooth mouse; no driver.
- **Telemetry GATT service** for the companion app over Web Bluetooth.
- **Serial debug stream and commands** at 115200 baud.
- **Settings** saved to flash with `w`.

Everything tunable is in [`include/config.h`](include/config.h).

## Build and flash

```sh
pip install platformio     # or use the PlatformIO IDE extension
cd firmware
pio run                    # build
pio run -t upload          # flash over USB
pio device monitor         # serial console
```

Pinned versions: `platformio/espressif32@9.0.0`, `h2zero/NimBLE-Arduino@2.6.0`, board `esp32dev`.

Then pair **Lisan** from your computer's Bluetooth settings.

## Source layout

| File | Purpose |
|---|---|
| `include/config.h` | pins, sensing, gesture timings, mouse speed, actions per mode, UUIDs |
| `src/pads.*` | read, filter, calibrate, threshold, debounce |
| `src/gestures.*` | gesture engine (ported to `web/src/core/gestures.js` for the simulator) |
| `src/ble_hid.*` | NimBLE HID report map, mouse/keyboard reports, telemetry service |
| `src/main.cpp` | 100 Hz loop, serial protocol, settings |

## Serial protocol

Output lines:

```
# free text
D,<ms>,<raw0..3>,<base0..3>,<thr0..3>,<mask>,<mode>    50 Hz while streaming
E,gesture,<press|tap|double|hold|long>
E,key,0x52
E,click,left
E,mode,chess
```

Pad order is up, down, left, right. `mask` bit 0 is up. `mode` is 0 mouse, 1 arrows, 2 chess.

Commands (newline terminated; the same strings can be written to the BLE command characteristic):

| Command | Effect |
|---|---|
| `?` | status and help |
| `c` | recalibrate (tongue off the pads) |
| `m`, `M0`..`M2` | next mode, set mode |
| `s` | toggle the `D,` stream |
| `T<i>=<v>` | set pad *i*'s press threshold to reading *v* |
| `set <k> <v>` | `hold`, `long`, `gap`, `tap`, `speed`, `accel`, `max` |
| `+`, `-` | mouse speed |
| `w`, `x` | save settings to flash, clear saved settings |

## BLE telemetry service

| UUID | Properties | Payload |
|---|---|---|
| `4c495341-4e00-4000-8000-00000000a001` | service | |
| `...a002` | notify | `u16 raw[4]`, `u8 mask`, `u8 mode` (little-endian) |
| `...a003` | read, notify | `u16 baseline[4]`, `u16 threshold[4]` |
| `...a004` | write | text command, as above |
