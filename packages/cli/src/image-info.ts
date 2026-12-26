/**
 * 画像のファイルの先頭を読んで、メディアタイプと幅・高さ（画素）を求める。PNG・JPEG・GIF・WebP を扱う。
 * Editor の画面は、ブラウザーに画像を読ませて大きさを得る。CLI にはブラウザーが無いので、ここで読む。
 * ホットスポットの座標は画像の元の大きさの画素で書くので、幅・高さを Manual に書いておく必要がある。
 */
export interface ImageInfo {
  mediaType: string;
  width: number;
  height: number;
}

const ascii = (b: Uint8Array, at: number, len: number): string => String.fromCharCode(...b.subarray(at, at + len));

export function imageInfo(bytes: Uint8Array): ImageInfo | undefined {
  const v = new DataView(bytes.buffer, bytes.byteOffset, bytes.byteLength);
  // PNG: 署名 8 バイト、IHDR の幅が 16、高さが 20
  if (bytes.length >= 24 && v.getUint32(0) === 0x89504e47 && v.getUint32(4) === 0x0d0a1a0a) {
    return { mediaType: 'image/png', width: v.getUint32(16), height: v.getUint32(20) };
  }
  // GIF
  if (bytes.length >= 10 && ascii(bytes, 0, 4) === 'GIF8') {
    return { mediaType: 'image/gif', width: v.getUint16(6, true), height: v.getUint16(8, true) };
  }
  // WebP
  if (bytes.length >= 30 && ascii(bytes, 0, 4) === 'RIFF' && ascii(bytes, 8, 4) === 'WEBP') {
    const kind = ascii(bytes, 12, 4);
    if (kind === 'VP8 ') return { mediaType: 'image/webp', width: v.getUint16(26, true) & 0x3fff, height: v.getUint16(28, true) & 0x3fff };
    if (kind === 'VP8L') {
      const bits = v.getUint32(21, true);
      return { mediaType: 'image/webp', width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1 };
    }
    if (kind === 'VP8X') {
      const u24 = (at: number) => bytes[at] | (bytes[at + 1] << 8) | (bytes[at + 2] << 16);
      return { mediaType: 'image/webp', width: u24(24) + 1, height: u24(27) + 1 };
    }
    return undefined;
  }
  // JPEG: SOF0〜SOF15（DHT・JPG・DAC を除く）に高さと幅がある
  if (bytes.length >= 4 && bytes[0] === 0xff && bytes[1] === 0xd8) {
    let p = 2;
    while (p + 9 < bytes.length) {
      if (bytes[p] !== 0xff) return undefined;
      const marker = bytes[p + 1];
      if (marker === 0xff) {
        p++;
        continue;
      }
      if (marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc) {
        return { mediaType: 'image/jpeg', width: v.getUint16(p + 7), height: v.getUint16(p + 5) };
      }
      if (marker === 0xd8 || (marker >= 0xd0 && marker <= 0xd7) || marker === 0x01) p += 2;
      else p += 2 + v.getUint16(p + 2);
    }
  }
  return undefined;
}
