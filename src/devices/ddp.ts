import { z } from "zod";
import { ddpProfile, total, type DeviceInfo } from "../lighting/mapping";

// No DNS, public addresses, multicast or common network/broadcast endings.
const destination = z.ipv4().refine((ip) => {
  if (ip === "127.0.0.1") return true;
  const [a, b, , d] = ip.split(".").map(Number);
  return (
    d !== 0 &&
    d !== 255 &&
    (a === 10 || (a === 192 && b === 168) || (a === 172 && b >= 16 && b <= 31))
  );
});
export const deviceSchema = ddpProfile.safeExtend({ destination });
type Config = z.infer<typeof deviceSchema>;

export function transmitter(
  profile: Config,
  write: (packet: Uint8Array) => boolean,
) {
  let sequence = 0;
  const size = 3 * total(profile.edgeCounts);
  const limit = Math.floor(255 * profile.brightnessCap);
  function send(rgb: Uint8Array) {
    if (rgb.length !== size || rgb.some((v) => v > limit))
      throw Error("Invalid DDP output");
    // DDP v1 RGB8, display 1. Offsets count channels, not pixels.
    for (let offset = 0; offset < size; offset += 1440) {
      const length = Math.min(1440, size - offset);
      const packet = new Uint8Array(10 + length);
      sequence = (sequence % 15) + 1;
      packet.set([offset + length === size ? 0x41 : 0x40, sequence, 0x0b, 1]);
      const header = new DataView(packet.buffer);
      header.setUint32(4, offset);
      header.setUint16(8, length);
      packet.set(rgb.subarray(offset, offset + length), 10);
      if (!write(packet)) throw Error("DDP send failed");
    }
  }
  return { send, blackout: () => send(new Uint8Array(size)) };
}

export async function openDDP(input: unknown) {
  const { destination, ...profile } = deviceSchema.parse(input);
  const info: DeviceInfo = {
    profile,
    loopback: destination === "127.0.0.1",
    instance: crypto.randomUUID(),
  };
  let failed = false;
  const socket = await Bun.udpSocket({
    hostname: info.loopback ? "127.0.0.1" : "0.0.0.0",
    port: 0,
    socket: {
      error() {
        failed = true;
      },
    },
  });
  const transport = transmitter({ ...profile, destination }, (packet) =>
    socket.send(packet, 4048, destination),
  );
  return {
    info,
    send(rgb: Uint8Array) {
      if (failed) throw Error("DDP unavailable");
      transport.send(rgb);
    },
    blackout: transport.blackout,
    close: () => socket.close(),
  };
}
export type Device = Awaited<ReturnType<typeof openDDP>>;
