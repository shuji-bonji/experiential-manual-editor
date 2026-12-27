/**
 * ヘルプの Topic と文（ヘルプを作る処理の後半の入力）。
 *
 * ここに書いた内容を、scripts/help/make-ops.mjs が操作の列の JSON（help/ops.json）にする。
 * 図は、scripts/help/shots.mjs が撮った画像の名前（help/shots.json の name）で指す。
 *
 * 手順（procedure）:
 *   { kind: 'procedure', title, summary, steps: [ ... ] }
 *   手順: { key?, text, expected?, figures?: [図の名前], notes?: [{ level, text }], children?: [手順], next?: [{ to: key, condition? }] }
 *   key は、同じ Topic の中の分岐（next）の行き先に使う名前。
 * 困ったとき（troubleshooting）:
 *   手順と同じ形。問いは { key, question, text, answers: [{ text, to: key }] }、問いの無い手順が対処になる。
 * 説明（description）:
 *   { kind: 'description', title, summary, blocks: [ ... ] }
 *   Block: { kind: 'section', title, children } / { kind: 'para', text } / { kind: 'list', items, ordered? }
 *          / { kind: 'table', rows } / { kind: 'figure', figure: 図の名前, title? } / { kind: 'admonition', level, text }
 * 画面の流れ（screenFlow）:
 *   { kind: 'screenFlow', title, summary, screens: [ ... ] }。最初の画面が開始画面になる。
 *   画面: { key, shot: 図の名前, caption, description?, hotspots: [{ at: shots.json の marks の名前, label, to?: key }] }
 *   to の無いホットスポットは、押しても移らない「読む」場所になる。
 *
 * 目次のまとまり: 末尾の groups に、見出し（title）と、その下に並べる Topic の配列（topics）を書く。
 * 「やってみる」形の Topic: 末尾の PRACTICE に「題名 → practice-scenes.mjs の id」を書くと、その題名の Topic は
 *   help/practice.json の場面（画面の流れ）に置き換わり、元の手順は「手順で読む」のまとまりに残る。
 *
 * 文の決まり: 「です・ます」で書く。画面に出ている語（ボタンや欄の名前）は「」で囲み、画面のとおりに書く。
 */

