import { describe, expect, it } from 'vitest';
import { validateManual, type Manual } from '@shuji-bonji/experiential-manual-model';
import * as api from '../src/index';
import {
  addAsset,
  addHotspot,
  addScreen,
  addTopic,
  applyOperation,
  applyOperations,
  checkSchema,
  findOperation,
  newManual,
  operations,
  setTransition,
  type OperationCall
} from '../src/index';

/** screenFlow の Topic と画面 2 枚（a → b）を作る操作の列 */
const SMALL: OperationCall[] = [
  { op: 'addAsset', args: { filename: 'a.png', mediaType: 'image/png' } },
  { op: 'addAsset', args: { filename: 'b.png', mediaType: 'image/png' } },
  { op: 'addTopic', args: { kind: 'screenFlow', title: '流れ' } },
  { op: 'addScreen', args: { topicId: 'topic-1', assetId: 'asset-1', caption: 'A' } },
  { op: 'addScreen', args: { topicId: 'topic-1', assetId: 'asset-2', caption: 'B' } },
  { op: 'addHotspot', args: { topicId: 'topic-1', screenId: 'screen-1', shape: 'rect', coords: [10, 10, 50, 40], label: '次へ' } },
  { op: 'setTransition', args: { topicId: 'topic-1', screenId: 'screen-1', hotspotId: 'hotspot-1', to: 'screen-2' } }
];

function small(): Manual {
  const r = applyOperations(newManual('m-1', 'テスト'), SMALL);
  if (!r.ok) throw new Error(r.reason);
  return r.manual;
}

describe('操作の一覧', () => {
  it('名前は重ならず、どれも ops.ts の同じ名前の関数に対応する', () => {
    const names = operations.map((o) => o.name);
    expect(new Set(names).size).toBe(names.length);
    for (const name of names) expect(typeof (api as Record<string, unknown>)[name], name).toBe('function');
  });

  it('引数の定義は、最上位がオブジェクトで、required の名前が properties にあり、説明を持つ', () => {
    for (const o of operations) {
      expect(o.args.type, o.name).toBe('object');
      expect(o.args.additionalProperties, o.name).toBe(false);
      for (const key of o.args.required) expect(Object.keys(o.args.properties), `${o.name}.${key}`).toContain(key);
      for (const [key, s] of Object.entries(o.args.properties)) expect(s.description, `${o.name}.${key}`).toBeTruthy();
      expect(o.description, o.name).toBeTruthy();
    }
  });

  it('Manual を編集する ops.ts の関数は、すべて一覧にある', () => {
    // Manual を読むだけの関数と、Manual を受け取らない関数
    const readOnly = [
      'collectIds', 'nextId', 'newManual', 'uniquePath', 'assetUsage', 'usedAssetIds', 'normalizeCoords',
      'findBlockPath', 'getScopeRefs', 'findScreen', 'flattenSteps',
      // 入口と一覧
      'applyOperation', 'applyOperations', 'findOperation', 'checkSchema', 'OpError'
    ];
    const fns = Object.entries(api)
      .filter(([name, v]) => typeof v === 'function' && !readOnly.includes(name))
      .map(([name]) => name);
    expect(fns.sort()).toEqual(operations.map((o) => o.name).sort());
  });

  it('JSON にしても欠けない（LLM のツール定義として渡せる）', () => {
    const tools = operations.map((o) => ({ name: o.name, description: o.description, inputSchema: o.args }));
    expect(JSON.parse(JSON.stringify(tools))).toEqual(tools);
  });
});

