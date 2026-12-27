/**
 * ヘルプの図を、Editor の画面から撮る（ヘルプを作る処理の前半）。
 *
 * 使い方: npm run help:shots（Editor をビルドしてから、このスクリプトを実行する）
 *   - build/ を vite preview で配り、Playwright（Chromium）で Editor を操作して撮る
 *   - 題材は、同梱の券売機の例（「ヘルプ」→「券売機の例を開く」）
 *   - 「ヘルプ」を開いた図には、ビルドした時点のヘルプが写る。ヘルプの最初の Topic を変えたときは、npm run make:help を 2 回実行する
 *   - 画像を static/help/assets/ に、図の一覧を help/shots.json に書き出す（画像は、Editor の「ヘルプ」が読む場所に直接置く）
 *
 * help/shots.json には、図ごとに、ファイル名・幅・高さ・撮った範囲（clip）・印を付けた要素の位置（marks）を書く。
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
const OUT = `${ROOT}static/help/assets/`;
const JSON_OUT = `${ROOT}help/shots.json`;
const EXAMPLE_IMG = `${ROOT}packages/player/demo/img/`;
// Editor の 3 列が収まる最小に近い幅。これより広いと、Player の中で縮んで文字が読めない
const VIEWPORT = { width: 1120, height: 720 };
const SCALE = 2;
const MARK = '3px solid #e0492b';

// npx を通すと、終わりに kill しても vite が残るので、node で直接起動する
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

// Playwright が Chromium を見つけられないとき（クラウドの作業場所など）は、PLAYWRIGHT_CHROMIUM に実行ファイルの場所を渡す
const browser = await chromium.launch(process.env.PLAYWRIGHT_CHROMIUM ? { executablePath: process.env.PLAYWRIGHT_CHROMIUM } : {});
const page = await browser.newPage({ viewport: VIEWPORT, deviceScaleFactor: SCALE });
page.on('dialog', (d) => d.accept());
page.setDefaultTimeout(8000);

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });

const shots = [];
const px = (n) => Math.round(n * SCALE);

/**
 * いまの画面を撮る。
 *   area: 切り出す範囲にする要素（Locator）。省くと画面の全体
 *   until: 範囲の下の端にする要素（Locator）。列の下の空きを撮らないために使う
 *   marks: { 名前: Locator }。赤い枠を付け、位置を shots.json に書く
 *   spots: { 名前: Locator }。枠は付けず、位置だけを shots.json に書く（画面の流れの Topic のホットスポットにする）
 * 画面の全体を撮るとき（area を省いたとき）は JPEG にする。PNG だと 1 枚が 400 KB を超える。
 */
