/**
 * ヘルプの「やってみる」形の試作を 1 つ作る（Editor の「ヘルプ」には入れない）。
 *
 * 使い方: npm run help:prototype（Editor をビルドしてから、このスクリプトを実行する）
 *   - 題材は「遷移先をつなぐ」。Editor で券売機の例を開き、STEP1 のホットスポットの遷移先を外した状態から始める
 *   - Editor の画面の全体を撮り、その上にホットスポットを置いた「画面の流れ」の Topic を 1 つ作る
 *   - 比べるために、今のヘルプの手順の Topic「遷移先をつなぐ」を同じマニュアルに入れる
 *   - help/prototype/practice.html（ブラウザーで開くだけで試せる 1 つの HTML）と manual.json を書き出す
 *
 * 画面は 1 本の列ではない。遷移先に STEP3 を選ぶと、そのまま「体験」まで進めて、違う画面へ移るのを見てから直せる。
 * つなぐ前に「体験」を押すと、押しても進まないのを見られる。
 *
 * 「遷移先の画面」のプルダウンは、ブラウザーが描く一覧がスクリーンショットに写らないので、
 * 同じ選択肢を並べた一覧を、撮るときだけ画面に重ねている。
 *
 * クラウドの作業場所など、Playwright が Chromium を見つけられないときは、PLAYWRIGHT_CHROMIUM に実行ファイルの場所を渡す。
 */
