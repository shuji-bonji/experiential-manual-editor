/**
 * 操作の層。Manual を受け取り、編集した新しい Manual を返す。
 *
 * - ops.ts: 編集の関数（引数は位置で渡す。失敗は OpError を投げる）。Editor の画面が使う。
 * - operations.ts: 操作の一覧（名前・説明・名前付きの引数の JSON Schema・戻り値の種類）。
 * - apply.ts: 名前と名前付きの引数で操作を適用する入口（失敗は `{ ok: false, code, reason }` を返す）。
 */
export * from './ops';
export * from './operations';
export * from './apply';
export { checkSchema, type ArgsSchema, type JsonSchema, type JsonType } from './schema';
