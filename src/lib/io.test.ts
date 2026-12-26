import { describe, expect, it } from 'vitest';
import { validateManual, type Manual } from '@shuji-bonji/experiential-manual-model';
import { parseManualText, serializeManual } from './io';
import {
  addAdmonition,
  addAsset,
  addHotspot,
  addScope,
  addScreen,
  addStep,
  addTopic,
  setScopeRef,
  setTransition,
  updateHotspot
} from '@shuji-bonji/experiential-manual-ops';
import { locateIssue } from './issues';
import { loadKenbaiki, loadLegacyText } from './fixtures';

describe('保存した JSON が validateManual を通る', () => {
  it('券売機の例を読み込み、編集して、保存して、もう一度読んでも通る', () => {
    const { manual: loaded, kind } = parseManualText(JSON.stringify(loadKenbaiki()));
    expect(kind).toBe('manual');
    expect(validateManual(loaded).ok).toBe(true);

    // 編集: Topic・素材・画面・ホットスポット・遷移・Scope・手順・注意書き
    let m: Manual = loaded;
    const flow = addTopic(m, 'screenFlow', '払い戻し');
    m = flow.manual;
    const a1 = addAsset(m, { filename: 'refund1.png', mediaType: 'image/png', hash: 'sha256:00' });
    const a2 = addAsset(a1.manual, { filename: 'refund2.png', mediaType: 'image/png' });
    m = a2.manual;
    const s1 = addScreen(m, flow.id, a1.id, 'STEP1');
    const s2 = addScreen(s1.manual, flow.id, a2.id, 'STEP2');
    m = s2.manual;
    const h = addHotspot(m, flow.id, s1.id, { shape: 'rect', coords: [800, 100, 900, 200], label: '払い戻し' });
    m = setTransition(h.manual, flow.id, s1.id, h.id, s2.id);
    const c = addHotspot(m, flow.id, s2.id, { shape: 'circle', coords: [100, 100, 40], label: '戻る' });
    m = setTransition(c.manual, flow.id, s2.id, c.id, 'scr-top'); // 別 Topic の画面へ
    m = updateHotspot(m, flow.id, s2.id, c.id, { action: 'press' });
    const sc = addScope(m, { property: 'model', values: ['MV-70'], displayText: 'MV-70' });
    m = setScopeRef(sc.manual, { kind: 'screen', topicId: flow.id, screenId: s1.id }, sc.id, true);
    const proc = addTopic(m, 'procedure', '用紙を補充する');
    m = addStep(proc.manual, proc.id, '扉を開ける').manual;
    m = addStep(m, proc.id, '鍵を回す', 'step-' + 1).manual;
    m = addAdmonition(m, { kind: 'step', topicId: proc.id, stepId: 'step-1' }, 'warning', '電源を切る');

    const text = serializeManual(m);
    expect(text.endsWith('\n')).toBe(true);
    const again = parseManualText(text).manual;
    const r = validateManual(again);
    expect(r.errors).toEqual([]);
    expect(again).toEqual(m);
  });

  it('画像を埋め込む保存でも通り、data に data URL が入り、path のファイル名は残る', () => {
    let m = addAsset(addTopic(loadKenbaiki(), 'description', 'x').manual, { filename: 'p.png' });
    const id = m.id;
    const out = serializeManual(m.manual, { [id]: 'data:image/png;base64,AAAA' });
    const back = parseManualText(out).manual;
    expect(back.assets?.find((a) => a.id === id)?.source).toMatchObject({
      path: 'p.png',
      data: 'data:image/png;base64,AAAA',
      mediaType: 'image/png'
    });
    expect(validateManual(back).errors).toEqual([]);
    // 埋め込まない保存では data が入らない
    expect(serializeManual(m.manual)).not.toContain('"data"');
    expect(serializeManual(m.manual)).toContain('"path": "p.png"');
  });
});

describe('2021 年の JSON を読む', () => {
  it('fromLegacyJson で変換し、警告を返す', () => {
    const r = parseManualText(loadLegacyText(), { newId: () => 'fixed-id', title: '旧作' });
    expect(r.kind).toBe('legacy');
    expect(r.manual.id).toBe('fixed-id');
    expect(r.manual.title).toBe('旧作');
    expect(r.manual.topics.length).toBeGreaterThan(0);
    // rect の coords に 5 つ目の値が付いた button が 2 件ある
    expect(r.warnings.length).toBeGreaterThanOrEqual(2);
    const v = validateManual(r.manual);
    expect(v.errors).toEqual([]);
  });

  it('manual-model でも 2021 年の形でもない JSON は例外にする', () => {
    expect(() => parseManualText('{"a":1}')).toThrow(/topics/);
    expect(() => parseManualText('[1]')).toThrow();
    expect(() => parseManualText('{')).toThrow(/JSON として読めません/);
  });

  it('壊れた manual-model の JSON も開ける（検査で直すため）', () => {
    const r = parseManualText('{"id":"x","title":"t","topics":[{"id":"a","kind":"bad","title":"t"}]}');
    expect(validateManual(r.manual).ok).toBe(false);
  });
});

