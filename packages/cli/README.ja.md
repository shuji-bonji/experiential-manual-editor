# Experiential Manual CLI（`emanual`）

Editor の画面を使わずに体験型マニュアルを作るための、コマンドラインのツールです。操作の列を書いた JSON と画像のフォルダーを渡すと、マニュアルのファイル（`.emanual`）を書き出し、検査の結果を返します。LLM（Cowork、Claude Code など）やスクリプトから使うことを想定しています。

> [!NOTE]
> npm には公開していません。このリポジトリを clone して使います。

## 見本をそのまま実行する

リポジトリに見本の操作の列（`packages/cli/examples/kenbaiki/ops.json`）があります。画像は `packages/player/demo/img` のものを使います。リポジトリのルートで、次をそのまま実行できます。

```bash
npm install
npm run emanual -- apply packages/cli/examples/kenbaiki/ops.json --id kenbaiki --title 券売機 --assets packages/player/demo/img --out kenbaiki.emanual
```

ルートに `kenbaiki.emanual` ができます（`.gitignore` に入れてあります）。`npm run dev` で Editor を開き、「ファイル」→「開く」でこのファイルを選ぶと、画面の流れ（画面 3 枚、ホットスポット 4 つ）と手順（3 つ）が入っています。

## 使い方

リポジトリのルートで実行します。`npm run emanual` は、CLI をビルドしてから実行します。下の `ops.json`・`./shots`・`more.json` は、自分で用意するファイルとフォルダーの名前の例です。

```bash
# 使える操作の名前・説明・引数を見る（--json を付けると JSON Schema 付きで出ます）
npm run emanual -- operations

# 操作の列を適用して、新しいマニュアルを書き出す
npm run emanual -- apply ops.json --id kenbaiki --title 券売機 --assets ./shots --out kenbaiki.emanual

# 既にある .emanual に、操作を足す
npm run emanual -- apply more.json --base kenbaiki.emanual --out kenbaiki-2.emanual
```

| 引数 | 内容 |
|---|---|
| `<操作の列.json>` | 適用する操作の列（下の「操作の列の JSON」） |
| `--out <ファイル>` | 書き出すファイル。名前は `.emanual` で終わるようにします |
| `--base <ファイル>` | 操作を適用する元のマニュアル（`.emanual` か `manual.json`）。省くと、`--id` と `--title` で新しいマニュアルを作ります |
| `--id`・`--title`・`--language` | 新しいマニュアルの id・題名・言語（言語を省くと `ja`） |
| `--assets <フォルダー>` | 画像のフォルダー。素材のパス `assets/top.png` は、このフォルダーの `top.png` を読みます。見つからない画像は、`--base` の `.emanual` の中から読みます |
| `--json` | 結果を JSON で出します |

## 操作の列の JSON

`operations` に、操作の名前（`op`）と名前付きの引数（`args`）を、適用する順に並べます。`source` と `createdAt` は、何がいつ作った操作の列かを残すための項目で、省けます。

```json
{
  "source": "make-help",
  "createdAt": "2026-12-27T03:00:00+09:00",
  "operations": [
    { "op": "addAsset", "args": { "filename": "assets/top.png", "alt": "最初の画面" } },
    { "op": "addAsset", "args": { "filename": "assets/payment.png", "alt": "支払いの画面" } },
    { "op": "addTopic", "args": { "kind": "screenFlow", "title": "切符を買う" } },
    { "op": "addScreen", "args": { "topicId": "topic-1", "assetId": "asset-1", "caption": "最初の画面" } },
    { "op": "addScreen", "args": { "topicId": "topic-1", "assetId": "asset-2", "caption": "支払いの画面" } },
    { "op": "addHotspot", "args": { "topicId": "topic-1", "screenId": "screen-1", "shape": "rect", "coords": [100, 100, 400, 300], "label": "購入" } },
    { "op": "setTransition", "args": { "topicId": "topic-1", "screenId": "screen-1", "hotspotId": "hotspot-1", "to": "screen-2" } }
  ]
}
```

