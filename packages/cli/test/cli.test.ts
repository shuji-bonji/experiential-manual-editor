import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { validateManual, type Manual } from '@shuji-bonji/experiential-manual-model';
import { newManual, operations } from '@shuji-bonji/experiential-manual-ops';
import { makePng } from '../../../e2e/png';
import { CliError, applyProposal, parseProposal } from '../src/apply';
import { checkBundle, unzip } from '../src/editor-lib';
import { imageInfo } from '../src/image-info';
import { run } from '../src/main';

/** 画面 2 枚（top → done）の、画面の流れの Topic を作る操作の列 */
const PROPOSAL = {
  source: 'cli.test',
  createdAt: '2026-12-27T03:00:00+09:00',
  operations: [
    { op: 'addAsset', args: { filename: 'assets/top.png', alt: '最初の画面' } },
    { op: 'addAsset', args: { filename: 'assets/done.png', alt: '完了の画面' } },
    { op: 'addTopic', args: { kind: 'screenFlow', title: '切符を買う' } },
    { op: 'addScreen', args: { topicId: 'topic-1', assetId: 'asset-1', caption: '最初の画面' } },
    { op: 'addScreen', args: { topicId: 'topic-1', assetId: 'asset-2', caption: '完了の画面' } },
    { op: 'addHotspot', args: { topicId: 'topic-1', screenId: 'screen-1', shape: 'rect', coords: [10, 10, 110, 60], label: '購入' } },
    { op: 'setTransition', args: { topicId: 'topic-1', screenId: 'screen-1', hotspotId: 'hotspot-1', to: 'screen-2' } }
  ]
};

const TOP = new Uint8Array(makePng(320, 240));
const DONE = new Uint8Array(makePng(200, 100));
const IMAGES: Record<string, Uint8Array> = { 'assets/top.png': TOP, 'assets/done.png': DONE };

async function openBundle(bytes: Uint8Array): Promise<{ manual: Manual; files: Record<string, Uint8Array> }> {
  const check = checkBundle(await unzip(bytes));
  if (!check.ok) throw new Error(`.emanual の構成が違います: ${check.reason}`);
  return {
    manual: JSON.parse(new TextDecoder().decode(check.parts.manual.data)) as Manual,
    files: Object.fromEntries(check.parts.files.map((f) => [f.path, f.data]))
  };
}

describe('imageInfo', () => {
  it('PNG・GIF・JPEG・WebP の幅と高さを読む。画像でなければ undefined', () => {
    expect(imageInfo(TOP)).toEqual({ mediaType: 'image/png', width: 320, height: 240 });
    const gif = new Uint8Array([0x47, 0x49, 0x46, 0x38, 0x39, 0x61, 0x40, 0x01, 0xf0, 0x00]);
    expect(imageInfo(gif)).toEqual({ mediaType: 'image/gif', width: 320, height: 240 });
    // SOI、APP0（長さ 4）、SOF0（高さ 240、幅 320）
    const jpeg = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0x00, 0x04, 0x00, 0x00, 0xff, 0xc0, 0x00, 0x11, 0x08, 0x00, 0xf0, 0x01, 0x40, 0x03, 0x00, 0x00]);
    expect(imageInfo(jpeg)).toEqual({ mediaType: 'image/jpeg', width: 320, height: 240 });
    const webp = new Uint8Array(30);
    webp.set(new TextEncoder().encode('RIFF'), 0);
    webp.set(new TextEncoder().encode('WEBPVP8X'), 8);
    webp.set([0x3f, 0x01, 0x00, 0xef, 0x00, 0x00], 24); // 幅 - 1 = 319、高さ - 1 = 239
    expect(imageInfo(webp)).toEqual({ mediaType: 'image/webp', width: 320, height: 240 });
    expect(imageInfo(new TextEncoder().encode('画像ではありません'))).toBeUndefined();
  });
});

