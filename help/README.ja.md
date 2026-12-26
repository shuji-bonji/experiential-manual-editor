# Editor のヘルプ（作り直しの途中）

Experiential Manual Editor のヘルプを、1 つの操作を 1 つの Topic にした形で作り直しています。このフォルダーには、作り直したヘルプの材料が入っています。

> [!NOTE]
> Editor の「ヘルプ」に出るのは、まだ前のヘルプ（`static/help`）です。34 個の Topic がそろった時点で、ここで作ったものに置き換えます。いま入っているのは「画面の流れを作る」の 7 個です。

## 作ったヘルプを見る

リポジトリのルートで、次を実行します。

```bash
npm install
npm run help:build
npm run dev
```

1. `npm run help:build` で、ルートに `help.emanual` ができます（`.gitignore` に入れてあります）。
2. `npm run dev` が出したアドレスをブラウザーで開きます。
3. 「ファイル」→「開く…」で `help.emanual` を選びます。
4. 右上の「体験」を押すと、読み手が見る形になります。図は、押すと大きくなります。

## 入っているもの

| 場所 | 内容 | 作り方 |
|---|---|---|
| `help/shots/*.png` | 図。Editor で券売機の例を開いて撮った画像です | `npm run help:shots` |
| `help/shots/shots.json` | 図ごとの、ファイル名・幅・高さ・撮った範囲・赤い枠を付けた要素の位置 | `npm run help:shots` |
| `help/ops.json` | 操作の列の JSON。`emanual apply` に渡します | `npm run help:ops` |

Topic と文は `scripts/help/topics.mjs` に書いてあります。文を直すときは、このファイルを直して `npm run help:build` を実行します。

## 作り直す順

```mermaid
flowchart LR
  editor["Editor の画面"] -- "npm run help:shots" --> shots["help/shots<br/>図と shots.json"]
  topics["scripts/help/topics.mjs<br/>Topic と文"] -- "npm run help:ops" --> ops["help/ops.json<br/>操作の列"]
  shots --> ops
  ops -- "emanual apply" --> emanual["help.emanual"]
  shots --> emanual
```

- Editor の画面を変えたときは、`npm run help:shots` で図を撮り直します。Chromium（Playwright）が要ります。
- 文だけを直したときは、`npm run help:build` だけで足ります。

## 図を足すとき

`scripts/help/shots.mjs` に、撮る前の操作と `shot('名前', '代替テキスト', { area, until, marks })` を足します。`area` は切り出す範囲にする要素、`until` は範囲の下の端にする要素、`marks` は赤い枠を付ける要素です。`topics.mjs` の手順の `figures` に、その名前を書きます。
