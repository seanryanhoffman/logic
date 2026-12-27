/** AnTT names its cache by the build id in its own program file, which a web page hasn't got. This is a file with one. */
export function buildId(): Uint8Array {
  const b = new Uint8Array(64 + 56 + 32);
  const v = new DataView(b.buffer);
  b.set([0x7f, 0x45, 0x4c, 0x46, 2, 1]);
  v.setBigUint64(32, 64n, true); v.setUint16(54, 56, true); v.setUint16(56, 1, true);
  v.setUint32(64, 4, true); v.setBigUint64(72, 120n, true); v.setBigUint64(96, 32n, true); v.setBigUint64(112, 4n, true);
  v.setUint32(120, 4, true); v.setUint32(124, 16, true); v.setUint32(128, 3, true);
  b.set([0x47, 0x4e, 0x55, 0, ...Array.from({ length: 16 }, (_, i) => i + 1)], 132);
  return b;
}