describe('parseProposal', () => {
  it('operations が配列でない、op が無い、args がオブジェクトでないものは受け付けない', () => {
    expect(parseProposal(JSON.stringify(PROPOSAL)).operations).toHaveLength(7);
    expect(() => parseProposal('{')).toThrow(CliError);
    expect(() => parseProposal('{"operations": {}}')).toThrow('配列の operations がありません');
    expect(() => parseProposal('{"operations": [{"args": {}}]}')).toThrow('operations[0] に、文字列の op がありません');
    expect(() => parseProposal('{"operations": [{"op": "addTopic", "args": []}]}')).toThrow('operations[0].args がオブジェクトではありません');
  });
});

describe('applyProposal', () => {
  const read = async (path: string) => IMAGES[path];

  it('操作を適用し、画像を入れた .emanual を作る。画像から分かる項目を Manual に書く', async () => {
    const r = await applyProposal({ base: newManual('kenbaiki', '券売機'), operations: PROPOSAL.operations, readAsset: read });
    if (!r.ok) throw new Error(JSON.stringify(r.failure));
    expect(r.assets).toEqual(['assets/done.png', 'assets/top.png']);
    expect(r.validation).toEqual({ ok: true, errors: [], warnings: [] });
    const opened = await openBundle(r.bundle);
    expect(opened.manual).toEqual(r.manual);
    expect(validateManual(opened.manual).ok).toBe(true);
    expect(opened.files['assets/top.png']).toEqual(TOP);
    expect(opened.manual.assets?.[0].source).toMatchObject({ path: 'assets/top.png', mediaType: 'image/png', width: 320, height: 240 });
    expect(opened.manual.assets?.[0].source.hash).toMatch(/^sha256:[0-9a-f]{64}$/);
    expect(opened.manual.assets?.[1].source).toMatchObject({ width: 200, height: 100 });
  });

  it('操作が 1 つでも失敗したら、何も作らない', async () => {
    const operations = [...PROPOSAL.operations, { op: 'addStep', args: { topicId: 'topic-9', text: 'x' } }];
    const r = await applyProposal({ base: newManual('m', 't'), operations, readAsset: read });
    expect(r).toMatchObject({
      ok: false,
      failure: { stage: 'operations', index: 7, op: 'addStep', code: 'rejected', reason: 'Topic "topic-9" が見つかりません' }
    });
    expect('bundle' in r).toBe(false);
  });

  it('画像が見つからない、パスが assets/ の下に無い、のどちらでも何も作らない', async () => {
    const operations = [...PROPOSAL.operations, { op: 'addAsset', args: { filename: 'assets/none.png' } }, { op: 'addAsset', args: { filename: 'img/x.png' } }];
    const r = await applyProposal({ base: newManual('m', 't'), operations, readAsset: read });
    expect(r).toMatchObject({ ok: false, failure: { stage: 'assets', missing: ['assets/none.png'], outside: ['img/x.png'] } });
  });

  it('検査のエラーがあっても .emanual は作り、エラーを場所と日本語の文で返す', async () => {
    const operations = [...PROPOSAL.operations, { op: 'setTransition', args: { topicId: 'topic-1', screenId: 'screen-1', hotspotId: 'hotspot-1', to: 'screen-9' } }];
    const r = await applyProposal({ base: newManual('m', 't'), operations, readAsset: read });
    if (!r.ok) throw new Error(JSON.stringify(r.failure));
    expect(r.validation.ok).toBe(false);
    expect(r.validation.errors[0]).toMatchObject({
      message: 'transition target "screen-9" is not a screen or step id',
      where: ['切符を買う', '最初の画面', '購入']
    });
    expect(r.validation.errors[0].text).not.toBe(r.validation.errors[0].message);
    expect(r.bundle.length).toBeGreaterThan(0);
  });
});