describe('applyOperation', () => {
  it('位置で引数を渡す関数と、同じ結果になる', () => {
    let m = newManual('m-1', 'テスト');
    m = addAsset(m, { filename: 'a.png', mediaType: 'image/png' }).manual;
    m = addAsset(m, { filename: 'b.png', mediaType: 'image/png' }).manual;
    const t = addTopic(m, 'screenFlow', '流れ');
    const a = addScreen(t.manual, t.id, 'asset-1', 'A');
    const b = addScreen(a.manual, t.id, 'asset-2', 'B');
    const h = addHotspot(b.manual, t.id, a.id, { shape: 'rect', coords: [10, 10, 50, 40], label: '次へ' });
    m = setTransition(h.manual, t.id, a.id, h.id, b.id);
    expect(small()).toEqual(m);
    expect(validateManual(small()).ok).toBe(true);
  });

  it('足す操作は、足したものの id を返す。引数の Manual は書き換えない', () => {
    const before = small();
    const copy = structuredClone(before);
    const r = applyOperation(before, { op: 'addTopic', args: { kind: 'procedure', title: '手順' } });
    expect(r).toMatchObject({ ok: true, id: 'topic-2', changed: true });
    expect(before).toEqual(copy);
  });

  it('無い名前の操作は unknown-operation', () => {
    expect(applyOperation(small(), { op: 'addTopics', args: {} })).toEqual({
      ok: false,
      code: 'unknown-operation',
      reason: '"addTopics" という操作はありません'
    });
  });

  it('引数の名前・型・値が合わないと invalid-arguments で、合わない点をすべて返す', () => {
    const r = applyOperation(small(), { op: 'addTopic', args: { kind: 'flow', name: 'x' } });
    expect(r).toMatchObject({ ok: false, code: 'invalid-arguments' });
    const reason = (r as { reason: string }).reason;
    expect(reason).toContain('args に title がありません');
    expect(reason).toContain('args.kind は "description"・"procedure"・"screenFlow"・"troubleshooting" のいずれかで指定してください');
    expect(reason).toContain('args に name という項目はありません');
    expect(applyOperation(small(), { op: 'moveTopic', args: { topicId: 'topic-1', delta: 0.5 } })).toMatchObject({
      code: 'invalid-arguments',
      reason: 'args.delta は整数で指定してください'
    });
    expect(applyOperation(small(), { op: 'removeTopic' })).toMatchObject({ code: 'invalid-arguments', reason: 'args に topicId がありません' });
  });

  it('対象の id が無いと rejected で、何が見つからないかを返す', () => {
    const m = small();
    expect(applyOperation(m, { op: 'removeTopic', args: { topicId: 'topic-9' } })).toEqual({
      ok: false,
      code: 'rejected',
      reason: 'Topic "topic-9" が見つかりません'
    });
    expect(applyOperation(m, { op: 'addScreen', args: { topicId: 'topic-1', assetId: 'asset-9' } })).toMatchObject({
      code: 'rejected',
      reason: '素材 "asset-9" が見つかりません'
    });
    expect(
      applyOperation(m, { op: 'addHotspot', args: { topicId: 'topic-1', screenId: 'screen-1', shape: 'rect', coords: [1, 1, 1, 5] } })
    ).toMatchObject({ code: 'rejected', reason: '矩形の幅と高さは 1 以上にしてください' });
    expect(
      applyOperation(m, { op: 'addAdmonition', args: { owner: { kind: 'step', topicId: 'topic-1' }, level: 'note', text: 'x' } })
    ).toMatchObject({ code: 'rejected', reason: 'kind が "step" のときは stepId を指定してください' });
  });

  it('失敗ではないが何も変わらない操作は、changed が false になる', () => {
    const m = small();
    expect(applyOperation(m, { op: 'moveTopic', args: { topicId: 'topic-1', delta: -1 } })).toMatchObject({ ok: true, changed: false });
    expect(applyOperation(m, { op: 'moveScreen', args: { topicId: 'topic-1', screenId: 'screen-1', delta: 1 } })).toMatchObject({ ok: true, changed: true });
    expect(applyOperation(m, { op: 'dropBrokenTransitions' })).toMatchObject({ ok: true, changed: false, dropped: 0 });
  });

  it('渡さなかった引数は変えず、空文字を渡した引数は項目を消す', () => {
    let m = small();
    m = (applyOperation(m, { op: 'updateTopic', args: { topicId: 'topic-1', summary: '要約' } }) as { manual: Manual }).manual;
    m = (applyOperation(m, { op: 'updateTopic', args: { topicId: 'topic-1', title: '新しい題名' } }) as { manual: Manual }).manual;
    expect(m.topics[0]).toMatchObject({ title: '新しい題名', summary: '要約' });
    m = (applyOperation(m, { op: 'updateTopic', args: { topicId: 'topic-1', summary: '' } }) as { manual: Manual }).manual;
    expect('summary' in m.topics[0]).toBe(false);
  });

  it('Block は、path でも blockId でも指せる', () => {
    const r = applyOperations(small(), [
      { op: 'addTopic', args: { kind: 'description', title: '説明' } },
      { op: 'addBlock', args: { topicId: 'topic-2', kind: 'section' } },
      { op: 'addBlock', args: { topicId: 'topic-2', kind: 'para', parentBlockId: 'block-1' } },
      { op: 'updateBlock', args: { topicId: 'topic-2', blockId: 'block-2', text: '本文' } },
      { op: 'updateBlock', args: { topicId: 'topic-2', path: [0], title: '見出し' } }
    ]);
    if (!r.ok) throw new Error(r.reason);
    expect(r.manual.topics[1].blocks).toEqual([{ kind: 'section', id: 'block-1', title: '見出し', children: [{ kind: 'para', id: 'block-2', text: '本文' }] }]);
    expect(applyOperation(r.manual, { op: 'removeBlock', args: { topicId: 'topic-2' } })).toMatchObject({
      code: 'rejected',
      reason: 'path か blockId のどちらかを指定してください'
    });
    expect(applyOperation(r.manual, { op: 'removeBlock', args: { topicId: 'topic-2', blockId: 'block-9' } })).toMatchObject({
      code: 'rejected',
      reason: 'Block "block-9" が見つかりません'
    });
  });
});

