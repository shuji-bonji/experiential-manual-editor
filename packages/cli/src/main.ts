/**
 * コマンドの入口。引数を読み、ファイルを読み書きし、結果を文か JSON で出す。
 *
 * 終了コード:
 *   0  書き出した。検査（validateManual）のエラーは無い
 *   1  書き出していない（引数や入力の誤り、操作の失敗、画像の不足）
 *   2  書き出したが、検査のエラーがある（Editor で開いて直せる）
 */
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { parseArgs } from 'node:util';
import type { Manual } from '@shuji-bonji/experiential-manual-model';
import { newManual, operations } from '@shuji-bonji/experiential-manual-ops';
import { CliError, applyProposal, parseProposal, type ApplyOutput, type IssueOutput } from './apply';
import { ASSETS_DIR, BUNDLE_EXT, checkBundle, looksLikeZip, parseManualText, unzip } from './editor-lib';

export interface Io {
  cwd: string;
  out(text: string): void;
  err(text: string): void;
}

const USAGE = `使い方:
  emanual apply <操作の列.json> --out <出力.emanual> [--base <元.emanual | manual.json>]
                [--id <id> --title <題名> [--language <言語>]] [--assets <画像のフォルダー>] [--json]
  emanual operations [--json]

apply       操作の列を書いた JSON を適用し、.emanual を書き出して、検査の結果を出します。
            --base    操作を適用する元のマニュアル。省くと、--id と --title で新しいマニュアルを作ります。
            --assets  画像のフォルダー。素材のパス assets/top.png は、このフォルダーの top.png を読みます。
                      見つからない画像は、--base の .emanual の中から読みます。
            --json    結果を JSON で出します。
operations  使える操作の名前・説明・引数の一覧を出します。

終了コード: 0 書き出した / 1 書き出していない / 2 書き出したが検査のエラーがある
`;

async function readBytes(path: string, what: string): Promise<Uint8Array> {
  try {
    return new Uint8Array(await readFile(path));
  } catch (e) {
    throw new CliError(`${what}を読めません: ${path}（${e instanceof Error ? e.message : String(e)}）`);
  }
}

async function readOptional(path: string): Promise<Uint8Array | undefined> {
  try {
    return new Uint8Array(await readFile(path));
  } catch {
    return undefined;
  }
}

/** --base のファイルを読む。.emanual（zip）なら、中の画像も返す */
async function readBase(path: string): Promise<{ manual: Manual; files: Map<string, Uint8Array> }> {
  const bytes = await readBytes(path, '元のマニュアル');
  const files = new Map<string, Uint8Array>();
  let text: string;
  if (looksLikeZip(bytes)) {
    let entries;
    try {
      entries = await unzip(bytes);
    } catch (e) {
      throw new CliError(`元のマニュアルを開けません: ${e instanceof Error ? e.message : String(e)}`);
    }
    const check = checkBundle(entries);
    if (!check.ok) {
      throw new CliError(
        check.reason === 'no-manual'
          ? '元のマニュアルに manual.json が入っていません'
          : `元のマニュアルに、manual.json と ${ASSETS_DIR}/ 以外のものが入っています: ${check.paths.join(', ')}`
      );
    }
    text = new TextDecoder().decode(check.parts.manual.data);
    for (const f of check.parts.files) files.set(f.path, f.data);
  } else text = new TextDecoder().decode(bytes);
  try {
    return { manual: parseManualText(text).manual, files };
  } catch (e) {
    throw new CliError(`元のマニュアルを読めません: ${e instanceof Error ? e.message : String(e)}`);
  }
}

const issueLine = (label: string, i: IssueOutput): string => `  ${label} ${i.where.length > 0 ? i.where.join(' › ') + ': ' : ''}${i.text}`;

function report(io: Io, result: ApplyOutput, outPath: string, json: boolean): number {
  if (!result.ok) {
    const f = result.failure;
    if (json) io.out(JSON.stringify({ ok: false, written: false, failure: f, operations: result.reports }, null, 2));
    else if (f.stage === 'operations') io.err(`${f.index + 1} 番目の操作 ${f.op} を適用できません: ${f.reason}\n何も書き出していません。`);
    else io.err(`${f.reason}\n何も書き出していません。`);
    return 1;
  }
  const { validation, reports, assets } = result;
  if (json) {
    io.out(JSON.stringify({ ok: validation.ok, written: true, out: outPath, operations: reports, assets, validation }, null, 2));
  } else {
    const lines = [`操作 ${reports.length} 件を適用しました。`];
    for (const r of reports) {
      if (r.id !== undefined) lines.push(`  ${r.index + 1}. ${r.op} → ${r.id}`);
      else if (!r.changed) lines.push(`  ${r.index + 1}. ${r.op} は何も変えませんでした`);
    }
    lines.push(`画像 ${assets.length} 枚を入れました。`);
    lines.push(`検査: エラー ${validation.errors.length} 件、警告 ${validation.warnings.length} 件`);
    for (const i of validation.errors) lines.push(issueLine('エラー', i));
    for (const i of validation.warnings) lines.push(issueLine('警告', i));
    lines.push(`${outPath} に書き出しました。`);
    io.out(lines.join('\n'));
  }
  return validation.ok ? 0 : 2;
}