describe('emanual（コマンド）', () => {
  let dir: string;
  let out: string[];
  let err: string[];
  const io = () => ({ cwd: dir, out: (t: string) => out.push(t), err: (t: string) => err.push(t) });

  beforeEach(async () => {
    dir = await mkdtemp(join(tmpdir(), 'emanual-cli-'));
    out = [];
    err = [];
    await mkdir(join(dir, 'shots'));
    await writeFile(join(dir, 'shots', 'top.png'), TOP);
    await writeFile(join(dir, 'shots', 'done.png'), DONE);
    await writeFile(join(dir, 'ops.json'), JSON.stringify(PROPOSAL));
  });
  afterEach(async () => {
    await rm(dir, { recursive: true, force: true });
  });

  it('apply: 新しいマニュアルを作って .emanual を書き出し、結果を JSON で出す', async () => {
    const code = await run(['apply', 'ops.json', '--id', 'kenbaiki', '--title', '券売機', '--assets', 'shots', '--out', 'out/kenbaiki.emanual', '--json'], io());
    expect(err).toEqual([]);
    expect(code).toBe(0);
    const result = JSON.parse(out[0]);
    expect(result).toMatchObject({ ok: true, written: true, out: join(dir, 'out', 'kenbaiki.emanual'), assets: ['assets/done.png', 'assets/top.png'] });
    expect(result.operations[2]).toEqual({ index: 2, op: 'addTopic', changed: true, id: 'topic-1' });
    const opened = await openBundle(new Uint8Array(await readFile(join(dir, 'out', 'kenbaiki.emanual'))));
    expect(opened.manual).toMatchObject({ id: 'kenbaiki', title: '券売機', language: 'ja' });
    expect(Object.keys(opened.files).sort()).toEqual(['assets/done.png', 'assets/top.png']);
  });

  it('apply: --base の .emanual に操作を足せる。画像は元の .emanual の中から読む', async () => {
    await run(['apply', 'ops.json', '--id', 'k', '--title', '券売機', '--assets', 'shots', '--out', 'v1.emanual'], io());
    await writeFile(join(dir, 'more.json'), JSON.stringify({ operations: [{ op: 'updateTopic', args: { topicId: 'topic-1', summary: '切符を 1 枚買う流れ' } }] }));
    const code = await run(['apply', 'more.json', '--base', 'v1.emanual', '--out', 'v2.emanual'], io());
    expect(err).toEqual([]);
    expect(code).toBe(0);
    expect(out[1]).toContain('操作 1 件を適用しました。');
    expect(out[1]).toContain('画像 2 枚を入れました。');
    const opened = await openBundle(new Uint8Array(await readFile(join(dir, 'v2.emanual'))));
    expect(opened.manual.topics[0].summary).toBe('切符を 1 枚買う流れ');
    expect(opened.files['assets/top.png']).toEqual(TOP);
  });

  it('apply: 操作が失敗すると、理由を出して終了コード 1。ファイルは書き出さない', async () => {
    await writeFile(join(dir, 'bad.json'), JSON.stringify({ operations: [{ op: 'addTopic', args: { kind: 'flow', title: 'x' } }] }));
    const code = await run(['apply', 'bad.json', '--id', 'k', '--title', 't', '--out', 'bad.emanual'], io());
    expect(code).toBe(1);
    expect(err[0]).toContain('1 番目の操作 addTopic を適用できません: args.kind は');
    expect(err[0]).toContain('何も書き出していません。');
    await expect(readFile(join(dir, 'bad.emanual'))).rejects.toThrow();
  });

  it('apply: 検査のエラーがあると、書き出したうえで終了コード 2', async () => {
    await writeFile(join(dir, 'broken.json'), JSON.stringify({ operations: [{ op: 'addTopic', args: { kind: 'screenFlow', title: '' } }] }));
    const code = await run(['apply', 'broken.json', '--id', 'k', '--title', 't', '--out', 'broken.emanual'], io());
    expect(code).toBe(2);
    expect(out[0]).toMatch(/検査: エラー [1-9]\d* 件/);
    expect((await readFile(join(dir, 'broken.emanual'))).length).toBeGreaterThan(0);
  });

  it('apply: 引数が足りないときは、理由と使い方を出して終了コード 1', async () => {
    expect(await run(['apply', 'ops.json', '--out', 'x.emanual'], io())).toBe(1);
    expect(err[0]).toContain('--base で元のマニュアルを指定するか、--id と --title で新しいマニュアルを作ってください');
    expect(await run(['apply', 'ops.json', '--id', 'k', '--title', 't', '--out', 'x.zip'], io())).toBe(1);
    expect(err[1]).toContain('--out のファイル名は .emanual で終わるようにしてください');
    expect(await run(['apply', 'none.json', '--id', 'k', '--title', 't', '--out', 'x.emanual'], io())).toBe(1);
    expect(err[2]).toContain('操作の列を読めません');
    expect(await run(['apply', 'ops.json', '--unknown'], io())).toBe(1);
    expect(await run(['publish'], io())).toBe(1);
    expect(err[4]).toContain('"publish" というコマンドはありません');
  });

  it('operations: 操作の一覧を、JSON と文で出す', async () => {
    expect(await run(['operations', '--json'], io())).toBe(0);
    const list = JSON.parse(out[0]);
    expect(list.map((o: { name: string }) => o.name)).toEqual(operations.map((o) => o.name));
    expect(list[0]).toHaveProperty('args.properties');
    expect(await run(['operations'], io())).toBe(0);
    expect(out[1]).toContain('addTopic → id');
    expect(out[1]).toContain('    kind: "description" | "procedure" | "screenFlow" | "troubleshooting"');
    expect(out[1]).toContain('    caption?: string');
  });
});

