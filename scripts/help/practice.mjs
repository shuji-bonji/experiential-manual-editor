/**
 * ヘルプの「やってみる」形の Topic を、Editor の画面から作る（ヘルプを作る処理の 2 番目）。
 *
 * 使い方: npm run help:practice（npm run help:shots の後に実行する。Editor のビルドは help:shots が済ませている）
 *   - scripts/help/practice-scenes.mjs に書いた場面を、Playwright（Chromium）で Editor を操作しながら順に撮る
 *   - 画像を static/help/assets/practice-NNN.webp に、Topic・画面・ホットスポットを help/practice.json に書き出す
 *   - 一部だけ作り直すときは、場面の id を渡す: node scripts/help/practice.mjs link-transition add-topic
 *     （渡した id の Topic だけを撮り直し、help/practice.json の残りはそのまま使う）
 *
 * 1 つの場面（scene）は、Editor の画面の全体の画像 1 枚と、その上のホットスポットになる。
 *   go:   先へ進む場所。押すと、別の場面へ移る
 *   type: 文字を書く場所。押すと入力欄が出て、書いて Enter を押すと、別の場面へ移る
 *   say:  押すと返事が出るだけの場所
 * 構成ツリー、インスペクター、上の帯のボタンなど、どの場面にもある場所には、決まった返事を自動で付ける（common: false で外す）。
 *
 * クラウドの作業場所など、Playwright が Chromium を見つけられないときは、PLAYWRIGHT_CHROMIUM に実行ファイルの場所を渡す。
 */
import { spawn } from 'node:child_process';
import { createHash } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright';
import { practices } from './practice-scenes.mjs';

const PORT = 4178;
const BASE = `http://127.0.0.1:${PORT}`;
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = `${ROOT}static/help/assets/`;
const JSON_OUT = `${ROOT}help/practice.json`;
export const EXAMPLE_IMG = `${ROOT}packages/player/demo/img/`;
const VIEWPORT = { width: 1120, height: 720 };
// 2 倍で撮ると 1 枚が約 110 KB、1.5 倍だと約 75 KB（WebP）。画面の数が多いので 1.5 倍にしている
const SCALE = 1.5;
const QUALITY = 0.7;

const only = process.argv.slice(2);
const unknown = only.filter((id) => !practices.some((p) => p.id === id));
if (unknown.length > 0) throw new Error(`場面の id が違います: ${unknown.join(', ')}`);

const server = spawn(process.execPath, [`${ROOT}node_modules/vite/bin/vite.js`, 'preview', '--host', '127.0.0.1', '--port', String(PORT), '--strictPort'], { cwd: ROOT, stdio: 'ignore' });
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

const browser = await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM } : {});
const context = await browser.newContext({ viewport: VIEWPORT, deviceScaleFactor: SCALE });
const page = await context.newPage();
page.on('dialog', (d) => d.accept());
page.setDefaultTimeout(8000);
// PNG を WebP にするためのページ（Playwright のスクリーンショットは PNG と JPEG だけ）
const converter = await context.newPage();

const px = (n) => Math.round(n * SCALE);
async function toWebp(png) {
  const dataUrl = await converter.evaluate(
    async ({ b64, quality }) => {
      const img = new Image();
      img.src = `data:image/png;base64,${b64}`;
      await img.decode();
      const c = document.createElement('canvas');
      c.width = img.naturalWidth;
      c.height = img.naturalHeight;
      c.getContext('2d').drawImage(img, 0, 0);
      return c.toDataURL('image/webp', quality);
    },
    { b64: png.toString('base64'), quality: QUALITY }
  );
  return Buffer.from(dataUrl.slice(dataUrl.indexOf(',') + 1), 'base64');
}

const tid = (id) => page.getByTestId(id);
const tree = page.locator('aside.col.tree');
const center = page.locator('main.col.center');
const right = page.locator('aside.col.right');
const button = (name) => page.getByRole('button', { name, exact: true });