/** まとまり「はじめに」（目次の 1〜5 番） */
const intro = [
  {
    kind: 'screenFlow',
    title: '画面の見かた',
    summary: 'Editor の画面のどこに何があるかを、押しながら確かめます。',
    screens: [
      {
        key: 'overview',
        shot: 'ui-overview',
        caption: '編集の画面',
        description:
          'Editor の画面は、上の帯、左の構成ツリー、中央のステージ、右のインスペクター、下の引き出しの 5 つに分かれています。気になる場所を押すと、その説明が出ます。「ファイル」「体験」「素材」を押すと、その先の画面も見られます。見終えたら、上の帯の「ヘルプ」を押します。',
        hotspots: [
          { at: 'tree', label: '構成ツリー。マニュアルの中の Topic と、その中の画面や手順が並びます。押すと、その中身が中央に出ます' },
          { at: 'center', label: 'ステージ。選んだ Topic の中身を編集する場所です。Topic の種類によって、出るものが変わります' },
          { at: 'right', label: 'インスペクター。選んだ Topic・画面・ホットスポット・手順の、詳しい項目を編集します' },
          { at: 'file', label: '「ファイル」。新規作成、開く、保存のメニューを開きます', to: 'filemenu' },
          { at: 'undo', label: '「元に戻す」。直前の編集を取り消します。右隣は「やり直し」です' },
          { at: 'play', label: '「体験」。読み手が見る形に切り替えます', to: 'play' },
          { at: 'check', label: '検査の結果。問題が無ければ「問題なし」、あれば件数が出ます。押すと、下の「検査」が開きます' },
          { at: 'help', label: '「ヘルプ」。このマニュアルを開きます', to: 'help' },
          { at: 'assets', label: '「素材」。マニュアルが使う画像の一覧を開きます', to: 'drawer' },
          { at: 'map', label: '「遷移の地図」。画面の流れを 1 枚の図で見ます' },
          { at: 'checkTab', label: '「検査」。エラーと警告の一覧を開きます' }
        ]
      },
      {
        key: 'filemenu',
        shot: 'ui-filemenu',
        caption: '「ファイル」のメニュー',
        description: '「ファイル」のメニューが開きました。1 冊のマニュアルは、1 つのファイル（名前の末尾は .emanual）に保存し、画像も同じファイルに入ります。項目を押して説明を読み、メニューの外を押して閉じます。',
        hotspots: [
          { at: 'new', label: '「新規作成」。空のマニュアルを作ります' },
          { at: 'open', label: '「開く…」。保存したマニュアルのファイルを開きます' },
          { at: 'save', label: '「保存」。マニュアルをファイルに保存します' },
          { at: 'saveAs', label: '「名前を付けて保存…」。保存先を選び直して保存します' },
          { at: 'exportHtml', label: '「HTML としてエクスポート…」。ブラウザーで開くだけで見られる 1 つの HTML を書き出します' },
          { at: 'importFolder', label: '「展開したフォルダーから取り込む…」。マニュアルのファイルを展開して直したフォルダーを読み込みます' },
          { at: 'menu', label: 'メニューを閉じます', to: 'overview' }
        ]
      },
      {
        key: 'drawer',
        shot: 'ui-drawer',
        caption: '下の引き出し',
        description: '下の引き出しが開きました。「素材」「遷移の地図」「検査」の 3 つがあります。名前を押すと開き、もう一度押すか「×」を押すと閉じます。「×」を押して閉じます。',
        hotspots: [
          { at: 'assets', label: '「素材」。画像の一覧です。横の数は、素材の数です' },
          { at: 'map', label: '「遷移の地図」。画面と遷移を図で見ます' },
          { at: 'checkTab', label: '「検査」。エラーと警告の一覧です' },
          { at: 'close', label: '引き出しを閉じます', to: 'overview' }
        ]
      },
      {
        key: 'play',
        shot: 'play-1',
        caption: '体験',
        description: '読み手が見る形に切り替わりました。編集した内容を、その場で試せます。上の帯の「編集」を押して戻ります。',
        hotspots: [
          { at: 'spot', label: 'ホットスポット。押すと、遷移先の画面へ移ります' },
          { at: 'edit', label: '「編集」。編集の画面に戻ります', to: 'overview' }
        ]
      },
      {
        key: 'help',
        shot: 'ui-help',
        caption: 'ヘルプ',
        description: 'いま開いている、このヘルプです。左の目次から Topic を選びます。画面の見かたは、ここまでです。',
        hotspots: [
          { at: 'example', label: '「券売機の例を開く」。同梱の小さな例を Editor に読み込みます' },
          { at: 'self', label: '「このヘルプを例として開く」。このヘルプ自体を Editor に読み込み、作り方の見本として中身を見られます' },
          { at: 'close', label: '「×」。ヘルプを閉じます' }
        ]
      }
    ]
  },
  {
    kind: 'description',
    title: 'Topic の 4 つの種類',
    summary: 'マニュアルは Topic の並びです。Topic には 4 つの種類があり、書きたい内容に合わせて選びます。',
    blocks: [
      { kind: 'para', text: 'Topic は、マニュアルの中の 1 つの話題です。読み手は、目次から Topic を選んで読みます。Topic を足すときに、次の 4 つから種類を選びます。' },
      {
        kind: 'table',
        rows: [
          ['種類', '構成ツリーの印', '向いている内容', '読み手の見え方'],
          ['画面の流れ', '▣', '機械やアプリの画面を、押しながら覚えてもらう操作', '画面の画像が出て、押せる場所を押すと次の画面へ移ります'],
          ['手順', '≡', '順番に行う作業。点検、交換、設定など', '番号の付いた手順が並び、図、結果、注意書きが付きます'],
          ['説明', '¶', '機械のしくみ、各部の名前、仕様など', '見出し、段落、箇条書き、表、図の文書として出ます'],
          ['困ったとき', '?', '症状から原因と対処を探す内容', '問いに答えていくと、対処にたどり着きます']
        ]
      },
      { kind: 'figure', figure: 'topic-add-row', title: '構成ツリーの下のプルダウンで種類を選び、「Topic を追加」を押します' },
      { kind: 'para', text: '1 冊のマニュアルに、違う種類の Topic を混ぜて入れられます。画面の流れのホットスポットから手順へ移る、というように、Topic の間をつなぐこともできます。' }
    ]
  },
  {
    kind: 'screenFlow',
    title: 'ひと通り作ってみる',
    summary: '空のマニュアルから、券売機の画面 3 枚の「画面の流れ」を作って保存するまでを、押しながらたどります。',
    screens: [
      {
        key: 'start',
        shot: 'tour-start',
        caption: '1. Topic を足す',
        description: '「ファイル」の「新規作成」で、空のマニュアルを作ったところです。構成ツリーの下のプルダウンで「画面の流れ」を選び、「Topic を追加」を押します。',
        hotspots: [{ at: 'add', label: '「Topic を追加」を押します', to: 'topic' }]
      },
      {
        key: 'topic',
        shot: 'tour-topic',
        caption: '2. 画像を選ぶ',
        description: '構成ツリーに Topic ができました。「画面を追加（画像を選ぶ）」を押し、画面の画像のファイルを 3 枚選びます。',
        hotspots: [{ at: 'add', label: '「画面を追加（画像を選ぶ）」を押します', to: 'screens' }]
      },
      {
        key: 'screens',
        shot: 'tour-screens',
        caption: '3. 矩形の道具を選ぶ',
        description: '画像 1 枚につき、画面が 1 つできました。最初の画面を選び、作図の道具の「矩形」（□）を押します。',
        hotspots: [{ at: 'rect', label: '「矩形」（□）を押します', to: 'drawn' }]
      },
      {
        key: 'drawn',
        shot: 'tour-drawn',
        caption: '4. 押せる場所を描く',
        description: '画像の上の「乗換案内から購入」のボタンを、ドラッグして囲んだところです。右のインスペクターの「ラベル」に、ボタンの名前を書きます。次に「遷移先の画面」を選びます。',
        hotspots: [
          { at: 'label', label: '「ラベル」。押せる場所の名前を書きます' },
          { at: 'transition', label: '「遷移先の画面」で「STEP2」を選びます', to: 'linked' }
        ]
      },
      {
        key: 'linked',
        shot: 'tour-linked',
        caption: '5. 体験に切り替える',
        description: '遷移先に「STEP2」を選びました。右上の「体験」を押して、読み手が見る形で確かめます。',
        hotspots: [{ at: 'play', label: '「体験」を押します', to: 'play' }]
      },
      {
        key: 'play',
        shot: 'tour-play',
        caption: '6. 押して確かめる',
        description: '読み手が見る形です。描いたホットスポットを押します。',
        hotspots: [{ at: 'spot', label: '「乗換案内から購入」を押します', to: 'play2' }]
      },
      {
        key: 'play2',
        shot: 'tour-play-2',
        caption: '7. 編集に戻る',
        description: 'STEP2 の画面へ移りました。同じ方法で、残りの画面にもホットスポットを描いてつなぎます。できたら「編集」に戻り、「ファイル」のメニューを開きます。',
        hotspots: [{ at: 'edit', label: '「編集」に戻り、「ファイル」を押します', to: 'save' }]
      },
      {
        key: 'save',
        shot: 'tour-save',
        caption: '8. 保存する',
        description: '「保存」を押すと、マニュアルが 1 つのファイル（名前の末尾は .emanual）に保存されます。画像も同じファイルに入ります。',
        hotspots: [{ at: 'save', label: '「保存」を押します。ここで終わりです。押すと最初の画面に戻ります', to: 'start' }]
      }
    ]
  },
  {
    kind: 'procedure',
    title: '新しいマニュアルを作る',
    summary: '空のマニュアルを作り、題名、言語、版を書きます。',
    steps: [
      {
        text: '上の帯の「ファイル」を押し、「新規作成」を押します。',
        expected: 'Topic の無い、空のマニュアルができます。',
        figures: ['file-menu-new', 'new-manual'],
        notes: [
          { level: 'caution', text: 'Editor が開いておけるマニュアルは 1 冊です。前のマニュアルに保存していない変更があるときは、先に「保存」を押してください。' }
        ]
      },
      {
        text: '構成ツリーの先頭の「マニュアル」を押します。',
        expected: '右のインスペクターに「マニュアルの情報」が出ます。'
      },
      {
        text: '「題名」「言語（BCP 47）」「版」「版の日付」「説明」を書きます。',
        expected: '題名は、上の帯と、読み手が見る画面の先頭に出ます。',
        figures: ['new-manual-info'],
        notes: [{ level: 'note', text: '言語には、日本語なら「ja」、英語なら「en」のように書きます。' }]
      },
      {
        text: '構成ツリーの下の「Topic を追加」で、最初の Topic を足します。',
        expected: '足し方は、「Topic を足す・並べ替える・削除する」にあります。'
      }
    ]
  },
  {
    kind: 'procedure',
    title: '券売機の例を開く',
    summary: '同梱の小さな例を開き、出来上がったマニュアルの中身を見ます。',
    steps: [
      {
        text: '上の帯の「ヘルプ」を押します。',
        expected: 'このヘルプが開きます。'
      },
      {
        text: 'ヘルプの右上の「券売機の例を開く」を押します。',
        expected: 'ヘルプが閉じ、券売機のマニュアルの例が Editor に開きます。',
        figures: ['help-dialog-example'],
        notes: [{ level: 'caution', text: 'いま開いているマニュアルは、例に置き換わります。保存していない変更があるときは、先に「保存」を押してください。' }]
      },
      {
        text: '構成ツリーで Topic を押して、中身を見ます。',
        expected: '例には、4 つの種類の Topic が 1 つずつ入っています。',
        figures: ['example-opened'],
        notes: [{ level: 'note', text: '画面の画像は、架空の券売機を描いたものです。例は、自由に書き換えて試せます。' }]
      },
      {
        text: '右上の「体験」を押して、読み手が見る形で試します。'
      }
    ]
  }
];

