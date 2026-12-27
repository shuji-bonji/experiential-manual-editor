/**
 * ヘルプの「やってみる」形の Topic（scripts/help/practice.mjs が、ここに書いた順に Editor を操作して撮る）。
 *
 * 1 つの Topic は { id, title, summary, run }。run の中で、Playwright で Editor を操作し、場面ごとに s.scene(…) を呼ぶ。
 *   s.scene(key, 短い名前, やること, { go, type, say, common, reuse })
 * 書き方の決まり:
 *   - summary には、読み手の目的を書く。押す場所は書かない。
 *   - 「やること」には、次に何をするかを書く。画面に出ている語は「」で囲み、画面のとおりに書く。
 *   - 最後の場面（go も type も無い場面）の「やること」には、できたことを書く。
 *   - ブラウザーや OS が出す画面（ファイルの選択、確かめの問い）は撮れないので、「…したことにします」と書いて先へ進める。
 *   - ドラッグは再現できないので、始点と終点を順に押す形にする。
 */

/** 列の中ほどまで送る（押す場所と、その結果の両方が写るようにする） */
const mid = async (where) => {
  await where.first().evaluate((el) => el.scrollIntoView({ block: 'center' }));
};

const HS = '[data-testid="edit-stage"] [data-hotspot]';
const PLAY_HS = '[data-testid="play"] [data-hotspot]';

/** ステージの上で、(x1, y1) から (x2, y2) まで（元の画像の画素）ドラッグを始め、終点まで動かす。指は離さない */
async function dragTo(s, from, to) {
  s.setPointer(to);
  await s.page.mouse.move(from[0], from[1]);
  await s.page.mouse.down();
  await s.page.mouse.move((from[0] + to[0]) / 2, (from[1] + to[1]) / 2, { steps: 4 });
  await s.page.mouse.move(to[0], to[1], { steps: 4 });
}

const playStart = async (s) => {
  await s.tid('mode-play').click();
  await s.page.waitForSelector(PLAY_HS);
  await s.wait(300);
  await s.toTop();
};