/** どの場面にもある場所と、その返事。広い場所を先に書く（後に書いたホットスポットが上に重なる） */
const COMMON = [
  [tree, '構成ツリー', 'ここは構成ツリーです。マニュアルの Topic と、その中の画面や手順が並びます。押して選んだものが、中央と右に出ます。'],
  [center, '中央の編集の場所', 'ここは中央の編集の場所です。構成ツリーで選んだ Topic の中身が出ます。'],
  [right, 'インスペクター', 'ここはインスペクターです。選んだものの詳しい項目が出ます。'],
  [page.locator('section.drawer'), '下の引き出し', 'ここは下の引き出しです。「素材」「遷移の地図」「検査」を開く場所です。'],
  [tid('file-menu'), '「ファイル」', '「ファイル」は、新規作成、開く、保存のメニューを開くボタンです。'],
  [tid('undo'), '「元に戻す」', '「元に戻す」は、直前の編集を取り消すボタンです。'],
  [tid('mode-edit'), '「編集」', '「編集」は、編集の画面にするボタンです。'],
  [tid('mode-play'), '「体験」', '「体験」は、読み手が見る形に切り替えるボタンです。'],
  [tid('issues'), '検査の結果', 'ここには検査の結果が出ます。問題が無ければ「問題なし」、あれば件数が出ます。'],
  [tid('help'), '「ヘルプ」', '「ヘルプ」は、この使い方のマニュアルを開くボタンです。']
];

/** 画像（WebP の中身のハッシュ → ファイル名）。同じ画面を 2 回撮ったときは、1 枚にまとめる */
const images = new Map();
const imageList = [];
function saveImage(webp, alt) {
  const hash = createHash('sha256').update(webp).digest('hex');
  if (!images.has(hash)) {
    const file = `practice-${String(images.size + 1 + imageOffset).padStart(3, '0')}.webp`;
    writeFileSync(`${OUT}${file}`, webp);
    images.set(hash, file);
    imageList.push({ file, alt, width: px(VIEWPORT.width), height: px(VIEWPORT.height) });
  }
  return images.get(hash);
}

/** 場所（Locator か、CSS の画素で書いた { x, y, width, height }）を、画像の画素の矩形にする */
async function coordsOf(where, what) {
  const b = typeof where.boundingBox === 'function' ? await where.first().boundingBox() : where;
  if (!b) throw new Error(`${what}: 場所が見つかりません`);
  const x1 = Math.max(0, b.x);
  const y1 = Math.max(0, b.y);
  const x2 = Math.min(VIEWPORT.width, b.x + b.width);
  const y2 = Math.min(VIEWPORT.height, b.y + b.height);
  if (x2 - x1 < 2 || y2 - y1 < 2) throw new Error(`${what}: 場所が画面の外にあります`);
  return [px(x1), px(y1), px(x2), px(y2)];
}