/** まとまり「画面の流れを作る」（目次の 6〜12 番） */
const makeFlow = [
  {
    kind: 'procedure',
    title: '画像から画面を足す',
    summary: '画面の画像を選ぶと、画面が 1 つできます。ファイルの選択、ドロップ、貼り付けのどれでも足せます。',
    steps: [
      {
        text: '構成ツリーで、画面を足したい「画面の流れ」の Topic を押して選びます。',
        expected: 'Topic の下に、画面の一覧と「画面を追加（画像を選ぶ）」のボタンが出ます。'
      },
      {
        text: '「画面を追加（画像を選ぶ）」を押し、画面の画像のファイルを選びます。',
        expected: '画像 1 枚につき、画面が 1 つできます。画面には「STEP1」のような短い名前が付きます。',
        figures: ['flow-tree-add-screen', 'flow-screen-added'],
        notes: [
          { level: 'note', text: '画像は一度に何枚でも選べます。選んだ画像は、下の「素材」にも入ります。' },
          { level: 'note', text: 'Topic の最初の 1 枚が開始画面になり、構成ツリーに緑の ● が付きます。' }
        ],
        children: [
          { text: 'ファイルを選ぶ代わりに、画像のファイルを中央のステージにドロップしても足せます。' },
          { text: 'スクリーンショットをコピーしてあるときは、Ctrl+V（Mac は ⌘+V）で貼り付けても足せます。' }
        ]
      },
      {
        text: 'ステージの下の「短い名前（STEP1 など）」と「説明」を書きます。',
        expected: '短い名前は構成ツリーと遷移の地図に出ます。説明は、読み手がその画面を見ているときに出ます。'
      },
      {
        text: '画像がまだ無いときは、「画面を追加（画像は後で）」を押します。',
        expected: '画像の無い画面ができます。画像は、後からインスペクターの「画像を選ぶ」で付けられます。'
      }
    ]
  },
  {
    kind: 'procedure',
    title: 'ホットスポットを描く',
    summary: '画面の画像の上に、読み手が押す場所を、矩形・円・多角形で描きます。',
    steps: [
      {
        text: '構成ツリーで、ホットスポットを描く画面を押して選びます。',
        expected: '中央のステージに、その画面の画像が出ます。'
      },
      {
        text: 'ステージの上の作図の道具から、描く形を選びます。',
        figures: ['flow-tools'],
        notes: [{ level: 'note', text: '道具は左から、選ぶ（↖）、矩形（□）、円（○）、多角形（⬠）、手のひら（✋）です。手のひらは、画像の拡大縮小と移動に使います。' }]
      },
      {
        text: '画像の上で、押せる場所を描きます。',
        expected: 'ホットスポットができ、道具が「選ぶ」に戻ります。右のインスペクターに、描いたホットスポットの欄が出ます。',
        figures: ['flow-hotspot-drawn'],
        children: [
          { text: '矩形は、角から対角までドラッグします。' },
          { text: '円は、中心にする点を押し、円の縁にする点までドラッグします。' },
          { text: '多角形は、点を順に押して置き、最初の点を押すか Enter キーを押して閉じます。途中でやめるときは Esc キーを押します。' }
        ]
      },
      {
        text: 'インスペクターの「ラベル」に、押せる場所の名前を書きます。',
        expected: 'ラベルは、読み手がその場所にポインターを合わせたときと、遷移の地図の矢印に出ます。',
        notes: [{ level: 'note', text: '描いた直後のラベルは「操作1」のような仮の名前です。画面のボタンの文字（例: 次へ）に書き換えます。' }]
      },
      {
        text: '「操作の種類」で、「押す」「入力」「読む」のどれかを選びます。',
        expected: '「読む」にしたホットスポットは、押しても画面が変わらず、ラベルを読んでもらう場所になります。',
        figures: ['flow-hotspot-label']
      }
    ]
  },
  {
    kind: 'procedure',
    title: 'ホットスポットを動かす・変形する',
    summary: '描いたホットスポットの位置と大きさを直し、要らないものを削除します。',
    steps: [
      {
        text: '作図の道具で「選ぶ」（↖）を選び、ステージの上のホットスポットを押します。',
        expected: '選んだホットスポットの枠が赤い点線になり、角と辺に四角いハンドルが出ます。',
        figures: ['flow-hotspot-selected']
      },
      {
        text: '位置を動かすときは、ホットスポットの中をドラッグします。',
        children: [{ text: '細かく動かすときは、矢印キーを押します。1 回で 1 画素、Shift キーを押しながらだと 10 画素動きます。' }]
      },
      {
        text: '大きさを変えるときは、ハンドルをドラッグします。',
        notes: [{ level: 'note', text: '数値で直すこともできます。インスペクターの「座標」の欄に、元の画像の画素で書きます。多角形の点を 1 つずつ直すときも、この欄を使います。' }]
      },
      {
        text: '削除するときは、ホットスポットを選んで Delete キーを押すか、インスペクターの「このホットスポットを削除」を押します。',
        figures: ['flow-hotspot-remove'],
        notes: [{ level: 'note', text: '間違えて動かしたり削除したりしたときは、上の帯の「元に戻す」（↶）で戻せます。' }]
      }
    ]
  },
  {
    kind: 'procedure',
    title: '遷移先をつなぐ',
    summary: 'ホットスポットを押したときに、どの画面へ移るかを決めます。',
    steps: [
      {
        text: 'ステージの上で、遷移先を付けるホットスポットを押して選びます。',
        expected: '右のインスペクターに、そのホットスポットの欄が出ます。'
      },
      {
        text: '「遷移先の画面」で、押したときに移る画面を選びます。',
        expected: '体験に切り替えてそのホットスポットを押すと、選んだ画面へ移ります。',
        figures: ['flow-hotspot-transition'],
        children: [
          { text: '同じ Topic の画面のほかに、ほかの Topic の画面と、手順の Topic の手順も選べます。' },
          { text: '行き先の画面がまだ無いときは、「＋ 新しい画面を追加して遷移先にする」を選びます。画像の無い画面ができ、遷移先になります。' },
          { text: '遷移先を外すときは、「（遷移しない）」を選びます。' }
        ]
      },
      {
        text: '条件があるときだけ移る遷移には、「遷移の条件（文）」に条件を書きます。',
        expected: '体験で、遷移するときに「条件: 」に続けてその文が出ます。',
        notes: [{ level: 'note', text: '例: 「IC カードの残高が足りないとき」。' }]
      },
      {
        text: '遷移の地図の矢印に、ラベルとは別の文字を出したいときは、「遷移の見出し（任意）」に書きます。'
      }
    ]
  },
  {
    kind: 'procedure',
    title: '開始画面を決め、画面を並べ替える',
    summary: '最初に表示する画面を決め、画面の順を入れ替え、要らない画面を削除します。',
    steps: [
      {
        text: '構成ツリーで、画面を押して選びます。',
        expected: '右のインスペクターに「画面」の欄が出ます。',
        figures: ['flow-tree-screens']
      },
      {
        text: 'その画面を最初に表示するときは、インスペクターの「開始画面にする」を押します。',
        expected: '構成ツリーの緑の ● が、その画面に移ります。読み手は、この画面から始めます。',
        figures: ['flow-screen-start']
      },
      {
        text: '画面の順を入れ替えるときは、「↑」か「↓」を押します。',
        expected: '構成ツリーの中で、画面が 1 つ上か下へ動きます。',
        notes: [{ level: 'note', text: '「↑」「↓」は、構成ツリーの選んだ画面の行にもあります。順を入れ替えても、遷移先は変わりません。' }]
      },
      {
        text: '画面を削除するときは、「この画面を削除」を押し、確かめの問いに「OK」で答えます。',
        figures: ['flow-screen-remove'],
        notes: [
          { level: 'caution', text: '削除した画面を遷移先にしていたホットスポットは、遷移先が見つからない状態になり、下の「検査」に出ます。遷移先を選び直してください。' },
          { level: 'note', text: '開始画面を削除したときは、残った最初の画面が開始画面になります。' }
        ]
      }
    ]
  },
  {
    kind: 'procedure',
    title: '画像を差し替える',
    summary: '画面の画像を新しいものに替えます。ホットスポットと遷移先は、そのまま残ります。',
    steps: [
      {
        text: '構成ツリーで、画像を替える画面を押して選びます。'
      },
      {
        text: 'インスペクターの「画像を差し替える」を押し、新しい画像のファイルを選びます。',
        expected: 'ステージの画像が、新しい画像に替わります。',
        figures: ['flow-screen-replace']
      },
      {
        key: 'scale',
        text: '新しい画像の大きさが前の画像と違うときは、座標を同じ縮尺で変換するかを尋ねられます。',
        children: [
          { text: '画面の全体を、別の大きさで撮り直した画像のときは、「OK」を押します。ホットスポットが、画像と同じ割合で拡大または縮小されます。' },
          { text: '画像の一部を切り取った、または余白を足した画像のときは、「キャンセル」を押します。座標はそのままになります。' }
        ]
      },
      {
        text: 'ステージで、ホットスポットが画像のボタンに重なっているかを確かめます。',
        expected: 'ずれているホットスポットは、「ホットスポットを動かす・変形する」の方法で直します。'
      }
    ]
  },
  {
    kind: 'procedure',
    title: '遷移の地図で確かめる',
    summary: '画面と遷移を 1 枚の図で見て、たどり着けない画面と、遷移先の無いホットスポットを直します。',
    steps: [
      {
        text: '画面の下の「遷移の地図」を押します。',
        expected: '画面が四角、遷移が矢印の図が出ます。緑の点の付いた四角が開始画面です。点線の弧は、前の画面へ戻る遷移です。',
        figures: ['flow-map']
      },
      {
        key: 'look',
        text: '図の右上に、「到達不可」「遷移先なし」「参照切れ」の数が出ていないかを確かめます。',
        figures: ['flow-map-red'],
        children: [
          { text: '「到達不可」は、開始画面からたどり着けない画面の数です。その画面は、赤い点線の四角で出ます。' },
          { text: '「遷移先なし」は、遷移先を付けていないホットスポットの数です。その画面の四角の角に、数が出ます。' },
          { text: '「参照切れ」は、削除した画面を遷移先にしたままのホットスポットの数です。' }
        ],
        next: [{ to: 'fix', condition: '数が出ているとき' }, { to: 'done', condition: '数が出ていないとき' }]
      },
      {
        key: 'fix',
        text: '図の四角を押して、その画面を選びます。ステージでホットスポットを選び、インスペクターの「遷移先の画面」を選び直します。',
        notes: [
          { level: 'note', text: '「到達不可」の画面は、ほかの画面のホットスポットの遷移先に、その画面を選ぶと直ります。' },
          { level: 'note', text: '流れの最後の画面のように、押しても移らない場所は、「操作の種類」を「読む」にします。' }
        ],
        next: [{ to: 'look' }]
      },
      {
        key: 'done',
        text: '図が横に長くて読みにくいときは、「幅に合わせる」を押します。「−」「＋」で縮小と拡大ができます。'
      }
    ]
  }
];


