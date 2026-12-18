# Hardware

The workshop prototype was a 3D-printed dental mouthpiece with four sensor leads, wired to an ESP32 dev board on a yellow expansion board. This folder documents how to rebuild something equivalent. It is a student project, **not a medical device**, and it has not been clinically tested. Read [Safety](#safety) first.

![The workshop prototype](../web/public/img/prototype-detail-640.webp)

## Wiring

![Wiring diagram](wiring.svg)

| Pad   | Where on the mouthpiece             | ESP32 pin | Touch channel |
|-------|-------------------------------------|-----------|---------------|
| Up    | front of the palate, behind the incisors | GPIO4  | T0 |
| Down  | back of the palate                  | GPIO27    | T7 |
| Left  | inner side of the left molars       | GPIO33    | T8 |
| Right | inner side of the right molars      | GPIO32    | T9 |

The pins avoid the ESP32 strapping pins (2, 12, 15) so the board always boots. Capacitive touch pins need nothing else: one wire per pad, no resistors. Change the pins in [`firmware/include/config.h`](../firmware/include/config.h).

The "flat press" action key is the tongue pressed across **both side pads at once**, so four pads give four directions plus an action key without a fifth sensor.

### Alternative: force-sensing resistors

If capacitive pads are too sensitive to saliva for your build, use small FSRs instead:

- each FSR from 3V3 to an ADC1 pin (GPIO32, 33, 34, 35), with a 10 kΩ resistor from that pin to GND
- set `SENSOR_MODE` to `SENSOR_FSR` in `config.h`

ADC2 pins cannot be used while Bluetooth is on. FSRs need a deliberate press, which reduces accidental triggers, but they are thicker and harder to seal.

## Bill of materials

| Qty | Part | Notes |
|-----|------|-------|
| 1 | ESP32 dev board (ESP32-WROOM-32, 38-pin DevKit) | any classic ESP32 with touch pins; S2/S3 work with pin changes |
| 1 | ESP32 expansion / breakout board | screw or header breakout, makes the leads easy to swap |
| 1 | Mouthpiece base | 3D-printed from a dental mould, see below |
| 4 | Pads | thin copper foil tape or stainless steel discs (6 to 10 mm) |
| 1 | Ribbon cable or 4 jumper wires | thin, flexible, about 30 cm, keep the leads short |
| - | Insulating, mouth-safe coating | to seal pads and joints, see Safety |
| 1 | USB cable and a battery power source | a laptop on battery or a power bank |
| 4 | FSR (optional) | plus 4 × 10 kΩ resistors |

## How the mouthpiece was made

In the workshop the base was a **3D-printed dental mould**: a retainer-like shell that follows the upper arch, with the sensor leads routed to the tongue side and brought out at the front. To make one:

1. **Get the arch shape.** A dental impression or an intraoral scan from a dentist is the best source. A generic arch model works for a demo but will not fit well.
2. **Model the shell.** Offset the arch surface into a 1.5 to 2 mm shell that covers the palate area where the pads go. Leave the front teeth free so the wearer can still close their lips.
3. **Add pad pockets and channels.** Shallow recesses for the four pads on the tongue side, and grooves to route the wires forward to the front, where they leave the mouth together.
4. **Print.** For anything that goes in a mouth, use a resin sold as biocompatible for intraoral dental use, printed and post-cured exactly as the manufacturer specifies. Ordinary PLA, PETG or standard resin are fine for a bench model, not for a mouth.
5. **Fit pads and seal.** Lay the pads in the pockets, solder the leads, then seal every pad, joint and wire end under a thin insulating layer. Capacitive sensing works through a thin coating, and the coating keeps saliva off the metal.
6. **Calibrate.** Flash the firmware, open the [companion app](https://ferasalmomani.github.io/lisan/app/), and run the calibration wizard with the mouthpiece worn.

## Hygiene

- One mouthpiece per person. Never share it.
- Rinse after every use and clean it the way you would clean a retainer: cool water, a soft brush, a mild non-abrasive cleaner. Hot water can warp prints and coatings.
- Do not soak the electronics. Only the sealed mouthpiece should ever get wet.
- Let it dry fully before storing, in a ventilated case.
- Inspect the coating before each use. Replace the mouthpiece if the coating is cracked, a pad is exposed, or it smells or discolours.

## Safety

- **Not a medical device.** Lisan is a student prototype for learning and experimentation. It has not been clinically tested and is not certified for any medical use.
- **Electronics stay outside the mouth.** Only the sealed pads and thin leads go in. The ESP32 and any battery stay outside.
- **Low voltage, isolated power.** Power the ESP32 from a laptop running on battery or from a USB power bank, never from a mains adapter while the mouthpiece is worn.
- **Choking and strain.** Keep the cable light and flexible so a tug pulls the cable out of the board rather than the mouthpiece out of the mouth. Do not use it while lying down, eating, or asleep, and supervise anyone who cannot remove it unaided.
- **Materials.** Only use materials intended for intraoral contact for the parts that touch the mouth. Stop immediately if there is irritation, pain or an allergic reaction.
- **Ask a professional** (dentist, occupational therapist) before anyone uses a device like this regularly.