import { spawn } from 'node:child_process';
import { mkdirSync, readFileSync, rmSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { setTimeout as sleep } from 'node:timers/promises';
import { chromium } from 'playwright';
import { validateManual } from '@shuji-bonji/experiential-manual-model';
import { buildExportHtml } from '../../src/lib/export-html.ts';

const PORT = 4177;
const BASE = `http://127.0.0.1:${PORT}`;
const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const OUT = `${ROOT}help/prototype/`;
const VIEWPORT = { width: 1120, height: 720 };
const SCALE = 2;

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
const page = await browser.newPage({ viewport: VIEWPORT, deviceScaleFactor: SCALE });
page.on('dialog', (d) => d.accept());
page.setDefaultTimeout(8000);

/** 撮った図。{ 名前: { data, width, height, spots: { 名前: [x1, y1, x2, y2] } } } */
const shots = {};
const px = (n) => Math.round(n * SCALE);

/** いまの画面の全体を撮り、spots（{ 名前: Locator }）の位置を画像の画素で記録する */
async function shot(name, alt, spots = {}) {
  await page.evaluate(() => document.querySelectorAll('[data-testid="toast"] button').forEach((b) => b.click()));
  await page.waitForTimeout(250);
  const data = await page.screenshot({ type: 'jpeg', quality: 72 });
  const positions = {};
  for (const [key, locator] of Object.entries(spots)) {
    const b = await locator.boundingBox();
    if (!b) throw new Error(`「${name}」の場所「${key}」が見つかりません`);
    const x1 = Math.max(0, b.x);
    const y1 = Math.max(0, b.y);
    const x2 = Math.min(VIEWPORT.width, b.x + b.width);
    const y2 = Math.min(VIEWPORT.height, b.y + b.height);
    if (x2 <= x1 || y2 <= y1) throw new Error(`「${name}」の場所「${key}」が、画面の外にあります`);
    positions[key] = [px(x1), px(y1), px(x2), px(y2)];
  }
  shots[name] = { data, alt, width: px(VIEWPORT.width), height: px(VIEWPORT.height), spots: positions };
}

const tid = (id) => page.getByTestId(id);
const tree = page.locator('aside.col.tree');
const right = page.locator('aside.col.right');
const drawerBar = page.locator('section.drawer');
const stage = tid('edit-stage');
const stageHotspot = page.locator('[data-testid="edit-stage"] [data-hotspot]').first();
const select = tid('hotspot-transition');
const playSpot = page.locator('[data-testid="play"] [data-hotspot]');
const toTop = () => page.locator('main.col.center').evaluate((el) => (el.scrollTop = 0));

/**
 * 「遷移先の画面」の選択肢を並べた一覧を、プルダウンの下に重ねる（撮るときだけ）。
 * 戻り値は { 選択肢の値: Locator }。
 */
async function openList() {
  await select.evaluate((el) => {
    const box = el.getBoundingClientRect();
    const list = document.createElement('div');
    list.id = 'prototype-list';
    list.style.cssText = `position:fixed;left:${box.left}px;top:${box.bottom + 2}px;width:${box.width}px;z-index:9999;background:#fff;color:#1c2330;border:1px solid #8a94a6;border-radius:6px;box-shadow:0 6px 18px rgb(0 0 0 / 0.25);font:13px/1.5 system-ui,sans-serif;padding:4px 0;`;
    const row = (text, value, current) => {
      const d = document.createElement('div');
      d.textContent = (current ? '✓ ' : '　 ') + text;
      d.dataset.value = value;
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
  });
  const option = (value) => page.locator(`#prototype-list [data-value="${value}"]`);
  return { none: option(''), add: option('__new__'), step1: option('scr-top'), step2: option('scr-station'), step3: option('scr-payment'), step32: option('scr-shortage'), procedure: option('stp-open-1') };
}
const closeList = () => page.evaluate(() => document.getElementById('prototype-list')?.remove());

try {
  // ---- 券売機の例を開き、STEP1 のホットスポットの遷移先を外す ------------------------------
  await page.goto(BASE + '/');
  await tid('help').click();
  await tid('open-example').click();
  await tid('tree-topic').nth(1).click();
  await page.waitForSelector('[data-testid="edit-stage"]');
  await stageHotspot.click();
  await page.waitForSelector('[data-testid="hotspot-form"]');
  await select.selectOption('');
  await tid('tree-screen').nth(0).click();
  await page.waitForTimeout(200);

  const common = { tree, right, play: tid('mode-play'), edit: tid('mode-edit'), help: tid('help'), drawer: drawerBar };

  // ---- つなぐ前 ---------------------------------------------------------------------------
  await shot('start', 'Editor の編集の画面。券売機の例の STEP1 を開いている', { ...common, spot: stageHotspot, stage });

  await tid('mode-play').click();
  await page.waitForSelector('[data-testid="play"] [data-hotspot]');
  await toTop();
  await shot('play-unlinked', '「体験」に切り替えたところ。まだ遷移先をつないでいない', { edit: tid('mode-edit'), spot: playSpot.first() });
  await playSpot.first().click();
  await page.waitForTimeout(300);
  await toTop();
  await shot('play-unlinked-pressed', '遷移先の無いホットスポットを押したところ。画面は変わらない', { edit: tid('mode-edit'), spot: playSpot.first() });
  await tid('mode-edit').click();
  await page.waitForSelector('[data-testid="edit-stage"]');

  // ---- ホットスポットを選び、遷移先を選ぶ ---------------------------------------------------
  await stageHotspot.click();
  await page.waitForSelector('[data-testid="hotspot-form"]');
  const form = { select, label: tid('hotspot-label'), action: page.locator('[data-testid="hotspot-form"] fieldset').first(), remove: tid('hotspot-remove'), coords: tid('hotspot-coords') };
  await shot('selected', 'ホットスポットを選んだところ。右に、ホットスポットの欄が出ている', { ...common, ...form, spot: stageHotspot });
  await shot('choose', '「遷移先の画面」の選択肢', { ...(await openList()), select });
  await closeList();

  // ---- STEP3 を選んだとき（違う画面へつないだ）-----------------------------------------------
  await select.selectOption('scr-payment');
  await page.waitForTimeout(200);
  await shot('linked-wrong', '遷移先に STEP3 を選んだところ', { ...common, ...form, spot: stageHotspot });
  await shot('choose-wrong', '「遷移先の画面」の選択肢。STEP3 を選んである', { ...(await openList()), select });
  await closeList();
  await tid('mode-play').click();
  await page.waitForSelector('[data-testid="play"] [data-hotspot]');
  await playSpot.first().click();
  await page.waitForTimeout(400);
  await toTop();
  await shot('play-wrong-moved', '「体験」でホットスポットを押し、STEP3 へ移ったところ', { edit: tid('mode-edit') });
  await tid('mode-edit').click();
  await page.waitForSelector('[data-testid="edit-stage"]');

  // ---- STEP2 を選んだとき --------------------------------------------------------------------
  await tid('tree-screen').nth(0).click();
  await stageHotspot.click();
  await page.waitForSelector('[data-testid="hotspot-form"]');
  await select.selectOption('scr-station');
  await page.waitForTimeout(200);
  await shot('linked', '遷移先に STEP2 を選んだところ', { ...common, ...form, spot: stageHotspot });
  await tid('mode-play').click();
  await page.waitForSelector('[data-testid="play"] [data-hotspot]');
  await toTop();
  await shot('play', '「体験」に切り替えたところ', { edit: tid('mode-edit'), spot: playSpot.first() });
  await playSpot.first().click();
  await page.waitForTimeout(400);
  await toTop();
  await shot('play-moved', '「体験」でホットスポットを押し、STEP2 へ移ったところ', { edit: tid('mode-edit') });
} catch (e) {
  console.error(e);
  await browser.close();
  server.kill();
  process.exit(1);
}
await browser.close();
server.kill();

// ---- マニュアルを組み立てる -------------------------------------------------------------------

const assets = [];
const assetOf = new Map();
function asset(name) {
  if (!assetOf.has(name)) {
    const s = shots[name];
    const id = `asset-${name}`;
    assets.push({ id, kind: 'image', source: { data: `data:image/jpeg;base64,${s.data.toString('base64')}`, mediaType: 'image/jpeg', width: s.width, height: s.height }, alt: s.alt });
    assetOf.set(name, id);
  }
  return assetOf.get(name);
}

/**
 * 画面を 1 つ作る。
 *   go: 先へ進む場所。{ at: 図の場所の名前, label, to: 画面の key }
 *   say: 押すと返事が出るだけの場所。{ at, label, text }
 * 後に書いたホットスポットが上に重なるので、広い場所（構成ツリーなど）を先に、その中の狭い場所を後に書く。
 */
function screen(key, shotName, caption, description, { go = [], say = [] } = {}) {
  const at = (name) => {
    const c = shots[shotName].spots[name];
    if (!c) throw new Error(`図「${shotName}」に、場所「${name}」がありません`);
    return c;
  };
  return {
    id: `scr-${key}`,
    caption,
    assetRef: asset(shotName),
    description,
    hotspots: [
      ...say.map((h, i) => ({ id: `hs-${key}-say-${i + 1}`, label: h.label, description: h.text, shape: 'rect', coords: at(h.at), action: 'read' })),
      ...go.map((h, i) => ({ id: `hs-${key}-go-${i + 1}`, label: h.label, shape: 'rect', coords: at(h.at), action: 'press', transition: { to: `scr-${h.to}` } }))
    ]
  };
}

const sayTree = { at: 'tree', label: '構成ツリー', text: 'ここは構成ツリーです。Topic と画面を選ぶ場所で、STEP1 はもう選んであります。' };
const sayDrawer = { at: 'drawer', label: '下の引き出し', text: 'ここは下の引き出しです。「遷移の地図」でも遷移を確かめられますが、ここでは使いません。' };
const sayHelp = { at: 'help', label: '「ヘルプ」', text: '「ヘルプ」は、この使い方のマニュアルを開くボタンです。' };
const sayLabel = { at: 'label', label: '「ラベル」', text: '「ラベル」は、ホットスポットの名前です。いまは変えません。' };
const sayAction = { at: 'action', label: '「操作の種類」', text: '「操作の種類」は「押す」のままにします。「読む」にすると、押しても移らない場所になります。' };
const sayRemove = { at: 'remove', label: '「このホットスポットを削除」', text: '押すと、ホットスポットが消えます。ここでは押しません。' };
const sayCoords = { at: 'coords', label: '「座標」', text: '「座標」は、ホットスポットの位置です。遷移先とは関係がありません。' };
const sayOptions = (current) => [
  { at: 'none', label: '（遷移しない）', text: '「（遷移しない）」は、遷移先を外すときに選びます。押しても進まないままになります。' },
  { at: 'add', label: '＋ 新しい画面を追加して遷移先にする', text: '行き先の画面がまだ無いときに選びます。今回は、行き先の STEP2 がもうあります。' },
  { at: 'step1', label: 'STEP1', text: 'STEP1 は、このホットスポットがある画面です。選ぶと、押しても同じ画面のままになります。' },
  { at: 'step32', label: 'STEP3-2', text: 'STEP3-2 は、残高が足りないときの画面です。「乗換案内から購入」の次の画面ではありません。' },
  { at: 'procedure', label: '手順: 保守鍵で前面扉の鍵を開ける。', text: '手順の Topic の手順も遷移先にできます。今回の行き先は、画面の STEP2 です。' },
  ...(current ? [{ at: current, label: 'いま選んである画面', text: 'いま選んである画面です。別の画面を選びます。' }] : [])
];

const LINKED = '遷移先を選びました。上の帯の「体験」を押して、読み手が見る形で確かめます。';
const PLAY = '読み手になったつもりで、画像の上の「乗換案内から購入」を押します。';

const screens = [
  screen('start', 'start', '編集', 'ステージの画像の上で、「乗換案内から購入」に重ねてあるホットスポットを押して選びます。', {
    say: [
      sayTree,
      { at: 'right', label: 'インスペクター', text: 'ここはインスペクターです。いまは、画面（STEP1）の欄が出ています。ホットスポットを選ぶと、ホットスポットの欄に変わります。' },
      { at: 'stage', label: 'ステージ', text: 'ここはステージです。この画像の上のどこかに、ホットスポットが 1 つあります。' },
      sayDrawer,
      sayHelp
    ],
    go: [
      { at: 'spot', label: '「乗換案内から購入」のホットスポット', to: 'selected' },
      { at: 'play', label: '「体験」', to: 'play-unlinked' }
    ]
  }),
  screen('play-unlinked', 'play-unlinked', '体験（つなぐ前）', 'つなぐ前の「体験」です。「乗換案内から購入」を押すとどうなるかを、見ておきます。', {
    go: [
      { at: 'spot', label: '「乗換案内から購入」', to: 'play-unlinked-pressed' },
      { at: 'edit', label: '「編集」', to: 'start' }
    ]
  }),
  screen('play-unlinked-pressed', 'play-unlinked-pressed', '体験（押しても進まない）', '画面は変わらず、画像の下に知らせが出ました。遷移先が無いからです。上の帯の「編集」で戻り、遷移先をつなぎます。', {
    say: [{ at: 'spot', label: '「乗換案内から購入」', text: '何度押しても、画面は変わりません。「編集」で戻ります。' }],
    go: [{ at: 'edit', label: '「編集」', to: 'start' }]
  }),
  screen('selected', 'selected', 'ホットスポットを選んだ', '右のインスペクターが、ホットスポットの欄に変わりました。押したときに移る画面を選ぶ欄を探して、押します。', {
    say: [sayTree, sayDrawer, sayHelp, sayLabel, sayAction, sayCoords, sayRemove, { at: 'spot', label: '選んだホットスポット', text: 'このホットスポットは、もう選んであります。枠の角と辺の小さな四角は、変形のためのハンドルです。' }, { at: 'play', label: '「体験」', text: 'まだ遷移先を選んでいません。先に、右のインスペクターで選びます。' }],
    go: [{ at: 'select', label: '「遷移先の画面」', to: 'choose' }]
  }),
  screen('choose', 'choose', '遷移先を選ぶ', '選択肢が開きました。「乗換案内から購入」を押したときに移る画面を選びます。', {
    say: sayOptions(),
    go: [
      { at: 'step2', label: 'STEP2', to: 'linked' },
      { at: 'step3', label: 'STEP3', to: 'linked-wrong' },
      { at: 'select', label: '「遷移先の画面」（閉じる）', to: 'selected' }
    ]
  }),
  screen('linked-wrong', 'linked-wrong', '遷移先を選んだ', LINKED, {
    say: [sayTree, sayDrawer, sayHelp, sayLabel, sayAction, sayCoords, sayRemove],
    go: [
      { at: 'play', label: '「体験」', to: 'play-wrong' },
      { at: 'select', label: '「遷移先の画面」', to: 'choose-wrong' }
    ]
  }),
  screen('play-wrong', 'play', '体験', PLAY, {
    go: [
      { at: 'spot', label: '「乗換案内から購入」', to: 'play-wrong-moved' },
      { at: 'edit', label: '「編集」', to: 'linked-wrong' }
    ]
  }),
  screen('play-wrong-moved', 'play-wrong-moved', '体験（STEP3 へ進んだ）', '到着駅を選ぶ STEP2 を通らずに、お支払いの STEP3 へ進んでしまいました。上の帯の「編集」で戻り、遷移先を選び直します。', {
    go: [{ at: 'edit', label: '「編集」', to: 'linked-wrong-back' }]
  }),
  screen('linked-wrong-back', 'linked-wrong', '選び直す', '遷移先が STEP3 になっています。右のインスペクターの「遷移先の画面」を押して、選び直します。', {
    say: [sayTree, sayDrawer, sayHelp, sayLabel, sayAction, sayCoords, sayRemove, { at: 'play', label: '「体験」', text: 'このまま「体験」で押すと、また STEP3 へ進みます。先に、遷移先を選び直します。' }],
    go: [{ at: 'select', label: '「遷移先の画面」', to: 'choose-wrong' }]
  }),
  screen('choose-wrong', 'choose-wrong', '遷移先を選び直す', '選択肢が開きました。「乗換案内から購入」の次に出したい、到着駅を選ぶ画面を選びます。', {
    say: sayOptions('step3'),
    go: [
      { at: 'step2', label: 'STEP2', to: 'linked' },
      { at: 'select', label: '「遷移先の画面」（閉じる）', to: 'linked-wrong-back' }
    ]
  }),
  screen('linked', 'linked', '遷移先を選んだ', LINKED, {
    say: [sayTree, sayDrawer, sayHelp, sayLabel, sayAction, sayCoords, sayRemove, { at: 'select', label: '「遷移先の画面」', text: '「遷移先の画面」は、STEP2 になっています。次は「体験」で確かめます。' }],
    go: [{ at: 'play', label: '「体験」', to: 'play' }]
  }),
  screen('play', 'play', '体験', PLAY, {
    go: [
      { at: 'spot', label: '「乗換案内から購入」', to: 'play-moved' },
      { at: 'edit', label: '「編集」', to: 'linked' }
    ]
  }),
  screen('play-moved', 'play-moved', '体験（STEP2 へ進んだ）', '到着駅を選ぶ STEP2 へ進みました。遷移先がつながっています。実際の Editor でも、同じ場所を同じ順に押します。', {
    say: [{ at: 'edit', label: '「編集」', text: '実際の Editor では、「編集」で編集の画面に戻ります。この練習は、ここで終わりです。' }]
  })
];

// 比べるための、今のヘルプの手順の Topic（文は今のヘルプのまま）
const help = JSON.parse(readFileSync(`${ROOT}static/help/help.manual.json`, 'utf8'));
const procedure = structuredClone(help.topics.find((t) => t.kind === 'procedure' && t.title === '遷移先をつなぐ'));
if (!procedure) throw new Error('今のヘルプに、手順の Topic「遷移先をつなぐ」がありません。');
const used = new Set();
(function collect(steps) {
  for (const s of steps ?? []) {
    for (const ref of s.assetRefs ?? []) used.add(ref);
    collect(s.children);
  }
})(procedure.steps);
for (const a of help.assets.filter((x) => used.has(x.id))) {
  const file = readFileSync(`${ROOT}static/help/${a.source.path}`);
  assets.push({ ...a, source: { data: `data:${a.source.mediaType};base64,${file.toString('base64')}`, mediaType: a.source.mediaType, width: a.source.width, height: a.source.height } });
}
procedure.id = 'topic-procedure';
procedure.title = '遷移先をつなぐ（手順で読む）';

const manual = {
  id: 'experiential-manual-editor-help-practice-prototype',
  title: 'Experiential Manual Editor の使い方（「やってみる」形の試作）',
  version: { number: '0.1', note: '試作。Editor の「ヘルプ」には入っていません' },
  language: 'ja',
  description: '同じ操作「遷移先をつなぐ」を、Editor の画面を押して進める形と、手順を読む形の 2 つで書いたものです。',
  topics: [
    {
      id: 'topic-practice',
      kind: 'screenFlow',
      title: '遷移先をつなぐ（やってみる）',
      summary:
        '券売機の例の STEP1 にある「乗換案内から購入」は、いま、押してもどこへも進みません。到着駅を選ぶ STEP2 へ進むようにつなぎ、「体験」で確かめてください。下の画像は Editor の画面です。実際の Editor で押す場所を、画像の上で押して進めます。',
      startScreenRef: 'scr-start',
      screens
    },
    procedure
  ],
  topicGroups: [
    { id: 'group-practice', title: '押して進める形', topicRefs: ['topic-practice'] },
    { id: 'group-read', title: '読む形（今のヘルプ）', topicRefs: ['topic-procedure'] }
  ],
  assets
};

const result = validateManual(manual);
const issues = Array.isArray(result) ? result : (result.issues ?? []);
const errors = issues.filter((i) => i.severity === 'error' || i.level === 'error');
console.log(`検査: ${issues.length} 件（うちエラー ${errors.length} 件）`);
for (const i of issues) console.log(' ', JSON.stringify(i));
if (errors.length > 0) process.exit(1);

const playerScript = readFileSync(`${ROOT}packages/player/dist/element/experiential-manual.iife.js`, 'utf8');
// 練習の表示は、まだ model に項目が無いので、試作では要素の属性 practice で指定する
const html = buildExportHtml({ manual, playerScript }).replace('<experiential-manual lang="ja">', '<experiential-manual lang="ja" practice>');
if (!html.includes('<experiential-manual lang="ja" practice>')) throw new Error('HTML に practice の属性を足せませんでした。');

rmSync(OUT, { recursive: true, force: true });
mkdirSync(OUT, { recursive: true });
writeFileSync(`${OUT}practice.html`, html);
writeFileSync(`${OUT}manual.json`, JSON.stringify(manual, null, 2) + '\n');
console.log(`画面 ${screens.length} 枚、図 ${assets.length} 枚。${OUT}practice.html に書き出しました（${Math.round(html.length / 1024)} KB）。`);