/** まとまり「手順を書く」（目次の 13〜17 番） */
const writeProcedure = [
  {
    kind: 'procedure',
    title: '手順を書く',
    summary: '手順の Topic に、手順の文をキーボードだけで続けて書きます。',
    steps: [
      {
        text: '構成ツリーで、「手順」の Topic を押して選びます。',
        expected: '中央に、番号の付いた手順の一覧が出ます。'
      },
      {
        text: '最初の手順は、一覧の下の「手順を追加」を押して作ります。',
        expected: '空の手順が 1 つでき、文を書けるようになります。'
      },
      {
        text: '手順の行を押し、手順の文を書きます。',
        figures: ['proc-editor'],
        notes: [{ level: 'note', text: '1 つの手順には、1 つの操作を書きます。操作が 2 つあるときは、手順を 2 つに分けます。' }]
      },
      {
        text: 'Enter キーを押します。',
        expected: 'すぐ下に次の手順ができ、続けて文を書けます。'
      },
      {
        text: '前後の手順へ移るときは、↑ キーか ↓ キーを押します。'
      },
      {
        text: '手順を消すときは、文を空にして Backspace キーを押すか、行の右の「×」を押します。',
        notes: [{ level: 'caution', text: '子の手順を持つ手順を消すと、子の手順も消えます。間違えて消したときは、上の帯の「元に戻す」（↶）で戻せます。' }]
      }
    ]
  },
  {
    kind: 'procedure',
    title: '段を下げる・上げる・並べ替える',
    summary: '手順を、ほかの手順の子にしたり、順を入れ替えたりします。',
    steps: [
      {
        text: '手順の行を押して選びます。',
        expected: '行の右に、上から「↑」「↓」「⇥」（一段深く）「⇤」（一段浅く）「×」のボタンが出ます。',
        figures: ['proc-buttons']
      },
      {
        text: '直前の手順の子にするときは、Tab キーを押すか、「⇥」を押します。',
        expected: '番号が「1.1」のようになり、直前の手順の中の細かい手順になります。'
      },
      {
        text: '元の段に戻すときは、Shift キーを押しながら Tab キーを押すか、「⇤」を押します。'
      },
      {
        text: '順を入れ替えるときは、Alt キーを押しながら ↑ キーか ↓ キーを押すか、「↑」「↓」を押します。',
        expected: '同じ段の中で、手順が 1 つ上か下へ動きます。子の手順は、一緒に動きます。'
      }
    ]
  },
  {
    kind: 'procedure',
    title: '期待される結果と注意を書く',
    summary: '手順ごとに、行った後にどうなるかと、気を付けることを書きます。',
    steps: [
      {
        text: '手順の文の下の「→」の欄に、その手順を行った後の結果を書きます。',
        expected: '読み手には、手順の文の下に「→」に続けて出ます。読み手は、正しく操作できたかを確かめられます。',
        figures: ['proc-expected'],
        notes: [{ level: 'note', text: '例: 「カチッと音がして鍵が外れる。」' }]
      },
      {
        text: '気を付けることがあるときは、「注意書きを追加」を押します。',
        expected: '注意書きの行ができます。'
      },
      {
        text: '左のプルダウンで注意書きの種類を選び、右の欄に文を書きます。',
        children: [
          { text: '「警告」は、人がけがをするおそれがあるときに使います。' },
          { text: '「注意」は、機械や物が壊れるおそれがあるときに使います。' },
          { text: '「備考」は、知っておくと役に立つ補足に使います。' }
        ]
      },
      {
        text: '注意書きを消すときは、その行の右の「×」を押します。'
      }
    ]
  },
  {
    kind: 'procedure',
    title: '手順に図を付ける',
    summary: '素材の画像を、手順の図として付けます。',
    steps: [
      {
        text: '図にする画像が素材に無いときは、先に下の「素材」で画像を足します。',
        expected: '足し方は、「素材を管理する」にあります。'
      },
      {
        text: '図を付ける手順の行を押して選びます。',
        expected: '右のインスペクターに「手順」の欄が出ます。'
      },
      {
        text: 'インスペクターの「図」の「＋ 図を足す（素材から選ぶ）」で、素材を選びます。',
        expected: '手順の文の下に、図が小さく出ます。1 つの手順に、図をいくつでも付けられます。',
        figures: ['proc-figure'],
        children: [{ text: '下の「素材」を開き、素材のカードを手順の行までドラッグしても付けられます。' }]
      },
      {
        text: '図を外すときは、図の右上の「×」を押します。',
        expected: '手順から図が外れます。素材は残ります。'
      }
    ]
  },
  {
    kind: 'procedure',
    title: '分岐を付ける',
    summary: '条件によって、次に進む手順を変えます。',
    steps: [
      {
        text: '分岐を付ける手順の行を押して選びます。'
      },
      {
        text: 'インスペクターの「分岐（この手順の後の行き先）」の「＋ 行き先」を押します。',
        expected: '条件と行き先の欄が 1 組できます。',
        figures: ['proc-branch', 'proc-branch-added']
      },
      {
        text: '「条件」に、その行き先へ進む条件を書き、「行き先」で進む先の手順を選びます。',
        notes: [{ level: 'note', text: '例: 条件「汚れがひどいとき」、行き先「手順 5」。' }]
      },
      {
        text: '行き先が 2 つ以上あるときは、「＋ 行き先」をもう一度押して足します。',
        notes: [
          { level: 'note', text: '条件を書かない行き先は、「それ以外」として最後に出ます。' },
          { level: 'note', text: '分岐を付けていない手順の後は、次の手順へ進みます。' }
        ]
      }
    ]
  }
];

