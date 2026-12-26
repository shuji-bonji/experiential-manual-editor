/**
 * help.emanual を、Editor の「ヘルプ」が読む場所（static/help）に展開する（ヘルプを作る処理の最後）。
 *
 * 使い方: npm run help:install（npm run help:build の後に実行する）
 *   - help.emanual の中の manual.json を static/help/help.manual.json に書く
 *   - static/help/assets/ は、マニュアルが使っている画像だけにする（使っていない画像は消す）
 *
 * .emanual は zip。入っているのは manual.json と assets/ の画像だけなので、zip の読み取りは必要な分だけをここに書いている。
 */
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { inflateRawSync } from 'node:zlib';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const SRC = `${ROOT}help.emanual`;
const OUT = `${ROOT}static/help/`;

/** zip の中のファイルを { 名前: 中身 } で返す（無圧縮と deflate だけ） */
function unzip(buf) {
  let end = buf.length - 22;
  while (end >= 0 && buf.readUInt32LE(end) !== 0x06054b50) end--;
  if (end < 0) throw new Error('zip の終わりの目印が見つかりません。');
  const total = buf.readUInt16LE(end + 10);
  let at = buf.readUInt32LE(end + 16);
  const files = {};
  for (let i = 0; i < total; i++) {
    if (buf.readUInt32LE(at) !== 0x02014b50) throw new Error('zip の目次を読めません。');
    const method = buf.readUInt16LE(at + 10);
    const size = buf.readUInt32LE(at + 20);
    const nameLength = buf.readUInt16LE(at + 28);
    const extraLength = buf.readUInt16LE(at + 30);
    const commentLength = buf.readUInt16LE(at + 32);
    const local = buf.readUInt32LE(at + 42);
    const name = buf.toString('utf8', at + 46, at + 46 + nameLength);
    const start = local + 30 + buf.readUInt16LE(local + 26) + buf.readUInt16LE(local + 28);
    const data = buf.subarray(start, start + size);
    if (method !== 0 && method !== 8) throw new Error(`${name} の圧縮の方式（${method}）は読めません。`);
    if (!name.endsWith('/')) files[name] = method === 8 ? inflateRawSync(data) : data;
    at += 46 + nameLength + extraLength + commentLength;
  }
  return files;
}

let bundle;
try {
  bundle = readFileSync(SRC);
} catch {
  throw new Error(`${SRC} がありません。先に npm run help:build を実行してください。`);
}
const files = unzip(bundle);
if (!files['manual.json']) throw new Error('help.emanual に manual.json が入っていません。');

rmSync(`${OUT}assets`, { recursive: true, force: true });
let images = 0;
for (const [name, data] of Object.entries(files)) {
  const path = name === 'manual.json' ? `${OUT}help.manual.json` : `${OUT}${name}`;
  if (name !== 'manual.json' && !name.startsWith('assets/')) throw new Error(`help.emanual に、manual.json と assets/ 以外のもの（${name}）が入っています。`);
  mkdirSync(dirname(path), { recursive: true });
  writeFileSync(path, data);
  if (name !== 'manual.json') images++;
}
console.log(`${OUT} に、help.manual.json と画像 ${images} 枚を書き出しました。`);
