#pragma once
#include <Arduino.h>
#include "config.h"

// BLE HID composite device (keyboard report 1, mouse report 2) built on NimBLE-Arduino,
// plus a small telemetry GATT service that the companion app reads over Web Bluetooth.
namespace BleHid {

void begin();
bool connected();

void mouseMove(int dx, int dy);
void click(uint8_t buttons);
void keyTap(uint8_t hidKey);

// Telemetry for the companion app (no-ops when nobody is subscribed).
void publishFrame(const uint16_t raw[PAD_COUNT], uint8_t mask, uint8_t mode);
void publishCalib(const uint16_t base[PAD_COUNT], const uint16_t thr[PAD_COUNT]);

// Text command written by the app to the command characteristic, if any.
// Copies it into `out` and returns true once per command.
bool takeCommand(char* out, size_t len);

}  // namespace BleHid
