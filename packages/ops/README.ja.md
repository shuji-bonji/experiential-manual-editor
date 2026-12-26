# 操作の層（`@shuji-bonji/experiential-manual-ops`）

体験型マニュアル（experiential-manual-model の `Manual`）を編集する関数の集まりです。Editor の画面、CLI（`packages/cli`）、LLM のツール呼び出しが、同じ関数を使います。どの関数も、渡した `Manual` を書き換えずに、新しい `Manual` を返します。

> [!NOTE]
> npm には公開していません。このリポジトリの中（npm workspaces）で使います。ビルドは無く、TypeScript のソースをそのまま読みます。

## 2 つの呼び方

| 呼び方 | 使う側 | 引数 | 失敗したとき |
|---|---|---|---|
| 編集の関数（`addTopic(manual, 'screenFlow', '題名')` など。`src/ops.ts`） | Editor の画面 | 位置で渡します | `OpError` を投げます |
| `applyOperation(manual, { op, args })`（`src/apply.ts`） | CLI、LLM、変更の提案の JSON | 名前付きのオブジェクトで渡します | `{ ok: false, code, reason }` を返します |

`applyOperation` は、引数を検査してから、同じ編集の関数を呼びます。どちらで呼んでも結果は同じです。

```ts
import { applyOperation, applyOperations, newManual, operations } from '@shuji-bonji/experiential-manual-ops';

const r = applyOperation(newManual('m-1', '券売機'), { op: 'addTopic', args: { kind: 'screenFlow', title: '切符を買う' } });
// 成功: { ok: true, manual, changed: true, id: 'topic-1' }
// 失敗: { ok: false, code: 'invalid-arguments', reason: 'args に title がありません' }
```

| `code` | 意味 |
|---|---|
| `unknown-operation` | その名前の操作がありません |
| `invalid-arguments` | 引数の名前・型・値が、操作の定義に合いません |
| `rejected` | 引数の形は合っていますが、操作を行えません（対象の id が無い、座標の大きさが 0 など） |

成功したときの `changed` は、`Manual` の中身が変わったかどうかです。端にある Topic を端の向きへ動かす、既に付いている図をもう一度足す、のような操作は、失敗にはせず `changed: false` を返します。

`applyOperations(manual, calls)` は、操作の列を前から順に適用します。途中で失敗したら、そこで止めて、失敗した位置と理由を返します（途中までの `Manual` は返しません）。

## 操作の一覧

`operations`（`src/operations.ts`）に、操作を 55 件定義しています。1 件は、名前（編集の関数と同じ）、説明、引数の JSON Schema、戻り値の種類を持ちます。LLM のツール定義には、次の形でそのまま使えます。

```ts
const tools = operations.map((o) => ({ name: o.name, description: o.description, inputSchema: o.args }));
```

`npm run emanual -- operations` で、一覧を文か JSON で出せます。

- 対象は id で指します（`topicId`・`screenId`・`hotspotId`・`stepId`・`assetId`・`scopeId`・`groupId`）。Block は、位置（`path`。添字の列）か `blockId` のどちらかで指します。
- 文字列の引数のうち、説明に「空文字で消す」とあるものは、空文字を渡すとその項目を取り除きます。渡さなかった引数は変えません。
- 遷移先や図の素材のように、操作の時点では相手があるかどうかを確かめない引数があります（説明に書いてあります）。参照切れは `validateManual` が見つけます。
- `Manual` を読むだけの関数（`assetUsage`・`findScreen` など）と `newManual` は、一覧に入れていません。

## 開発

| コマンド（ルートで実行） | 内容 |
|---|---|
| `npm run check:ops` | 型の検査 |
| `npm run test:ops` | Vitest（`npm test` でも一緒に実行します） |

操作を足すときは、`src/ops.ts` に関数を書き、`src/operations.ts` に定義を 1 件足します。足し忘れると、`test/apply.test.ts` の「Manual を編集する ops.ts の関数は、すべて一覧にある」が落ちます。
