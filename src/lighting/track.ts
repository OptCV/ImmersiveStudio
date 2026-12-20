export function sampleRGB(track: Uint8Array, frame: number, count: number) {
  const stride = track.length / count;
  if (
    !Number.isSafeInteger(stride) ||
    stride % 3 !== 0 ||
    !stride ||
    !Number.isInteger(frame) ||
    frame < 0 ||
    frame >= count
  )
    throw Error("Invalid lighting frame");
  return track.subarray(frame * stride, (frame + 1) * stride);
}
