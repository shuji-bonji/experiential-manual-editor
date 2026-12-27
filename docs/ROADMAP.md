# ロードマップ（2026-12-11 JST 作成、2026-12-27 更新）

Experiential Manual Editor と Experiential Manual Player を再開するときの、作業の順序をまとめた文書です。決まっていることの要約は [notes/handoff.md](./notes/handoff.md)、設計の本文は [design/player-and-editor.md](./design/player-and-editor.md) にあります。

> [!NOTE]
> 日付の目標は置いていません。2026-12-11 の時点では PDF シリーズの Issue を先に進めており、その後に再開する前提です。段階の順序と、各段階の終わりに何ができているかだけを決めています。

> [!IMPORTANT]
> **2026-12-11 の改訂**: ヘルプを細かい単位（1 つの操作を 1 つの Topic）で作り直すため、その前に「LLM が画面を通さずに `manual.json` を操作する仕組み」（#4 と、適用するだけの CLI）を作る順序に変えました。#12 の「LLM が入る経路の順序」は、先に CLI、WebMCP は後、とします。

> [!NOTE]
> **2026-12-27 の更新**: 段階 A より先に、段階 B（操作の層と、適用するだけの CLI）を実装しました。下の「段階 B」に、決めたことと、できたものを書いています。段階 A のうち、製品名の表記は 2026-12-27 に直しました。確かめ直しと、model 0.3.0・0.4.0 の項目の表示は、まだ行っていません。

## いまの状態（2026-12-11。操作の層の行だけ 2026-12-27 に更新）

| 項目 | 状態 |
|---|---|
| 最後のコミット | `ec3282a`（2026-11-15 06:10 JST）。`main` は `origin/main` と同じ |
| Editor | 画面 E-0〜E-7、workspace（OPFS）、`.emanual` の保存と「開く」、単一の HTML のエクスポートまで実装済み。`package.json` の `name` は `experiential-manual-editor`、`0.1.0`、`private` |
| Player | runtime、部品（P-0〜P-4）、`<experiential-manual>`（ES・IIFE）まで実装済み。`0.0.0`、`private`。`src` に指定できるのは `manual.json` だけ |
| 操作の層 | `packages/ops`。編集の関数（`src/ops.ts`。画面が使う）、操作の一覧 55 件（`src/operations.ts`）、名前付きの引数で適用する入口（`applyOperation`）。画面の外から呼ぶ入口は CLI（`packages/cli`、`npm run emanual`） |
| ヘルプ | `static/help/help.manual.json`（Topic 60 個、目次のまとまり 9 つ、画像 182 枚）。2026-12-27 に作り直し、同じ日に、Editor の操作の Topic 26 個を、Editor の画面を押して進める形にした（下の「ヘルプを押して進める形にする」）。題名は「Experiential Manual Editor の使い方」 |
| model への依存 | `^0.5.0`（2026-12-27 に上げた）。0.5.0 の目次のまとまり（`Manual.topicGroups`）は、Editor・Player・操作の層・CLI が扱う。0.3.0 の `Topic.prerequisites`、`Hotspot.description`・`callout` と、0.4.0 の `natoStockNumber` は、入力欄と表示がまだ無い（JSON に書いてあれば、開いて保存しても残る） |
| 確かめ | 2026-11-15 の記録で svelte-check 0 件、Vitest 96 件、E2E 9 本。2026-12-27 に Linux で実行し、svelte-check 0 件、Vitest 124 件（操作の一覧と CLI の 28 件を足した数）、E2E 11 本 |
| 公開 | npm 未公開、GitHub Pages 未配備 |

## 段階と順序

```mermaid
flowchart TB
  A["段階 A　再開の準備<br/>確かめ直し・model 0.4.0・製品名の表記"]
  B["段階 B　操作の層と、適用するだけの CLI<br/>#4"]
  C["段階 C　細かい単位のヘルプ<br/>#6・#5・#2、#10 の最初の確認"]
  D["段階 D　Player の提供と公開<br/>13.11 節の 1〜3、npm、Pages"]
  E1["段階 E-1　変更の提案と差分<br/>#9"]
  E2["段階 E-2　取り込みによる更新<br/>#10 の残り"]
  E3["段階 E-3　解析と文の生成<br/>#11・#13"]
  F["段階 F　多言語<br/>#7"]
  A --> B --> C --> D
  C --> E1 --> E2 --> E3
  D --> F
  E1 --> F
```

