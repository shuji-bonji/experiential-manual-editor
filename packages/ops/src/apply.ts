/**
 * 操作を、名前と名前付きの引数で適用する入口。CLI、LLM のツール呼び出し、変更の提案の JSON がここを通る。
 *
 * ops.ts の関数は、対象が見つからないときなどに OpError を投げる（Editor の画面は、それを受けて知らせを出す）。
 * ここでは投げずに、`{ ok: false, code, reason }` を返す。JSON で受け渡す相手（LLM・CLI）が、失敗の理由を
 * そのまま読めるようにするため。OpError 以外の例外（プログラムの誤り）は、そのまま投げる。
 */
import type { Manual } from '@shuji-bonji/experiential-manual-model';
import { OpError } from './ops';
import { findOperation } from './operations';
import { checkSchema } from './schema';

/** 1 回の操作の呼び出し。操作の列の JSON の `operations` の 1 要素と同じ形 */
export interface OperationCall {
  op: string;
  args?: Record<string, unknown>;
}

/**
 * 失敗の種類。
 * - unknown-operation: その名前の操作が無い
 * - invalid-arguments: 引数の名前・型・値が、操作の定義に合わない
 * - rejected: 引数の形は合っているが、操作を行えない（対象の id が無い、座標の大きさが 0 など）
 */
export type OperationFailureCode = 'unknown-operation' | 'invalid-arguments' | 'rejected';

export interface OperationSuccess {
  ok: true;
  manual: Manual;
  /**
   * Manual の中身が変わったか。端にある Topic を端の向きへ動かす、既に付いている図をもう一度足す、のように、
   * 失敗ではないが何も変わらない操作では false になる。
   */
  changed: boolean;
  /** 足したものの id（returns が added の操作） */
  id?: string;
  /** 取り除いた件数（returns が dropped の操作） */
  dropped?: number;
}

export interface OperationFailure {
  ok: false;
  code: OperationFailureCode;
  /** 失敗の理由（人と LLM が読む文） */
  reason: string;
}

export type OperationResult = OperationSuccess | OperationFailure;

/** 操作を 1 つ適用する。引数の manual は書き換えない */
export function applyOperation(manual: Manual, call: OperationCall): OperationResult {
  const def = typeof call?.op === 'string' ? findOperation(call.op) : undefined;
  if (!def) return { ok: false, code: 'unknown-operation', reason: `"${String(call?.op)}" という操作はありません` };
  const args = call.args ?? {};
  const errors = checkSchema(def.args, args, 'args');
  if (errors.length > 0) return { ok: false, code: 'invalid-arguments', reason: errors.join('。') };
  try {
    const r = def.run(manual, args as Record<string, any>);
    const next = 'manual' in r ? r.manual : r;
    const result: OperationSuccess = { ok: true, manual: next, changed: JSON.stringify(next) !== JSON.stringify(manual) };
    if ('manual' in r && 'id' in r) result.id = r.id;
    if ('manual' in r && 'dropped' in r) result.dropped = r.dropped;
    return result;
  } catch (e) {
    if (e instanceof OpError) return { ok: false, code: 'rejected', reason: e.message };
    throw e;
  }
}

/** 操作の列の 1 件ごとの結果（Manual は含めない） */
export interface OperationReport {
  index: number;
  op: string;
  changed: boolean;
  id?: string;
  dropped?: number;
}

export type OperationsResult =
  | { ok: true; manual: Manual; reports: OperationReport[] }
  | {
      ok: false;
      /** 失敗した操作の、0 から数えた位置 */
      index: number;
      op: string;
      code: OperationFailureCode;
      reason: string;
      /** 失敗する前までに適用できた操作の結果 */
      reports: OperationReport[];
    };

/**
 * 操作の列を、前から順に適用する。途中で失敗したら、そこで止めて失敗を返す（途中までの Manual は返さない。
 * 一部だけ適用した結果を、呼び出した側が誤って保存しないようにするため）。
 */
export function applyOperations(manual: Manual, calls: readonly OperationCall[]): OperationsResult {
  let current = manual;
  const reports: OperationReport[] = [];
  for (const [index, call] of calls.entries()) {
    const r = applyOperation(current, call);
    if (!r.ok) return { ok: false, index, op: String(call?.op), code: r.code, reason: r.reason, reports };
    current = r.manual;
    const report: OperationReport = { index, op: call.op, changed: r.changed };
    if (r.id !== undefined) report.id = r.id;
    if (r.dropped !== undefined) report.dropped = r.dropped;
    reports.push(report);
  }
  return { ok: true, manual: current, reports };
}