足す操作（`addTopic`・`addTopicGroup`・`addAsset`・`addScreen`・`addHotspot`・`addStep`・`addBlock`・`addScope`・`insertStepAfter`）は、足したものに id を付けます。id は `topic-1`、`asset-2` のように「種類-番号」の形で、番号はそのマニュアルの中でまだ使われていない最小の数です。同じ操作の列からは、いつも同じ id ができます。後ろの操作は、この id で前の操作が足したものを指します。

目次に見出しを付けるときは、先にまとまりを足し、`addTopic` の `groupId` でそのまとまりに Topic を入れます。既にある Topic は `setTopicGroup` で入れます。

```json
{ "op": "addTopicGroup", "args": { "title": "はじめに" } },
{ "op": "addTopic", "args": { "kind": "procedure", "title": "電源を入れる", "groupId": "group-1" } },
{ "op": "setTopicGroup", "args": { "topicId": "topic-1", "groupId": "group-1" } }
```

## CLI が行うこと

1. 操作を前から順に適用します。1 つでも失敗したら、何も書き出さずに、何番目の操作がなぜ失敗したかを出します。
2. マニュアルが指す画像を集めます。素材のパスが `assets/` の下に無いとき、または画像のファイルが見つからないときは、何も書き出しません。
3. 画像のファイルから分かる項目（ハッシュ、メディアタイプ、幅、高さ）を `manual.json` に書きます。操作の列に書く必要はありません。PNG・JPEG・GIF・WebP の幅と高さを読みます。
4. `manual.json` と `assets/` を 1 つの `.emanual` にまとめ、検査（`validateManual`）の結果を出します。検査のエラーがあっても `.emanual` は書き出します。Editor で開いて直せます。

## 結果

| 終了コード | 意味 |
|---|---|
| 0 | 書き出しました。検査のエラーはありません（警告はあることがあります） |
| 1 | 書き出していません（引数や入力の誤り、操作の失敗、画像の不足） |
| 2 | 書き出しましたが、検査のエラーがあります |

`--json` を付けたときの出力です。

```json
{
  "ok": true,
  "written": true,
  "out": "/path/to/kenbaiki.emanual",
  "operations": [
    { "index": 0, "op": "addAsset", "changed": true, "id": "asset-1" },
    { "index": 6, "op": "setTransition", "changed": true }
  ],
  "assets": ["assets/payment.png", "assets/top.png"],
  "validation": { "ok": true, "errors": [], "warnings": [] }
}
```

- `operations[].changed` が `false` の操作は、失敗ではありませんが、マニュアルを何も変えていません（端にある Topic を端の向きへ動かした、など）。
- `validation.errors[]`・`warnings[]` の 1 件は、`path`（`manual.json` の中の場所）、`message`（`validateManual` の元の文）、`text`（日本語の文）、`where`（「Topic › 画面 › ホットスポット」の名前の並び）を持ちます。
- 操作が失敗したときは、`{ "ok": false, "written": false, "failure": { "stage": "operations", "index": 2, "op": "addTopic", "code": "invalid-arguments", "reason": "…" } }` の形になります。`code` は `unknown-operation`（その名前の操作が無い）、`invalid-arguments`（引数の名前・型・値が合わない）、`rejected`（対象の id が無いなど、操作を行えない）のいずれかです。

## まだ無いもの

- 差分を見て採否を選ぶ画面（Issue #9）、MCP サーバー、WebMCP
- Playwright の操作から、画面・ホットスポット・遷移を取り込む処理（Issue #10）。Editor のヘルプは、`scripts/help/` のスクリプトが図と位置を出し、この CLI で `.emanual` にしています（`help/README.ja.md`）

## 開発

| コマンド（ルートで実行） | 内容 |
|---|---|
| `npm run check:cli` | 型の検査 |
| `npm run test:cli` | Vitest（`npm test` でも一緒に実行します） |
| `npm run build -w packages/cli` | `packages/cli/dist/emanual.js` を作ります |

`.emanual` の読み書きと検査の結果の整形は、Editor の `src/lib`（`zip.ts`・`bundle.ts`・`io.ts`・`issues.ts`）をそのまま使っています（`src/editor-lib.ts`）。
