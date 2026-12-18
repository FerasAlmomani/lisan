#include "ble_hid.h"

#include <NimBLEDevice.h>
#include <NimBLEHIDDevice.h>

#include <algorithm>

namespace {

constexpr uint8_t REPORT_KEYBOARD = 1;
constexpr uint8_t REPORT_MOUSE = 2;
constexpr uint16_t APPEARANCE_HID_GENERIC = 0x03C0;

// Keyboard (report 1): modifiers, reserved, 6 keys. Mouse (report 2): 3 buttons, X, Y, wheel.
const uint8_t REPORT_MAP[] = {
    0x05, 0x01,  // Usage Page (Generic Desktop)
    0x09, 0x06,  // Usage (Keyboard)
    0xA1, 0x01,  // Collection (Application)
    0x85, REPORT_KEYBOARD,
    0x05, 0x07,  //   Usage Page (Key Codes)
    0x19, 0xE0, 0x29, 0xE7,  // Usage Min/Max (modifiers)
    0x15, 0x00, 0x25, 0x01,  // Logical 0..1
    0x75, 0x01, 0x95, 0x08,  // 8 x 1 bit
    0x81, 0x02,              // Input (Data, Var, Abs)
    0x95, 0x01, 0x75, 0x08,  // 1 x 8 bit reserved
    0x81, 0x01,              // Input (Const)
    0x95, 0x06, 0x75, 0x08,  // 6 x 8 bit keys
    0x15, 0x00, 0x25, 0x65,
    0x05, 0x07, 0x19, 0x00, 0x29, 0x65,
    0x81, 0x00,              // Input (Data, Array)
    0xC0,        // End Collection

    0x05, 0x01,  // Usage Page (Generic Desktop)
    0x09, 0x02,  // Usage (Mouse)
    0xA1, 0x01,  // Collection (Application)
    0x85, REPORT_MOUSE,
    0x09, 0x01,  //   Usage (Pointer)
    0xA1, 0x00,  //   Collection (Physical)
    0x05, 0x09, 0x19, 0x01, 0x29, 0x03,  // Buttons 1..3
    0x15, 0x00, 0x25, 0x01,
    0x95, 0x03, 0x75, 0x01, 0x81, 0x02,  // 3 x 1 bit
    0x95, 0x01, 0x75, 0x05, 0x81, 0x01,  // 5 bit padding
    0x05, 0x01, 0x09, 0x30, 0x09, 0x31, 0x09, 0x38,  // X, Y, Wheel
    0x15, 0x81, 0x25, 0x7F,              // -127..127
    0x75, 0x08, 0x95, 0x03, 0x81, 0x06,  // 3 x 8 bit relative
    0xC0,        //   End Collection
    0xC0,        // End Collection
};

NimBLEServer* server = nullptr;
NimBLEHIDDevice* hid = nullptr;
NimBLECharacteristic* kbInput = nullptr;
NimBLECharacteristic* mouseInput = nullptr;
NimBLECharacteristic* frameChr = nullptr;
NimBLECharacteristic* calibChr = nullptr;
volatile bool isConnected = false;

portMUX_TYPE cmdMux = portMUX_INITIALIZER_UNLOCKED;
char cmdBuf[64];
volatile bool cmdPending = false;

class ServerCallbacks : public NimBLEServerCallbacks {
  void onConnect(NimBLEServer*, NimBLEConnInfo&) override { isConnected = true; }
  void onDisconnect(NimBLEServer*, NimBLEConnInfo&, int) override {
    isConnected = server->getConnectedCount() > 0;
    // advertiseOnDisconnect(true) restarts advertising so the host can reconnect.
  }
};

class CommandCallbacks : public NimBLECharacteristicCallbacks {
  void onWrite(NimBLECharacteristic* c, NimBLEConnInfo&) override {
    const NimBLEAttValue v = c->getValue();
    portENTER_CRITICAL(&cmdMux);
    const size_t n = std::min<size_t>(v.length(), sizeof(cmdBuf) - 1);
    memcpy(cmdBuf, v.data(), n);
    cmdBuf[n] = '\0';
    cmdPending = true;
    portEXIT_CRITICAL(&cmdMux);
  }
};

void sendKeyboard(uint8_t key) {
  uint8_t report[8] = {0, 0, key, 0, 0, 0, 0, 0};
  kbInput->setValue(report, sizeof(report));
  kbInput->notify();
}

void sendMouse(uint8_t buttons, int8_t x, int8_t y) {
  uint8_t report[4] = {buttons, (uint8_t)x, (uint8_t)y, 0};
  mouseInput->setValue(report, sizeof(report));
  mouseInput->notify();
}

}  // namespace

