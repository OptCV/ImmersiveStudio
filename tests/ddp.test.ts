import { test, expect } from "bun:test";
import { createSocket } from "node:dgram";
import { once } from "node:events";
import { deviceSchema, openDDP, transmitter } from "../src/devices/ddp";
import fixture from "../examples/profiles/loopback.json";

test("DDP accepts one local numeric destination and rejects invalid profiles", () => {
  for (const destination of [
    "192.168.1.2",
    "10.1.1.1",
    "172.16.1.3",
    "127.0.0.1",
  ])
    expect(deviceSchema.safeParse({ ...fixture, destination }).success).toBe(
      true,
    );
  for (const destination of [
    "localhost",
    "0.0.0.0",
    "127.1",
    "127.0.0.2",
    "10.1.1.255",
    "192.168.0.0",
    "172.32.0.1",
    "8.8.8.8",
    "224.0.0.1",
    "::1",
    "127.0.0.1:4048",
    "10.2.1.300",
  ])
    expect(deviceSchema.safeParse({ ...fixture, destination }).success).toBe(
      false,
    );
  for (const delta of [
    { port: 99 },
    { transport: "simulator" },
    { brightnessCap: 2 },
    { physicalZeroSlot: 100 },
    { armed: true },
  ])
    expect(deviceSchema.safeParse({ ...fixture, ...delta }).success).toBe(
      false,
    );
});

test("DDP loopback reconstructs 1001 RGB pixels in order, sequence wraps and last packet pushes", async () => {
  const receiver = createSocket("udp4");
  const packets: Buffer[] = [];
  receiver.on("message", (bytes) => packets.push(bytes));
  receiver.bind(4048, "127.0.0.1");
  await once(receiver, "listening");
  const profile = deviceSchema.parse({
    ...fixture,
    destination: "127.0.0.1",
    edgeCounts: [250, 250, 250, 251],
    brightnessCap: 1,
  });
  try {
    const sink = await openDDP(profile);
    try {
      const rgb = Uint8Array.from({ length: 3003 }, (_, i) => i % 251);
      for (let n = 0; n < 6; n++) {
        sink.send(rgb);
        for (let i = 0; i < 100 && packets.length < (n + 1) * 3; i++)
          await Bun.sleep(5);
        const frame = packets.slice(n * 3);
        expect(frame.length).toBe(3);
        const rebuilt = Buffer.alloc(3003);
        frame.forEach((p, j) => {
          const length = [1440, 1440, 123][j];
          expect([...p.subarray(0, 4)]).toEqual([
            j === 2 ? 65 : 64,
            ((3 * n + j) % 15) + 1,
            11,
            1,
          ]);
          const offset = p.readUInt32BE(4);
          expect(offset).toBe([0, 1440, 2880][j]);
          expect(p.readUInt16BE(8)).toBe(length);
          expect(p.length).toBe(length + 10);
          p.copy(rebuilt, offset, 10);
        });
        expect(rebuilt.equals(rgb)).toBe(true);
      }
    } finally {
      sink.close();
    }
  } finally {
    receiver.close();
  }
});

test("DDP refuses oversized or over-ceiling frames and surfaces socket backpressure", () => {
  const writes: Uint8Array[] = [];
  const sink = transmitter(deviceSchema.parse(fixture), (packet) => {
    writes.push(packet);
    return false;
  });
  expect(() => sink.send(new Uint8Array(303))).toThrow();
  expect(() => sink.send(new Uint8Array(300).fill(255))).toThrow();
  expect(writes.length).toBe(0);
  expect(() => sink.send(new Uint8Array(300))).toThrow();
  expect(writes.length).toBe(1);
});