async function apply(io: Io, argv: string[]): Promise<number> {
  const { values, positionals } = parseArgs({
    args: argv,
    allowPositionals: true,
    options: {
      out: { type: 'string' },
      base: { type: 'string' },
      id: { type: 'string' },
      title: { type: 'string' },
      language: { type: 'string' },
      assets: { type: 'string' },
      json: { type: 'boolean', default: false }
    }
  });
  if (positionals.length !== 1) throw new CliError('操作の列の JSON を 1 つ指定してください');
  if (!values.out) throw new CliError('--out で、書き出すファイルを指定してください');
  if (!values.out.toLowerCase().endsWith(BUNDLE_EXT)) throw new CliError(`--out のファイル名は ${BUNDLE_EXT} で終わるようにしてください`);
  if (values.base && (values.id || values.title || values.language)) throw new CliError('--base と、--id・--title・--language は一緒に指定できません');
  if (!values.base && !(values.id && values.title)) throw new CliError('--base で元のマニュアルを指定するか、--id と --title で新しいマニュアルを作ってください');

  const at = (p: string) => resolve(io.cwd, p);
  const proposal = parseProposal(new TextDecoder().decode(await readBytes(at(positionals[0]), '操作の列')));
  const base = values.base ? await readBase(at(values.base)) : { manual: newManual(values.id!, values.title!, values.language), files: new Map<string, Uint8Array>() };
  const assetsDir = values.assets ? at(values.assets) : undefined;

  const result = await applyProposal({
    base: base.manual,
    operations: proposal.operations,
    readAsset: async (path) => {
      // path は "assets/…"。--assets のフォルダーは assets/ に当たるので、先頭の 1 段を外して探す
      const fromDir = assetsDir ? await readOptional(resolve(assetsDir, ...path.split('/').slice(1))) : undefined;
      return fromDir ?? base.files.get(path);
    }
  });
  const outPath = at(values.out);
  if (result.ok) {
    await mkdir(dirname(outPath), { recursive: true });
    await writeFile(outPath, result.bundle);
  }
  return report(io, result, outPath, values.json);
}

function listOperations(io: Io, argv: string[]): number {
  const { values } = parseArgs({ args: argv, options: { json: { type: 'boolean', default: false } } });
  if (values.json) {
    io.out(JSON.stringify(operations.map((o) => ({ name: o.name, description: o.description, returns: o.returns, args: o.args })), null, 2));
    return 0;
  }
  const lines: string[] = [];
  for (const o of operations) {
    lines.push(`${o.name}${o.returns === 'added' ? ' → id' : ''}`);
    lines.push(`  ${o.description}`);
    for (const [name, s] of Object.entries(o.args.properties)) {
      const type = s.enum ? s.enum.map((v) => JSON.stringify(v)).join(' | ') : Array.isArray(s.type) ? s.type.join(' | ') : String(s.type);
      lines.push(`    ${name}${o.args.required.includes(name) ? '' : '?'}: ${type}  ${s.description ?? ''}`);
    }
  }
  io.out(lines.join('\n'));
  return 0;
}

/** コマンドを実行して、終了コードを返す */
export async function run(argv: string[], io: Io): Promise<number> {
  const [command, ...rest] = argv;
  try {
    if (command === 'apply') return await apply(io, rest);
    if (command === 'operations') return listOperations(io, rest);
    if (command === undefined || command === '--help' || command === '-h' || command === 'help') {
      io.out(USAGE);
      return 0;
    }
    throw new CliError(`"${command}" というコマンドはありません`);
  } catch (e) {
    // parseArgs は、知らない引数に ERR_PARSE_ARGS_… の TypeError を投げる
    const known = e instanceof CliError || (e instanceof TypeError && String((e as { code?: string }).code).startsWith('ERR_PARSE_ARGS'));
    if (!known) throw e;
    io.err(`${(e as Error).message}\n\n${USAGE}`);
    return 1;
  }
}
