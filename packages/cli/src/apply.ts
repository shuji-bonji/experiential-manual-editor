/**
 * 「適用するだけ」の処理。操作の列を Manual に適用し、画像を集めて .emanual（zip）にし、検査の結果を返す。
 * ファイルの読み書きは呼び出す側（main.ts）が行い、ここはメモリーの中だけで動く（Vitest で試す）。
 */
import { createHash } from 'node:crypto';
import { validateManual, type Manual, type ValidationIssue } from '@shuji-bonji/experiential-manual-model';
import {
  applyOperations,
  updateAssetSource,
  type OperationCall,
  type OperationFailureCode,
  type OperationReport
} from '@shuji-bonji/experiential-manual-ops';
import { ASSETS_DIR, buildBundle, pathSegments, serializeManual, toIssueRows } from './editor-lib';
import { imageInfo } from './image-info';

/** 操作の列の JSON。Issue #9 の「変更の提案」と同じ形にする */
export interface Proposal {
  /** 何が作った操作の列か（例: make-help） */
  source?: string;
  /** 作った日時（ISO 8601） */
  createdAt?: string;
  operations: OperationCall[];
}

/** 入力の誤りなど、利用者に理由を伝えて終わる失敗 */
export class CliError extends Error {}

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === 'object' && v !== null && !Array.isArray(v);

/** 操作の列の JSON の文字列を読む。形が違えば CliError */
export function parseProposal(text: string): Proposal {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch (e) {
    throw new CliError(`操作の列を JSON として読めません: ${e instanceof Error ? e.message : String(e)}`);
  }
  if (!isObj(data) || !Array.isArray(data.operations)) throw new CliError('操作の列の JSON に、配列の operations がありません');
  data.operations.forEach((o, i) => {
    if (!isObj(o) || typeof o.op !== 'string') throw new CliError(`operations[${i}] に、文字列の op がありません`);
    if (o.args !== undefined && !isObj(o.args)) throw new CliError(`operations[${i}].args がオブジェクトではありません`);
  });
  return data as unknown as Proposal;
}

/** 検査の 1 件。message は validateManual の元の文、text は日本語にした文、where は場所を人が読む名前にした列 */
export interface IssueOutput {
  path: string;
  message: string;
  text: string;
  where: string[];
}

export type ApplyFailure =
  | { stage: 'operations'; index: number; op: string; code: OperationFailureCode; reason: string }
  /** outside: assets/ の下に無いパス、missing: 画像のファイルが見つからないパス */
  | { stage: 'assets'; reason: string; outside: string[]; missing: string[] };

export type ApplyOutput =
  | { ok: false; failure: ApplyFailure; reports: OperationReport[] }
  | {
      ok: true;
      manual: Manual;
      /** .emanual の中身（manual.json ＋ assets/ の zip） */
      bundle: Uint8Array;
      reports: OperationReport[];
      /** .emanual に入れた画像のパス */
      assets: string[];
      validation: { ok: boolean; errors: IssueOutput[]; warnings: IssueOutput[] };
    };

export interface ApplyInput {
  /** 操作を適用する前の Manual */
  base: Manual;
  operations: readonly OperationCall[];
  /** 画像を読む。path は manual.json からの相対パス（"assets/top.png"）。無ければ undefined */
  readAsset(path: string): Promise<Uint8Array | undefined>;
  /** zip に書く日時（省くと現在の日時） */
  date?: Date;
}

const sha256 = (data: Uint8Array): string => 'sha256:' + createHash('sha256').update(data).digest('hex');

const toOutput = (m: Manual, issues: ValidationIssue[], kind: 'err' | 'warn'): IssueOutput[] =>
  toIssueRows(m, issues, kind).map((r) => ({ path: r.issue.path, message: r.issue.message, text: r.text, where: r.crumbs }));

/**
 * 操作の列を適用して .emanual を作る。
 * 1. 操作を前から順に適用する。1 つでも失敗したら、何も作らずに失敗を返す
 * 2. Manual が指す画像を集める。assets/ の下に無いパスや、見つからない画像があれば、何も作らずに失敗を返す
 *    （画像の欠けた .emanual を、気づかないまま配らないようにするため）
 * 3. 画像のファイルから分かる項目（ハッシュ・メディアタイプ・幅・高さ）を Manual に書く
 * 4. zip にし、validateManual の結果を付けて返す。検査のエラーがあっても zip は作る（Editor で開いて直せるように）
 */
export async function applyProposal(input: ApplyInput): Promise<ApplyOutput> {
  const applied = applyOperations(input.base, input.operations);
  if (!applied.ok) {
    const { index, op, code, reason, reports } = applied;
    return { ok: false, failure: { stage: 'operations', index, op, code, reason }, reports };
  }
  let manual = applied.manual;

  const files = new Map<string, Uint8Array>();
  const outside: string[] = [];
  const missing: string[] = [];
  for (const asset of manual.assets ?? []) {
    const segs = pathSegments(asset.source.path);
    if (!segs) continue; // URL・data URL・path の無い素材は、zip に入れるものが無い
    const path = segs.join('/');
    if (segs[0] !== ASSETS_DIR || segs.length < 2) {
      if (!outside.includes(path)) outside.push(path);
      continue;
    }
    let data = files.get(path);
    if (!data) {
      data = await input.readAsset(path);
      if (!data) {
        if (!missing.includes(path)) missing.push(path);
        continue;
      }
      files.set(path, data);
    }
    const info = imageInfo(data);
    const patch: Parameters<typeof updateAssetSource>[2] = {};
    const hash = sha256(data);
    if (asset.source.hash !== hash) patch.hash = hash;
    if (info) {
      if (asset.source.mediaType !== info.mediaType) patch.mediaType = info.mediaType;
      if (asset.source.width !== info.width) patch.width = info.width;
      if (asset.source.height !== info.height) patch.height = info.height;
    }
    if (Object.keys(patch).length > 0) manual = updateAssetSource(manual, asset.id, patch);
  }
  if (outside.length > 0 || missing.length > 0) {
    const reasons: string[] = [];
    if (outside.length > 0) reasons.push(`素材のパスは ${ASSETS_DIR}/ の下にしてください: ${outside.join(', ')}`);
    if (missing.length > 0) reasons.push(`画像のファイルが見つかりません: ${missing.join(', ')}`);
    return { ok: false, failure: { stage: 'assets', reason: reasons.join('。'), outside, missing }, reports: applied.reports };
  }

  const built = await buildBundle(manual, serializeManual(manual), async (path) => files.get(path), input.date);
  const check = validateManual(manual);
  return {
    ok: true,
    manual,
    bundle: built.zip,
    reports: applied.reports,
    assets: [...files.keys()].sort(),
    validation: { ok: check.ok, errors: toOutput(manual, check.errors, 'err'), warnings: toOutput(manual, check.warnings, 'warn') }
  };
}