namespace BleHid {

void begin() {
  NimBLEDevice::init(DEVICE_NAME);
  NimBLEDevice::setSecurityAuth(true, false, true);  // bonding, no MITM (no display), secure connections

  server = NimBLEDevice::createServer();
  server->setCallbacks(new ServerCallbacks());
  server->advertiseOnDisconnect(true);

  hid = new NimBLEHIDDevice(server);
  kbInput = hid->getInputReport(REPORT_KEYBOARD);
  mouseInput = hid->getInputReport(REPORT_MOUSE);
  hid->setManufacturer(DEVICE_MANUFACTURER);
  hid->setPnp(0x02, 0xE502, 0xA111, 0x0100);  // placeholder vendor/product IDs; hosts do not need registered ones
  hid->setHidInfo(0x00, 0x01);
  hid->setReportMap((uint8_t*)REPORT_MAP, sizeof(REPORT_MAP));
  hid->setBatteryLevel(100);

  NimBLEService* tele = server->createService(TELEMETRY_SERVICE_UUID);
  frameChr = tele->createCharacteristic(TELEMETRY_FRAME_UUID, NIMBLE_PROPERTY::NOTIFY);
  calibChr = tele->createCharacteristic(TELEMETRY_CALIB_UUID, NIMBLE_PROPERTY::READ | NIMBLE_PROPERTY::NOTIFY);
  NimBLECharacteristic* cmd =
      tele->createCharacteristic(TELEMETRY_CMD_UUID, NIMBLE_PROPERTY::WRITE | NIMBLE_PROPERTY::WRITE_NR);
  cmd->setCallbacks(new CommandCallbacks());

  server->start();

  NimBLEAdvertising* adv = NimBLEDevice::getAdvertising();
  adv->setAppearance(APPEARANCE_HID_GENERIC);
  adv->addServiceUUID(hid->getHidService()->getUUID());
  adv->setName(DEVICE_NAME);
  adv->enableScanResponse(true);
  adv->start();
}

bool connected() { return isConnected; }

void mouseMove(int dx, int dy) {
  if (!isConnected) return;
  while (dx || dy) {
    const int8_t sx = (int8_t)constrain(dx, -127, 127);
    const int8_t sy = (int8_t)constrain(dy, -127, 127);
    sendMouse(0, sx, sy);
    dx -= sx;
    dy -= sy;
  }
}

void click(uint8_t buttons) {
  if (!isConnected) return;
  sendMouse(buttons, 0, 0);
  delay(15);
  sendMouse(0, 0, 0);
}

void keyTap(uint8_t hidKey) {
  if (!isConnected) return;
  sendKeyboard(hidKey);
  delay(12);
  sendKeyboard(0);
}

void publishFrame(const uint16_t raw[PAD_COUNT], uint8_t mask, uint8_t mode) {
  if (!isConnected || !frameChr) return;
  uint8_t buf[PAD_COUNT * 2 + 2];
  memcpy(buf, raw, PAD_COUNT * 2);  // ESP32 is little-endian, matching DataView(..., true)
  buf[PAD_COUNT * 2] = mask;
  buf[PAD_COUNT * 2 + 1] = mode;
  frameChr->setValue(buf, sizeof(buf));
  frameChr->notify();
}

void publishCalib(const uint16_t base[PAD_COUNT], const uint16_t thr[PAD_COUNT]) {
  if (!calibChr) return;
  uint8_t buf[PAD_COUNT * 4];
  memcpy(buf, base, PAD_COUNT * 2);
  memcpy(buf + PAD_COUNT * 2, thr, PAD_COUNT * 2);
  calibChr->setValue(buf, sizeof(buf));
  if (isConnected) calibChr->notify();
}

bool takeCommand(char* out, size_t len) {
  if (!cmdPending) return false;
  portENTER_CRITICAL(&cmdMux);
  strncpy(out, cmdBuf, len - 1);
  out[len - 1] = '\0';
  cmdPending = false;
  portEXIT_CRITICAL(&cmdMux);
  return true;
}

}  // namespace BleHid