段階 C までは 1 本の線です。その後は、D（公開）と E（人と LLM の協働の残り）に分かれ、どちらを先にしても進められます。

### 段階 A　再開の準備

4 週間止まっていた間のずれを無くします。新しい機能は足しません。

| 作業 | 内容 |
|---|---|
| 確かめ直し | Mac で `npm install`、`npm run check`、`npm test`、`npm run test:e2e` を実行し、2026-11-15 の記録と同じ件数で通ることを確かめる |
| 手での確認 | handoff.md に残っている 2 点（Chrome での上書き保存、エクスポートした HTML をダブルクリックで開く） |
| model 0.4.0 への追随 | 依存を `^0.4.0` に上げる。Player の `ProcedureView`・`FaultTree` の先頭に `Topic.prerequisites` を表示し、`Hotspot.description`・`callout` を P-1 の右の欄とステージに表示する。Editor の入力欄は段階 C に回す |
| 製品名の表記 | **済み（2026-12-27）**。`i18n.ts` の `app.name`・`app.title`、`vite.config.ts` の manifest、`package.json` の `name`・`description`、README（日英）と `packages/player/README`（日英）の「仮称」を、Experiential Manual Editor と Experiential Manual Player に直した。ブラウザーに保存するときの名前（`localStorage` の `experiential-manual-editor:session:v1`）は変えていない |

終わりの状態: CI が通り、`prerequisites` を持つ JSON を Player で欠けなく表示できる。

### 段階 B　操作の層と、適用するだけの CLI（#4）

LLM（Cowork、Claude Code など）が、Editor の画面を操作せずにマニュアルを書けるようにします。Chrome の操作でホットスポットを描く方法は採りません（座標がずれる、ファイル選択の画面を扱いにくい、編集中の内容がブラウザーの中の作業場所に残りリポジトリのファイルにならない、の 3 点のため）。

| 順 | 作業 | 内容 |
|---|---|---|
| 1 | 置き場所と失敗の返し方を決める | #4 の「決めること」の 2 項目 |
| 2 | 操作の層を `src/lib` の外へ出す | `ops.ts` と `ops.test.ts` を移し、画面はそこを呼ぶ |
| 3 | 操作の一覧の定義 | 名前・名前付きの引数・戻り値。位置で渡す引数を、名前付きのオブジェクトに変える |
| 4 | 入力の検査 | 存在しない `topicId`・`screenId` などを渡したとき、理由を返す |
| 5 | 適用するだけの CLI | 操作の列を書いた JSON と画像のフォルダーを読み、`.emanual` を書き出し、`validateManual` と `issues.ts` の結果を返す。Experiential Manual CLI の最初のコマンドにする |

操作の列の JSON は、#9 の「変更の提案」と同じ形にします。

```json
{
  "source": "make-help",
  "createdAt": "2026-12-11T05:00:00+09:00",
  "operations": [
    { "op": "addTopic", "args": { "kind": "screenFlow", "title": "ホットスポットを描く" } },
    { "op": "addScreen", "args": { "topicId": "t-1", "assetId": "a-3" } }
  ]
}
```

決めたことと、できたものです（2026-12-27）。

| 項目 | 決めたこと | 理由 |
|---|---|---|
| 操作の層の置き場所 | `packages/ops`（このリポジトリの中。npm には公開しない） | `experiential-manual-model` は公開済みで、S1000D 側の s1000d-writer-mcp も使っている。Editor の操作を足すたびに model の版を上げることになるのを避けた。公開が要るようになったら、そのとき `packages/ops` を公開するか model へ移すかを決められる |
| 失敗の返し方 | 編集の関数は今までどおり `OpError` を投げる。名前付きの引数で呼ぶ入口（`applyOperation`）は `{ ok: false, code, reason }` を返す | 画面は `state.apply` が `OpError` を受けて知らせを出しているので、変えない。JSON で受け渡す相手（CLI・LLM）には、例外ではなく値で理由を返すほうが扱いやすい |
| 何も変えない操作の扱い | 失敗にはせず、`applyOperation` の結果に `changed: false` を入れる | 端にある Topic を端の向きへ動かす操作などは、画面ではボタンを押しても何も起きないだけで、誤りではない |
| CLI の置き場所 | `packages/cli`（このリポジトリの中） | `.emanual` の読み書き（`src/lib/zip.ts`・`bundle.ts`）と検査の結果の整形（`issues.ts`）を、Editor と同じコードで行うため |
| 足したものを後ろの操作から指す方法 | 操作が付ける id（`topic-1`、`asset-2` など）で指す | id は「まだ使われていない最小の番号」で決まるので、同じ操作の列からはいつも同じ id ができる |