describe('見本（examples/kenbaiki）', () => {
  it('README のコマンドのとおりに、リポジトリのルートから実行できる', async () => {
    const root = new URL('../../../', import.meta.url).pathname;
    const dir = await mkdtemp(join(tmpdir(), 'emanual-example-'));
    const out: string[] = [];
    const outFile = join(dir, 'kenbaiki.emanual');
    const code = await run(
      ['apply', 'packages/cli/examples/kenbaiki/ops.json', '--id', 'kenbaiki', '--title', '券売機', '--assets', 'packages/player/demo/img', '--out', outFile, '--json'],
      { cwd: root, out: (t) => out.push(t), err: (t) => out.push(t) }
    );
    expect(out.join('\n')).toContain('"written": true');
    expect(code).toBe(0);
    expect(JSON.parse(out[0]).validation).toEqual({ ok: true, errors: [], warnings: [] });
    const opened = await openBundle(new Uint8Array(await readFile(outFile)));
    expect(opened.manual.topics.map((t) => t.title)).toEqual(['乗換案内からきっぷを買う', '前面扉を開ける（係員）']);
    expect(Object.keys(opened.files).sort()).toEqual(['assets/door.png', 'assets/payment.png', 'assets/station.png', 'assets/top.png']);
    await rm(dir, { recursive: true, force: true });
  });
});

describe('ヘルプ（help/ops.json）', () => {
  it('npm run help:build のとおりに、リポジトリのルートから実行できる。検査のエラーと警告が無い', async () => {
    const root = new URL('../../../', import.meta.url).pathname;
    const dir = await mkdtemp(join(tmpdir(), 'emanual-help-'));
    const out: string[] = [];
    const outFile = join(dir, 'help.emanual');
    const code = await run(
      ['apply', 'help/ops.json', '--id', 'experiential-manual-editor-help', '--title', 'Experiential Manual Editor の使い方', '--assets', 'static/help/assets', '--out', outFile, '--json'],
      { cwd: root, out: (t) => out.push(t), err: (t) => out.push(t) }
    );
    expect(out.join('\n')).toContain('"written": true');
    expect(code).toBe(0);
    const result = JSON.parse(out[0]);
    expect(result.validation).toEqual({ ok: true, errors: [], warnings: [] });
    // 何も変えなかった操作があれば、操作が付ける id の数え方がずれている
    expect(result.operations.filter((o: { changed: boolean }) => !o.changed)).toEqual([]);
    const opened = await openBundle(new Uint8Array(await readFile(outFile)));
    expect(opened.manual.topics).toHaveLength(60);
    expect(opened.manual.topicGroups).toHaveLength(9);
    expect(opened.manual.topics.map((t) => t.title)).toContain('ホットスポットを描く');
    expect(opened.manual.topics.map((t) => t.title)).toContain('ホットスポットを描く（手順）');
    await rm(dir, { recursive: true, force: true });
    // 操作が 2,800 個ほど、画像が 180 枚ほどあり、既定の 5 秒では終わらない
  }, 60_000);
});