/** 1 つの Topic を撮るあいだ、場面の関数に渡す道具 */
function toolsFor(practice, screens) {
  let lastImage;
  let pointer = [0, 0];
  const s = {
    page,
    tid,
    tree,
    center,
    right,
    button,
    drawer: page.locator('section.drawer'),
    EXAMPLE_IMG,
    wait: (ms = 250) => page.waitForTimeout(ms),
    /** ポインターを何も無い場所へ動かして待つ（ポインターの下の表示が変わると配置がずれるので、座標を求める前に呼ぶ） */
    async settle() {
      await page.mouse.move(560, 4);
      await page.waitForTimeout(250);
    },
    /** ページを開き直す（Topic の無い、空のマニュアルの状態になる） */
    async fresh() {
      await page.goto(BASE + '/');
      await page.waitForSelector('[data-testid="help"]');
    },
    /** 券売機の例を開く。n を渡すと、n 番目（0 から）の Topic を選ぶ */
    async example(n) {
      await s.fresh();
      await tid('help').click();
      await tid('open-example').click();
      await page.waitForSelector('[data-testid="description-editor"]');
      if (n !== undefined) {
        await tid('tree-topic').nth(n).click();
        await s.wait(300);
      }
    },
    toTop: () => center.evaluate((el) => (el.scrollTop = 0)),
    /** ステージの画像の上の点（元の画像の画素）を、画面の座標にする */
    async onStage(x, y, imageWidth = 1280, imageHeight = 1024) {
      const c = await tid('screen-canvas').locator('.em-stage').boundingBox();
      return [c.x + (c.width * x) / imageWidth, c.y + (c.height * y) / imageHeight];
    },
    /** ドラッグの途中の、ポインターの位置（場面の関数が setPointer で覚えさせる） */
    setPointer(p) {
      pointer = p;
    },
    pointer: () => pointer,
    /** 点（画面の座標）のまわりの、押す場所にする小さな矩形 */
    around: ([x, y], r = 14) => ({ x: x - r, y: y - r, width: r * 2, height: r * 2 }),
    /**
     * プルダウンの選択肢を並べた一覧を、プルダウンの下に重ねる（ブラウザーが描く一覧は、スクリーンショットに写らない）。
     * 戻り値は、選択肢の文（か値）から、その行の Locator を返す関数。
     */
    async openList(select) {
      await select.evaluate((el) => {
        document.getElementById('practice-list')?.remove();
        const box = el.getBoundingClientRect();
        const list = document.createElement('div');
        list.id = 'practice-list';
        const width = Math.max(box.width, 150);
        const left = Math.min(box.left, window.innerWidth - width - 4);
        list.style.cssText = `position:fixed;left:${left}px;top:${box.bottom + 2}px;width:${width}px;z-index:9999;background:#fff;color:#1c2330;border:1px solid #8a94a6;border-radius:6px;box-shadow:0 6px 18px rgb(0 0 0 / 0.25);font:13px/1.5 system-ui,sans-serif;padding:4px 0;`;
        const row = (text, value, current) => {
          const d = document.createElement('div');
          d.textContent = (current ? '✓ ' : '　 ') + text;
          d.dataset.value = value;
          d.dataset.text = text.trim();
          d.style.cssText = `padding:3px 10px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;${current ? 'background:#dbe8fb;' : ''}`;
          list.append(d);
        };
        for (const child of el.children) {
          if (child.tagName === 'OPTION') row(child.textContent, child.value, child.value === el.value);
          else {
            const g = document.createElement('div');
            g.textContent = child.label;
            g.style.cssText = 'padding:5px 10px 1px;font-weight:700;color:#5d6878;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;';
            list.append(g);
            for (const o of child.children) row(o.textContent, o.value, o.value === el.value);
          }
        }
        document.body.append(list);
        // 下にはみ出すときは、プルダウンの上に出す
        const h = list.getBoundingClientRect().height;
        if (box.bottom + 2 + h > window.innerHeight) list.style.top = `${Math.max(2, box.top - h - 2)}px`;
      });
      return (textOrValue) => page.locator(`#practice-list [data-text="${textOrValue}"], #practice-list [data-value="${textOrValue}"]`).first();
    },
    closeList: () => page.evaluate(() => document.getElementById('practice-list')?.remove()),
    /**
     * いまの画面を、場面 1 つにする。
     *   key: この Topic の中での場面の名前（go / type の行き先に使う）
     *   caption: 短い名前
     *   task: 「やること」に出す文。最後の場面では、できたことを書く
     *   go: [[場所, 行き先の key, 名前], …]
     *   type: [[場所, 行き先の key, 名前], …]
     *   say: [[場所, 名前, 返事], …]
     *   common: false で、どの場面にもある場所の返事を付けない（ダイアログが開いているときなど）
     *   reuse: true で、直前の場面の画像をそのまま使う（同じ画面に、別の「やること」を付けるとき）
     *   keepMouse: true で、撮る前にポインターを動かさない（ドラッグの途中を撮るとき）
     */
    async scene(key, caption, task, { go = [], type = [], say = [], common = true, reuse = false, keepMouse = false } = {}) {
      const what = `「${practice.title}」の場面 ${key}`;
      if (screens.some((x) => x.key === key)) throw new Error(`${what}: key が 2 回使われています`);
      // 押す場所が列の下に隠れているときは、見える所まで送ってから撮る
      for (const [where] of [...go, ...type]) if (typeof where.scrollIntoViewIfNeeded === 'function') await where.first().scrollIntoViewIfNeeded();
      let image = lastImage;
      if (!reuse || !image) {
        // 5 秒で消える知らせは、撮る時刻で写ったり写らなかったりするので、撮る前に閉じる
        await page.evaluate(() => document.querySelectorAll('[data-testid="toast"] button').forEach((b) => b.click()));
        if (!keepMouse) await page.mouse.move(560, 4);
        await page.waitForTimeout(250);
        image = saveImage(await toWebp(await page.screenshot({ type: 'png' })), `${practice.title}: ${caption}`);
        lastImage = image;
      }
      const hotspots = [];
      if (common) {
        for (const [where, label, text] of COMMON) {
          if ((await where.count()) === 0 || !(await where.first().isVisible())) continue;
          hotspots.push({ coords: await coordsOf(where, `${what} の ${label}`), label, text, action: 'read' });
        }
      }
      // 返事だけの場所は、送った後に画面の外へ出ていれば載せない
      for (const [where, label, text] of say) {
        const coords = await coordsOf(where, `${what} の ${label}`).catch(() => null);
        if (!coords) continue;
        // ほかのもの（引き出しなど）の下に隠れている場所も載せない
        if (typeof where.evaluate === 'function') {
          const shown = await where.first().evaluate((el) => {
            const r = el.getBoundingClientRect();
            const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
            return !!top && (el.contains(top) || top.contains(el) || !!top.closest('label')?.contains(el));
          });
          if (!shown) continue;
        }
        hotspots.push({ coords, label, text, action: 'read' });
      }
      for (const [where, to, label] of go) hotspots.push({ coords: await coordsOf(where, `${what} の ${label}`), label, to, action: 'press' });
      for (const [where, to, label] of type) hotspots.push({ coords: await coordsOf(where, `${what} の ${label}`), label, to, action: 'input' });
      // 押す場所が、ほかのもの（引き出しやダイアログ）の下になっていないかを確かめる
      for (const [where, , label] of [...go, ...type]) {
        if (typeof where.evaluate !== 'function') continue;
        const visible = await where.first().evaluate((el) => {
          const r = el.getBoundingClientRect();
          const top = document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2);
          return !!top && (el.contains(top) || !!top.closest('label')?.contains(el));
        });
        if (!visible) throw new Error(`${what} の ${label}: 押す場所が、ほかのものの下に隠れています`);
      }
      screens.push({ key, image, caption, description: task, hotspots });
    }
  };
  return s;
}

