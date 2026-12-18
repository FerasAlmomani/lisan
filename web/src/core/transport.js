// Hardware links. Web Serial reads the firmware's debug stream over USB;
// Web Bluetooth reads the telemetry GATT service that runs next to the HID service.

export const BLE = {
  service: '4c495341-4e00-4000-8000-00000000a001',
  frame: '4c495341-4e00-4000-8000-00000000a002', // notify: u16 raw[4], u8 mask, u8 mode
  calib: '4c495341-4e00-4000-8000-00000000a003', // read/notify: u16 base[4], u16 thr[4]
  command: '4c495341-4e00-4000-8000-00000000a004', // write: same text commands as serial
};

const MODE_NAMES = ['mouse', 'arrows', 'chess'];

// Parses one line of the firmware's serial protocol (see firmware/README.md).
export function parseLine(line, state) {
  const parts = line.trim().split(',');
  switch (parts[0]) {
    case 'D': {
      const n = parts.slice(1).map(Number);
      // D,ms,r0..r3,b0..b3,t0..t3,mask,mode
      return {
        kind: 'frame',
        frame: {
          raw: n.slice(1, 5),
          base: n.slice(5, 9),
          thr: n.slice(9, 13),
          mask: n[13] | 0,
          mode: MODE_NAMES[n[14]] ?? 'mouse',
        },
      };
    }
    case 'E':
      return { kind: 'event', name: parts[1], detail: parts.slice(2).join(',') };
    default:
      return line.startsWith('#') ? { kind: 'log', text: line.slice(1).trim() } : null;
  }
}

export class SerialLink extends EventTarget {
  static supported() {
    return 'serial' in navigator;
  }

  async connect() {
    this.port = await navigator.serial.requestPort();
    await this.port.open({ baudRate: 115200 });
    this.writer = this.port.writable.getWriter();
    this._read();
    this.send('?');
  }

  async _read() {
    const decoder = new TextDecoderStream();
    this.port.readable.pipeTo(decoder.writable).catch(() => {});
    const reader = decoder.readable.getReader();
    this.reader = reader;
    let buf = '';
    try {
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += value;
        let i;
        while ((i = buf.indexOf('\n')) >= 0) {
          const msg = parseLine(buf.slice(0, i));
          buf = buf.slice(i + 1);
          if (msg) this.dispatchEvent(new CustomEvent(msg.kind, { detail: msg }));
        }
      }
    } catch {
      /* port closed */
    }
    this.dispatchEvent(new Event('close'));
  }

  async send(cmd) {
    await this.writer?.write(new TextEncoder().encode(cmd + '\n'));
  }

  async disconnect() {
    try {
      await this.reader?.cancel();
      this.writer?.releaseLock();
      await this.port?.close();
    } catch {
      /* ignore */
    }
  }
}

export class BleLink extends EventTarget {
  static supported() {
    return 'bluetooth' in navigator;
  }

  async connect() {
    this.device = await navigator.bluetooth.requestDevice({
      filters: [{ namePrefix: 'Lisan' }],
      optionalServices: [BLE.service],
    });
    this.device.addEventListener('gattserverdisconnected', () => this.dispatchEvent(new Event('close')));
    const server = await this.device.gatt.connect();
    const svc = await server.getPrimaryService(BLE.service);
    const frame = await svc.getCharacteristic(BLE.frame);
    const calib = await svc.getCharacteristic(BLE.calib);
    this.cmd = await svc.getCharacteristic(BLE.command);
    this.base = [0, 0, 0, 0];
    this.thr = [0, 0, 0, 0];
    const readCalib = (dv) => {
      for (let i = 0; i < 4; i++) {
        this.base[i] = dv.getUint16(i * 2, true);
        this.thr[i] = dv.getUint16(8 + i * 2, true);
      }
    };
    readCalib(await calib.readValue());
    calib.addEventListener('characteristicvaluechanged', (e) => readCalib(e.target.value));
    await calib.startNotifications();
    frame.addEventListener('characteristicvaluechanged', (e) => {
      const dv = e.target.value;
      const raw = [0, 1, 2, 3].map((i) => dv.getUint16(i * 2, true));
      const detail = {
        kind: 'frame',
        frame: { raw, base: this.base.slice(), thr: this.thr.slice(), mask: dv.getUint8(8), mode: MODE_NAMES[dv.getUint8(9)] },
      };
      this.dispatchEvent(new CustomEvent('frame', { detail }));
    });
    await frame.startNotifications();
  }

  async send(cmd) {
    await this.cmd?.writeValue(new TextEncoder().encode(cmd));
  }

  async disconnect() {
    this.device?.gatt?.disconnect();
  }
}
