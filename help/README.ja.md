# Editor のヘルプの作り方

Experiential Manual Editor の「ヘルプ」に出るマニュアルは、このリポジトリのスクリプトで作っています。Topic は 60 個あり、目次では 9 つの見出し（まとまり）に分けています。Editor の操作は、画面を押して進める形の Topic（26 個）にしてあり、同じ操作の手順（25 個）は「手順で読む」にあります。まとまりは、`scripts/help/topics.mjs` の末尾の `groups` に書いてあります。

## ヘルプを見る

リポジトリのルートで `npm run dev` を実行し、出たアドレスをブラウザーで開いて、上の帯の「ヘルプ」を押します。

ヘルプを Editor で編集できる形で開くには、ヘルプの右上の「このヘルプを例として開く」を押します。

## 文を直す

Topic と文は `scripts/help/topics.mjs` に書いてあります。直した後に、リポジトリのルートで次を実行します。

```bash
npm run help:build
npm run help:install
```

`npm run help:build` は、検査の結果（エラーと警告の件数）を出します。`npm run help:install` で、Editor の「ヘルプ」に出る内容が変わります。

## 図を撮り直す

Editor の画面を変えたときは、次を実行します。Chromium（Playwright）が要ります。

```bash
npm run make:help
```

Editor をビルドし、図と「やってみる」形の場面を撮り、操作の列を作り、`.emanual` にして、`static/help` に展開するところまでを行います。6 分ほどかかります。

Playwright が Chromium を見つけられないときは、環境変数 `PLAYWRIGHT_CHROMIUM` に実行ファイルの場所を渡します。

> [!NOTE]
> 「ヘルプ」を開いた図には、ビルドした時点のヘルプが写ります。ヘルプの最初の Topic を変えたときは、`npm run make:help` を 2 回実行します。

## 作る順

```mermaid
flowchart LR
  editor["Editor の画面"] -- "npm run help:shots" --> shots["static/help/assets の画像<br/>help/shots.json"]
  editor -- "npm run help:practice" --> practice["static/help/assets の practice-NNN.webp<br/>help/practice.json"]
  practice --> ops
  topics["scripts/help/topics.mjs<br/>Topic と文"] -- "npm run help:ops" --> ops["help/ops.json<br/>操作の列"]
  shots --> ops
  ops -- "emanual apply" --> emanual["help.emanual"]
  emanual -- "npm run help:install" --> installed["static/help/help.manual.json"]
```

| 場所 | 内容 | 作るコマンド |
|---|---|---|
| `static/help/assets/` | 図。Editor で券売機の例を開いて撮った画像です | `npm run help:shots` |
| `help/shots.json` | 図ごとの、ファイル名・幅・高さ・撮った範囲・要素の位置 | `npm run help:shots` |
| `help/ops.json` | 操作の列の JSON。`emanual apply` に渡します | `npm run help:ops` |
| `help.emanual` | マニュアルのファイル。Git には入れていません | `npm run help:build` |
| `static/help/help.manual.json` | Editor の「ヘルプ」が読むマニュアル | `npm run help:install` |

## Topic を足すとき

`scripts/help/topics.mjs` の先頭に、4 種類の Topic（手順、困ったとき、説明、画面の流れ）の書き方があります。

図を足すときは、`scripts/help/shots.mjs` に、撮る前の操作と `shot('名前', '代替テキスト', { area, until, marks, spots })` を足します。

| 引数 | 内容 |
|---|---|
| `area` | 切り出す範囲にする要素。省くと、画面の全体を JPEG で撮ります |
| `until` | 範囲の下の端にする要素 |
| `marks` | 赤い枠を付ける要素。手順の図で、押すボタンや書く欄を示します |
| `spots` | 位置だけを記録する要素。画面の流れの Topic で、ホットスポットの座標にします |

Topic の数を変えたときは、`src/lib/help.test.ts` と `packages/cli/test/cli.test.ts` の「60」も合わせます。まとまりごとの Topic の数は `src/lib/help.test.ts` にあります。

## 「やってみる」形の Topic

Editor の操作を説明する 26 個の Topic は、Editor の画面の画像を押して進める形（画面の流れ）にしてあります。読み手は、「やること」の文を読み、画像の上で実際と同じ場所を押します。文字を書く欄では、その場所に入力欄が出ます。違う場所を押すと、そこが何かを返事で伝えます。

場面は `scripts/help/practice-scenes.mjs` に書いてあります。1 つの Topic が、Editor を実際に操作する関数 1 つです。操作の合間に `s.scene(key, 見出し, やること, { go, type, say })` を呼ぶと、そのときの画面を撮り、押す場所の座標を記録します。

| 引数 | 内容 |
|---|---|
| `go` | 押すと先へ進む場所。`[場所, 行き先の key, 名前]` の配列です |
| `type` | 文字を書く欄。押すと入力欄が出て、何か書いて Enter を押すと先へ進みます |
| `say` | 押すと返事が出るだけの場所。`[場所, 名前, 返事の文]` の配列です |

場面を直した後は、次を実行します。id を渡すと、その Topic だけ撮り直します。

```bash
npm run build
npm run help:practice
npm run help:build
npm run help:install
```

| 場所 | 内容 | 作るコマンド |
|---|---|---|
| `static/help/assets/practice-NNN.webp` | 場面の画像。Editor の全画面を 1.5 倍で撮った WebP です | `npm run help:practice` |
| `help/practice.json` | Topic ごとの場面、ホットスポットの座標、文 | `npm run help:practice` |

`scripts/help/topics.mjs` の末尾の `PRACTICE` に「題名 → 場面の id」を書くと、その題名の Topic が場面に置き換わります。元の手順は、題名に「（手順）」を付けて、まとまり「手順で読む」に残ります。手順の形のマニュアルも作れることを、同じヘルプの中で見せるためです。

実際の Editor と違う点は、次のとおりです。

- 文字を書く欄は、何を書いても先へ進みます。画像には、見本の文が入った画面が出ます。
- ドラッグは、始点と終点を順に押す形にしてあります。
- ファイルを選ぶ画面と、確かめの問い（「OK」「キャンセル」）は出ません。選んだこと、答えたことにして進みます。

Editor の「ヘルプ」は、Player に `practice` を渡して、画面の流れを練習の表示にしています。

練習の表示は、次の点が通常の表示と違います。

- 画面の説明（`Screen.description`）を「やること」として画像の上に出します。
- 右の「押せる場所」の一覧と、通った画面の列を出しません。
- ホットスポットの外を押すと、「そこは、いまは押す場所ではありません。」と返します。
- 「読む」のホットスポットを押すと、その説明（`Hotspot.description`）を返します。
- 「入力」のホットスポット（`action: "input"`）を押すと、その場所に入力欄を出します。何か書いて Enter を押すと、遷移先へ進みます。
- 先へ進むホットスポットが無い画面に着くと、「できました」と、目次の次の Topic へ進むボタンを出します。

> [!NOTE]
> 「遷移先の画面」の選択肢の一覧は、ブラウザーが描く一覧がスクリーンショットに写らないので、同じ選択肢を並べた一覧を、撮るときだけ画面に重ねています。