/** まとまり「説明を書く」（目次の 18〜20 番） */
const writeDescription = [
  {
    kind: 'procedure',
    title: '見出し・段落・箇条書きを書く',
    summary: '説明の Topic の本文を、見出し、段落、箇条書きで組み立てます。',
    steps: [
      {
        text: '構成ツリーで、「説明」の Topic を押して選びます。',
        expected: '中央に本文が出ます。本文の下に「ブロックを追加:」のボタンが並びます。',
        figures: ['desc-add']
      },
      {
        text: '「ブロックを追加:」の「見出し」を押し、見出しの文を書きます。',
        expected: '見出しのブロックができます。見出しの中に、段落や箇条書きを入れられます。'
      },
      {
        text: '見出しの中の「この見出しの中に追加:」の「段落」を押し、文を書きます。',
        figures: ['desc-editor']
      },
      {
        text: '箇条書きにするときは、「箇条書き」を押し、1 行に 1 項目ずつ書きます。',
        children: [{ text: '「番号付き」にチェックを入れると、番号の付いた箇条書きになります。' }]
      },
      {
        text: 'ブロックの順を入れ替えるときは、ブロックの右上の「↑」「↓」を押します。消すときは「×」を押します。',
        notes: [{ level: 'caution', text: '見出しを消すと、その中の段落や箇条書きも消えます。' }]
      }
    ]
  },
  {
    kind: 'procedure',
    title: '表を書く',
    summary: '説明の本文に表を置き、行と列を足したり消したりします。',
    steps: [
      {
        text: '「ブロックを追加:」か、見出しの中の「この見出しの中に追加:」の「表」を押します。',
        expected: '表のブロックができます。'
      },
      {
        text: 'セルを押して、文を書きます。',
        expected: '先頭の行が、表の見出しになります。',
        figures: ['desc-table']
      },
      {
        text: '行を足すときは「＋ 行」、列を足すときは「＋ 列」を押します。'
      },
      {
        text: '行を消すときは、その行の右の「×」を押します。列を消すときは、その列の下の「×」を押します。'
      }
    ]
  },
  {
    kind: 'procedure',
    title: '図と注意を置く',
    summary: '説明の本文の中に、図と注意書きを置きます。',
    steps: [
      {
        text: '図を置くときは、「図」を押します。',
        expected: '図のブロックができます。'
      },
      {
        text: '「図の素材」で、図にする素材を選びます。',
        expected: 'ブロックに画像が出ます。',
        figures: ['desc-figure'],
        children: [{ text: '下の「素材」のカードか、画像のファイルを、図のブロックにドロップしても選べます。' }]
      },
      {
        text: '「図の題（任意）」に、図の題を書きます。',
        expected: '読み手には、図の下に題が出ます。'
      },
      {
        text: '注意書きを置くときは、「注意」を押し、種類を選んで文を書きます。',
        expected: '種類は「警告」「注意」「備考」の 3 つです。使い分けは、「期待される結果と注意を書く」にあります。'
      }
    ]
  }
];

/** まとまり「困ったときを書く」（目次の 21〜22 番） */
const writeTroubleshooting = [
  {
    kind: 'procedure',
    title: '問いと答えを書く',
    summary: '困ったときの Topic に、読み手に尋ねる問いと、その答えの選択肢を書きます。',
    steps: [
      {
        text: '構成ツリーで、「困ったとき」の Topic を押して選びます。',
        expected: '中央に、問いと対処の一覧が出ます。'
      },
      {
        text: '最初の問いは、一覧の下の「問いを追加」を押して作ります。'
      },
      {
        text: '「Q.」の欄に、読み手に尋ねる問いを書きます。',
        figures: ['ts-question'],
        notes: [{ level: 'note', text: '問いは、「はい」「いいえ」のように、読み手が迷わず答えられる形で書きます。例: 「用紙はありますか。」' }]
      },
      {
        text: '「＋ 答え」を押し、答えの文を書きます。',
        expected: '答えの行ができます。答えの数だけ、繰り返します。',
        figures: ['ts-answers']
      },
      {
        text: '答えの順を入れ替えるときは、答えの右の「↑」を押します。消すときは「×」を押します。'
      },
      {
        text: '次の問いを足すときは、一覧の下の「問いを追加」を押します。'
      }
    ]
  },
  {
    kind: 'procedure',
    title: '対処を書き、行き先をつなぐ',
    summary: '答えごとに、次の問いか対処へ進ませます。',
    steps: [
      {
        text: '「問いを追加」を押し、「Q.」の欄は空のまま、その下の欄に対処の内容を書きます。',
        expected: '問いの無い手順は「対処」になります。読み手がここに着くと、問答が終わります。',
        figures: ['ts-resolution']
      },
      {
        text: '問いに戻り、答えの右のプルダウンで、その答えを選んだときの行き先を選びます。',
        expected: '行き先には、次の問いか、対処を選びます。',
        figures: ['ts-answers']
      },
      {
        text: '対処にも、結果、注意書き、図を付けられます。',
        expected: '付け方は、「期待される結果と注意を書く」と「手順に図を付ける」にあります。'
      },
      {
        text: '右上の「体験」を押して、すべての答えから対処にたどり着けるかを確かめます。'
      }
    ]
  }
];

