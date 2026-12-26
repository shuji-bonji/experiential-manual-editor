/**
 * ヘルプの図を、Editor の画面から撮る（ヘルプを作る処理の前半）。
 *
 * 使い方: npm run help:shots（Editor をビルドしてから、このスクリプトを実行する）
 *   - build/ を vite preview で配り、Playwright（Chromium）で Editor を操作して撮る
 *   - 題材は、同梱の券売機の例（「ヘルプ」→「券売機の例を開く」）
 *   - help/shots/*.png と help/shots/shots.json を書き出す
 *
 * shots.json には、図ごとに、ファイル名・幅・高さ・撮った範囲（clip）・印を付けた要素の位置（marks）を書く。
 * 位置は、切り出した後の画像の画素（CSS px × SCALE）。画面の流れの Topic でホットスポットの座標に使う。
 * Topic と文を書く処理は scripts/help/topics.mjs と scripts/help/make-ops.mjs。
 */
import { spawn } from 'node:child_process';
import { mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright';

const PORT = 4175;
const BASE = `http://127.0.0.1:${PORT}`;
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = `${ROOT}help/shots/`;
const EXAMPLE_IMG = `${ROOT}packages/player/demo/img/`;
// Editor の 3 列が収まる最小に近い幅。これより広いと、Player の中で縮んで文字が読めない
const VIEWPORT = { width: 1120, height: 720 };
const SCALE = 2;
const MARK = '3px solid #e0492b';

const server = spawn('npx', ['vite', 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
let up = false;
for (let i = 0; i < 60 && !up; i++) {
  try {
    up = (await fetch(BASE)).ok;
  } catch {
    await sleep(500);
  }
}
if (!up) {
  server.kill();
  throw new Error(`Editor を ${BASE} で配れませんでした。先に npm run build を実行してください。`);
}

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: VIEWPORT, deviceScaleFactor: SCALE });
page.on('dialog', (d) => d.accept());

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const shots = [];
const px = (n) => Math.round(n * SCALE);

/**
 * いまの画面を撮る。
 *   area: 切り出す範囲にする要素（Locator）。省くと画面の全体
 *   until: 範囲の下の端にする要素（Locator）。列の下の空きを撮らないために使う
 *   marks: { 名前: Locator }。赤い枠を付け、位置を shots.json に書く
 */
async function shot(name, alt, { area, until, marks = {}, pad = 6 } = {}) {
  // 5 秒で消える知らせは、撮る時刻で写ったり写らなかったりするので、撮る前に閉じる
  await page.evaluate(() => document.querySelectorAll('[data-testid="toast"] button').forEach((b) => b.click()));
  for (const m of Object.values(marks)) {
    await m.scrollIntoViewIfNeeded();
    await m.evaluate((el, outline) => {
      el.dataset.helpMark = el.style.outline;
      el.style.outline = outline;
      el.style.outlineOffset = '2px';
    }, MARK);
  }
  await page.waitForTimeout(250);

  let clip = { x: 0, y: 0, ...VIEWPORT };
  if (area) {
    const b = await area.boundingBox();
    if (!b) throw new Error(`「${name}」の切り出す範囲が見つかりません`);
    const x = Math.max(0, Math.floor(b.x - pad));
    const y = Math.max(0, Math.floor(b.y - pad));
    if (until) {
      const u = await until.boundingBox();
      if (!u) throw new Error(`「${name}」の範囲の下の端が見つかりません`);
      b.height = Math.min(b.height, u.y + u.height + 6 - b.y);
    }
    clip = {
      x,
      y,
      width: Math.min(VIEWPORT.width, Math.ceil(b.x + b.width + pad)) - x,
      height: Math.min(VIEWPORT.height, Math.ceil(b.y + b.height + pad)) - y
    };
  }
  const file = `${name}.png`;
  await page.screenshot({ path: `${OUT}${file}`, type: 'png', clip });

  const positions = {};
  for (const [key, m] of Object.entries(marks)) {
    const b = await m.boundingBox();
    if (!b) throw new Error(`「${name}」の印「${key}」が見つかりません`);
    positions[key] = [px(b.x - clip.x), px(b.y - clip.y), px(b.x + b.width - clip.x), px(b.y + b.height - clip.y)];
    await m.evaluate((el) => {
      el.style.outline = el.dataset.helpMark ?? '';
      el.style.outlineOffset = '';
      delete el.dataset.helpMark;
    });
  }
  shots.push({ name, file, alt, width: px(clip.width), height: px(clip.height), clip, marks: positions });
}

const tid = (id) => page.getByTestId(id);
const tree = page.locator('aside.col.tree');
const center = page.locator('main.col.center');
const right = page.locator('aside.col.right');
const drawer = page.locator('section.drawer');
const button = (name) => page.getByRole('button', { name, exact: true });
const stageHotspot = (n) => page.locator('[data-testid="edit-stage"] [data-hotspot]').nth(n);

async function fail(e) {
  console.error(e);
  try {
    await page.screenshot({ path: `${OUT}failed.png` });
    console.error(`失敗したときの画面: ${OUT}failed.png`);
  } catch {
    /* 撮れない */
  }
  await browser.close();
  server.kill();
  process.exit(1);
}

try {
  // ---- 券売機の例を開き、画面の流れの Topic を選ぶ ------------------------------------
  await page.goto(BASE + '/');
  await tid('help').click();
  await tid('open-example').click();
  await tid('tree-topic').nth(1).click();
  await page.waitForSelector('[data-testid="edit-stage"]');

  // ---- 画面の流れを作る（Topic 6〜12）---------------------------------------------------
  await shot('flow-tree-add-screen', '構成ツリーの「画面を追加（画像を選ぶ）」', {
    area: tree,
    until: tid('add-screen-blank'),
    marks: { add: button('画面を追加（画像を選ぶ）') }
  });

  // 画面を選んだときのインスペクター（開始画面、並べ替え、画像の差し替え、削除）
  await tid('tree-screen').nth(1).click();
  await page.waitForTimeout(200);
  await shot('flow-screen-start', '画面を選んだときのインスペクター。「開始画面にする」と「↑」「↓」', {
    area: right,
    until: button('この画面を削除'),
    marks: { start: button('開始画面にする') }
  });
  await shot('flow-tree-screens', '構成ツリーの画面の並び。● が開始画面', {
    area: tree,
    until: tid('add-screen-blank'),
    marks: { row: tid('tree-screen').nth(1).locator('xpath=..') }
  });
  await shot('flow-screen-replace', '画面を選んだときのインスペクター。「画像を差し替える」', {
    area: right,
    until: button('この画面を削除'),
    marks: { replace: button('画像を差し替える') }
  });
  await shot('flow-screen-remove', '画面を選んだときのインスペクター。「この画面を削除」', {
    area: right,
    until: button('この画面を削除'),
    marks: { remove: button('この画面を削除') }
  });

  // ホットスポットを選んだところ（ハンドル、インスペクター）
  await tid('tree-screen').nth(0).click();
  await stageHotspot(0).click();
  await page.waitForSelector('[data-testid="hotspot-form"]');
  await shot('flow-hotspot-selected', 'ホットスポットを選んだところ。枠の角と辺にハンドルが出る', { area: tid('edit-stage') });
  await shot('flow-hotspot-label', 'ホットスポットのインスペクター。「ラベル」と「操作の種類」', {
    area: right,
    until: button('このホットスポットを削除'),
    marks: { label: tid('hotspot-label') }
  });
  await shot('flow-hotspot-transition', 'ホットスポットのインスペクター。「遷移先の画面」', {
    area: right,
    until: button('このホットスポットを削除'),
    marks: { transition: tid('hotspot-transition') }
  });
  await shot('flow-hotspot-remove', 'ホットスポットのインスペクター。「このホットスポットを削除」', {
    area: right,
    until: button('このホットスポットを削除'),
    marks: { remove: button('このホットスポットを削除') }
  });

  // 遷移の地図（赤い箇所が無い状態）
  await tid('drawer-map').click();
  await page.waitForSelector('[data-testid="flow-map"]');
  await button('幅に合わせる').click();
  await shot('flow-map', '遷移の地図。緑の点が開始画面', { area: drawer });
  await tid('drawer-map').click();

  // 画像を 1 枚足す（画面が 1 つ増える）
  await tid('add-screen-input').setInputFiles(`${EXAMPLE_IMG}station.png`);
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="tree-screen"]').length === 5);
  await page.waitForTimeout(400);
  await shot('flow-screen-added', '画像を選んだ後。構成ツリーに画面が 1 つ増え、ステージにその画像が出る', {
    marks: { row: tid('tree-screen').nth(4).locator('xpath=..') }
  });

  // 作図の道具
  await shot('flow-tools', '作図の道具。左から、選ぶ、矩形、円、多角形、手のひら', {
    area: page.locator('[data-testid="edit-stage"] > .row').first(),
    marks: { rect: tid('tool-rect') },
    pad: 10
  });

  // 矩形を描く（足した画面の「次へ」のボタンの上）
  await tid('tool-rect').click();
  const canvas = await tid('screen-canvas').locator('.em-stage').boundingBox();
  const at = (x, y) => [canvas.x + (canvas.width * x) / 1280, canvas.y + (canvas.height * y) / 1024];
  const [x1, y1] = at(1068, 323);
  const [x2, y2] = at(1196, 391);
  await page.mouse.move(x1, y1);
  await page.mouse.down();
  await page.mouse.move((x1 + x2) / 2, (y1 + y2) / 2, { steps: 4 });
  await page.mouse.move(x2, y2, { steps: 4 });
  await page.mouse.up();
  await page.waitForSelector('[data-testid="hotspot-form"]');
  await shot('flow-hotspot-drawn', '矩形を描いた直後。インスペクターの「ラベル」に入力できる', {
    marks: { label: tid('hotspot-label') }
  });

  // 遷移の地図（到達できない画面と、遷移先の無いホットスポットがある状態）
  await tid('drawer-map').click();
  await page.waitForSelector('[data-testid="flow-map"]');
  await button('幅に合わせる').click();
  await shot('flow-map-red', '遷移の地図。足したばかりの画面が赤く出ている', { area: drawer });
} catch (e) {
  await fail(e);
}

writeFileSync(`${OUT}shots.json`, JSON.stringify({ viewport: VIEWPORT, scale: SCALE, shots }, null, 2) + '\n');
await browser.close();
server.kill();
console.log(`図 ${shots.length} 枚を ${OUT} に書き出しました。`);
