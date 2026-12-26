/**
 * 券売機の例（static/examples と packages/player/demo）の画像 5 枚を描き直す。
 *
 *   node scripts/make-example-images.mjs
 *
 * - 架空の券売機の画面を HTML で描き、Playwright（Chromium）で 1280×1024 の PNG にする。
 *   実在する鉄道会社・券売機の画面、ロゴ、配色は使っていない。駅名と運賃も架空のもの。
 * - ボタンの位置は、kenbaiki.manual.json のホットスポットの座標（画像の画素）に合わせてある。
 *   ホットスポットを動かしたら、下の HOTSPOT の値も直す。
 * - 文字は実行した環境の日本語のフォントで描くので、環境によって字の形が少し変わる。
 */
import { copyFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = [join(root, 'static/examples/img'), join(root, 'packages/player/demo/img')];
const W = 1280;
const H = 1024;

/** kenbaiki.manual.json のホットスポットの座標 */
const HOTSPOT = {
  transfer: [653, 177, 1203, 364], // STEP1 乗換案内から購入（rect）
  next: [1068, 323, 1196, 391], // STEP2 次へ（rect）
  cancel: [67, 957, 58], // STEP2 取り消し（circle）
  ic: [100, 800, 300, 950], // STEP3 IC カード（poly。左上と右下）
  back: [158, 941, 325, 1010] // STEP3-2 戻る（rect）
};

const box = ([x1, y1, x2, y2]) => `left:${x1}px;top:${y1}px;width:${x2 - x1}px;height:${y2 - y1}px`;

const CSS = `
  * { box-sizing: border-box; margin: 0; }
  body { width: ${W}px; height: ${H}px; position: relative; overflow: hidden; background: #eef3f1;
    font-family: "Hiragino Sans", "Noto Sans CJK JP", "Noto Sans JP", "Yu Gothic", "IPAGothic", sans-serif; color: #1c2b33; }
  .abs { position: absolute; }
  header { position: absolute; left: 0; top: 0; width: ${W}px; height: 104px; background: #17454f; color: #fff;
    display: flex; align-items: center; justify-content: space-between; padding: 0 40px; }
  header .name { font-size: 34px; font-weight: 700; letter-spacing: 2px; }
  header .name small { font-size: 20px; font-weight: 400; margin-left: 18px; opacity: 0.85; }
  .steps { display: flex; gap: 10px; font-size: 20px; }
  .steps span { padding: 8px 16px; border-radius: 20px; background: rgb(255 255 255 / 0.14); }
  .steps span.on { background: #f2b632; color: #17454f; font-weight: 700; }
  .prompt { position: absolute; left: 77px; top: 118px; font-size: 30px; font-weight: 700; }
  .btn { position: absolute; display: flex; flex-direction: column; align-items: center; justify-content: center; text-align: center;
    border-radius: 14px; background: #fff; border: 3px solid #9fb4b0; font-size: 30px; font-weight: 700; box-shadow: 0 5px 0 #9fb4b0; }
  .btn small { font-size: 18px; font-weight: 400; margin-top: 8px; color: #4a5d63; }
  .btn.main { background: #1f7a6d; border-color: #14584e; color: #fff; box-shadow: 0 5px 0 #14584e; }
  .btn.main small { color: #d9f0ec; }
  .btn.sel { background: #f2b632; border-color: #b9861a; box-shadow: 0 5px 0 #b9861a; }
  .btn.sub { font-size: 22px; background: #dfe8e6; box-shadow: none; }
  .btn.round { border-radius: 50%; background: #c7473b; border-color: #8f2f26; color: #fff; box-shadow: none; font-size: 24px; }
  .panel { position: absolute; background: #fff; border: 2px solid #9fb4b0; border-radius: 14px; padding: 22px 28px; }
  .panel h2 { font-size: 20px; font-weight: 400; color: #4a5d63; }
  .panel p { font-size: 32px; font-weight: 700; margin-top: 8px; }
  .row { display: flex; justify-content: space-between; font-size: 30px; padding: 14px 0; border-bottom: 2px solid #dfe8e6; }
  .row b { font-size: 36px; }
  footer { position: absolute; left: 0; bottom: 0; width: ${W}px; height: 20px; background: #17454f; }
`;

const header = (step) => `
  <header>
    <div class="name">サンプル電鉄<small>きっぷ売り場（架空の画面）</small></div>
    <div class="steps">
      <span class="${step === 1 ? 'on' : ''}">1 買い方</span>
      <span class="${step === 2 ? 'on' : ''}">2 到着駅</span>
      <span class="${step === 3 ? 'on' : ''}">3 お支払い</span>
    </div>
  </header>`;

const btn = (cls, style, label, sub = '') => `<div class="btn ${cls}" style="${style}">${label}${sub ? `<small>${sub}</small>` : ''}</div>`;

// ---- STEP1: 買い方を選ぶ ----
function top() {
  const [x1, y1, x2, y2] = HOTSPOT.transfer;
  const w = x2 - x1;
  const h = y2 - y1;
  const left = 77;
  const gap = 36;
  const cell = (col, rowIndex) => `left:${col === 0 ? left : x1}px;top:${y1 + rowIndex * (h + gap)}px;width:${w}px;height:${h}px`;
  return `${header(1)}
    <div class="prompt">きっぷの買い方を選んでください</div>
    ${btn('', cell(0, 0), '運賃から購入', '金額のボタンで選びます')}
    ${btn('main', box(HOTSPOT.transfer), '乗換案内から購入', '到着駅を選んで、運賃を調べます')}
    ${btn('', cell(0, 1), '定期券', '新規・継続')}
    ${btn('', cell(1, 1), '回数券')}
    ${btn('', cell(0, 2), 'IC カードのチャージ')}
    ${btn('', cell(1, 2), '領収書・履歴')}
    ${btn('sub', 'left:77px;top:880px;width:200px;height:80px', 'English')}
    ${btn('sub', 'left:1003px;top:880px;width:200px;height:80px', '係員を呼ぶ')}
    <footer></footer>`;
}

// ---- STEP2: 到着駅を選ぶ ----
function station() {
  const stations = [
    ['みなと中央', 180], ['ひがし浜', 180], ['かもめ橋', 210], ['さくら台', 320],
    ['みどり野', 320], ['ほしみ台', 360], ['かわばた', 360], ['しんでん町', 410],
    ['わかば', 410], ['うみかぜ公園', 450], ['やまのて坂', 450], ['おおはし', 500]
  ];
  const cols = 4;
  const bw = 222;
  const bh = 130;
  const grid = stations
    .map(([name, fare], i) => {
      const x = 60 + (i % cols) * (bw + 18);
      const y = 262 + Math.floor(i / cols) * (bh + 22);
      return btn(name === 'さくら台' ? 'sel' : '', `left:${x}px;top:${y}px;width:${bw}px;height:${bh}px;font-size:26px`, name, `${fare} 円`);
    })
    .join('');
  const kana = ['あ', 'か', 'さ', 'た', 'な', 'は', 'ま', 'や', 'ら', 'わ']
    .map((k, i) => btn('sub', `left:${60 + i * 96}px;top:176px;width:84px;height:62px`, k))
    .join('');
  const [cx, cy, r] = HOTSPOT.cancel;
  return `${header(2)}
    <div class="prompt" style="left:60px">到着駅を選んでください</div>
    ${kana}
    ${grid}
    <div class="panel" style="left:1040px;top:140px;width:204px;height:160px;padding:16px 18px">
      <h2>選んだ駅</h2><p style="font-size:28px">さくら台</p><p style="font-size:24px;margin-top:4px">320 円</p>
    </div>
    ${btn('main', box(HOTSPOT.next), '次へ')}
    <div class="panel" style="left:60px;top:740px;width:942px;height:96px;font-size:24px;display:flex;align-items:center">
      出発駅: みなと中央　→　到着駅: さくら台　（乗り換え 1 回、約 18 分）
    </div>
    ${btn('sub', 'left:830px;top:756px;width:156px;height:64px', '変更する')}
    ${btn('round', `left:${cx - r}px;top:${cy - r}px;width:${r * 2}px;height:${r * 2}px`, '取消')}`;
}

const summary = `
    <div class="panel" style="left:100px;top:190px;width:1080px;height:330px">
      <div class="row"><span>区間</span><b>みなと中央 → さくら台</b></div>
      <div class="row"><span>枚数</span><b>おとな 1 枚</b></div>
      <div class="row" style="border-bottom:none"><span>お支払い金額</span><b style="font-size:56px">320 円</b></div>
    </div>`;

// ---- STEP3: 支払い方法を選ぶ ----
function payment() {
  const [x1, y1, x2, y2] = HOTSPOT.ic;
  const w = x2 - x1;
  const pay = (i) => `left:${x1 + i * (w + 40)}px;top:${y1}px;width:${w}px;height:${y2 - y1}px;font-size:26px`;
  return `${header(3)}
    <div class="prompt" style="left:100px">内容を確かめて、お支払い方法を選んでください</div>
    ${summary}
    <div class="abs" style="left:100px;top:740px;font-size:24px;color:#4a5d63">お支払い方法</div>
    ${btn('main', pay(0), 'IC カード', 'タッチしてください')}
    ${btn('', pay(1), '現金')}
    ${btn('', pay(2), 'クレジット')}
    ${btn('sub', 'left:980px;top:860px;width:200px;height:90px', '駅を選び直す')}
    <footer></footer>`;
}

// ---- STEP3-2: IC カードの残高不足 ----
function shortage() {
  return `${header(3)}
    <div class="prompt" style="left:100px;color:#a3261c">IC カードの残高が足りません</div>
    <div class="panel" style="left:100px;top:190px;width:1080px;height:330px;border-color:#c7473b;border-width:4px">
      <div class="row"><span>お支払い金額</span><b>320 円</b></div>
      <div class="row"><span>カードの残高</span><b>150 円</b></div>
      <div class="row" style="border-bottom:none;color:#a3261c"><span>不足している金額</span><b style="font-size:56px">170 円</b></div>
    </div>
    <div class="panel" style="left:100px;top:560px;width:1080px;height:150px;font-size:26px;line-height:1.7">
      「戻る」を押して、ほかのお支払い方法を選んでください。<br />チャージするときは「チャージする」を押してください。
    </div>
    ${btn('', box(HOTSPOT.back), '戻る')}
    ${btn('main', 'left:880px;top:920px;width:300px;height:90px;font-size:26px', 'チャージする')}`;
}

// ---- 手順の図: 前面扉の取っ手 ----
function door() {
  return `
    <div class="prompt" style="left:60px;top:40px">前面扉の鍵穴と取っ手（架空の券売機）</div>
    <svg class="abs" style="left:0;top:0" width="${W}" height="${H}" viewBox="0 0 ${W} ${H}" font-family="inherit">
      <!-- 本体 -->
      <rect x="330" y="120" width="620" height="840" rx="18" fill="#cfd9d6" stroke="#5c7078" stroke-width="6" />
      <rect x="330" y="930" width="620" height="50" fill="#5c7078" />
      <!-- 前面扉（ちょうつがいは左） -->
      <rect x="362" y="150" width="556" height="760" rx="10" fill="#e6eeeb" stroke="#17454f" stroke-width="5" />
      <rect x="350" y="230" width="18" height="70" rx="4" fill="#5c7078" />
      <rect x="350" y="760" width="18" height="70" rx="4" fill="#5c7078" />
      <!-- 画面 -->
      <rect x="410" y="200" width="380" height="270" rx="8" fill="#17454f" />
      <rect x="430" y="220" width="340" height="230" fill="#eef3f1" />
      <rect x="450" y="250" width="140" height="56" rx="6" fill="#fff" stroke="#9fb4b0" stroke-width="3" />
      <rect x="610" y="250" width="140" height="56" rx="6" fill="#1f7a6d" />
      <rect x="450" y="326" width="140" height="56" rx="6" fill="#fff" stroke="#9fb4b0" stroke-width="3" />
      <rect x="610" y="326" width="140" height="56" rx="6" fill="#fff" stroke="#9fb4b0" stroke-width="3" />
      <!-- 硬貨と紙幣の入れ口、IC カードの読み取り部 -->
      <rect x="410" y="520" width="150" height="26" rx="13" fill="#3b4a50" />
      <rect x="410" y="580" width="230" height="22" rx="6" fill="#3b4a50" />
      <rect x="410" y="640" width="170" height="120" rx="12" fill="#b9c9c5" stroke="#5c7078" stroke-width="4" />
      <text x="495" y="708" font-size="24" text-anchor="middle" fill="#3b4a50">IC</text>
      <!-- きっぷとおつりの取り出し口 -->
      <rect x="410" y="800" width="380" height="80" rx="10" fill="#3b4a50" />
      <!-- 鍵穴 -->
      <circle cx="850" cy="430" r="26" fill="#8a989c" stroke="#3b4a50" stroke-width="4" />
      <rect x="845" y="418" width="10" height="26" rx="4" fill="#1c2b33" />
      <!-- 取っ手 -->
      <rect x="826" y="500" width="50" height="190" rx="22" fill="#f2b632" stroke="#b9861a" stroke-width="5" />
      <rect x="842" y="524" width="18" height="142" rx="9" fill="#b9861a" />
      <!-- 引き出し線 -->
      <g stroke="#a3261c" stroke-width="4" fill="none">
        <line x1="876" y1="430" x2="1010" y2="380" /><circle cx="850" cy="430" r="36" />
        <line x1="880" y1="595" x2="1010" y2="620" /><rect x="816" y="490" width="70" height="210" rx="26" />
        <line x1="350" y1="265" x2="250" y2="240" />
      </g>
      <g font-size="30" font-weight="700" fill="#a3261c">
        <text x="1022" y="374">① 鍵穴</text>
        <text x="1022" y="630">② 取っ手</text>
        <text x="60" y="236">ちょうつがい</text>
      </g>
      <g font-size="22" fill="#1c2b33">
        <text x="1022" y="410">保守鍵を差して</text><text x="1022" y="440">右に回します</text>
        <text x="1022" y="666">両手で支えて</text><text x="1022" y="696">手前に引きます</text>
        <text x="60" y="270">（扉は左を軸に開きます）</text>
      </g>
      <!-- 開く向き -->
      <path d="M 900 860 Q 1050 900 1080 780" stroke="#17454f" stroke-width="5" fill="none" stroke-dasharray="12 8" />
      <path d="M 1080 780 l -18 14 l 30 6 z" fill="#17454f" />
    </svg>`;
}

const pages = { top, station, payment, shortage, door };

const browser = await chromium.launch();
const page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: 1 });
for (const dir of OUT) mkdirSync(dir, { recursive: true });
for (const [name, draw] of Object.entries(pages)) {
  await page.setContent(`<!doctype html><html lang="ja"><head><meta charset="utf-8"><style>${CSS}</style></head><body>${draw()}</body></html>`);
  const first = join(OUT[0], `${name}.png`);
  await page.screenshot({ path: first, clip: { x: 0, y: 0, width: W, height: H } });
  for (const dir of OUT.slice(1)) copyFileSync(first, join(dir, `${name}.png`));
  console.log(`${name}.png`);
}
await browser.close();