export const practices = [
  // ---- はじめに -----------------------------------------------------------------------------
  {
    id: 'open-example',
    title: '券売機の例を開く',
    summary: '同梱の券売機のマニュアルの例を開き、読み手が見る形で試してください。この後の練習は、この例を使います。',
    async run(s) {
      await s.fresh();
      await s.scene('start', '編集', '例は、ヘルプの中から開きます。上の帯の「ヘルプ」を押します。', { go: [[s.tid('help'), 'help', '「ヘルプ」']] });
      await s.tid('help').click();
      await s.page.waitForSelector('[data-testid="help-dialog"]');
      await s.wait(700);
      await s.scene('help', 'ヘルプ', 'ヘルプが開きました。右上の「券売機の例を開く」を押します。', {
        common: false,
        go: [[s.tid('open-example'), 'opened', '「券売機の例を開く」']],
        say: [
          [s.tid('help-dialog'), 'ヘルプ', 'ここはヘルプです。いま読んでいる、この使い方のマニュアルが出ます。'],
          [s.tid('help-open-example'), '「このヘルプを例として開く」', 'このヘルプ自身を、編集できる形で開くボタンです。今回は、券売機の例を開きます。'],
          [s.page.locator('[data-testid="help-dialog"] .head button').last(), '「×」', '「×」は、ヘルプを閉じるボタンです。例は開きません。']
        ]
      });
      await s.tid('open-example').click();
      await s.page.waitForSelector('[data-testid="description-editor"]');
      await s.wait(300);
      const topic = (n) => s.tid('tree-topic').nth(n);
      await s.scene('opened', '例を開いた', '例が開き、構成ツリーに 4 つの Topic が並びました。画面の流れの Topic「乗換案内からきっぷを買う」を押して、中身を見ます。', {
        go: [[topic(1), 'flow', '「乗換案内からきっぷを買う」']],
        say: [
          [topic(0), '「券売機の概要」', '「券売機の概要」は、説明の Topic です。いま中央に出ています。'],
          [topic(2), '「前面扉を開ける（係員）」', '「前面扉を開ける（係員）」は、手順の Topic です。今回は、画面の流れの Topic を見ます。'],
          [topic(3), '「きっぷが出てこない」', '「きっぷが出てこない」は、困ったときの Topic です。今回は、画面の流れの Topic を見ます。']
        ]
      });
      await topic(1).click();
      await s.page.waitForSelector('[data-testid="edit-stage"]');
      await s.wait(300);
      await s.scene('flow', '画面の流れの Topic', '中央のステージに、券売機の画面の画像が出ました。上の帯の「体験」を押して、読み手が見る形で試します。', {
        go: [[s.tid('mode-play'), 'play', '「体験」']]
      });
      await playStart(s);
      await s.scene('play', '体験', '読み手は、この画像の上を押して進みます。「乗換案内から購入」を押します。', {
        go: [
          [s.page.locator(PLAY_HS).first(), 'moved', '「乗換案内から購入」'],
          [s.tid('mode-edit'), 'flow', '「編集」']
        ]
      });
      await s.page.locator(PLAY_HS).first().click();
      await s.wait(400);
      await s.toTop();
      await s.scene('moved', '体験（STEP2）', '次の画面へ進みました。これが、読み手が見る形です。「編集」を押すと、編集の画面に戻ります。', {
        say: [[s.tid('mode-edit'), '「編集」', '実際の Editor では、「編集」で編集の画面に戻ります。この練習は、ここで終わりです。']]
      });
    }
  },
  {
    id: 'new-manual',
    title: '新しいマニュアルを作る',
    summary: '空のマニュアルを新しく作り、題名を「券売機の使い方」にしてください。',
    async run(s) {
      await s.example(1);
      await s.scene('start', '編集', '新しいマニュアルは、「ファイル」のメニューから作ります。上の帯の「ファイル」を押します。', { go: [[s.tid('file-menu'), 'menu', '「ファイル」']] });
      await s.tid('file-menu').click();
      await s.page.waitForSelector('[data-testid="file-menu-list"]');
      await s.scene('menu', '「ファイル」のメニュー', 'メニューが開きました。空のマニュアルを作る項目を押します。', {
        go: [
          [s.tid('new'), 'empty', '「新規作成」'],
          [s.tid('file-menu'), 'start', '「ファイル」（閉じる）']
        ],
        say: [
          [s.tid('open'), '「開く…」', '「開く…」は、保存したマニュアルのファイルを開きます。新しく作るときは使いません。'],
          [s.tid('save'), '「保存」', '「保存」は、いまのマニュアルをファイルに保存します。'],
          [s.tid('save-as'), '「名前を付けて保存…」', '「名前を付けて保存…」は、保存先を選び直して保存します。'],
          [s.tid('export-html'), '「HTML としてエクスポート…」', 'ブラウザーで開くだけで見られる 1 つの HTML を書き出します。'],
          [s.tid('import-folder'), '「展開したフォルダーから取り込む…」', 'マニュアルのファイルを展開して直したフォルダーを読み込みます。']
        ]
      });
      await s.tid('new').click();
      await s.wait(400);
      if (await s.tid('file-menu-list').count()) await s.page.keyboard.press('Escape');
      await s.scene('empty', '空のマニュアル', 'Topic の無い、空のマニュアルができました。題名を書くために、構成ツリーの先頭の「マニュアル」を押します。', {
        go: [[s.tid('tree-root'), 'info', '「マニュアル」']],
        say: [[s.tid('add-topic'), '「Topic を追加」', '「Topic を追加」は、Topic を足すボタンです。先に、題名を書きます。']]
      });
      await s.tid('tree-root').click();
      await s.page.waitForSelector('[data-testid="manual-title"]');
      await s.scene('info', 'マニュアルの情報', '右のインスペクターに「マニュアルの情報」が出ました。「題名」の欄を押して、「券売機の使い方」と書きます。', {
        type: [[s.tid('manual-title'), 'titled', '「題名」']]
      });
      await s.tid('manual-title').fill('券売機の使い方');
      await s.tid('manual-title').blur();
      await s.wait();
      await s.scene('titled', '題名を書いた', '題名が、上の帯と構成ツリーに出ました。同じ欄の下で、言語、版、説明も書けます。次は、Topic を足します。');
    }
  },
  {
    id: 'tour',
    title: 'ひと通り作ってみる',
    summary: '空のマニュアルに、券売機の画面を 3 枚入れ、「乗換案内から購入」を押すと次の画面へ進むようにして、「体験」で確かめてください。',
    async run(s) {
      await s.fresh();
      await s.page.getByLabel('追加する Topic の種類').selectOption('screenFlow');
      await s.scene('start', '空のマニュアル', 'まず、画面の流れの Topic を足します。構成ツリーの下の「Topic を追加」を押します。', {
        go: [[s.tid('add-topic'), 'topic', '「Topic を追加」']],
        say: [[s.page.getByLabel('追加する Topic の種類'), 'Topic の種類', '足す Topic の種類です。「画面の流れ」になっているので、このままにします。']]
      });
      await s.tid('add-topic').click();
      await s.page.waitForSelector('[data-testid="edit-stage-empty"], [data-testid="edit-stage"]');
      await s.wait(300);
      const addScreen = s.button('画面を追加（画像を選ぶ）');
      await s.scene('topic', 'Topic を足した', '画面の流れの Topic ができました。画面の画像を入れます。「画面を追加（画像を選ぶ）」を押します。ここでは、券売機の画像を 3 枚選んだことにします。', {
        go: [[addScreen, 'screens', '「画面を追加（画像を選ぶ）」']]
      });
      await s.tid('add-screen-input').setInputFiles([`${s.EXAMPLE_IMG}top.png`, `${s.EXAMPLE_IMG}station.png`, `${s.EXAMPLE_IMG}payment.png`]);
      await s.page.waitForFunction(() => document.querySelectorAll('[data-testid="tree-screen"]').length === 3);
      await s.tid('tree-screen').nth(0).click();
      await s.wait(500);
      await s.scene('screens', '画面を 3 枚入れた', '画像 1 枚につき、画面が 1 つできました。STEP1 の「乗換案内から購入」を、押せる場所にします。ステージの上の作図の道具から、「矩形」（□）を押します。', {
        go: [[s.tid('tool-rect'), 'rect', '「矩形」']],
        say: [
          [s.tid('tool-select'), '「選ぶ」', '「選ぶ」（↖）は、描いたホットスポットを選ぶ道具です。まだ 1 つも描いていません。'],
          [s.tid('tool-circle'), '「円」', '「円」（○）は、丸い場所を描く道具です。今回のボタンは四角いので、矩形を使います。'],
          [s.tid('tool-poly'), '「多角形」', '「多角形」（⬠）は、点を順に置いて描く道具です。今回は矩形を使います。'],
          [s.tid('tool-pan'), '「手のひら」', '「手のひら」（✋）は、画像の拡大縮小と移動に使います。']
        ]
      });
      await s.tid('tool-rect').click();
      await s.settle();
      const a = await s.onStage(653, 177);
      const b = await s.onStage(1203, 364);
      const inside = { x: a[0] + 30, y: a[1] + 30, width: b[0] - a[0] - 60, height: b[1] - a[1] - 60 };
      await s.scene('rect', '矩形の道具', '実際の Editor では、角から対角までドラッグします。ここでは、角を 2 つ順に押します。まず、「乗換案内から購入」のボタンの左上の角を押します。', {
        go: [[s.around(a, 26), 'dragging', 'ボタンの左上の角']],
        say: [[inside, 'ボタンの中', 'ボタンの中ではなく、左上の角を押します。']]
      });
      await dragTo(s, a, b);
      await s.wait(200);
      await s.scene('dragging', 'ドラッグの途中', '左上の角から、枠が伸びています。ボタンの右下の角を押して、囲み終えます。', {
        keepMouse: true,
        go: [[s.around(await s.pointer(), 26), 'drawn', 'ボタンの右下の角']]
      });
      await s.page.mouse.up();
      await s.page.waitForSelector('[data-testid="hotspot-form"]');
      await s.wait();
      await s.scene('drawn', 'ホットスポットを描いた', 'ホットスポットができ、右のインスペクターにその欄が出ました。「ラベル」の欄を押して、仮の名前を「乗換案内から購入」に書き直します。', {
        type: [[s.tid('hotspot-label'), 'labeled', '「ラベル」']],
        say: [[s.tid('hotspot-transition'), '「遷移先の画面」', '「遷移先の画面」は、この次に選びます。先に、ラベルを書きます。']]
      });
      await s.tid('hotspot-label').fill('乗換案内から購入');
      await s.tid('hotspot-label').blur();
      await s.wait();
      await s.scene('labeled', 'ラベルを書いた', '次に、このホットスポットを押したときに移る画面を決めます。「遷移先の画面」を押します。', {
        go: [[s.tid('hotspot-transition'), 'choose', '「遷移先の画面」']]
      });
      const option = await s.openList(s.tid('hotspot-transition'));
      await s.scene('choose', '遷移先を選ぶ', '選択肢が開きました。「乗換案内から購入」の次に出す、到着駅を選ぶ画面（STEP2）を選びます。', {
        go: [
          [option('STEP2'), 'linked', 'STEP2'],
          [s.tid('hotspot-transition'), 'labeled', '「遷移先の画面」（閉じる）']
        ],
        say: [
          [option('（遷移しない）'), '（遷移しない）', '「（遷移しない）」のままだと、押しても進みません。'],
          [option('STEP1'), 'STEP1', 'STEP1 は、このホットスポットがある画面です。選ぶと、押しても同じ画面のままになります。'],
          [option('STEP3'), 'STEP3', 'STEP3 は、お支払いの画面です。到着駅を選ぶ画面は STEP2 です。']
        ]
      });
      await s.closeList();
      await s.tid('hotspot-transition').selectOption({ label: 'STEP2' });
      await s.wait(300);
      await s.scene('linked', '遷移先を選んだ', '遷移先が STEP2 になりました。上の帯の「体験」を押して、読み手が見る形で確かめます。', {
        go: [[s.tid('mode-play'), 'play', '「体験」']]
      });
      await playStart(s);
      await s.scene('play', '体験', '読み手になったつもりで、描いた場所を押します。', {
        go: [
          [s.page.locator(PLAY_HS).first(), 'moved', '「乗換案内から購入」'],
          [s.tid('mode-edit'), 'linked', '「編集」']
        ]
      });
      await s.page.locator(PLAY_HS).first().click();
      await s.wait(400);
      await s.toTop();
      await s.scene('moved', '体験（STEP2）', 'STEP2 へ進みました。画面を入れる、押せる場所を描く、遷移先をつなぐ、体験で確かめる。画面の流れは、この繰り返しで作ります。');
    }
  },

  // ---- 画面の流れを作る ---------------------------------------------------------------------
  {
    id: 'add-screen',
    title: '画像から画面を足す',
    summary: '券売機の例の画面の流れに、画面を 1 つ足し、短い名前を「確認」にしてください。',
    async run(s) {
      await s.example(1);
      await s.page.waitForSelector('[data-testid="edit-stage"]');
      const addScreen = s.button('画面を追加（画像を選ぶ）');
      await s.scene('start', '編集', '画面は、画像を選んで足します。構成ツリーの「画面を追加（画像を選ぶ）」を押します。ここでは、画像のファイルを 1 枚選んだことにします。', {
        go: [[addScreen, 'added', '「画面を追加（画像を選ぶ）」']],
        say: [[s.tid('add-screen-blank'), '「画面を追加（画像は後で）」', '「画面を追加（画像は後で）」は、画像の無い画面を足します。今回は、画像を選んで足します。']]
      });
      await s.tid('add-screen-input').setInputFiles(`${s.EXAMPLE_IMG}station.png`);
      await s.page.waitForFunction(() => document.querySelectorAll('[data-testid="tree-screen"]').length === 5);
      await s.wait(400);
      await s.tid('screen-caption').scrollIntoViewIfNeeded();
      await s.scene('added', '画面を足した', '構成ツリーに画面が 1 つ増え、ステージにその画像が出ました。ステージの下の「短い名前」の欄を押して、「確認」と書きます。', {
        type: [[s.tid('screen-caption'), 'named', '「短い名前」']]
      });
      await s.tid('screen-caption').fill('確認');
      await s.tid('screen-caption').blur();
      await s.wait();
      await s.scene('named', '名前を付けた', '短い名前が、構成ツリーに出ました。この名前は、遷移先を選ぶ一覧と、遷移の地図にも出ます。');
    }
  },
  {
    id: 'draw-hotspot',
    title: 'ホットスポットを描く',
    summary: '券売機の例の STEP1 で、「運賃から購入」のボタンを押せる場所にし、ラベルを「運賃から購入」にしてください。',
    async run(s) {
      await s.example(1);
      await s.page.waitForSelector('[data-testid="edit-stage"]');
      await s.scene('start', '編集', '押せる場所は、作図の道具で描きます。ステージの上の道具から、「矩形」（□）を押します。', {
        go: [[s.tid('tool-rect'), 'tool', '「矩形」']],
        say: [
          [s.tid('tool-select'), '「選ぶ」', '「選ぶ」（↖）は、描いてあるホットスポットを選ぶ道具です。新しく描くときは、形の道具を選びます。'],
          [s.tid('tool-circle'), '「円」', '「円」（○）は、中心から縁までドラッグして描きます。今回のボタンは四角いので、矩形を使います。'],
          [s.tid('tool-poly'), '「多角形」', '「多角形」（⬠）は、点を順に押して置き、最初の点を押して閉じます。今回は矩形を使います。'],
          [s.tid('tool-pan'), '「手のひら」', '「手のひら」（✋）は、画像の拡大縮小と移動に使います。']
        ]
      });
      await s.tid('tool-rect').click();
      await s.settle();
      const a = await s.onStage(77, 177);
      const b = await s.onStage(627, 364);
      const inside = { x: a[0] + 30, y: a[1] + 30, width: b[0] - a[0] - 60, height: b[1] - a[1] - 60 };
      await s.scene('tool', '矩形の道具', '実際の Editor では、角から対角までドラッグします。ここでは、角を 2 つ順に押します。まず、「運賃から購入」のボタンの左上の角を押します。', {
        go: [[s.around(a, 26), 'dragging', 'ボタンの左上の角']],
        say: [[inside, 'ボタンの中', 'ボタンの中ではなく、左上の角を押します。']]
      });
      await dragTo(s, a, b);
      await s.wait(200);
      await s.scene('dragging', 'ドラッグの途中', '左上の角から、枠が伸びています。ボタンの右下の角を押して、囲み終えます。', {
        keepMouse: true,
        go: [[s.around(await s.pointer(), 26), 'drawn', 'ボタンの右下の角']]
      });
      await s.page.mouse.up();
      await s.page.waitForSelector('[data-testid="hotspot-form"]');
      await s.wait();
      await s.scene('drawn', 'ホットスポットを描いた', 'ホットスポットができ、道具が「選ぶ」に戻りました。右の「ラベル」の欄を押して、仮の名前を「運賃から購入」に書き直します。', {
        type: [[s.tid('hotspot-label'), 'labeled', '「ラベル」']]
      });
      await s.tid('hotspot-label').fill('運賃から購入');
      await s.tid('hotspot-label').blur();
      await s.wait();
      await s.scene('labeled', 'ラベルを書いた', 'ラベルを書きました。ラベルは、読み手がその場所にポインターを合わせたときと、遷移の地図の矢印に出ます。構成ツリーの STEP1 は「2 か所」になりました。');
    }
  },
  {
    id: 'move-hotspot',
    title: 'ホットスポットを動かす・変形する',
    summary: '券売機の例の STEP1 のホットスポットを、下の「回数券」のボタンまで含む大きさに広げ、その後で元に戻してください。',
    async run(s) {
      await s.example(1);
      await s.page.waitForSelector('[data-testid="edit-stage"]');
      const spot = s.page.locator(HS).first();
      await s.scene('start', '編集', '形を直すホットスポットを選びます。ステージの上の「乗換案内から購入」のホットスポットを押します。', {
        go: [[spot, 'selected', '「乗換案内から購入」のホットスポット']]
      });
      await spot.click();
      await s.page.waitForSelector('[data-testid="hotspot-form"]');
      await s.settle();
      const box = await spot.boundingBox();
      const corner = [box.x + box.width, box.y + box.height];
      const target = await s.onStage(1203, 560);
      await s.scene('selected', 'ホットスポットを選んだ', '枠の角と辺に、四角いハンドルが出ました。実際の Editor では、ハンドルをドラッグします。ここでは、まず右下の角のハンドルを押します。', {
        go: [[s.around(corner, 16), 'resizing', '右下の角のハンドル']],
        say: [[{ x: box.x + 20, y: box.y + 16, width: box.width - 40, height: box.height - 32 }, 'ホットスポットの中', 'ホットスポットの中をドラッグすると、位置が動きます。大きさを変えるときは、ハンドルを使います。']]
      });
      await dragTo(s, corner, target);
      await s.wait(200);
      await s.scene('resizing', 'ドラッグの途中', '枠が、ポインターに付いて広がっています。「回数券」のボタンの右下の角を押して、大きさを決めます。', {
        keepMouse: true,
        go: [[s.around(await s.pointer(), 26), 'resized', '「回数券」のボタンの右下の角']]
      });
      await s.page.mouse.up();
      await s.wait();
      await s.scene('resized', '大きさを変えた', 'ホットスポットが広がり、インスペクターの「座標」も変わりました。広げすぎたので、上の帯の「元に戻す」（↶）を押して戻します。', {
        go: [[s.tid('undo'), 'undone', '「元に戻す」']],
        say: [[s.tid('hotspot-coords'), '「座標」', '「座標」に数を書いて直すこともできます。今回は、「元に戻す」で戻します。']]
      });
      await s.tid('undo').click();
      await s.wait(300);
      await s.scene('undone', '元に戻した', 'ホットスポットが、元の大きさに戻りました。動かしすぎたときや、間違えて削除したときも、「元に戻す」で戻せます。');
    }
  },
  {
    id: 'link-transition',
    title: '遷移先をつなぐ',
    summary: '券売機の例の STEP1 にある「乗換案内から購入」は、いま、押してもどこへも進みません。到着駅を選ぶ STEP2 へ進むようにつなぎ、「体験」で確かめてください。',
    async run(s) {
      await s.example(1);
      await s.page.waitForSelector('[data-testid="edit-stage"]');
      const spot = s.page.locator(HS).first();
      const select = s.tid('hotspot-transition');
      const play = s.page.locator(PLAY_HS).first();
      await spot.click();
      await s.page.waitForSelector('[data-testid="hotspot-form"]');
      await select.selectOption('');
      await s.tid('tree-screen').nth(0).click();
      await s.wait();

      await s.scene('start', '編集', 'ステージの画像の上で、「乗換案内から購入」に重ねてあるホットスポットを押して選びます。', {
        go: [
          [spot, 'selected', '「乗換案内から購入」のホットスポット'],
          [s.tid('mode-play'), 'play-unlinked', '「体験」']
        ]
      });
      await playStart(s);
      await s.scene('play-unlinked', '体験（つなぐ前）', 'つなぐ前の「体験」です。「乗換案内から購入」を押すとどうなるかを、見ておきます。', {
        go: [
          [play, 'play-unlinked-pressed', '「乗換案内から購入」'],
          [s.tid('mode-edit'), 'start', '「編集」']
        ]
      });
      await play.click();
      await s.wait(300);
      await s.toTop();
      await s.scene('play-unlinked-pressed', '体験（押しても進まない）', '画面は変わらず、画像の下に知らせが出ました。遷移先が無いからです。上の帯の「編集」で戻り、遷移先をつなぎます。', {
        go: [[s.tid('mode-edit'), 'start', '「編集」']],
        say: [[play, '「乗換案内から購入」', '何度押しても、画面は変わりません。「編集」で戻ります。']]
      });
      await s.tid('mode-edit').click();
      await s.page.waitForSelector('[data-testid="edit-stage"]');

      await spot.click();
      await s.page.waitForSelector('[data-testid="hotspot-form"]');
      const form = [
        [s.tid('hotspot-label'), '「ラベル」', '「ラベル」は、ホットスポットの名前です。いまは変えません。'],
        [s.page.locator('[data-testid="hotspot-form"] fieldset').first(), '「操作の種類」', '「操作の種類」は「押す」のままにします。「読む」にすると、押しても移らない場所になります。'],
        [s.tid('hotspot-coords'), '「座標」', '「座標」は、ホットスポットの位置です。遷移先とは関係がありません。'],
        [s.tid('hotspot-remove'), '「このホットスポットを削除」', '押すと、ホットスポットが消えます。ここでは押しません。']
      ];
      await s.scene('selected', 'ホットスポットを選んだ', '右のインスペクターが、ホットスポットの欄に変わりました。押したときに移る画面を選ぶ欄を探して、押します。', {
        go: [[select, 'choose', '「遷移先の画面」']],
        say: [...form, [s.tid('mode-play'), '「体験」', 'まだ遷移先を選んでいません。先に、右のインスペクターで選びます。']]
      });
      const options = (option, current) => [
        [option('（遷移しない）'), '（遷移しない）', '「（遷移しない）」は、遷移先を外すときに選びます。押しても進まないままになります。'],
        [option('__new__'), '＋ 新しい画面を追加して遷移先にする', '行き先の画面がまだ無いときに選びます。今回は、行き先の STEP2 がもうあります。'],
        [option('STEP1'), 'STEP1', 'STEP1 は、このホットスポットがある画面です。選ぶと、押しても同じ画面のままになります。'],
        [option('STEP3-2'), 'STEP3-2', 'STEP3-2 は、残高が足りないときの画面です。「乗換案内から購入」の次の画面ではありません。'],
        [option('stp-open-1'), '手順: 保守鍵で前面扉の鍵を開ける。', '手順の Topic の手順も遷移先にできます。今回の行き先は、画面の STEP2 です。'],
        ...(current ? [[option(current), 'いま選んである画面', 'いま選んである画面です。別の画面を選びます。']] : [])
      ];
      let option = await s.openList(select);
      await s.scene('choose', '遷移先を選ぶ', '選択肢が開きました。「乗換案内から購入」を押したときに移る画面を選びます。', {
        go: [
          [option('STEP2'), 'linked', 'STEP2'],
          [option('STEP3'), 'linked-wrong', 'STEP3'],
          [select, 'selected', '「遷移先の画面」（閉じる）']
        ],
        say: options(option)
      });
      await s.closeList();

      const LINKED = '遷移先を選びました。上の帯の「体験」を押して、読み手が見る形で確かめます。';
      const PLAY = '読み手になったつもりで、画像の上の「乗換案内から購入」を押します。';
      await select.selectOption('scr-payment');
      await s.wait();
      await s.scene('linked-wrong', '遷移先を選んだ', LINKED, {
        go: [
          [s.tid('mode-play'), 'play-wrong', '「体験」'],
          [select, 'choose-wrong', '「遷移先の画面」']
        ],
        say: form
      });
      await s.scene('linked-wrong-back', '選び直す', '遷移先が STEP3 になっています。右のインスペクターの「遷移先の画面」を押して、選び直します。', {
        reuse: true,
        go: [[select, 'choose-wrong', '「遷移先の画面」']],
        say: [...form, [s.tid('mode-play'), '「体験」', 'このまま「体験」で押すと、また STEP3 へ進みます。先に、遷移先を選び直します。']]
      });
      option = await s.openList(select);
      await s.scene('choose-wrong', '遷移先を選び直す', '選択肢が開きました。「乗換案内から購入」の次に出したい、到着駅を選ぶ画面を選びます。', {
        go: [
          [option('STEP2'), 'linked', 'STEP2'],
          [select, 'linked-wrong-back', '「遷移先の画面」（閉じる）']
        ],
        say: options(option, 'STEP3')
      });
      await s.closeList();
      await playStart(s);
      await s.scene('play-wrong', '体験', PLAY, {
        go: [
          [play, 'play-wrong-moved', '「乗換案内から購入」'],
          [s.tid('mode-edit'), 'linked-wrong', '「編集」']
        ]
      });
      await play.click();
      await s.wait(400);
      await s.toTop();
      await s.scene('play-wrong-moved', '体験（STEP3 へ進んだ）', '到着駅を選ぶ STEP2 を通らずに、お支払いの STEP3 へ進んでしまいました。上の帯の「編集」で戻り、遷移先を選び直します。', {
        go: [[s.tid('mode-edit'), 'linked-wrong-back', '「編集」']]
      });
      await s.tid('mode-edit').click();
      await s.page.waitForSelector('[data-testid="edit-stage"]');

      await s.tid('tree-screen').nth(0).click();
      await spot.click();
      await s.page.waitForSelector('[data-testid="hotspot-form"]');
      await select.selectOption('scr-station');
      await s.wait();
      await s.scene('linked', '遷移先を選んだ', LINKED, {
        go: [[s.tid('mode-play'), 'play', '「体験」']],
        say: [...form, [select, '「遷移先の画面」', '「遷移先の画面」は、STEP2 になっています。次は「体験」で確かめます。']]
      });
      await playStart(s);
      await s.scene('play', '体験', PLAY, {
        go: [
          [play, 'play-moved', '「乗換案内から購入」'],
          [s.tid('mode-edit'), 'linked', '「編集」']
        ]
      });
      await play.click();
      await s.wait(400);
      await s.toTop();
      await s.scene('play-moved', '体験（STEP2 へ進んだ）', '到着駅を選ぶ STEP2 へ進みました。遷移先がつながっています。実際の Editor でも、同じ場所を同じ順に押します。', {
        say: [[s.tid('mode-edit'), '「編集」', '実際の Editor では、「編集」で編集の画面に戻ります。この練習は、ここで終わりです。']]
      });
    }
  },
  {
    id: 'start-screen',
    title: '開始画面を決め、画面を並べ替える',
    summary: '券売機の例で、読み手が最初に見る画面を STEP2 に変え、STEP2 を構成ツリーの先頭へ動かしてください。',
    async run(s) {
      await s.example(1);
      await s.page.waitForSelector('[data-testid="edit-stage"]');
      const screen = (n) => s.tid('tree-screen').nth(n);
      const others = [
        [screen(0), 'STEP1', 'STEP1 は、いまの開始画面です。緑の ● が付いています。今回は、STEP2 を選びます。'],
        [screen(2), 'STEP3', '今回は、STEP2 を選びます。'],
        [screen(3), 'STEP3-2', '今回は、STEP2 を選びます。']
      ];
      await s.scene('start', '編集', '構成ツリーで、開始画面にする STEP2 を押して選びます。', { go: [[screen(1), 'screen', 'STEP2']], say: others });
      await screen(1).click();
      await s.wait(300);
      const start = s.button('開始画面にする');
      const up = s.right.locator('button', { hasText: '↑' }).first();
      const down = s.right.locator('button', { hasText: '↓' }).first();
      await s.scene('screen', '画面を選んだ', '右のインスペクターに「画面」の欄が出ました。この画面を、最初に表示する画面にします。', {
        go: [[start, 'started', '「開始画面にする」']],
        say: [
          [up, '「↑」', '「↑」は、画面の順を 1 つ上へ動かします。順を変えても、開始画面は変わりません。先に、開始画面を決めます。'],
          [down, '「↓」', '「↓」は、画面の順を 1 つ下へ動かします。先に、開始画面を決めます。'],
          [s.tid('screen-remove'), '「この画面を削除」', '押すと、この画面が消えます。ここでは押しません。']
        ]
      });
      await start.click();
      await s.wait(300);
      await s.scene('started', '開始画面を変えた', '構成ツリーの緑の ● が、STEP2 に移りました。次に、STEP2 を先頭へ動かします。インスペクターの「↑」を押します。', {
        go: [[up, 'moved', '「↑」']],
        say: [[down, '「↓」', '「↓」は、下へ動かします。先頭へ動かすので、「↑」を押します。']]
      });
      await up.click();
      await s.wait(300);
      await s.scene('moved', '順を入れ替えた', 'STEP2 が、構成ツリーの先頭になりました。順を入れ替えても、ホットスポットの遷移先は変わりません。上の帯の検査の結果に件数が出たのは、STEP1 へ進む道が無くなったからです。');
    }
  },
  {
    id: 'replace-image',
    title: '画像を差し替える',
    summary: '券売機の例の STEP1 の画像を、新しい画像に替えてください。ホットスポットが残ることも確かめます。',
    async run(s) {
      await s.example(1);
      await s.page.waitForSelector('[data-testid="edit-stage"]');
      await s.tid('tree-screen').nth(0).click();
      await s.wait(300);
      const replace = s.button('画像を差し替える');
      await s.scene('start', '編集', 'STEP1 を選んであります。右のインスペクターの「画像を差し替える」を押します。ここでは、新しい画像のファイルを選んだことにします。', {
        go: [[replace, 'replaced', '「画像を差し替える」']],
        say: [[s.button('画像を保存'), '「画像を保存」', '「画像を保存」は、いまの画像をファイルに書き出します。差し替えるときは使いません。']]
      });
      await s.tid('replace-input').setInputFiles(`${s.EXAMPLE_IMG}shortage.png`);
      await s.wait(600);
      const spot = s.page.locator(HS).first();
      await s.scene('replaced', '画像を替えた', 'ステージの画像が替わりました。ホットスポットが残っているかを確かめます。ステージの上の、点線の枠を押します。', {
        go: [[spot, 'checked', 'ホットスポット']]
      });
      await spot.click();
      await s.page.waitForSelector('[data-testid="hotspot-form"]');
      await s.wait();
      await s.scene('checked', 'ホットスポットを確かめた', 'ホットスポットは、ラベルも遷移先もそのまま残っています。新しい画像のボタンからずれているので、実際には、この後でホットスポットを動かして合わせます。');
    }
  },
  {
    id: 'flow-map',
    title: '遷移の地図で確かめる',
    summary: '券売機の例に、どこからもたどり着けない画面が 1 つあります。遷移の地図で見つけて、削除してください。',
    async run(s) {
      await s.example(1);
      await s.page.waitForSelector('[data-testid="edit-stage"]');
      await s.tid('add-screen-blank').click();
      await s.page.waitForFunction(() => document.querySelectorAll('[data-testid="tree-screen"]').length === 5);
      await s.tid('tree-screen').nth(0).click();
      await s.wait(300);
      await s.scene('start', '編集', '画面と遷移を、1 枚の図で見ます。画面の下の「遷移の地図」を押します。', {
        go: [[s.tid('drawer-map'), 'map', '「遷移の地図」']],
        say: [
          [s.tid('drawer-assets'), '「素材」', '「素材」は、画像の一覧です。画面のつながりは、「遷移の地図」で見ます。'],
          [s.tid('drawer-check'), '「検査」', '「検査」でも問題の一覧を見られます。今回は、図で見ます。']
        ]
      });
      await s.tid('drawer-map').click();
      await s.page.waitForSelector('[data-testid="flow-map"]');
      await s.button('幅に合わせる').click();
      await s.wait(400);
      const node = s.tid('map-node').last();
      await s.scene('map', '遷移の地図', '画面が四角、遷移が矢印で出ました。緑の点が開始画面です。赤い点線の四角が、たどり着けない画面です。その四角を押して選びます。', {
        go: [[node, 'node', '赤い点線の四角']],
        say: [[s.tid('map-node').first(), 'STEP1', 'STEP1 は開始画面です。緑の点が付いています。たどり着けない画面は、赤い点線の四角です。']]
      });
      await node.click();
      await s.wait(400);
      await s.scene('node', '画面を選んだ', '構成ツリーとインスペクターで、その画面が選ばれました。この画面は使わないので、インスペクターの「この画面を削除」を押します。確かめの問いには、「OK」で答えたことにします。', {
        go: [[s.tid('screen-remove'), 'fixed', '「この画面を削除」']]
      });
      await s.tid('screen-remove').click();
      await s.page.waitForFunction(() => document.querySelectorAll('[data-testid="tree-screen"]').length === 4);
      await s.wait(400);
      await s.scene('fixed', '直した', '赤い四角が無くなり、図の右上の「到達不可」の数も消えました。使う画面のときは、削除せずに、ほかの画面のホットスポットの遷移先にその画面を選びます。');
    }
  },

  // ---- 手順を書く ---------------------------------------------------------------------------
  {
    id: 'write-steps',
    title: '手順を書く',
    summary: '券売機の例の手順「前面扉を開ける（係員）」の最後に、手順を 1 つ足して「鍵を保管庫に戻す。」と書いてください。',
    async run(s) {
      await s.example(2);
      await s.page.waitForSelector('[data-testid="procedure-editor"]');
      const rows = s.page.locator('[data-step-id]');
      await s.scene('start', '編集', '手順の Topic を開いてあります。中央の、番号の付いた行が手順です。一覧の下の「手順を追加」を押します。', {
        go: [[s.tid('add-step'), 'added', '「手順を追加」']]
      });
      await s.tid('add-step').click();
      await s.wait(300);
      const text = s.tid('step-text').last();
      await s.scene('added', '手順を足した', '一覧の最後に、空の手順が 1 つできました。その行を押して、「鍵を保管庫に戻す。」と書きます。', {
        type: [[text, 'written', '手順の文']]
      });
      await text.fill('鍵を保管庫に戻す。');
      await s.wait();
      const row = rows.last();
      const tool = (name) => row.locator('.tools button', { hasText: name });
      await s.scene('written', '手順を書いた', '手順を書きました。実際の Editor では、ここで Enter キーを押すと、すぐ下に次の手順ができ、続けて書けます。要らない手順は、行の右の「×」で消します。いま書いた手順の「×」を押してみます。', {
        go: [[tool('×'), 'removed', '「×」']],
        say: [
          [tool('↑'), '「↑」', '「↑」は、手順を 1 つ上へ動かします。'],
          [tool('⇥'), '「⇥」', '「⇥」は、手順を、直前の手順の子にします。']
        ]
      });
      await tool('×').click();
      await s.wait(300);
      await s.scene('removed', '手順を消した', '手順が消えました。間違えて消したときは、上の帯の「元に戻す」（↶）で戻せます。');
    }
  },
  {
    id: 'indent-steps',
    title: '段を下げる・上げる・並べ替える',
    summary: '券売機の例の手順で、「保守モードに入る。」を手順 1 の中の細かい手順にし、その中で 1 つ上へ動かしてください。',
    async run(s) {
      await s.example(2);
      await s.page.waitForSelector('[data-testid="procedure-editor"]');
      const rows = s.page.locator('[data-step-id]');
      const text = (n) => s.tid('step-text').nth(n);
      await s.scene('start', '編集', '動かす手順を選びます。手順 2 の「保守モードに入る。」の行を押します。', {
        go: [[text(4), 'selected', '「保守モードに入る。」']],
        say: [[text(0), '「保守鍵で前面扉の鍵を開ける。」', 'これは手順 1 です。動かすのは、手順 2 の「保守モードに入る。」です。']]
      });
      await text(4).click();
      await s.wait(300);
      const tool = (name) => s.page.locator('[data-step-id].selected .tools button', { hasText: name }).first();
      await s.scene('selected', '手順を選んだ', '行の右に、上から「↑」「↓」「⇥」「⇤」「×」のボタンが出ました。直前の手順の子にするボタンを押します。', {
        go: [[tool('⇥'), 'indented', '「⇥」（一段深く）']],
        say: [
          [tool('↑'), '「↑」', '「↑」は、同じ段の中で 1 つ上へ動かします。先に、段を下げます。'],
          [tool('↓'), '「↓」', '「↓」は、同じ段の中で 1 つ下へ動かします。先に、段を下げます。'],
          [tool('×'), '「×」', '「×」は、手順を消します。ここでは押しません。']
        ]
      });
      await tool('⇥').click();
      await s.wait(300);
      await s.scene('indented', '段を下げた', '番号が「1.4」になり、手順 1 の中の細かい手順になりました。次に、同じ段の中で 1 つ上へ動かします。', {
        go: [[tool('↑'), 'moved', '「↑」']],
        say: [[tool('⇤'), '「⇤」', '「⇤」（一段浅く）を押すと、元の段に戻ります。今回は、上へ動かします。']]
      });
      await tool('↑').click();
      await s.wait(300);
      await s.scene('moved', '順を入れ替えた', '番号が「1.3」になりました。実際の Editor では、Tab キーで段を下げ、Shift キーを押しながら Tab キーで段を上げ、Alt キーを押しながら ↑ キーか ↓ キーで順を入れ替えることもできます。');
      void rows;
    }
  },
  {
    id: 'expected-notes',
    title: '期待される結果と注意を書く',
    summary: '券売機の例の手順「取っ手を引く。」に、行った後の結果「扉が手前に開く。」と、警告の注意書きを付けてください。',
    async run(s) {
      await s.example(2);
      await s.page.waitForSelector('[data-testid="procedure-editor"]');
      const row = s.page.locator('[data-step-id]').nth(2);
      const expected = row.getByPlaceholder('結果を書く（任意）');
      const addNote = row.getByRole('button', { name: '注意書きを追加' });
      await mid(expected);
      await s.scene('start', '編集', '手順 1.2「取っ手を引く。」の文の下に、「→」の欄があります。その欄を押して、「扉が手前に開く。」と書きます。', {
        type: [[expected, 'expected', '「→」の欄']],
        say: [[addNote, '「注意書きを追加」', '「注意書きを追加」は、この次に押します。先に、結果を書きます。']]
      });
      await expected.fill('扉が手前に開く。');
      await s.wait();
      await s.scene('expected', '結果を書いた', '結果を書きました。読み手には、手順の文の下に「→」に続けて出ます。次に、気を付けることを足します。同じ手順の「注意書きを追加」を押します。', {
        go: [[addNote, 'note', '「注意書きを追加」']]
      });
      await addNote.click();
      await s.wait(300);
      const level = row.getByLabel('種類').first();
      const noteText = row.getByPlaceholder('注意書きの文').first();
      const kind = (await level.count()) ? level : row.locator('select').first();
      const body = (await noteText.count()) ? noteText : row.locator('.adm input[type="text"], input[aria-label]').last();
      await s.scene('note', '注意書きを足した', '注意書きの行ができました。種類は「注意」になっています。今回は、人がけがをするおそれがあるので、種類を変えます。左のプルダウンを押します。', {
        go: [[kind, 'levels', '注意書きの種類']]
      });
      const option = await s.openList(kind);
      await s.scene('levels', '種類を選ぶ', '「警告」は人がけがをするおそれ、「注意」は物が壊れるおそれ、「備考」は補足に使います。扉に手を挟むおそれがあるので、当てはまる種類を選びます。', {
        go: [[option('warning'), 'level', '「警告」']],
        say: [
          [option('caution'), '「注意」', '「注意」は、機械や物が壊れるおそれがあるときに使います。いまは、これが選ばれています。今回は、人がけがをするおそれです。'],
          [option('note'), '「備考」', '「備考」は、知っておくと役に立つ補足に使います。今回は、人がけがをするおそれです。']
        ]
      });
      await s.closeList();
      await kind.selectOption('warning');
      await s.wait();
      await s.scene('level', '種類を選んだ', '種類が「警告」になりました。右の欄を押して、「扉と本体の間に手を入れない。」と書きます。', {
        type: [[body, 'done', '注意書きの文']]
      });
      await body.fill('扉と本体の間に手を入れない。');
      await s.wait();
      await s.scene('done', '注意書きを書いた', '結果と注意書きが付きました。上の帯の「体験」に切り替えると、読み手にどう出るかを確かめられます。');
    }
  },
  {
    id: 'step-figure',
    title: '手順に図を付ける',
    summary: '券売機の例の手順「取っ手を引く。」に、素材の「前面扉の取っ手」の画像を図として付けてください。',
    async run(s) {
      await s.example(2);
      await s.page.waitForSelector('[data-testid="procedure-editor"]');
      const text = s.tid('step-text').nth(2);
      await mid(text);
      await s.scene('start', '編集', '図を付ける手順を選びます。手順 1.2「取っ手を引く。」の行を押します。', {
        go: [[text, 'selected', '「取っ手を引く。」']]
      });
      await text.click();
      await s.page.waitForSelector('[data-testid="step-form"]');
      await s.wait(300);
      const add = s.tid('add-figure');
      await s.scene('selected', '手順を選んだ', '右のインスペクターに「手順」の欄が出ました。「図」の「＋ 図を足す（素材から選ぶ）」を押します。', {
        go: [[add, 'list', '「＋ 図を足す（素材から選ぶ）」']],
        say: [[s.tid('add-branch'), '「＋ 行き先」', '「＋ 行き先」は、分岐を付けるボタンです。図は、その上の「図」で足します。']]
      });
      const option = await s.openList(add);
      await s.scene('list', '素材を選ぶ', 'マニュアルの素材が並びました。取っ手の画像を選びます。', {
        go: [
          [option('img-door'), 'added', '「前面扉の取っ手」'],
          [add, 'selected', '「＋ 図を足す（素材から選ぶ）」（閉じる）']
        ],
        say: [
          [option('img-top'), '「トップ画面」', '「トップ画面」は、券売機の画面の画像です。取っ手の画像を選びます。'],
          [option('model-door'), '「前面扉の 3D モデル」', '3D モデルも図にできますが、いまの Editor では名前だけが出ます。取っ手の画像を選びます。']
        ]
      });
      await s.closeList();
      await add.selectOption('img-door');
      await s.wait(400);
      await mid(text);
      await s.scene('added', '図を付けた', '手順の文の下に、図が小さく出ました。右のインスペクターの「図」にも、素材の名前が出ています。1 つの手順に、図をいくつでも付けられます。外すときは、図の右上の「×」を押します。素材は残ります。');
    }
  },
  {
    id: 'step-branch',
    title: '分岐を付ける',
    summary: '券売機の例の手順「鍵を右に回す。」に、「鍵が回らないとき」は手順 3 へ進む分岐を付けてください。',
    async run(s) {
      await s.example(2);
      await s.page.waitForSelector('[data-testid="procedure-editor"]');
      const text = s.tid('step-text').nth(1);
      await s.scene('start', '編集', '分岐を付ける手順を選びます。手順 1.1「鍵を右に回す。」の行を押します。', {
        go: [[text, 'selected', '「鍵を右に回す。」']]
      });
      await text.click();
      await s.page.waitForSelector('[data-testid="step-form"]');
      await s.wait(300);
      await s.scene('selected', '手順を選んだ', '右のインスペクターの「分岐（この手順の後の行き先）」で、行き先を足します。', {
        go: [[s.tid('add-branch'), 'branch', '「＋ 行き先」']],
        say: [[s.tid('add-figure'), '「＋ 図を足す（素材から選ぶ）」', 'これは、手順に図を付ける欄です。分岐は、その下の「＋ 行き先」で足します。']]
      });
      await s.tid('add-branch').click();
      await s.page.waitForSelector('[data-testid="branch"]');
      await s.wait();
      const condition = s.tid('branch').first().locator('input[type="text"]').first();
      const target = s.tid('branch-target').first();
      await s.scene('branch', '行き先を足した', '条件と行き先の欄が 1 組できました。条件の欄を押して、「鍵が回らないとき」と書きます。', {
        type: [[condition, 'condition', '条件']],
        say: [[target, '行き先', '行き先は、この次に選びます。先に、条件を書きます。']]
      });
      await condition.fill('鍵が回らないとき');
      await s.wait();
      await s.scene('condition', '条件を書いた', '次に、この条件のときに進む手順を選びます。条件の下の、行き先のプルダウンを押します。', {
        go: [[target, 'targets', '行き先']]
      });
      const option = await s.openList(target);
      await s.scene('targets', '行き先を選ぶ', '行き先にできる手順と画面が並びました。手順 3「作業が終わったら扉を閉めて鍵をかける。」を選びます。', {
        go: [
          [option('stp-open-3'), 'done', '手順 3'],
          [target, 'condition', '行き先（閉じる）']
        ],
        say: [[option('stp-open-1'), '手順 1', '手順 1 は、この手順の親です。今回は、手順 3 を選びます。']]
      });
      await s.closeList();
      await target.selectOption('stp-open-3');
      await s.wait(300);
      await s.scene('done', '分岐を付けた', '手順の文の下に、「◇ 鍵が回らないとき → 手順 3」と出ました。条件を書かない行き先は、「それ以外」として最後に出ます。分岐を付けていない手順の後は、次の手順へ進みます。');
    }
  },

  // ---- 説明を書く ---------------------------------------------------------------------------
  {
    id: 'write-blocks',
    title: '見出し・段落・箇条書きを書く',
    summary: '券売機の例の説明「券売機の概要」に、見出し「使えるお金」を足し、その中に段落を 1 つ書いてください。',
    async run(s) {
      await s.example(0);
      const desc = s.tid('description-editor');
      const addSection = s.tid('add-block-section').last();
      await addSection.scrollIntoViewIfNeeded();
      await s.scene('start', '編集', '説明の Topic の本文は、ブロックを積んで作ります。本文の下の「ブロックを追加:」から、「見出し」を押します。', {
        go: [[addSection, 'section', '「見出し」']],
        say: [[s.tid('add-block-para').last(), '「段落」', '「段落」は、見出しの外に文を置きます。今回は、先に見出しを作ります。']]
      });
      await addSection.click();
      await s.wait(300);
      const section = s.tid('block-section').last();
      const title = section.locator('input.heading').first();
      await title.scrollIntoViewIfNeeded();
      await s.scene('section', '見出しを足した', '本文の最後に、空の見出しのブロックができました。その欄を押して、「使えるお金」と書きます。', {
        type: [[title, 'titled', '見出しの文']]
      });
      await title.fill('使えるお金');
      await s.wait();
      const addPara = section.getByTestId('add-block-para').last();
      await s.scene('titled', '見出しを書いた', '見出しの中に、段落を入れます。見出しの中の「この見出しの中に追加:」から、「段落」を押します。', {
        go: [[addPara, 'para', '「段落」']],
        say: [[section.getByTestId('add-block-list').last(), '「箇条書き」', '「箇条書き」は、1 行に 1 項目ずつ書くブロックです。今回は、段落を入れます。']]
      });
      await addPara.click();
      await s.wait(300);
      const para = section.getByTestId('block-para').last().locator('textarea');
      await para.scrollIntoViewIfNeeded();
      await s.scene('para', '段落を足した', '見出しの中に、空の段落ができました。その欄を押して、「千円札と硬貨が使えます。」と書きます。', {
        type: [[para, 'written', '段落の文']]
      });
      await para.fill('千円札と硬貨が使えます。');
      await s.wait();
      await s.scene('written', '段落を書いた', '見出しと段落ができました。ブロックの順は、右上の「↑」「↓」で入れ替えます。「×」で消します。見出しを消すと、その中の段落や箇条書きも消えます。');
      void desc;
    }
  },
  {
    id: 'write-table',
    title: '表を書く',
    summary: '券売機の例の説明「券売機の概要」に表を足し、先頭のセルに「機種」と書いて、行と列を 1 つずつ足してください。',
    async run(s) {
      await s.example(0);
      const addTable = s.tid('add-block-table').last();
      await addTable.scrollIntoViewIfNeeded();
      await s.scene('start', '編集', '本文の下の「ブロックを追加:」から、「表」を押します。', {
        go: [[addTable, 'table', '「表」']]
      });
      await addTable.click();
      await s.wait(300);
      const table = s.tid('block-table').last();
      const cell = table.getByLabel('1,1', { exact: true });
      await mid(table);
      await s.scene('table', '表を足した', '本文の最後に、表のブロックができました。先頭の行が、表の見出しになります。左上のセルを押して、「機種」と書きます。', {
        type: [[cell, 'cell', '左上のセル']]
      });
      await cell.fill('機種');
      await s.wait();
      const addRow = table.getByRole('button', { name: '＋ 行' });
      const addCol = table.getByRole('button', { name: '＋ 列' });
      await s.scene('cell', 'セルを書いた', '次に、行を 1 つ足します。表の下の「＋ 行」を押します。', {
        go: [[addRow, 'row', '「＋ 行」']],
        say: [[addCol, '「＋ 列」', '「＋ 列」は、列を足します。先に、行を足します。']]
      });
      await addRow.click();
      await s.wait(300);
      await s.scene('row', '行を足した', '行が 1 つ増えました。続けて、列を 1 つ足します。「＋ 列」を押します。', {
        go: [[addCol, 'col', '「＋ 列」']]
      });
      await addCol.click();
      await s.wait(300);
      await s.scene('col', '列を足した', '列が 1 つ増えました。行を消すときはその行の右の「×」、列を消すときはその列の下の「×」を押します。');
    }
  },
  {
    id: 'figure-note',
    title: '図と注意を置く',
    summary: '券売機の例の説明「券売機の概要」の本文に、図のブロックを足し、素材の「支払い画面」を選んでください。',
    async run(s) {
      await s.example(0);
      const addFigure = s.tid('add-block-figure').last();
      await addFigure.scrollIntoViewIfNeeded();
      await s.scene('start', '編集', '本文の下の「ブロックを追加:」から、「図」を押します。', {
        go: [[addFigure, 'figure', '「図」']],
        say: [[s.tid('add-block-admonition').last(), '「注意」', '「注意」は、警告・注意・備考を置くブロックです。今回は、図を置きます。']]
      });
      await addFigure.click();
      await s.wait(300);
      const select = s.tid('figure-asset').last();
      await select.scrollIntoViewIfNeeded();
      await s.scene('figure', '図を足した', '本文の最後に、図のブロックができました。まだ画像を選んでいません。「図の素材」のプルダウンを押します。', {
        go: [[select, 'list', '「図の素材」']]
      });
      const option = await s.openList(select);
      await s.scene('list', '素材を選ぶ', 'マニュアルの素材が並びました。「支払い画面」を選びます。', {
        go: [
          [option('img-payment'), 'chosen', '「支払い画面」'],
          [select, 'figure', '「図の素材」（閉じる）']
        ],
        say: [[option('img-top'), '「トップ画面」', '今回は、「支払い画面」を選びます。']]
      });
      await s.closeList();
      await select.selectOption('img-payment');
      await s.wait(500);
      await select.scrollIntoViewIfNeeded();
      await s.scene('chosen', '素材を選んだ', '図のブロックに、画像が出ました。「図の題（任意）」に題を書くと、読み手には図の下に出ます。注意書きを置くときは、「ブロックを追加:」の「注意」を押し、種類を選んで文を書きます。');
    }
  },

  // ---- 困ったときを書く ---------------------------------------------------------------------
  {
    id: 'ts-question',
    title: '問いと答えを書く',
    summary: '券売機の例の困ったとき「きっぷが出てこない」に、問い「ランプは点いていますか。」を足し、答えを 1 つ付けてください。',
    async run(s) {
      await s.example(3);
      await s.page.waitForSelector('[data-testid="step-question"]');
      await s.scene('start', '編集', '困ったときの Topic は、問いと答えを順に書きます。一覧の下の「問いを追加」を押します。', {
        go: [[s.tid('add-step'), 'added', '「問いを追加」']]
      });
      await s.tid('add-step').click();
      await s.wait(300);
      const question = s.tid('step-question').last();
      await mid(question);
      await s.scene('added', '問いを足した', '一覧の最後に、空の行ができました。「Q.」の欄を押して、「ランプは点いていますか。」と書きます。', {
        type: [[question, 'asked', '「Q.」の欄']],
        say: [[s.tid('step-text').last(), '問いの下の欄', '問いの下の欄には、確かめ方などの補足を書きます。先に、「Q.」の欄に問いを書きます。']]
      });
      await question.fill('ランプは点いていますか。');
      await s.wait(300);
      const addAnswer = s.tid('add-answer').last();
      await s.scene('asked', '問いを書いた', '問いを書くと、その下に「＋ 答え」が出ます。答えを足します。', {
        go: [[addAnswer, 'answer', '「＋ 答え」']]
      });
      await addAnswer.click();
      await s.wait(300);
      const answer = s.tid('answer-text').last();
      await s.scene('answer', '答えを足した', '答えの行ができました。答えの欄を押して、「点いている」と書きます。', {
        type: [[answer, 'answered', '答えの文']],
        say: [[s.tid('answer-target').last(), '行き先', '右のプルダウンは、この答えを選んだときの行き先です。行き先のつなぎ方は、次の練習にあります。']]
      });
      await answer.fill('点いている');
      await s.wait();
      await s.scene('answered', '答えを書いた', '答えを書きました。答えの数だけ、「＋ 答え」を繰り返します。問いは、「はい」「いいえ」のように、読み手が迷わず答えられる形で書きます。');
    }
  },
  {
    id: 'ts-resolution',
    title: '対処を書き、行き先をつなぐ',
    summary: '券売機の例の困ったとき「きっぷが出てこない」に、対処「係員を呼ぶ。」を足し、「用紙はありますか。」に「ある」と答えたときの行き先にしてください。',
    async run(s) {
      await s.example(3);
      await s.page.waitForSelector('[data-testid="step-question"]');
      await s.scene('start', '編集', '対処も、「問いを追加」で作ります。一覧の下の「問いを追加」を押します。', {
        go: [[s.tid('add-step'), 'added', '「問いを追加」']]
      });
      await s.tid('add-step').click();
      await s.wait(300);
      const text = s.tid('step-text').last();
      await mid(text);
      await s.scene('added', '行を足した', '空の行ができました。「Q.」の欄は空のままにし、その下の欄を押して、「係員を呼ぶ。」と書きます。問いの無い行は「対処」になります。', {
        type: [[text, 'written', '対処の文']],
        say: [[s.tid('step-question').last(), '「Q.」の欄', '「Q.」の欄に書くと、問いになります。対処にするので、ここは空のままにします。']]
      });
      await text.fill('係員を呼ぶ。');
      await s.wait(300);
      const target = s.tid('answer-target').first();
      await target.scrollIntoViewIfNeeded();
      await s.scene('written', '対処を書いた', '対処ができました。次に、答えの行き先をつなぎます。問い 1 の答え「ある」の右のプルダウンを押します。', {
        go: [[target, 'targets', '「ある」の行き先']],
        say: [[s.tid('answer-target').nth(1), '「ない」の行き先', 'これは、「ない」と答えたときの行き先です。今回は、「ある」の行き先を変えます。']]
      });
      const option = await s.openList(target);
      await s.scene('targets', '行き先を選ぶ', '行き先にできる問いと対処が並びました。いま書いた「係員を呼ぶ。」を選びます。', {
        go: [
          [s.page.locator('#practice-list [data-text*="係員を呼ぶ"]').first(), 'linked', '「係員を呼ぶ。」'],
          [target, 'written', '行き先（閉じる）']
        ]
      });
      void option;
      const value = await target.locator('option', { hasText: '係員を呼ぶ' }).first().getAttribute('value');
      await s.closeList();
      await target.selectOption(value);
      await s.wait(300);
      await s.scene('linked', '行き先をつないだ', '「ある」の行き先が、「係員を呼ぶ。」になりました。上の帯の「体験」を押して、読み手が見る形で確かめます。', {
        go: [[s.tid('mode-play'), 'play', '「体験」']]
      });
      await s.tid('mode-play').click();
      await s.wait(600);
      await s.toTop();
      const yes = s.page.locator('[data-testid="play"] button', { hasText: 'ある' }).first();
      await s.scene('play', '体験', '読み手には、問いと答えのボタンが出ます。「ある」と答えてみます。', {
        go: [
          [yes, 'resolved', '「ある」'],
          [s.tid('mode-edit'), 'linked', '「編集」']
        ]
      });
      await yes.click();
      await s.wait(400);
      await s.scene('resolved', '体験（対処に着いた）', '対処の「係員を呼ぶ。」に着き、問答が終わりました。すべての答えから対処にたどり着けるかを、こうして確かめます。');
    }
  },

  // ---- 共通の操作 ---------------------------------------------------------------------------
  {
    id: 'add-topic',
    title: 'Topic を足す・並べ替える・削除する',
    summary: '券売機の例に、手順の Topic を 1 つ足して題名を「用紙を補充する」にし、目次での順を 1 つ上げてください。最後に、足した Topic を削除します。',
    async run(s) {
      await s.example(0);
      const kind = s.page.getByLabel('追加する Topic の種類');
      await s.scene('start', '編集', 'まず、足す Topic の種類を選びます。構成ツリーの下のプルダウンを押します。', {
        go: [[kind, 'kinds', 'Topic の種類']],
        say: [[s.tid('add-topic'), '「Topic を追加」', 'いまの種類は「画面の流れ」です。手順の Topic を足すので、先に種類を選びます。']]
      });
      const option = await s.openList(kind);
      await s.scene('kinds', '種類を選ぶ', 'Topic の 4 つの種類が並びました。「手順」を選びます。', {
        go: [
          [option('procedure'), 'kind', '「手順」'],
          [kind, 'start', 'Topic の種類（閉じる）']
        ],
        say: [
          [option('description'), '「説明」', '「説明」は、見出しや段落で書く Topic です。今回は、「手順」を選びます。'],
          [option('screenFlow'), '「画面の流れ」', '「画面の流れ」は、画像の上を押して進む Topic です。今回は、「手順」を選びます。'],
          [option('troubleshooting'), '「困ったとき」', '「困ったとき」は、問いに答えて対処にたどり着く Topic です。今回は、「手順」を選びます。']
        ]
      });
      await s.closeList();
      await kind.selectOption('procedure');
      await s.wait();
      await s.scene('kind', '種類を選んだ', '種類が「手順」になりました。「Topic を追加」を押します。', {
        go: [[s.tid('add-topic'), 'added', '「Topic を追加」']]
      });
      await s.tid('add-topic').click();
      await s.page.waitForSelector('[data-testid="topic-title"]');
      await s.wait(300);
      await s.scene('added', 'Topic を足した', '構成ツリーの末尾に Topic ができ、右のインスペクターに Topic の欄が出ました。「題名」の欄を押して、「用紙を補充する」と書きます。', {
        type: [[s.tid('topic-title'), 'titled', '「題名」']]
      });
      await s.tid('topic-title').fill('用紙を補充する');
      await s.tid('topic-title').blur();
      await s.wait(300);
      const row = s.tid('tree-topic').last().locator('xpath=..');
      const up = row.locator('button', { hasText: '↑' });
      await s.scene('titled', '題名を書いた', '題名が、構成ツリーに出ました。構成ツリーの順が、読み手の目次の順になります。足した Topic の行の「↑」を押して、1 つ上へ動かします。', {
        go: [[up, 'moved', '「↑」']]
      });
      await up.click();
      await s.wait(300);
      await s.scene('moved', '順を入れ替えた', '「用紙を補充する」が、「きっぷが出てこない」の上に動きました。最後に、練習で足したこの Topic を削除します。インスペクターの「削除」を押します。確かめの問いには、「OK」で答えたことにします。', {
        go: [[s.tid('topic-remove'), 'removed', '「削除」']]
      });
      await s.tid('topic-remove').click();
      await s.wait(400);
      await s.scene('removed', '削除した', 'Topic が消えました。Topic を削除すると、その中の画面、手順、本文も消えます。間違えて削除したときは、上の帯の「元に戻す」（↶）で戻せます。');
    }
  },
  {
    id: 'toc-groups',
    title: '目次に見出しを付ける',
    summary: '券売機の例の目次に、見出し「係員の作業」を作り、手順「前面扉を開ける（係員）」をその下に入れてください。',
    async run(s) {
      await s.example(0);
      await s.scene('start', '編集', '目次の見出しは、「まとまり」として作ります。構成ツリーの下の「まとまりを追加」を押します。', {
        go: [[s.tid('add-group'), 'added', '「まとまりを追加」']],
        say: [[s.tid('add-topic'), '「Topic を追加」', '「Topic を追加」は、Topic を足すボタンです。見出しは、その下の「まとまりを追加」で作ります。']]
      });
      await s.tid('add-group').click();
      await s.page.waitForSelector('[data-testid="tree-group"]');
      await s.wait(300);
      const title = s.tid('tree-group-title').first();
      await s.scene('added', 'まとまりを足した', '構成ツリーに「新しいまとまり 1」という見出しができました。まだ Topic は入っていません。上の帯の表示が「問題 5 件」になったのは、まとまりを作ると、どのまとまりにも入っていない Topic に警告が出るためです。見出しを押して、「係員の作業」と書き直します。', {
        type: [[title, 'titled', '見出し']]
      });
      await title.fill('係員の作業');
      await title.blur();
      await s.wait(300);
      const topic = s.tid('tree-topic').nth(2);
      await s.scene('titled', '見出しを書いた', '次に、この見出しの下に入れる Topic を選びます。構成ツリーの「前面扉を開ける（係員）」を押します。', {
        go: [[topic, 'topic', '「前面扉を開ける（係員）」']]
      });
      await topic.click();
      await s.page.waitForSelector('[data-testid="topic-group"]');
      await s.wait(300);
      const group = s.tid('topic-group');
      await s.scene('topic', 'Topic を選んだ', '右のインスペクターに、「目次のまとまり」の欄があります。その欄を押します。', {
        go: [[group, 'groups', '「目次のまとまり」']],
        say: [[s.tid('topic-kind'), '「種類」', '「種類」は、Topic の種類です。まとまりは、「目次のまとまり」で選びます。']]
      });
      const option = await s.openList(group);
      await s.scene('groups', 'まとまりを選ぶ', '作った見出しが並びました。「係員の作業」を選びます。', {
        go: [
          [option('係員の作業'), 'grouped', '「係員の作業」'],
          [group, 'topic', '「目次のまとまり」（閉じる）']
        ]
      });
      await s.closeList();
      await group.selectOption({ label: '係員の作業' });
      await s.wait(400);
      await s.scene('grouped', 'まとまりに入れた', 'Topic が、構成ツリーの「係員の作業」の下に移りました。読み手の目次にも、この見出しが出ます。どのまとまりにも入っていない Topic は、目次の先頭に、見出しなしで並びます。残りの警告は、ほかの Topic もまとまりに入れると消えます。');
    }
  },
  {
    id: 'scopes',
    title: '適用範囲を使う',
    summary: '券売機の例の手順「保守モードに入る。」を、機種 MV-60 だけに当てはまる手順にしてください。',
    async run(s) {
      await s.example(2);
      await s.page.waitForSelector('[data-testid="procedure-editor"]');
      await s.tid('tree-root').click();
      await s.page.waitForSelector('[data-testid="manual-title"]');
      await s.tid('scope').first().scrollIntoViewIfNeeded();
      await s.wait();
      const topic = s.tid('tree-topic').nth(2);
      await s.scene('start', '編集', '「マニュアル」のインスペクターを開いてあります。この例には、「適用範囲（Scope）」が 3 つ作ってあります。手順に印を付けるために、構成ツリーの「前面扉を開ける（係員）」を押します。', {
        go: [[topic, 'topic', '「前面扉を開ける（係員）」']],
        say: [[s.tid('add-scope'), '「適用範囲を追加」', '「適用範囲を追加」は、新しい適用範囲を作るボタンです。今回は、作ってある MV-60 を使います。']]
      });
      await topic.click();
      await s.page.waitForSelector('[data-testid="procedure-editor"]');
      await s.wait(300);
      const text = s.tid('step-text').nth(4);
      await text.scrollIntoViewIfNeeded();
      await s.scene('topic', '手順の Topic', '印を付ける手順を選びます。手順 2「保守モードに入る。」の行を押します。', {
        go: [[text, 'selected', '「保守モードに入る。」']]
      });
      await text.click();
      await s.page.waitForSelector('[data-testid="step-form"]');
      await s.wait(300);
      const box = (name) => s.tid('step-form').locator('label', { hasText: name }).first();
      await box('MV-60').scrollIntoViewIfNeeded();
      await s.scene('selected', '手順を選んだ', '右のインスペクターの下のほうに、「適用範囲」のチェックがあります。MV-60 にチェックを入れます。', {
        go: [[box('MV-60'), 'checked', '「MV-60」']],
        say: [
          [box('MV-50'), '「MV-50」', '今回は、MV-60 だけに当てはまる手順にします。'],
          [box('屋外設置'), '「屋外設置」', '「屋外設置」は、設置場所の適用範囲です。今回は、機種の MV-60 に印を付けます。']
        ]
      });
      await box('MV-60').locator('input').check();
      await s.wait(300);
      await s.scene('checked', 'チェックを入れた', 'この手順は、MV-60 だけの手順になりました。読み手が機種に MV-50 を選ぶと、この手順は出なくなります。チェックを入れないものは、すべての範囲に当てはまります。');
    }
  },
  {
    id: 'assets',
    title: '素材を管理する',
    summary: '券売機の例の素材の一覧を開き、「トップ画面」の画像の代替テキストを「券売機のトップ画面」に書き直してください。',
    async run(s) {
      await s.example(0);
      await s.scene('start', '編集', 'マニュアルが使う画像は、「素材」にまとまっています。画面の下の「素材」を押します。', {
        go: [[s.tid('drawer-assets'), 'drawer', '「素材」']],
        say: [
          [s.tid('drawer-map'), '「遷移の地図」', '「遷移の地図」は、画面と遷移の図です。画像の一覧は、「素材」です。'],
          [s.tid('drawer-check'), '「検査」', '「検査」は、エラーと警告の一覧です。画像の一覧は、「素材」です。']
        ]
      });
      await s.tid('drawer-assets').click();
      await s.page.waitForSelector('[data-testid="asset-card"]');
      await s.wait(300);
      const card = s.tid('asset-card').first();
      await s.scene('drawer', '素材', '画像の一覧が出ました。カードには、使っている画面や手順の数が出ます。先頭の「トップ画面」のカードを押します。', {
        go: [[card, 'asset', '「トップ画面」のカード']],
        say: [[s.tid('assets-add'), '「画像を追加」', '「画像を追加」は、画像のファイルを選んで素材に足します。今回は、いまある素材を直します。']]
      });
      await card.locator('.thumb').click();
      await s.page.waitForSelector('[data-testid="asset-form"]');
      await s.wait(300);
      await s.scene('asset', '素材を選んだ', '右のインスペクターに、素材の欄が出ました。「代替テキスト」の欄を押して、「券売機のトップ画面」と書き直します。', {
        type: [[s.tid('asset-alt'), 'alt', '「代替テキスト」']],
        say: [
          [s.tid('asset-mask'), '「マスク（塗りつぶし）」', '「マスク（塗りつぶし）」は、画像の見せたくない場所を黒く塗ります。'],
          [s.tid('asset-remove'), '「この素材を削除」', '押すと、この素材が消えます。使っている画面は、画像が見つからない状態になります。ここでは押しません。']
        ]
      });
      await s.tid('asset-alt').fill('券売機のトップ画面');
      await s.tid('asset-alt').blur();
      await s.wait(300);
      await s.scene('alt', '代替テキストを書いた', '代替テキストを書き直しました。代替テキストは、画像を見られない読み手のための、画像の説明です。カードの名前も変わりました。');
    }
  },
  {
    id: 'mask',
    title: 'マスクで塗りつぶす',
    summary: '券売機の例の「トップ画面」の画像で、右上の案内の表示を黒く塗りつぶしてください。',
    async run(s) {
      await s.example(0);
      await s.tid('drawer-assets').click();
      await s.page.waitForSelector('[data-testid="asset-card"]');
      await s.tid('asset-card').first().locator('.thumb').click();
      await s.page.waitForSelector('[data-testid="asset-form"]');
      await s.wait(300);
      await s.scene('start', '編集', '下の「素材」で、「トップ画面」のカードを選んであります。右のインスペクターの「マスク（塗りつぶし）」を押します。', {
        go: [[s.tid('asset-mask'), 'dialog', '「マスク（塗りつぶし）」']]
      });
      await s.tid('asset-mask').click();
      await s.page.waitForSelector('[data-testid="mask-canvas"]');
      await s.wait(500);
      const c = await s.tid('mask-canvas').boundingBox();
      const a = [c.x + c.width * 0.69, c.y + c.height * 0.025];
      const b = [c.x + c.width * 0.985, c.y + c.height * 0.115];
      const dialog = s.page.locator('dialog[open]');
      await s.scene('dialog', 'マスクの画面', 'マスクの画面が開き、画像が大きく出ました。実際の Editor では、隠したい場所をドラッグして囲みます。ここでは、角を 2 つ順に押します。まず、右上の案内の表示の、左上の角を押します。', {
        common: false,
        go: [[s.around(a, 22), 'dragging', '案内の表示の左上の角']],
        say: [
          [dialog, 'マスクの画面', 'ここはマスクの画面です。画像の右上に、「1 買い方」「2 到着駅」「3 お支払い」の案内の表示があります。'],
          [s.tid('mask-apply'), '「適用」', '「適用」は、囲んでから押します。まだ、どこも囲んでいません。']
        ]
      });
      await dragTo(s, a, b);
      await s.wait(200);
      await s.scene('dragging', 'ドラッグの途中', '左上の角から、枠が伸びています。案内の表示の右下の角を押して、囲み終えます。', {
        common: false,
        keepMouse: true,
        go: [[s.around(s.pointer(), 22), 'drawn', '案内の表示の右下の角']]
      });
      await s.page.mouse.up();
      await s.wait(300);
      await s.scene('drawn', '囲んだ', '囲んだ場所が黒くなりました。何か所でも囲めます。これでよければ、「適用」を押します。', {
        common: false,
        go: [[s.tid('mask-apply'), 'applied', '「適用」']],
        say: [
          [dialog.getByRole('button', { name: '1 つ戻す' }), '「1 つ戻す」', '「1 つ戻す」は、最後に囲んだ場所を取り消します。'],
          [dialog.getByRole('button', { name: 'すべて消す' }), '「すべて消す」', '「すべて消す」は、囲んだ場所をすべて取り消します。']
        ]
      });
      await s.tid('mask-apply').click();
      await s.wait(800);
      await s.scene('applied', '適用した', '素材の画像が、塗りつぶした画像に置き換わりました。置き換えると、元の画像は残りません。元の画像が要るときは、先に画像のファイルを別の場所に残しておきます。');
    }
  },
  {
    id: 'fix-issues',
    title: '検査の結果を直す',
    summary: '券売機の例に、警告が 3 件出ています。検査の結果を見て原因を直し、上の帯の表示を「問題なし」にしてください。',
    async run(s) {
      await s.example(1);
      await s.page.waitForSelector('[data-testid="edit-stage"]');
      const spot = s.page.locator(HS).first();
      await spot.click();
      await s.page.waitForSelector('[data-testid="hotspot-form"]');
      await s.tid('hotspot-transition').selectOption('');
      await s.tid('tree-topic').nth(0).click();
      await s.wait(300);
      await s.scene('start', '編集', '上の帯に「問題 3 件」と出ています。その表示を押して、中身を見ます。', {
        go: [
          [s.tid('issues'), 'panel', '「問題 3 件」'],
          [s.tid('drawer-check'), 'panel', '「検査」']
        ]
      });
      await s.tid('issues').click();
      await s.page.waitForSelector('[data-testid="issues-panel"]');
      await s.wait(300);
      const issue = s.page.locator('[data-testid^="issue-"]:not([data-testid="issue-map"])');
      await s.scene('panel', '検査', '警告が 3 件並びました。どれも「開始画面から到達できません」という警告です。先頭の STEP2 の行を押して、その画面へ移ります。', {
        go: [[issue.first(), 'jumped', 'STEP2 の警告']],
        say: [
          [issue.nth(1), 'STEP3 の警告', 'STEP3 にたどり着けないのは、その手前の STEP2 にたどり着けないからです。先頭の STEP2 から見ます。'],
          [s.tid('issue-map').first(), '「地図で見る」', '「地図で見る」は、遷移の地図でその画面を示します。今回は、行を押して画面へ移ります。']
        ]
      });
      await issue.first().click();
      await s.wait(400);
      const screen = (n) => s.tid('tree-screen').nth(n);
      await s.scene('jumped', 'STEP2 へ移った', 'STEP2 が選ばれました。STEP2 へ進む遷移は、手前の STEP1 のホットスポットに付けます。構成ツリーで STEP1 を押します。', {
        go: [[screen(0), 'step1', 'STEP1']]
      });
      await screen(0).click();
      await s.wait(300);
      await s.scene('step1', 'STEP1', 'STEP1 の「乗換案内から購入」のホットスポットに、遷移先が付いていません。ステージの上で、そのホットスポットを押して選びます。', {
        go: [[spot, 'hotspot', '「乗換案内から購入」のホットスポット']]
      });
      await spot.click();
      await s.page.waitForSelector('[data-testid="hotspot-form"]');
      await s.wait(300);
      const select = s.tid('hotspot-transition');
      await s.scene('hotspot', 'ホットスポットを選んだ', '「遷移先の画面」が「（遷移しない）」になっています。これが原因です。「遷移先の画面」を押します。', {
        go: [[select, 'list', '「遷移先の画面」']]
      });
      const option = await s.openList(select);
      await s.scene('list', '遷移先を選ぶ', 'たどり着けなかった STEP2 を、遷移先に選びます。', {
        go: [
          [option('STEP2'), 'fixed', 'STEP2'],
          [select, 'hotspot', '「遷移先の画面」（閉じる）']
        ],
        say: [[option('STEP3'), 'STEP3', 'STEP3 を選ぶと、STEP2 にたどり着けないままになります。STEP2 を選びます。']]
      });
      await s.closeList();
      await select.selectOption('scr-station');
      await s.wait(400);
      await s.scene('fixed', '直した', '上の帯の表示が「問題なし」になり、下の「検査」も「問題はありません」になりました。1 か所を直すと、その先の STEP3 と STEP3-2 の警告も消えました。');
    }
  }
];