describe('検査の場所から画面上の場所を求める', () => {
  const m = loadKenbaiki();
  it('ホットスポットの遷移先', () => {
    expect(locateIssue(m, '/topics/1/screens/1/hotspots/0/transition/to')).toEqual({
      topicId: 'topic-buy',
      screenId: 'scr-station',
      hotspotId: 'hs-station-next',
      area: 'topic'
    });
  });
  it('入れ子の手順', () => {
    expect(locateIssue(m, '/topics/2/steps/0/children/1/text')).toMatchObject({
      topicId: 'topic-open-door',
      stepId: m.topics[2].steps![0].children![1].id
    });
  });
  it('適用範囲とマニュアル自体は manual、素材は assets（素材の id も分かる）', () => {
    expect(locateIssue(m, '/scopes').area).toBe('manual');
    expect(locateIssue(m, '/scopes', 'scope "sc-mv50" is not used')).toMatchObject({ area: 'manual', scopeId: 'sc-mv50' });
    expect(locateIssue(m, '/assets/0/source')).toEqual({ area: 'assets', assetId: m.assets![0].id });
    expect(locateIssue(m, '/assets', 'asset "img-top" is not used')).toEqual({ area: 'assets', assetId: 'img-top' });
    expect(locateIssue(m, '').area).toBe('manual');
  });
  it('到達できない画面の警告（/topics/N/screens）は、文の中の id から画面を求める', () => {
    const topicIndex = m.topics.findIndex((t) => t.kind === 'screenFlow');
    const topic = m.topics[topicIndex];
    const last = topic.screens![topic.screens!.length - 1];
    expect(locateIssue(m, `/topics/${topicIndex}/screens`, `screen "${last.id}" cannot be reached from "${topic.startScreenRef}"`)).toEqual({
      area: 'topic',
      topicId: topic.id,
      screenId: last.id
    });
  });
});

describe('model 0.3.0〜0.5.0 の項目', () => {
  it('入力欄の無い項目を持つ JSON を読み、編集して書き出しても、その項目が残る', () => {
    const source: Manual = {
      id: 'm',
      title: 'x',
      version: { number: '1.0' },
      language: 'ja',
      assets: [{ id: 'asset-1', kind: 'image', source: { path: 'assets/a.png' } }],
      topics: [
        {
          id: 'topic-1',
          kind: 'procedure',
          title: '交換する',
          steps: [{ id: 'step-1', text: '外す' }],
          prerequisites: {
            conditions: [{ text: '電源を切ってある', topicRef: 'topic-2' }],
            personnel: [{ role: '操作員', count: 2 }],
            references: [{ title: '取扱説明書', code: 'TM-1' }],
            equipment: [{ name: 'ドライバー', quantity: '1' }],
            supplies: [{ name: '洗浄液', quantity: '1', unit: 'L', natoStockNumber: '6850-00-181-7933' }],
            spares: [{ name: 'フィルター', partNumber: 'F-100', manufacturerCode: 'K0001' }],
            safety: [{ level: 'warning', title: '感電', text: '電源を切ってから作業する' }]
          }
        },
        {
          id: 'topic-2',
          kind: 'screenFlow',
          title: '画面',
          startScreenRef: 'screen-1',
          screens: [
            {
              id: 'screen-1',
              assetRef: 'asset-1',
              hotspots: [{ id: 'hotspot-1', label: '[Exit]', description: 'メイン画面に戻る', callout: '3', shape: 'rect', coords: [0, 0, 10, 10] }]
            }
          ]
        }
      ],
      topicGroups: [{ id: 'group-1', title: 'はじめに', topicRefs: ['topic-2', 'topic-1'] }]
    };
    expect(validateManual(source)).toMatchObject({ ok: true, warnings: [] });

    // 読んで、そのまま書き出すと、同じ内容になる
    const { manual: loaded } = parseManualText(JSON.stringify(source));
    expect(JSON.parse(serializeManual(loaded))).toEqual(source);

    // 画面にある操作（手順を足す、ホットスポットのラベルを直す、Topic を足す）で編集しても残る
    let m = addStep(loaded, 'topic-1', '付ける').manual;
    m = updateHotspot(m, 'topic-2', 'screen-1', 'hotspot-1', { label: '[終了]' });
    m = addTopic(m, 'description', '補足').manual;
    const saved = JSON.parse(serializeManual(m)) as Manual;
    expect(saved.topics[0].prerequisites).toEqual(source.topics[0].prerequisites);
    expect(saved.topics[1].screens![0].hotspots[0]).toMatchObject({ description: 'メイン画面に戻る', callout: '3' });
    expect(saved.topicGroups).toEqual(source.topicGroups);
    expect(validateManual(saved).errors).toEqual([]);
  });
});