| 順 | 状態 |
|---|---|
| 1〜4 | 済み。`packages/ops/README.ja.md` |
| 5 | 済み。`npm run emanual -- apply <操作の列.json> --id <id> --title <題名> --assets <画像のフォルダー> --out <出力.emanual>`。詳しくは `packages/cli/README.ja.md` |

残っていること: 操作が付ける id を数えずに済むよう、操作に名前を付けて後ろから指す書き方（例: `"as": "top"` と `"$top"`）を足すかどうか。Topic が 20〜30 個になる段階 C で、id の数え間違いが多ければ足します。#9 の「変更の提案」の JSON の形にもかかわるので、段階 B では入れていません。

段階 B では作らないもの: 差分を見て採否を選ぶ画面（#9）、WebMCP、MCP サーバー。ヘルプは毎回すべて作り直すので、人が直した文を残す仕組みはまだ要りません。

終わりの状態: 操作の列の JSON を CLI に渡すと `.emanual` ができ、Editor で開ける。

### 段階 C　細かい単位のヘルプ（#6・#5・#2、#10 の最初の確認）

ヘルプを、1 つの操作を 1 つの Topic にした形で作り直します。段階 B の CLI を使って作ること自体が、#10（Playwright の操作からの取り込み）の最初の確認になります。

| 順 | 作業 | 内容 |
|---|---|---|
| 1 | 画面の見直しを決める（#2） | 「ダッシュボードの設定」を公開の前に作るか決める。ヘルプは CLI で作り直せるので、後から画面を変えても撮り直しの手間は小さい |
| 2 | model 0.3.0・0.4.0 の入力欄 | `prerequisites`（Topic のインスペクター）、`Hotspot.description`・`callout`（`Inspector`） |
| 3 | Topic の一覧を決める | 下の表が案。20〜30 個になる見込み |
| 4 | `scripts/make-help.mjs` を 2 つに分ける | 画面を撮って画像と `data-testid` の `boundingBox` を出す部分（#10 の元になる）と、Topic と文を書く部分（操作の列の JSON にする） |
| 5 | ヘルプを作る | LLM が Topic の分け方と文を書き、CLI で `.emanual` にし、人が Editor で開いて確かめる |
| 6 | #5 の整理 | 公開用の 1 冊目を Editor 自身のヘルプに確定する。e-shiwake と Arduino は同じ方法で後から作る |

Topic の一覧の案です。

| まとまり | Topic（1 つの操作を 1 つ） |
|---|---|
| はじめに | 画面の見かた、新しいマニュアルを作る、例を開く |
| 画面の流れ | 画像を取り込む、画面を足す、ホットスポットを描く（矩形・円・多角形）、ホットスポットを動かす・変形する、遷移先をつなぐ、開始画面を決める、画像を差し替える、遷移の地図で確かめる |
| 手順 | 手順を書く、段を下げる・上げる、結果と注意を書く、図を付ける、分岐を付ける |
| 説明 | Block を足す、表を書く、図を置く |
| 困ったとき | 問いと答えを書く、対処へつなぐ |
| 共通 | 適用範囲を使う、素材を管理する、マスクで塗りつぶす、検査の結果を直す、体験で確かめる |
| ファイル | 保存する、開く、展開したフォルダーから取り込む、HTML としてエクスポートする |
| 説明・困ったとき（ヘルプ自身の） | 保存されるもの、困ったとき |

> [!IMPORTANT]
> `Manual.topics` は 1 段の並びです。Topic が 20〜30 個になると、Player の目次（P-0）に「まとまり」の見出しか検索が要ります。目次に階層を持たせるなら model への要望（s1000d-stack）になり、検索で済ませるなら Player だけの変更（後の版に回していた P-0 の検索）で済みます。順 3 で決めます。

決めたことと、できたものです（2026-12-27）。

