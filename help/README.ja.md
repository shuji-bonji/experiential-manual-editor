# Editor のヘルプの作り方

Experiential Manual Editor の「ヘルプ」に出るマニュアルは、このリポジトリのスクリプトで作っています。1 つの操作を 1 つの Topic にした、35 個の Topic があり、目次では 8 つの見出し（まとまり）に分けています。まとまりは、`scripts/help/topics.mjs` の末尾の `groups` に書いてあります。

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

Editor をビルドし、図を撮り、操作の列を作り、`.emanual` にして、`static/help` に展開するところまでを行います。

> [!NOTE]
> 「ヘルプ」を開いた図には、ビルドした時点のヘルプが写ります。ヘルプの最初の Topic を変えたときは、`npm run make:help` を 2 回実行します。

## 作る順

```mermaid
flowchart LR
  editor["Editor の画面"] -- "npm run help:shots" --> shots["static/help/assets の画像<br/>help/shots.json"]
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

Topic の数を変えたときは、`src/lib/help.test.ts` と `packages/cli/test/cli.test.ts` の「35」も合わせます。まとまりごとの Topic の数は `src/lib/help.test.ts` にあります。

## 「やってみる」形の試作

「遷移先をつなぐ」を、Editor の画面を押して進める形にした試作があります。Editor の「ヘルプ」には入っていません。

```bash
npm run help:prototype
```

`help/prototype/practice.html` ができます。ブラウザーで開くと、同じ操作を「押して進める形」と「読む形（今のヘルプの手順）」で比べられます。

| 場所 | 内容 |
|---|---|
| `scripts/help/practice-prototype.mjs` | Editor の画面を撮り、画面とホットスポットを組み立てて、1 つの HTML に書き出します |
| `packages/player` の `practice` | 画面の流れを練習の表示にする指定です。`<experiential-manual practice>` と書きます |

練習の表示は、次の点が通常の表示と違います。

- 画面の説明（`Screen.description`）を「やること」として画像の上に出します。
- 右の「押せる場所」の一覧と、通った画面の列を出しません。
- ホットスポットの外を押すと、「そこは、いまは押す場所ではありません。」と返します。
- 「読む」のホットスポットを押すと、その説明（`Hotspot.description`）を返します。
- 先へ進むホットスポットが無い画面に着くと、「できました」を出します。

> [!NOTE]
> 「遷移先の画面」の選択肢の一覧は、ブラウザーが描く一覧がスクリーンショットに写らないので、同じ選択肢を並べた一覧を、撮るときだけ画面に重ねています。