// 一部だけ作り直すときは、残りの Topic と画像を help/practice.json から引き継ぐ
let previous = { topics: [], images: [] };
if (only.length > 0 && existsSync(JSON_OUT)) previous = JSON.parse(readFileSync(JSON_OUT, 'utf8'));
mkdirSync(OUT, { recursive: true });
let imageOffset = 0;
if (only.length === 0) {
  for (const f of readdirSync(OUT)) if (f.startsWith('practice-')) rmSync(`${OUT}${f}`);
} else {
  imageOffset = Math.max(0, ...previous.images.map((i) => Number(i.file.match(/(\d+)/)?.[1] ?? 0)));
}

const topics = [];
try {
  for (const practice of practices) {
    if (only.length > 0 && !only.includes(practice.id)) {
      const kept = previous.topics.find((t) => t.id === practice.id);
      if (kept) topics.push(kept);
      continue;
    }
    const screens = [];
    await practice.run(toolsFor(practice, screens));
    await page.evaluate(() => document.getElementById('practice-list')?.remove());
    for (const screen of screens)
      for (const h of screen.hotspots)
        if (h.to && !screens.some((x) => x.key === h.to)) throw new Error(`「${practice.title}」の場面 ${screen.key}: 行き先「${h.to}」という key の場面がありません`);
    topics.push({ id: practice.id, title: practice.title, summary: practice.summary, screens });
    console.log(`${practice.id}: 場面 ${screens.length} 枚`);
  }
} catch (e) {
  console.error(e);
  try {
    await page.screenshot({ path: `${ROOT}help/failed.png` });
    console.error(`失敗したときの画面: ${ROOT}help/failed.png`);
  } catch {
    /* 撮れない */
  }
  await browser.close();
  server.kill();
  process.exit(1);
}
await browser.close();
server.kill();

// 使っている画像だけを一覧に残す
const used = new Set(topics.flatMap((t) => t.screens.map((x) => x.image)));
const allImages = [...previous.images, ...imageList].filter((i) => used.has(i.file));
writeFileSync(JSON_OUT, JSON.stringify({ viewport: VIEWPORT, scale: SCALE, images: allImages, topics }, null, 2) + '\n');
const screenCount = topics.reduce((n, t) => n + t.screens.length, 0);
console.log(`Topic ${topics.length} 個、場面 ${screenCount} 枚、画像 ${allImages.length} 枚を、${JSON_OUT} と ${OUT} に書き出しました。`);
