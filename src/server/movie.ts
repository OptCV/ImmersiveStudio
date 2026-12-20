import type { Manifest } from "../core/manifest";

// Only the unfragmented, single-track AVC files emitted by Studio.
// Work on bounded views. No decoder, external references or subprocess here.
function check(ok: boolean): asserts ok {
  if (!ok) throw Error("MP4 timing or format disagrees with this package.");
}
function box(parent: Buffer, name: string, optional = false): Buffer {
  let result: Buffer | undefined;
  for (let i = 0; i < parent.length;) {
    check(i + 8 <= parent.length);
    const size = parent.readUInt32BE(i);
    check(size >= 8 && i + size <= parent.length);
    if (parent.toString("latin1", i + 4, i + 8) === name) {
      check(!result);
      result = parent.subarray(i + 8, i + size);
    }
    i += size;
  }
  check(optional || !!result);
  return result ?? Buffer.alloc(0);
}

export function verifyMovie(bytes: Buffer, video: Manifest["video"]) {
  const { width, height, frameCount, fps } = video;
  const track = box(box(bytes, "moov"), "trak");
  check(box(bytes, "mdat").length > 0 && width * height <= 8500000);
  const media = box(track, "mdia");
  const mdhd = box(media, "mdhd");
  const scale = mdhd.readUInt32BE(mdhd[0] === 1 ? 20 : 12);
  const table = box(box(media, "minf"), "stbl");
  const description = box(table, "stsd");
  check(description.readUInt32BE(4) === 1);
  const avc = box(description.subarray(8), "avc1");
  check(avc.readUInt16BE(24) === width && avc.readUInt16BE(26) === height);
  check(box(table, "stsz").readUInt32BE(8) === frameCount);
  const times = box(table, "stts");
  const step = scale / fps;
  check(
    step > 0 &&
      times.readUInt32BE(4) === 1 &&
      times.readUInt32BE(8) === frameCount &&
      times.readUInt32BE(12) === step,
  );
  // With B frames the edit removes the decoder lead. Every presentation
  // slot must be occupied exactly once, regardless of decode order.
  const edits = box(track, "edts", true);
  let lead = 0;
  if (edits.length) {
    const elst = box(edits, "elst");
    check(elst.readUInt32BE(4) === 1);
    lead =
      elst[0] === 1 ? Number(elst.readBigInt64BE(16)) : elst.readInt32BE(12);
    check(lead >= 0);
  }
  const offsets = box(table, "ctts", true);
  if (!offsets.length) {
    check(lead === 0);
    return;
  }
  const present = new Uint8Array(frameCount);
  const runs = offsets.readUInt32BE(4);
  check(runs <= frameCount && offsets.length === 8 + 8 * runs);
  let index = 0;
  for (let i = 8; i < offsets.length; i += 8) {
    const n = offsets.readUInt32BE(i);
    const delay =
      offsets[0] === 1
        ? offsets.readInt32BE(i + 4)
        : offsets.readUInt32BE(i + 4);
    check(n > 0 && n <= frameCount - index && (delay - lead) % step === 0);
    for (let j = 0; j < n; j++) {
      const slot = index++ + (delay - lead) / step;
      check(present[slot] === 0);
      present[slot] = 1;
    }
  }
  check(index === frameCount);
}