async function shot(name, alt, { area, until, marks = {}, spots = {}, pad = 6 } = {}) {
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
  const file = area ? `${name}.png` : `${name}.jpg`;
  await page.screenshot({ path: `${OUT}${file}`, clip, ...(area ? { type: 'png' } : { type: 'jpeg', quality: 72 }) });

  const positions = {};
  for (const [key, m] of [...Object.entries(marks), ...Object.entries(spots)]) {
    const b = await m.boundingBox();
    if (!b) throw new Error(`「${name}」の印「${key}」が見つかりません`);
    const x1 = Math.max(0, b.x - clip.x);
    const y1 = Math.max(0, b.y - clip.y);
    const x2 = Math.min(clip.width, b.x + b.width - clip.x);
    const y2 = Math.min(clip.height, b.y + b.height - clip.y);
    if (x2 <= x1 || y2 <= y1) throw new Error(`「${name}」の印「${key}」が、撮った範囲の外にあります`);
    positions[key] = [px(x1), px(y1), px(x2), px(y2)];
  }
  for (const m of Object.values(marks)) {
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
    await page.screenshot({ path: `${ROOT}help/failed.png` });
    console.error(`失敗したときの画面: ${ROOT}help/failed.png`);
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

  // ---- 共通の操作: 検査（足した画面が到達できない、という警告が出ている状態）---------------
  await tid('drawer-check').click();
  await page.waitForSelector('[data-testid="issues-panel"]');
  await shot('check-panel', '下の「検査」。エラーと警告が Topic ごとに並ぶ', { area: drawer });
  await tid('drawer-check').click();

  // ---- はじめに: 画面の見かた（券売機の例を開き直す）------------------------------------
  const openExample = async () => {
    await tid('help').click();
    await tid('open-example').click();
    await page.waitForSelector('[data-testid="description-editor"]');
    await page.waitForTimeout(300);
  };
    await tid('help').click();
  await page.waitForSelector('[data-testid="help-dialog"]');
  await page.waitForTimeout(600);
  await shot('ui-help', '「ヘルプ」を押したところ', { spots: { example: tid('open-example'), self: tid('help-open-example'), close: page.locator('[data-testid="help-dialog"] button:has-text("×")') } });
  await shot('help-dialog-example', '「ヘルプ」の右上の「券売機の例を開く」', {
    area: page.locator('[data-testid="help-dialog"] .head'),
    marks: { example: tid('open-example') },
    pad: 10
  });
  await tid('open-example').click();
  await page.waitForSelector('[data-testid="description-editor"]');
  await page.waitForTimeout(300);
  await shot('example-opened', '券売機の例を開いたところ。構成ツリーに 4 つの Topic が並ぶ', {});

  await tid('tree-topic').nth(1).click();
  await page.waitForSelector('[data-testid="edit-stage"]');
  await shot('ui-overview', '編集の画面。左に構成ツリー、中央にステージ、右にインスペクター', {
    spots: {
      tree, center, right,
      file: tid('file-menu'), undo: tid('undo'), play: tid('mode-play'), check: tid('issues'), help: tid('help'),
      assets: tid('drawer-assets'), map: tid('drawer-map'), checkTab: tid('drawer-check')
    }
  });
  await tid('file-menu').click();
  await page.waitForSelector('[data-testid="file-menu-list"]');
  await shot('ui-filemenu', '「ファイル」のメニューを開いたところ', {
    spots: { menu: tid('file-menu'), new: tid('new'), open: tid('open'), save: tid('save'), saveAs: tid('save-as'), exportHtml: tid('export-html'), importFolder: tid('import-folder') }
  });
  for (const [name, key, alt] of [
    ['file-menu-new', 'new', '「ファイル」のメニューの「新規作成」'],
    ['file-menu-open', 'open', '「ファイル」のメニューの「開く…」'],
    ['file-menu-save', 'save', '「ファイル」のメニューの「保存」と「名前を付けて保存…」'],
    ['file-menu-export', 'export-html', '「ファイル」のメニューの「HTML としてエクスポート…」'],
    ['file-menu-import', 'import-folder', '「ファイル」のメニューの「展開したフォルダーから取り込む…」']
  ])
    await shot(name, alt, { area: tid('file-menu-list'), marks: { item: tid(key) }, pad: 44 });
  await page.keyboard.press('Escape');
  await page.waitForTimeout(200);
  if (await tid('file-menu-list').count()) await tid('file-menu').click();

  await tid('drawer-assets').click();
  await page.waitForSelector('[data-testid="asset-card"]');
  await shot('ui-drawer', '下の引き出しの「素材」を開いたところ', {
    spots: { assets: tid('drawer-assets'), map: tid('drawer-map'), checkTab: tid('drawer-check'), close: drawer.locator('button:has-text("×")').first() }
  });

  // ---- 共通の操作: 素材、マスク -----------------------------------------------------------
  await shot('assets-drawer', '下の「素材」。画像の一覧と、「画像を追加」', { area: drawer, marks: { add: tid('assets-add') } });
  await tid('asset-card').first().locator('.thumb').click();
  await page.waitForSelector('[data-testid="asset-form"]');
  await shot('asset-form', '素材を選んだときのインスペクター。「代替テキスト」', { area: right, until: tid('asset-remove'), marks: { alt: tid('asset-alt') } });
  await shot('asset-mask-button', '素材を選んだときのインスペクター。「マスク（塗りつぶし）」', { area: right, until: tid('asset-remove'), marks: { mask: tid('asset-mask') } });
  await shot('asset-remove', '素材を選んだときのインスペクター。「この素材を削除」', { area: right, until: tid('asset-remove'), marks: { remove: tid('asset-remove') } });
  await tid('asset-mask').click();
  await page.waitForSelector('[data-testid="mask-canvas"]');
  await page.waitForTimeout(400);
  {
    const c = await tid('mask-canvas').boundingBox();
    await page.mouse.move(c.x + c.width * 0.52, c.y + c.height * 0.4);
    await page.mouse.down();
    await page.mouse.move(c.x + c.width * 0.7, c.y + c.height * 0.5, { steps: 4 });
    await page.mouse.move(c.x + c.width * 0.93, c.y + c.height * 0.62, { steps: 4 });
    await page.mouse.up();
  }
  await shot('mask-dialog', 'マスクの画面。隠したい場所を囲んだところ', { area: page.locator('dialog[open]'), marks: { apply: tid('mask-apply') } });
  await page.locator('dialog[open] button:has-text("×")').first().click();
  await tid('drawer-assets').click();

  // ---- 共通の操作: Topic、適用範囲 --------------------------------------------------------
  await tid('tree-topic').nth(2).click();
  await page.waitForSelector('[data-testid="procedure-editor"]');
  await shot('topic-add', '構成ツリーの下の、Topic の種類のプルダウンと「Topic を追加」', {
    area: tree,
    marks: { add: tid('add-topic').locator('xpath=..') }
  });
  await shot('topic-add-row', '構成ツリーの下の、Topic の種類のプルダウンと「Topic を追加」', { area: tid('add-topic').locator('xpath=..'), pad: 12 });
  await shot('topic-move', '構成ツリーの、選んだ Topic の行の「↑」「↓」', { area: tree, marks: { row: tid('tree-topic').nth(2).locator('xpath=..') } });
  await shot('topic-inspector', 'Topic を選んだときのインスペクター。「題名」「種類」「概要」と「削除」', {
    area: right,
    until: right.getByRole('button', { name: '削除', exact: true }),
    marks: { title: tid('topic-title') }
  });
  // 目次のまとまり。撮った後に、まとまりを消して元の並びに戻す
  await tid('add-group').click();
  await tid('tree-group-title').fill('係員の作業');
  await tid('topic-group').selectOption({ label: '係員の作業' });
  await shot('group-tree', '構成ツリーの、まとまりの見出しと「まとまりを追加」', { area: tree, marks: { heading: tid('tree-group'), add: tid('add-group') } });
  await shot('group-inspector', 'Topic を選んだときのインスペクターの「目次のまとまり」', {
    area: right,
    until: right.getByRole('button', { name: '削除', exact: true }),
    marks: { group: tid('topic-group') }
  });
  await tid('tree-group-remove').click();
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="tree-group"]').length === 0);
  await shot('scope-refs', '手順の Topic の上の「適用範囲」', { area: center, until: page.locator('main fieldset').first(), marks: { scope: page.locator('main fieldset').first() } });
  await tid('tree-root').click();
  await page.waitForSelector('[data-testid="manual-title"]');
  await shot('scope-list', '「マニュアル」のインスペクターの「適用範囲（Scope）」', { area: right, marks: { scope: tid('scope').first() } });

  // ---- 手順を書く ------------------------------------------------------------------------
  await tid('tree-topic').nth(2).click();
  await page.waitForSelector('[data-testid="procedure-editor"]');
  await tid('step-text').nth(1).click();
  await page.waitForSelector('[data-testid="step-form"]');
  const editor = tid('procedure-editor');
  await shot('proc-editor', '手順の Topic。番号の付いた行が手順で、文をその場で書く', { area: center, marks: { text: tid('step-text').nth(1) } });
  const stepRow = editor.locator('[data-step-id].selected').first();
  const stepButtons = stepRow.locator('.tools');
  await shot('proc-buttons', '選んだ手順の行。右に、上から「↑」「↓」「⇥」「⇤」「×」のボタンが並ぶ', {
    area: stepRow,
    marks: { buttons: stepButtons },
    pad: 10
  });
  await shot('proc-expected', '手順の文の下の「→」の欄と、「注意書きを追加」', {
    area: center,
    marks: { expected: editor.getByPlaceholder('結果を書く（任意）').nth(1), note: editor.getByRole('button', { name: '注意書きを追加' }).nth(1) }
  });
  await shot('proc-figure', '手順を選んだときのインスペクター。「図」', { area: right, until: button('この手順を削除'), marks: { figure: tid('add-figure') } });
  await shot('proc-branch', '手順を選んだときのインスペクター。「分岐（この手順の後の行き先）」', { area: right, until: button('この手順を削除'), marks: { branch: tid('add-branch') } });
  await tid('add-branch').click();
  await page.waitForSelector('[data-testid="branch"]');
  await shot('proc-branch-added', '「＋ 行き先」を押した後。条件と行き先の欄が出る', { area: right, until: button('この手順を削除'), marks: { branch: tid('branch').first() } });
  await tid('undo').click();

  // ---- 説明を書く ------------------------------------------------------------------------
  await tid('tree-topic').nth(0).click();
  await page.waitForSelector('[data-testid="description-editor"]');
  const desc = tid('description-editor');
  await shot('desc-editor', '説明の Topic。見出しの中に、段落と箇条書きが入っている', { area: center });
  const addRow = desc.getByText('ブロックを追加:', { exact: true }).locator('xpath=..');
  await shot('desc-add', '本文の下の「ブロックを追加:」', { area: center, marks: { add: addRow } });
  await addRow.getByRole('button', { name: '表', exact: true }).click();
  await page.waitForTimeout(300);
  const rowButton = desc.getByRole('button', { name: '＋ 行' }).last();
  await shot('desc-table', '表のブロック。「＋ 行」「＋ 列」で行と列を足す', { area: center, marks: { buttons: rowButton.locator('xpath=..') } });
  await tid('undo').click();
  await addRow.getByRole('button', { name: '図', exact: true }).click();
  await page.waitForTimeout(300);
  await shot('desc-figure', '図のブロック。「図の素材」で画像を選ぶ', { area: center, marks: { asset: tid('figure-asset').last() } });
  await tid('undo').click();

  // ---- 困ったときを書く ------------------------------------------------------------------
  await tid('tree-topic').nth(3).click();
  await page.waitForSelector('[data-testid="step-question"]');
  await tid('step-question').first().click();
  await shot('ts-question', '困ったときの Topic。「Q.」の欄に問いを書く', { area: center, marks: { question: tid('step-question').first() } });
  await shot('ts-answers', '問いの下の答え。答えごとに、右のプルダウンで行き先を選ぶ', { area: center, marks: { answer: tid('answer-text').first().locator('xpath=..'), add: tid('add-answer').first() } });
  await shot('ts-resolution', '問いの無い手順が「対処」になる', { area: center, marks: { resolution: tid('step-text').nth(1) } });

  // ---- 共通の操作: 体験で確かめる ---------------------------------------------------------
  await tid('tree-topic').nth(1).click();
  await page.waitForSelector('[data-testid="edit-stage"]');
  await tid('mode-play').click();
  await page.waitForSelector('[data-testid="play"] [data-hotspot]');
  await page.waitForTimeout(300);
  await center.evaluate((el) => (el.scrollTop = 0));
  const playSpot = page.locator('[data-testid="play"] [data-hotspot]');
  const playButton = (name) => page.locator(`[data-testid="play"] button:has-text("${name}")`).first();
  const toTop = () => center.evaluate((el) => (el.scrollTop = 0));
  await shot('play-1', '体験の最初の画面', { spots: { edit: tid('mode-edit'), spot: playSpot.first(), hints: page.locator('[data-testid="play"] label').first() } });
  await playSpot.first().click();
  await page.waitForTimeout(400);
  await playButton('戻る').scrollIntoViewIfNeeded();
  await shot('play-2', 'ホットスポットを押して、次の画面へ移ったところ', { spots: { edit: tid('mode-edit'), back: playButton('戻る'), restart: playButton('最初から') } });
  await tid('mode-edit').click();

  // ---- はじめに: 新しいマニュアルを作る、ひと通り作ってみる -------------------------------
  await tid('file-menu').click();
  await tid('new').click();
  await page.waitForTimeout(400);
  await page.getByLabel('追加する Topic の種類').selectOption('screenFlow');
  await shot('new-manual', '「新規作成」の直後。Topic の無い、空のマニュアル', {});
  await shot('tour-start', '空のマニュアル', { spots: { add: tid('add-topic') } });
  await tid('tree-root').click();
  await page.waitForSelector('[data-testid="manual-title"]');
  await shot('new-manual-info', '「マニュアル」のインスペクター。「題名」「言語」「版」「説明」', { area: right, until: tid('add-scope'), marks: { title: tid('manual-title') } });
  await tid('add-topic').click();
  await page.waitForSelector('[data-testid="edit-stage-empty"], [data-testid="edit-stage"]');
  await page.waitForTimeout(300);
  await shot('tour-topic', '「画面の流れ」の Topic を足したところ', { spots: { add: button('画面を追加（画像を選ぶ）') } });
  await tid('add-screen-input').setInputFiles([`${EXAMPLE_IMG}top.png`, `${EXAMPLE_IMG}station.png`, `${EXAMPLE_IMG}payment.png`]);
  await page.waitForFunction(() => document.querySelectorAll('[data-testid="tree-screen"]').length === 3);
  await tid('tree-screen').nth(0).click();
  await page.waitForTimeout(500);
  await shot('tour-screens', '画像を 3 枚選んだところ。画面が 3 つできる', { spots: { rect: tid('tool-rect') } });
  await tid('tool-rect').click();
  {
    const c = await tid('screen-canvas').locator('.em-stage').boundingBox();
    const p = (x, y) => [c.x + (c.width * x) / 1280, c.y + (c.height * y) / 1024];
    const [ax, ay] = p(653, 177);
    const [bx, by] = p(1203, 364);
    await page.mouse.move(ax, ay);
    await page.mouse.down();
    await page.mouse.move((ax + bx) / 2, (ay + by) / 2, { steps: 4 });
    await page.mouse.move(bx, by, { steps: 4 });
    await page.mouse.up();
  }
  await page.waitForSelector('[data-testid="hotspot-form"]');
  await tid('hotspot-label').fill('乗換案内から購入');
  await shot('tour-drawn', '「乗換案内から購入」のボタンを矩形で囲み、ラベルを書いたところ', { spots: { label: tid('hotspot-label'), transition: tid('hotspot-transition') } });
  await tid('hotspot-transition').selectOption({ label: 'STEP2' });
  await page.waitForTimeout(300);
  await shot('tour-linked', '遷移先に「STEP2」を選んだところ', { spots: { transition: tid('hotspot-transition'), play: tid('mode-play') } });
  await tid('mode-play').click();
  await page.waitForSelector('[data-testid="play"] [data-hotspot]');
  await page.waitForTimeout(300);
  await center.evaluate((el) => (el.scrollTop = 0));
  await shot('tour-play', '「体験」に切り替えたところ', { spots: { spot: playSpot.first() } });
  await playSpot.first().click();
  await page.waitForTimeout(400);
  await toTop();
  await shot('tour-play-2', '描いたホットスポットを押して、STEP2 へ移ったところ', { spots: { edit: tid('mode-edit') } });
  await tid('mode-edit').click();
  await tid('file-menu').click();
  await page.waitForSelector('[data-testid="file-menu-list"]');
  await shot('tour-save', '「ファイル」のメニューの「保存」', { spots: { save: tid('save') } });
  await page.keyboard.press('Escape');
} catch (e) {
  await fail(e);
}

writeFileSync(JSON_OUT, JSON.stringify({ viewport: VIEWPORT, scale: SCALE, shots }, null, 2) + '\n');
await browser.close();
server.kill();
console.log(`図 ${shots.length} 枚を ${OUT} に、図の一覧を ${JSON_OUT} に書き出しました。`);
