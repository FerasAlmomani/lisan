# Lisan · لسان

**Tongue-controlled BLE assistive controller.** A mouthpiece with four tongue-activated pads that a computer sees as an ordinary Bluetooth mouse and keyboard.

> Prototype designed and built by our team during the INJAZ × MIT workshop (2025); this repository is an open-source rebuild of the firmware and companion app.

**Project page:** https://ferasalmomani.github.io/lisan/ · **Companion app:** https://ferasalmomani.github.io/lisan/app/

<p align="center">
  <img src="web/public/img/prototype-chess-800.webp" width="420" alt="The workshop prototype: a 3D-printed dental mouthpiece with four sensor leads wired to an ESP32 on a yellow expansion board, in front of a MacBook showing a won chess.com game.">
</p>

## The story

During the *Bridging Cultural Exchange through Education* programme (INJAZ and mySTARTUP, in partnership with MIT Arab World, the Makerspace, Destination Imagination and the U.S. Embassy in Jordan; Amman, December 2024 to February 2025) our team had ten days to design a wearable technology prototype. We built an IoT assistive device that gives BLE control of a computer using the muscles of the mouth cavity, mainly the tongue.

The test we set ourselves was a real game on chess.com, played without touching the laptop. Feras played it using only his mouth, and won.

Hands-free computer access matters for people with limited hand mobility. Lisan explores the tongue as a fast, precise and discreet input that needs no camera, no driver and no special software on the computer.

## How it works

1. **Sense.** Four pads on the tongue side of a 3D-printed mouthpiece (front, back, left, right) are wired to ESP32 capacitive touch pins. The firmware auto-calibrates a baseline and threshold for each pad, filters, debounces and tracks drift.
2. **Interpret.** A single pad points. Pressing the tongue flat across both side pads is the action key.
3. **Act.** The ESP32 is a standard BLE HID mouse and keyboard. Pair it like any Bluetooth mouse.

| Gesture | Mouse | Arrows | Chess |
|---|---|---|---|
| Press a pad | move the pointer, accelerating while held | arrow key, auto-repeat | arrow key, one square per press |
| Flat press, hold | left click | Space | Enter (pick up / drop) |
| Flat press, double tap | right click | Enter | Escape (cancel) |
| Flat press, long (1.5 s) | next mode | next mode | next mode |

A single tap of the flat press does nothing on purpose, so talking and swallowing do not click.

## Try it without hardware

The simulator runs a line-for-line JavaScript port of the firmware's gesture engine. Arrow keys press pads, Space is the flat press.

<p align="center"><img src="docs/demo.gif" width="640" alt="Simulator: the cursor moves to the rook, a held flat press picks it up, the cursor moves up the file and a second hold delivers checkmate."></p>

The [companion app](https://ferasalmomani.github.io/lisan/app/) adds a live pad visualiser over **Web Serial** (USB) or **Web Bluetooth**, a calibration wizard, a gesture tester with live tuning that exports `config.h` values, and chess and target-selection trainers.

<p align="center"><img src="docs/app.webp" width="720" alt="Companion app: live pad meters, calibration wizard and gesture tester."></p>

## Quick start

**Firmware** (ESP32 DevKit, PlatformIO):

```sh
pip install platformio
cd firmware
pio run -t upload      # build and flash
pio device monitor     # 115200 baud, send ? for commands
```

Then pair **Lisan** from your computer's Bluetooth settings. Details, the serial protocol and the BLE telemetry service are in [`firmware/README.md`](firmware/README.md).

**Web app and site** (Node 20+):

```sh
cd web
npm install
npm run dev            # http://localhost:5173/lisan/ and /lisan/app/
npm test               # gesture engine and pad processing tests
```

**Hardware:** wiring, bill of materials, how the mouthpiece was made, hygiene and safety are in [`hardware/README.md`](hardware/README.md).

## Repository

```
firmware/   ESP32 firmware: pads, gestures, NimBLE HID, serial protocol, config.h
web/        project site + companion app (Vite, plain JavaScript)
hardware/   wiring.svg, BOM, mouthpiece build notes, hygiene and safety
docs/       README media
```

## Workshop

<p>
  <img src="web/public/img/team-work.webp" width="420" alt="Working session during the programme.">
  <img src="web/public/img/workshop-2.webp" width="160" alt="Feras at the INJAZ and mySTARTUP backdrop.">
</p>

The programme combined live classes by MIT professionals on IoT, AI and PCB design, a 10-day technical workshop designing wearable technology prototypes, and a two-day entrepreneurship workshop. Certificate of Participation dated 1 March 2025.

## Safety

Lisan is a student prototype. **It is not a medical device, it has not been clinically tested, and nothing here is medical advice.** Only sealed pads and thin leads go in the mouth; electronics stay outside and run from a battery source. Read [`hardware/README.md#safety`](hardware/README.md#safety) before building one.

## Credits

- **Feras Almomani** ([portfolio](https://ferasalmomani.github.io/portfolio/), [GitHub](https://github.com/FerasAlmomani), [LinkedIn](https://www.linkedin.com/in/feras-almomani)): team member, open-source rebuild
- **Abdullah Hussam Al Bukhari**: team member
- **and team**

Thanks to INJAZ, mySTARTUP, MIT Arab World, the Makerspace, Destination Imagination and the U.S. Embassy in Jordan for the programme.

Built on [NimBLE-Arduino](https://github.com/h2zero/NimBLE-Arduino) and [Vite](https://vitejs.dev/).

## Licence

[MIT](LICENSE)