| 項目 | 決めたこと |
|---|---|
| Topic の一覧 | 34 個、まとまり 8 つ（はじめに 5、画面の流れを作る 7、手順を書く 5、説明を書く 3、困ったときを書く 2、共通の操作 6、ファイル 4、知っておくこと 2）。上の表の案に、「Topic の 4 つの種類」「ひと通り作ってみる」「Topic を足す・並べ替える・削除する」を足し、「画像を取り込む」と「画面を足す」を 1 つにした |
| 目次のまとまり | model に、任意の項目として「まとまり」（見出しと、Topic の id の並び）を 1 段だけ足す。ヘルプの本文は、これを待たずに作る |
| ダッシュボード | 公開の後 |
| 題名と題材 | 題名は「Experiential Manual Editor の使い方」。図は、券売機の例を Editor で開いて撮る |
| model 0.3.0・0.4.0 の入力欄（順 2） | ヘルプの後。入力欄ができたら、Topic を 2 つ足す |

| 順 | 状態 |
|---|---|
| 4 | 済み。`scripts/help/` の `shots.mjs`（図を撮り、位置を `help/shots.json` に出す）、`topics.mjs`・`make-ops.mjs`（Topic と文を、操作の列の JSON `help/ops.json` にする）、`install.mjs`（`.emanual` を `static/help` に展開する）。前の `scripts/make-help.mjs` は消した |
| 5 | 済み。34 個の Topic（手順 28、画面の流れ 3、説明 2、困ったとき 1）。操作 591 個、図 61 枚。Editor の「ヘルプ」に出る `static/help` を置き換えた。作り方は `help/README.ja.md` |

目次のまとまりは、2026-12-27 に入れました。model 0.5.0 に `Manual.topicGroups`（見出しと、Topic の id の並び。1 段だけ）と `tableOfContents` が入り、このリポジトリでは次のとおりです。

| 場所 | できること |
|---|---|
| 操作の層（`packages/ops`）と CLI | `addTopicGroup`・`updateTopicGroup`・`moveTopicGroup`・`removeTopicGroup`・`setTopicGroup` の 5 件を足した。`addTopic` に `groupId` を渡すと、そのまとまりに入る。`moveTopic` は、まとまりの中で Topic を入れ替える。`removeTopic` は、まとまりからも外す |
| Player | 目次（P-0）に、まとまりの見出しを出す。適用範囲で Topic が 1 つも残らないまとまりは、見出しを出さない |
| Editor | 構成ツリーを目次と同じ順に並べ、見出しをその場で書き直せる。「まとまりを追加」、見出しの「↑」「↓」「×」、Topic のインスペクターの「目次のまとまり」 |
| ヘルプ | 8 つの見出しを付け、「目次に見出しを付ける」の Topic を足して 35 個にした（操作 624 個、図 64 枚） |

残っていること: 順 2（model 0.3.0・0.4.0 の入力欄と、その Topic 2 つ）、順 6（#5 の整理）。

### ヘルプを押して進める形にする（2026-12-27）

手順を並べたヘルプは、ふつうのヘルプに見え、「体験型」がどこなのかが伝わりませんでした。Editor の操作を説明する Topic を、Editor の画面の画像を実際と同じ場所で押して進める形にしました。

| 場所 | できること |
|---|---|
| ヘルプ | Topic 60 個、まとまり 9 つ。画面を押して進める Topic が 28 個（うち 26 個が新しい「やってみる」形）、同じ操作の手順 25 個は「手順で読む」に残した。操作 2,809 個、画面 150 枚、ホットスポット 1,665 か所、画像 182 枚（17 MB） |
| Player | 練習の表示（`practice`）。「やること」を画像の上に出し、違う場所を押すと返事をし、「入力」のホットスポットでは入力欄を出し、終わりに着くと「できました」と次の Topic へのボタンを出す |
| 操作の層 | `addHotspot`・`updateHotspot` が `description`（返事の文）を受け取る |
| 作り方 | `scripts/help/practice-scenes.mjs` に場面を書き、`scripts/help/practice.mjs` が Editor を操作しながら撮る。説明は `help/README.ja.md` |

model には項目を足していません。足すと作りやすくなるものは、次のとおりです。

| 足りないもの | いまの扱い |
|---|---|
| Topic ごとに練習の表示にする指定 | ヘルプを開く側（`HelpDialog`）が、すべての画面の流れを練習の表示にしている |
| 画面ごとの「やること」 | 画面の説明（`Screen.description`）に書いている |
| 目的を達した画面の印 | 先へ進むホットスポットが無い画面を、終わりとみなしている |
| 書いた文字の照合 | 何を書いても先へ進む |
| ドラッグ | 始点と終点を順に押す形にしている |

終わりの状態: Editor の主な操作がそれぞれ 1 つの Topic としてヘルプにあり、`npm run make:help` で作り直せる。

### 段階 D　Player の提供と公開