/** まとまり「共通の操作」（目次の 23〜29 番） */
const common = [
  {
    kind: 'procedure',
    title: 'Topic を足す・並べ替える・削除する',
    summary: 'マニュアルに Topic を足し、目次での順を入れ替え、要らない Topic を削除します。',
    steps: [
      {
        text: '構成ツリーの下のプルダウンで、足す Topic の種類を選びます。',
        expected: '種類の選び方は、「Topic の 4 つの種類」にあります。',
        figures: ['topic-add']
      },
      {
        text: '「Topic を追加」を押します。',
        expected: '構成ツリーの末尾に Topic ができ、右のインスペクターに Topic の欄が出ます。'
      },
      {
        text: 'インスペクターの「題名」と「概要」を書きます。',
        expected: '題名は読み手の目次に、概要は Topic の先頭に出ます。',
        figures: ['topic-inspector']
      },
      {
        text: '順を入れ替えるときは、構成ツリーで Topic を選び、その行の「↑」か「↓」を押します。',
        expected: '構成ツリーの順が、読み手の目次の順になります。',
        figures: ['topic-move']
      },
      {
        text: '削除するときは、インスペクターの「削除」を押し、確かめの問いに「OK」で答えます。',
        notes: [{ level: 'caution', text: 'Topic を削除すると、その中の画面、手順、本文も消えます。間違えて削除したときは、上の帯の「元に戻す」（↶）で戻せます。' }]
      }
    ]
  },
  {
    kind: 'procedure',
    title: '目次に見出しを付ける',
    summary: 'Topic を、見出しの付いたまとまりに分けて、読み手の目次に出します。Topic が多いマニュアルで、目的の Topic を探しやすくなります。',
    steps: [
      {
        text: '構成ツリーの下の「まとまりを追加」を押します。',
        expected: '構成ツリーに「新しいまとまり 1」という見出しができます。まだ Topic は入っていません。',
        figures: ['group-tree']
      },
      {
        text: '構成ツリーの見出しを押して、書き直します。',
        expected: '書いた見出しが、読み手の目次に出ます。'
      },
      {
        text: '構成ツリーで、まとまりに入れる Topic の行を押します。',
        expected: '右のインスペクターに Topic の欄が出ます。'
      },
      {
        text: 'インスペクターの「目次のまとまり」で、入れる見出しを選びます。',
        expected: 'Topic が、構成ツリーのその見出しの下に移ります。1 つの Topic が入れるまとまりは 1 つです。',
        figures: ['group-inspector'],
        notes: [{ level: 'note', text: '「目次のまとまり」の欄は、まとまりが 1 つ以上あるときに出ます。「（入れない）」を選ぶと、Topic をまとまりから外せます。' }]
      },
      {
        text: '順を入れ替えるときは、「↑」か「↓」を押します。',
        expected: '見出しの右の「↑」「↓」は、まとまりの順を入れ替えます。Topic の行の「↑」「↓」は、同じまとまりの中で Topic の順を入れ替えます。'
      },
      {
        text: 'まとまりをやめるときは、見出しの右の「×」を押し、確かめの問いに「OK」で答えます。',
        notes: [
          {
            level: 'note',
            text: 'まとまりを削除しても、入っていた Topic は消えません。どのまとまりにも入っていない Topic は、目次の先頭に、見出しなしで並びます。'
          }
        ]
      }
    ]
  },
  {
    kind: 'procedure',
    title: '適用範囲を使う',
    summary: '「この機種だけ」「この設置場所だけ」に当てはまる内容に、印を付けます。',
    steps: [
      {
        text: '構成ツリーの先頭の「マニュアル」を押します。',
        expected: '右のインスペクターの下のほうに、「適用範囲（Scope）」が出ます。'
      },
      {
        text: '「適用範囲を追加」を押し、「表示する文」「属性名」「値」を書きます。',
        figures: ['scope-list'],
        notes: [{ level: 'note', text: '例: 表示する文「MV-50」、属性名「model」、値「MV-50」。値が 2 つ以上あるときは、コンマで区切ります。' }]
      },
      {
        text: 'その範囲だけに当てはまる Topic、画面、手順、ブロックを選び、「適用範囲」のチェックを入れます。',
        expected: 'チェックを入れたものは、その適用範囲の内容になります。チェックを入れないものは、すべての範囲に当てはまります。',
        figures: ['scope-refs']
      },
      {
        text: '読み手が適用範囲を選ぶと、当てはまらない内容は出なくなります。'
      },
      {
        text: '適用範囲を消すときは、「マニュアル」のインスペクターで、その適用範囲の「削除」を押します。',
        notes: [{ level: 'note', text: '消した適用範囲は、チェックを入れていた Topic や手順からも外れます。' }]
      }
    ]
  },
  {
    kind: 'procedure',
    title: '素材を管理する',
    summary: 'マニュアルが使う画像を、足し、割り当て、削除します。',
    steps: [
      {
        text: '画面の下の「素材」を押します。',
        expected: '画像の一覧が出ます。カードには、使っている画面や手順の数が出ます。',
        figures: ['assets-drawer']
      },
      {
        text: '画像を足すときは、「画像を追加」を押してファイルを選びます。',
        children: [
          { text: 'フォルダーの中の画像をまとめて足すときは、「フォルダーから追加」を押します。' },
          { text: '画像のファイルを、素材の一覧にドロップしても足せます。' },
          { text: 'スクリーンショットをコピーしてあるときは、Ctrl+V（Mac は ⌘+V）で貼り付けても足せます。画面の流れの Topic を編集しているときは、貼り付けた画像は新しい画面になります。' }
        ]
      },
      {
        text: '素材のカードを押し、右のインスペクターで「代替テキスト」と「出典・提供」を書きます。',
        expected: '代替テキストは、画像を見られない読み手のための、画像の説明です。',
        figures: ['asset-form']
      },
      {
        text: 'カードに「画像なし」と出ている素材には、「画像をまとめて割り当てる」を押し、画像のファイルを選びます。',
        expected: 'ファイル名が素材と同じ画像が、割り当てられます。'
      },
      {
        text: '素材を削除するときは、カードを押し、インスペクターの「この素材を削除」を押します。',
        figures: ['asset-remove'],
        notes: [
          { level: 'caution', text: '画面や手順が使っている素材を削除すると、その画面や手順は画像が見つからない状態になり、下の「検査」に出ます。' },
          { level: 'note', text: 'どこからも使われていない素材があるときは、「使われていない素材を整理」でまとめて削除できます。' }
        ]
      }
    ]
  },
  {
    kind: 'procedure',
    title: 'マスクで塗りつぶす',
    summary: '画像の中の見せたくない場所を、黒く塗りつぶします。',
    steps: [
      {
        text: '画面の下の「素材」を押し、塗りつぶす画像のカードを押します。'
      },
      {
        text: 'インスペクターの「マスク（塗りつぶし）」を押します。',
        expected: 'マスクの画面が開き、画像が大きく出ます。',
        figures: ['asset-mask-button']
      },
      {
        text: '隠したい場所を、ドラッグして囲みます。',
        expected: '囲んだ場所が黒くなります。何か所でも囲めます。',
        figures: ['mask-dialog'],
        children: [{ text: '囲み直すときは、「1 つ戻す」か「すべて消す」を押します。' }]
      },
      {
        text: '「適用」を押します。',
        expected: '素材の画像が、塗りつぶした画像に置き換わります。',
        notes: [{ level: 'caution', text: '置き換えると、元の画像は残りません。元の画像が要るときは、先に画像のファイルを別の場所に残しておいてください。' }]
      }
    ]
  },
  {
    kind: 'procedure',
    title: '検査の結果を直す',
    summary: '検査に出たエラーと警告の場所へ移り、直します。',
    steps: [
      {
        text: '上の帯の「問題 1 件」のような表示か、画面の下の「検査」を押します。',
        expected: 'エラーと警告が、Topic ごとに並びます。問題が無いときは「問題はありません」と出ます。',
        figures: ['check-panel']
      },
      {
        text: '直したい行を押します。',
        expected: 'その Topic、画面、手順が選ばれます。',
        children: [{ text: '画面の流れの問題は、「地図で見る」を押すと、遷移の地図でその画面が分かります。' }]
      },
      {
        text: '行の文に従って直します。',
        children: [
          { text: '文が「開始画面…から到達できません。」で終わる行は、ほかの画面のホットスポットの遷移先に、その画面を選びます。' },
          { text: '文が「画面・手順が見つかりません。」で終わる行は、ホットスポットの遷移先を選び直します。まとめて外すときは、「参照が切れた遷移をすべて外す」を押します。' },
          { text: '文が「どこからも使われていません。」で終わる行は、その素材を画面や手順で使うか、削除します。' }
        ]
      },
      {
        text: '上の帯の表示が「問題なし」になったことを確かめます。',
        notes: [{ level: 'note', text: 'エラーが残っていても、保存はできます。保存したときに、エラーの件数が知らされます。' }]
      }
    ]
  },
  {
    kind: 'screenFlow',
    title: '体験で確かめる',
    summary: '編集している内容を、読み手が見る形に切り替えて試します。',
    screens: [
      {
        key: 'edit',
        shot: 'ui-overview',
        caption: '編集の画面',
        description: '券売機の例の「乗換案内からきっぷを買う」を、構成ツリーで選んであります。上の帯の「体験」を押します。',
        hotspots: [{ at: 'play', label: '「体験」を押します', to: 'p1' }]
      },
      {
        key: 'p1',
        shot: 'play-1',
        caption: '体験の最初の画面',
        description:
          '読み手が見る形です。画面の流れの Topic は、開始画面から始まります。画像の上のホットスポットを押すと、遷移先へ移ります。「体験」の表示中は、まとまり・Topic・画面・手順・ホットスポットの追加・削除・並べ替えと、Topic の種類の変更はできません（ボタンが薄い色になります）。構成ツリーで選ぶことと、インスペクターで文言・遷移先を書き直すことはできます。「編集」に戻すと、すべての操作ができます。',
        hotspots: [
          { at: 'spot', label: 'ホットスポットを押します', to: 'p2' },
          { at: 'edit', label: '「編集」に戻ります', to: 'edit' }
        ]
      },
      {
        key: 'p2',
        shot: 'play-2',
        caption: '次の画面',
        description:
          '遷移先の画面へ移りました。画像の下に、画面の説明と、押せる場所の一覧が出ます。「ヒントを表示」にチェックを入れると、ホットスポットの場所が画像の上に出ます。ここで「編集」に戻ると、いま見ている画面が選ばれた状態になります。',
        hotspots: [
          { at: 'back', label: '「戻る」。1 つ前の画面に戻ります' },
          { at: 'restart', label: '「最初から」。開始画面に戻ります' },
          { at: 'edit', label: '「編集」。編集の画面に戻ります。いま見ている画面が、選ばれた状態になります' }
        ]
      }
    ]
  }
];