describe('applyOperations', () => {
  it('1 件ごとに、足したものの id と、変わったかどうかを返す', () => {
    const r = applyOperations(newManual('m-1', 'テスト'), SMALL);
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.reports.map((x) => x.id)).toEqual(['asset-1', 'asset-2', 'topic-1', 'screen-1', 'screen-2', 'hotspot-1', undefined]);
    expect(r.reports.every((x) => x.changed)).toBe(true);
  });

  it('途中で失敗したら、そこで止めて、位置と理由を返す（途中までの Manual は返さない）', () => {
    const r = applyOperations(newManual('m-1', 'テスト'), [
      { op: 'addTopic', args: { kind: 'procedure', title: '手順' } },
      { op: 'addStep', args: { topicId: 'topic-2', text: '作業する' } },
      { op: 'addStep', args: { topicId: 'topic-1', text: '届かない' } }
    ]);
    expect(r).toEqual({
      ok: false,
      index: 1,
      op: 'addStep',
      code: 'rejected',
      reason: 'Topic "topic-2" が見つかりません',
      reports: [{ index: 0, op: 'addTopic', changed: true, id: 'topic-1' }]
    });
  });

  it('すべての操作を、名前付きの引数で 1 回以上適用できる', () => {
    const T = 'topic-1'; // screenFlow
    const P = 'topic-2'; // procedure
    const Q = 'topic-3'; // troubleshooting
    const D = 'topic-4'; // description
    const calls: OperationCall[] = [
      ...SMALL,
      { op: 'updateManual', args: { title: '券売機', description: '説明', versionNumber: '1.1', versionDate: '2026-12-27', language: 'ja' } },
      { op: 'addTopic', args: { kind: 'procedure', title: '手順' } },
      { op: 'addTopic', args: { kind: 'troubleshooting', title: '困ったとき' } },
      { op: 'addTopic', args: { kind: 'description', title: '説明' } },
      { op: 'addTopic', args: { kind: 'description', title: '消す Topic' } },
      { op: 'updateTopic', args: { topicId: D, title: '概要', summary: '要約', kind: 'description' } },
      { op: 'moveTopic', args: { topicId: 'topic-5', delta: -1 } },
      { op: 'removeTopic', args: { topicId: 'topic-5' } },
      // 素材
      { op: 'addAsset', args: { filename: 'assets/c.png', mediaType: 'image/png', alt: 'C', hash: 'sha256:00', width: 800, height: 600 } },
      { op: 'addAsset', args: { filename: 'assets/unused.png' } },
      { op: 'addAsset', args: { filename: 'assets/gone.png' } },
      { op: 'updateAsset', args: { assetId: 'asset-3', alt: '画面 C', credit: '撮影: 開発チーム' } },
      { op: 'updateAssetSource', args: { assetId: 'asset-3', path: 'assets/c2.png', width: 400, height: 300, data: null } },
      { op: 'removeAsset', args: { assetId: 'asset-5' } },
      { op: 'removeUnusedAssets' },
      { op: 'addAsset', args: { filename: 'assets/c.png', width: 800, height: 600 } },
      // 画面
      { op: 'addScreen', args: { topicId: T, assetId: 'asset-3', caption: 'C' } },
      { op: 'addScreen', args: { topicId: T, assetId: 'asset-3' } },
      { op: 'updateScreen', args: { topicId: T, screenId: 'screen-3', caption: '完了', description: '終わりの画面', assetId: 'asset-3' } },
      { op: 'setStartScreen', args: { topicId: T, screenId: 'screen-1' } },
      { op: 'moveScreen', args: { topicId: T, screenId: 'screen-4', delta: -1 } },
      { op: 'removeScreen', args: { topicId: T, screenId: 'screen-4' } },
      // ホットスポット
      { op: 'addHotspot', args: { topicId: T, screenId: 'screen-2', shape: 'circle', coords: [100, 100, 20], action: 'press' } },
      { op: 'addHotspot', args: { topicId: T, screenId: 'screen-2', shape: 'poly', coords: [0, 0, 10, 0, 10, 10] } },
      { op: 'updateHotspot', args: { topicId: T, screenId: 'screen-2', hotspotId: 'hotspot-2', label: '完了', action: 'press', coords: [120, 120, 30] } },
      { op: 'moveHotspot', args: { topicId: T, screenId: 'screen-2', hotspotId: 'hotspot-2', dx: 5, dy: -5 } },
      { op: 'scaleHotspots', args: { topicId: T, screenId: 'screen-2', sx: 2, sy: 2 } },
      { op: 'removeHotspot', args: { topicId: T, screenId: 'screen-2', hotspotId: 'hotspot-3' } },
      { op: 'setTransition', args: { topicId: T, screenId: 'screen-2', hotspotId: 'hotspot-2', to: 'screen-9', label: '進む', condition: '入金済み' } },
      { op: 'dropBrokenTransitions' },
      { op: 'setTransition', args: { topicId: T, screenId: 'screen-2', hotspotId: 'hotspot-2', to: 'screen-3' } },
      // 手順
      { op: 'addStep', args: { topicId: P, text: '電源を入れる' } },
      { op: 'addStep', args: { topicId: P, text: '画面を確かめる' } },
      { op: 'addStep', args: { topicId: P, text: '子の手順', parentStepId: 'step-1' } },
      { op: 'insertStepAfter', args: { topicId: P, stepId: 'step-1', text: '待つ' } },
      { op: 'updateStep', args: { topicId: P, stepId: 'step-1', text: '電源を入れます', expected: 'ランプが点く', targetRef: 'hotspot-1' } },
      { op: 'moveStep', args: { topicId: P, stepId: 'step-2', delta: -1 } },
      { op: 'indentStep', args: { topicId: P, stepId: 'step-1' } },
      { op: 'outdentStep', args: { topicId: P, stepId: 'step-1' } },
      { op: 'setStepAssets', args: { topicId: P, stepId: 'step-1', assetIds: ['asset-1'] } },
      { op: 'addStepAsset', args: { topicId: P, stepId: 'step-1', assetId: 'asset-2' } },
      { op: 'addStepBranch', args: { topicId: P, stepId: 'step-1', to: 'step-2', condition: '点かないとき' } },
      { op: 'addStepBranch', args: { topicId: P, stepId: 'step-1', to: 'step-4' } },
      { op: 'updateStepBranch', args: { topicId: P, stepId: 'step-1', index: 0, to: 'step-4', condition: '' } },
      { op: 'removeStepBranch', args: { topicId: P, stepId: 'step-1', index: 1 } },
      { op: 'removeStep', args: { topicId: P, stepId: 'step-3' } },
      // 困ったとき
      { op: 'addStep', args: { topicId: Q, text: '確かめる' } },
      { op: 'addStep', args: { topicId: Q, text: '対処する' } },
      { op: 'updateStep', args: { topicId: Q, stepId: 'step-3', question: 'ランプは点いていますか' } },
      { op: 'addAnswer', args: { topicId: Q, stepId: 'step-3', text: 'はい', to: 'step-5' } },
      { op: 'addAnswer', args: { topicId: Q, stepId: 'step-3', text: 'いいえ', to: 'step-5' } },
      { op: 'addAnswer', args: { topicId: Q, stepId: 'step-3', text: '分からない', to: 'step-5' } },
      { op: 'updateAnswer', args: { topicId: Q, stepId: 'step-3', index: 1, text: 'いいえ（消えている）', to: 'step-5', condition: '夜間' } },
      { op: 'moveAnswer', args: { topicId: Q, stepId: 'step-3', index: 2, delta: -1 } },
      { op: 'removeAnswer', args: { topicId: Q, stepId: 'step-3', index: 1 } },
      // 説明
      { op: 'addBlock', args: { topicId: D, kind: 'section' } },
      { op: 'addBlock', args: { topicId: D, kind: 'para', parentPath: [0] } },
      { op: 'addBlock', args: { topicId: D, kind: 'list', index: 0 } },
      { op: 'addBlock', args: { topicId: D, kind: 'table' } },
      { op: 'addBlock', args: { topicId: D, kind: 'figure' } },
      { op: 'addBlock', args: { topicId: D, kind: 'admonition' } },
      { op: 'updateBlock', args: { topicId: D, blockId: 'block-1', title: 'はじめに' } },
      { op: 'updateBlock', args: { topicId: D, blockId: 'block-2', text: '本文です。' } },
      { op: 'updateBlock', args: { topicId: D, blockId: 'block-3', items: ['一', '二'], ordered: true } },
      { op: 'updateBlock', args: { topicId: D, blockId: 'block-4', rows: [['項目', '値'], ['幅', '800']] } },
      { op: 'updateBlock', args: { topicId: D, blockId: 'block-5', assetId: 'asset-1', title: '図 1' } },
      { op: 'updateBlock', args: { topicId: D, blockId: 'block-6', level: 'caution', text: '熱くなります' } },
      { op: 'moveBlock', args: { topicId: D, blockId: 'block-3', delta: 1 } },
      { op: 'removeBlock', args: { topicId: D, path: [3] } },
      // 注意書き
      { op: 'addAdmonition', args: { owner: { kind: 'step', topicId: P, stepId: 'step-1' }, level: 'warning', text: '感電に注意' } },
      { op: 'addAdmonition', args: { owner: { kind: 'screen', topicId: T, screenId: 'screen-1' }, level: 'note', text: '補足' } },
      { op: 'addAdmonition', args: { owner: { kind: 'screen', topicId: T, screenId: 'screen-1' }, level: 'note', text: '消す' } },
      { op: 'updateAdmonition', args: { owner: { kind: 'screen', topicId: T, screenId: 'screen-1' }, index: 0, level: 'caution', text: '注意' } },
      { op: 'removeAdmonition', args: { owner: { kind: 'screen', topicId: T, screenId: 'screen-1' }, index: 1 } },
      // 適用範囲
      { op: 'addScope', args: { property: 'model', values: ['MV-50'], displayText: 'MV-50' } },
      { op: 'addScope', args: { property: 'model', values: ['MV-60'], displayText: 'MV-60' } },
      { op: 'updateScope', args: { scopeId: 'scope-1', property: 'model', values: ['MV-50', 'MV-55'], displayText: 'MV-50 系' } },
      { op: 'setScopeRef', args: { target: { kind: 'topic', topicId: T }, scopeId: 'scope-1', on: true } },
      { op: 'setScopeRef', args: { target: { kind: 'step', topicId: P, stepId: 'step-1' }, scopeId: 'scope-1', on: true } },
      { op: 'setScopeRef', args: { target: { kind: 'screen', topicId: T, screenId: 'screen-1' }, scopeId: 'scope-1', on: true } },
      { op: 'setScopeRef', args: { target: { kind: 'block', topicId: D, blockId: 'block-1' }, scopeId: 'scope-1', on: true } },
      { op: 'setScopeRef', args: { target: { kind: 'topic', topicId: T }, scopeId: 'scope-1', on: false } },
      { op: 'removeScope', args: { scopeId: 'scope-2' } },
      // 目次のまとまり
      { op: 'addTopicGroup', args: { title: 'はじめに' } },
      { op: 'addTopicGroup', args: { title: '使い方' } },
      { op: 'addTopicGroup', args: { title: '消す' } },
      { op: 'updateTopicGroup', args: { groupId: 'group-2', title: '操作' } },
      { op: 'setTopicGroup', args: { topicId: T, groupId: 'group-1' } },
      { op: 'setTopicGroup', args: { topicId: P, groupId: 'group-1' } },
      { op: 'setTopicGroup', args: { topicId: D, groupId: 'group-2' } },
      { op: 'setTopicGroup', args: { topicId: D, groupId: null } },
      { op: 'setTopicGroup', args: { topicId: D, groupId: 'group-2' } },
      { op: 'addTopic', args: { kind: 'description', title: 'まとまりに足す', groupId: 'group-2' } },
      { op: 'moveTopic', args: { topicId: P, delta: -1 } },
      { op: 'moveTopicGroup', args: { groupId: 'group-2', delta: -1 } },
      { op: 'removeTopicGroup', args: { groupId: 'group-3' } }
    ];
    const r = applyOperations(newManual('m-1', 'テスト'), calls);
    if (!r.ok) throw new Error(`${r.index} 番目の ${r.op}: ${r.reason}`);
    expect([...new Set(calls.map((c) => c.op))].sort()).toEqual(operations.map((o) => o.name).sort());
    const check = validateManual(r.manual);
    expect(check.errors).toEqual([]);
    expect(r.manual).toMatchSnapshot();
  });
});

describe('checkSchema', () => {
  it('入れ子の配列とオブジェクトの中も確かめる', () => {
    const def = findOperation('updateBlock')!;
    expect(checkSchema(def.args, { topicId: 't', rows: [['a'], ['b', 1]] }, 'args')).toEqual(['args.rows[1][1] は文字列で指定してください']);
    expect(checkSchema(def.args, { topicId: 't', path: [] }, 'args')).toEqual(['args.path は 1 個以上の要素が必要です']);
    const scale = findOperation('scaleHotspots')!;
    expect(checkSchema(scale.args, { topicId: 't', screenId: 's', sx: 0, sy: 1 }, 'args')).toEqual(['args.sx は 0 より大きい数で指定してください']);
    const tr = findOperation('setTransition')!;
    expect(checkSchema(tr.args, { topicId: 't', screenId: 's', hotspotId: 'h', to: null }, 'args')).toEqual([]);
    expect(checkSchema(tr.args, { topicId: 't', screenId: 's', hotspotId: 'h', to: 1 }, 'args')).toEqual(['args.to は文字列かnullで指定してください']);
  });
});