設計書 13.11 節の「これから作るもの」の 1〜3 と、handoff.md の「公開の準備」です。

| 順 | 作業 | 内容 |
|---|---|---|
| 1 | `.emanual` を読む処理の移動 | `src/lib/zip.ts` と `checkBundle`（`bundle.ts`）を `packages/player` へ移し、Editor と CLI はそこから使う |
| 2 | Player で `.emanual` を開く | `<experiential-manual src="guide.emanual">`。提供の形（ライブラリだけか、閲覧用の PWA も作るか）をここで決める |
| 3 | npm への公開 | `packages/player` の `private: true` を外す。Trusted Publisher（tag の push で `publish.yml`）は s1000d-core と同じ形にする |
| 4 | 配備 | `deploy.yml` で GitHub Pages に Editor を置く |
| 5 | `.emanual` の関連付け | manifest の `file_handlers` と `launchQueue`。配備した PWA で確かめる |
| 6 | 学習サイトへの埋め込み | s1000d-stack の `site/` に、公開した Player とヘルプを置く |
| 7 | ヘルプを S1000D にする実演 | `help.manual.json` を Skill `experience-to-s1000d` に渡す（handoff.md の候補 6） |

> [!NOTE]
> 順 1 は、段階 B の CLI が `.emanual` を書き出すときにも要ります。段階 B で先に移してもかまいません。

終わりの状態: 配備した Editor で作った `.emanual` を、npm から読み込んだ Player で表示できる。

### 段階 E　人と LLM の協働の残り（#12）

| 段階 | Issue | 先に決めること | 終わりの状態 |
|---|---|---|---|
| E-1 | #9 変更の提案と差分 | 採否の単位（操作 1 つずつか Topic ごとか）、競合の検出、一部だけ採用したときの ID の扱い | 操作の列の JSON を Editor で開き、差分を見て採否を選べる。人の編集の取り消しも同じ仕組みで動く |
| E-2 | #10 の残り（既存のマニュアルの更新） | 入力の形（fixture か `trace.zip` か）、照合キー、置き場所 | 画面を撮り直したとき、画像と座標だけが変更の提案として届き、人が直した文は変わらない |
| E-3 | #11 解析と文の生成、#13 llms.txt | #13 は「実現できるかの確認」なので、#11 の材料の 1 つとして先に調べる | Skill の規則で書いた文が、根拠にした材料の場所と一緒に、変更の提案として Editor に届く |

WebMCP（ブラウザーの中の LLM が操作の層を呼ぶ）は、E-1 の後に検討します。操作の一覧の定義（段階 B の順 3）を、そのままツールの定義に使います。

### 段階 F　多言語（#7）

マニュアルを最初から複数の言語で持てるようにするには、`manual.json` の文の持ち方（model）を変える必要があります。Editor だけでは決められないため、次の順にします。

1. model への要望を s1000d-stack に出す（1 冊に複数の言語を持つか、言語ごとに 1 冊にして対応を取るか）
2. 訳文の反映は、段階 E-1 の変更の提案として受け取る（NMT・LLM の結果を人が差分で確かめる）
3. Editor の画面の英語（`i18n.ts` の `en`）とヘルプの英語版は、公開の後に足す

## 再開の前に決めること

| 項目 | 候補 | かかわる段階 |
|---|---|---|
| Player の提供の形 | ライブラリだけ／閲覧用の PWA も | D |
| リポジトリを分けるか | `packages/player` のまま／`experiential-manual-player` を別に作る | D |
| 採否の単位 | 操作 1 つずつ／Topic ごと | E-1 |

決まったこと:

- LLM が入る経路の順序は、先に CLI、WebMCP は後（2026-12-11）。
- ヘルプの Topic は 34 個（目次のまとまりを入れたときに 1 つ足して 35 個）。目次のまとまりは model に足す。ダッシュボードは公開の後（2026-12-27。「段階 C」）。
- 操作の層は `packages/ops`、CLI は `packages/cli`。失敗は、編集の関数では `OpError`、名前付きの引数で呼ぶ入口では `{ ok: false, code, reason }`（2026-12-27。理由は「段階 B」）。

## 後の版に回したもの（順序を決めていない）

Markdown の貼り付けから Block への分解、構成ツリーのドラッグでの並べ替え、P-1 の `input` の入力欄の見本、マスクの多角形、手順の図で `Screen` を指すこと（model への要望）、Read Only と配布時の警告、3D・動画の表示。