/** まとまり「ファイル」（目次の 30〜33 番） */
const files = [
  {
    kind: 'procedure',
    title: '保存する',
    summary: 'マニュアルを、1 つのファイル（名前の末尾は .emanual）に保存します。',
    steps: [
      {
        text: '上の帯の「ファイル」を押し、「保存」を押します。',
        figures: ['file-menu-save'],
        children: [
          { text: '初めて保存するときは、保存する場所と名前を選びます。' },
          { text: '2 回目からは、同じファイルに上書きします。' },
          { text: '保存する場所を選べないブラウザーでは、ファイルがダウンロードされます。' }
        ]
      },
      {
        text: '「保存しました」の知らせを確かめます。',
        expected: 'ファイルには、マニュアルの内容と、使っている画像が入ります。',
        notes: [
          { level: 'note', text: '検査にエラーがあるときは、保存の後にエラーの件数が知らされます。保存はできています。' },
          { level: 'caution', text: '画像の無い素材があるときは、その画像はファイルに入りません。下の「素材」で画像を割り当ててから、保存し直してください。' }
        ]
      },
      {
        text: '別の名前や場所に保存するときは、「ファイル」の「名前を付けて保存…」を押します。'
      }
    ]
  },
  {
    kind: 'procedure',
    title: '保存したマニュアルを開く',
    summary: '保存したマニュアルのファイル（.emanual）を開きます。',
    steps: [
      {
        text: '上の帯の「ファイル」を押し、「開く…」を押します。',
        figures: ['file-menu-open'],
        notes: [{ level: 'caution', text: 'いま開いているマニュアルは、開いたファイルに置き換わります。保存していない変更があるときは、先に「保存」を押してください。' }]
      },
      {
        text: 'マニュアルのファイル（名前の末尾が .emanual）を選びます。',
        expected: 'マニュアルが開き、構成ツリーに Topic が並びます。'
      },
      {
        key: 'fail',
        text: '開けなかったときは、出た知らせの文を読みます。',
        children: [
          { text: '「マニュアルのファイル（.emanual）ではない」と出たときは、選んだファイルが違います。' },
          { text: '「manual.json と assets/ 以外のものが入っている」と出たときは、ファイルを展開し、「展開したフォルダーから取り込む」で読み込みます。' }
        ]
      }
    ]
  },
  {
    kind: 'procedure',
    title: '展開したフォルダーから取り込む',
    summary: 'マニュアルのファイルを展開して手で直したフォルダーを、読み込みます。',
    steps: [
      {
        text: 'マニュアルのファイルの名前の末尾を、.emanual から .zip に変えて展開します。',
        expected: 'manual.json と、画像の入った assets フォルダーができます。'
      },
      {
        text: 'manual.json や画像を、手元の道具で直します。'
      },
      {
        text: 'Editor の「ファイル」を押し、「展開したフォルダーから取り込む…」を押して、そのフォルダーを選びます。',
        expected: 'フォルダーの内容が、マニュアルとして開きます。',
        figures: ['file-menu-import'],
        notes: [
          { level: 'note', text: '読み込むだけで、フォルダーには書き戻しません。' },
          { level: 'note', text: '画像が assets フォルダーの外にあっても読み込みます。保存するときに、assets の中にそろえます。' }
        ]
      },
      {
        text: '画像が見つからない素材があると知らされたときは、下の「素材」の「画像をまとめて割り当てる」で画像を選びます。'
      },
      {
        text: '「ファイル」の「保存」を押します。',
        expected: '1 つのマニュアルのファイル（.emanual）になります。'
      }
    ]
  },
  {
    kind: 'procedure',
    title: 'HTML としてエクスポートする',
    summary: 'ブラウザーで開くだけで見られる、1 つの HTML を書き出します。',
    steps: [
      {
        text: '上の帯の「ファイル」を押し、「HTML としてエクスポート…」を押します。',
        figures: ['file-menu-export']
      },
      {
        text: '保存する場所と名前を選びます。',
        expected: '1 つの HTML のファイルができます。マニュアルの内容、画像、表示するための部品が、すべて入っています。',
        notes: [{ level: 'note', text: '保存する場所を選べないブラウザーでは、HTML のファイルがダウンロードされます。' }]
      },
      {
        text: 'できた HTML を、見てもらう人に渡します。',
        expected: '受け取った人は、ブラウザーで開くだけで見られます。Editor は要りません。',
        notes: [
          { level: 'note', text: 'HTML は、見るためのものです。編集してもらうときは、マニュアルのファイル（.emanual）を渡します。' },
          { level: 'caution', text: '画像の無い素材があるときは、その画像は HTML に入りません。' }
        ]
      }
    ]
  }
];

/** まとまり「知っておくこと」（目次の 34〜35 番） */
const reference = [
  {
    kind: 'description',
    title: '保存されるもの',
    summary: 'マニュアルのファイルの中身と、タブを閉じても前回の続きから始められるしくみ。',
    blocks: [
      {
        kind: 'section',
        title: 'ファイルの中身',
        children: [
          { kind: 'para', text: '「保存」で書き出すのは、名前の末尾が .emanual の 1 つのファイルです。中身は zip で、名前の末尾を .zip に変えると展開できます。' },
          {
            kind: 'table',
            rows: [
              ['入っているもの', '内容'],
              ['manual.json', 'マニュアルの内容。題名、Topic、画面、ホットスポット、手順、適用範囲など'],
              ['assets フォルダー', 'マニュアルが使っている画像']
            ]
          },
          { kind: 'list', items: ['素材の一覧から削除した画像は、ファイルに入りません。', '画像の無い素材は、画像が入らないまま保存されます。'] }
        ]
      },
      {
        kind: 'section',
        title: '前回の続き',
        children: [
          { kind: 'para', text: '編集した内容は、少し待ってから、ブラウザーの中の作業場所に書かれます。取り込んだ画像も、作業場所にコピーされます。タブを閉じても、次に Editor を開いたときは、前回の続きから始まります。' },
          { kind: 'para', text: '手元のファイルは、「保存」を押すまで変わりません。' },
          { kind: 'admonition', level: 'caution', text: '作業場所に置けるマニュアルは 1 冊です。「新規作成」や「開く…」で別のマニュアルに切り替えると、前のマニュアルの編集中の内容は作業場所から消えます。切り替える前に「保存」を押してください。' },
          { kind: 'admonition', level: 'note', text: '「このブラウザーでは、編集中の内容をブラウザーの中に残せません」と出たときは、タブを閉じる前に「保存」を押してください。' }
        ]
      },
      {
        kind: 'section',
        title: '人に渡すとき',
        children: [
          {
            kind: 'table',
            rows: [
              ['目的', '渡すもの'],
              ['見てもらう', '「HTML としてエクスポート…」で書き出した HTML'],
              ['編集してもらう', 'マニュアルのファイル（.emanual）']
            ]
          }
        ]
      }
    ]
  },
  {
    kind: 'troubleshooting',
    title: '困ったとき',
    summary: '画像が出ない、体験で進まない、検査にエラーが出る、ファイルが開けない。',
    steps: [
      {
        key: 'q-image',
        question: '画面や素材に、画像が出ず「画像なし」と出ていますか。',
        text: '画像が出ているかを確かめます。',
        answers: [{ text: 'はい', to: 'r-image' }, { text: 'いいえ', to: 'q-play' }]
      },
      {
        key: 'q-play',
        question: '体験でホットスポットを押しても、次の画面へ進みませんか。',
        text: '体験で進むかを確かめます。',
        answers: [{ text: 'はい', to: 'r-play' }, { text: 'いいえ', to: 'q-check' }]
      },
      {
        key: 'q-check',
        question: '上の帯に「問題 1 件」のような表示が出ていますか。',
        text: '検査の結果を確かめます。',
        answers: [{ text: 'はい', to: 'r-check' }, { text: 'いいえ', to: 'q-open' }]
      },
      {
        key: 'q-open',
        question: 'マニュアルのファイルを開けませんか。',
        text: 'ファイルを開けるかを確かめます。',
        answers: [{ text: 'はい', to: 'r-open' }, { text: 'いいえ', to: 'r-other' }]
      },
      {
        key: 'r-image',
        text: '画面の下の「素材」を開き、「画像をまとめて割り当てる」を押して、画像のファイルを選びます。ファイル名が素材と同じ画像が割り当てられます。1 つずつ割り当てるときは、素材のカードを押し、インスペクターの「画像を割り当てる」を押します。',
        figures: ['assets-drawer']
      },
      {
        key: 'r-play',
        text: 'そのホットスポットに遷移先が付いていないか、「操作の種類」が「読む」になっています。編集に戻り、ホットスポットを選んで、インスペクターの「遷移先の画面」を選びます。画面の下の「遷移の地図」の「遷移先なし」の数で、残りを確かめられます。',
        figures: ['flow-hotspot-transition', 'flow-map-red']
      },
      {
        key: 'r-check',
        text: '画面の下の「検査」を開き、行を押して、その場所へ移って直します。直し方は、「検査の結果を直す」にあります。',
        figures: ['check-panel']
      },
      {
        key: 'r-open',
        text: '出た知らせの文を読みます。「マニュアルのファイル（.emanual）ではない」と出たときは、選んだファイルが違います。「manual.json と assets/ 以外のものが入っている」と出たときは、ファイルを展開し、「ファイル」の「展開したフォルダーから取り込む…」で読み込みます。',
        figures: ['file-menu-import']
      },
      {
        key: 'r-other',
        text: '「画面の見かた」で画面のどこに何があるかを確かめ、目次から、行いたい操作の Topic を開いてください。'
      }
    ]
  }
];

export const manual = {
  id: 'experiential-manual-editor-help',
  title: 'Experiential Manual Editor の使い方',
  description: 'Experiential Manual Editor の使い方を、1 つの操作を 1 つの Topic にしてまとめたマニュアルです。このマニュアル自体も、Editor の形式で作っています。'
};

/** 目次のまとまり（見出しと、その下に並べる Topic）。上から、目次に出る順 */
/** 「やってみる」形にした Topic。題名 → scripts/help/practice-scenes.mjs の id */
const PRACTICE = {
  'ひと通り作ってみる': 'tour',
  '新しいマニュアルを作る': 'new-manual',
  '券売機の例を開く': 'open-example',
  '画像から画面を足す': 'add-screen',
  'ホットスポットを描く': 'draw-hotspot',
  'ホットスポットを動かす・変形する': 'move-hotspot',
  '遷移先をつなぐ': 'link-transition',
  '開始画面を決め、画面を並べ替える': 'start-screen',
  '画像を差し替える': 'replace-image',
  '遷移の地図で確かめる': 'flow-map',
  '手順を書く': 'write-steps',
  '段を下げる・上げる・並べ替える': 'indent-steps',
  '期待される結果と注意を書く': 'expected-notes',
  '手順に図を付ける': 'step-figure',
  '分岐を付ける': 'step-branch',
  '見出し・段落・箇条書きを書く': 'write-blocks',
  '表を書く': 'write-table',
  '図と注意を置く': 'figure-note',
  '問いと答えを書く': 'ts-question',
  '対処を書き、行き先をつなぐ': 'ts-resolution',
  'Topic を足す・並べ替える・削除する': 'add-topic',
  '目次に見出しを付ける': 'toc-groups',
  '適用範囲を使う': 'scopes',
  '素材を管理する': 'assets',
  'マスクで塗りつぶす': 'mask',
  '検査の結果を直す': 'fix-issues'
};
/** 「やってみる」形がある Topic は、その場面（help/practice.json）に置き換える */
const practiced = (list) => list.map((t) => (PRACTICE[t.title] ? { practice: PRACTICE[t.title], title: t.title } : t));
/** 同じ操作を、手順の形で読む Topic（「やってみる」形に置き換えた手順を、そのまま残す） */
const readAsProcedure = [...intro, ...makeFlow, ...writeProcedure, ...writeDescription, ...writeTroubleshooting, ...common]
  .filter((t) => t.kind === 'procedure' && PRACTICE[t.title])
  .map((t) => ({ ...t, title: `${t.title}（手順）` }));

export const groups = [
  { title: 'はじめに', topics: practiced(intro) },
  { title: '画面の流れを作る', topics: practiced(makeFlow) },
  { title: '手順を書く', topics: practiced(writeProcedure) },
  { title: '説明を書く', topics: practiced(writeDescription) },
  { title: '困ったときを書く', topics: practiced(writeTroubleshooting) },
  { title: '共通の操作', topics: practiced(common) },
  { title: 'ファイル', topics: files },
  { title: '知っておくこと', topics: reference },
  { title: '手順で読む', topics: readAsProcedure }
];

/** 目次の順の Topic */
export const topics = groups.flatMap((g) => g.topics);
