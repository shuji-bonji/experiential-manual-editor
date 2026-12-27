import { describe, expect, it } from 'vitest';
import { existsSync, readFileSync } from 'node:fs';
import { validateManual, type Manual } from '@shuji-bonji/experiential-manual-model';
import { buildFlowMap } from './flowmap';

/** npm run make:help が作ったヘルプ（static/help/help.manual.json）が壊れていないことを確かめる */
const HELP = new URL('../../static/help/help.manual.json', import.meta.url).pathname;

describe('ヘルプ（editor 自身の体験型マニュアル）', () => {
  const manual = JSON.parse(readFileSync(HELP, 'utf8')) as Manual;

  it('validateManual に通り、警告も無い', () => {
    const v = validateManual(manual);
    expect(v.errors).toEqual([]);
    expect(v.warnings).toEqual([]);
  });

  it('60 個の Topic があり、4 種の Topic をすべて使っている。画面の流れはすべて開始画面から到達できる', () => {
    expect(manual.topics).toHaveLength(60);
    expect([...new Set(manual.topics.map((t) => t.kind))].sort()).toEqual(['description', 'procedure', 'screenFlow', 'troubleshooting']);
    for (const flow of manual.topics.filter((t) => t.kind === 'screenFlow')) {
      const map = buildFlowMap(manual, flow);
      expect(map.unreachable, flow.title).toBe(0);
      expect(map.broken, flow.title).toBe(0);
      expect(map.dangling, flow.title).toBe(0);
    }
  });

  it('目次のまとまりが 9 つあり、どの Topic も 1 つのまとまりに入っている', () => {
    expect(manual.topicGroups?.map((g) => [g.title, g.topicRefs.length])).toEqual([
      ['はじめに', 5],
      ['画面の流れを作る', 7],
      ['手順を書く', 5],
      ['説明を書く', 3],
      ['困ったときを書く', 2],
      ['共通の操作', 7],
      ['ファイル', 4],
      ['知っておくこと', 2],
      ['手順で読む', 25]
    ]);
    // まとまりの順に並べた Topic が、topics の順と同じ（まとまりを読まないソフトでも、同じ順に並ぶ）
    expect(manual.topicGroups!.flatMap((g) => g.topicRefs)).toEqual(manual.topics.map((t) => t.id));
  });

  it('Topic の題名が重なっていない。文の中で「」で指している Topic がある', () => {
    const titles = manual.topics.map((t) => t.title);
    expect(new Set(titles).size).toBe(titles.length);
    const text = JSON.stringify(manual.topics);
    for (const [, name] of text.matchAll(/「([^「」]+)」(?:にあります|の方法で)/g)) expect(titles, name).toContain(name);
  });

  it('画像のファイルがすべてあり、幅・高さと hash が入っている。ホットスポットは画像の中に収まる', () => {
    const dir = new URL('../../static/help/', import.meta.url).pathname;
    for (const a of manual.assets ?? []) {
      expect(existsSync(dir + a.source.path), a.source.path).toBe(true);
      expect(a.source.width).toBeGreaterThan(0);
      expect(a.source.height).toBeGreaterThan(0);
      expect(a.source.hash).toMatch(/^sha256:/);
    }
    for (const t of manual.topics)
      for (const s of t.screens ?? []) {
        const a = manual.assets!.find((x) => x.id === s.assetRef)!;
        for (const h of s.hotspots) {
          const [x1, y1, x2, y2] = h.coords;
          expect(x2).toBeGreaterThan(x1);
          expect(y2).toBeGreaterThan(y1);
          expect(x2).toBeLessThanOrEqual(a.source.width!);
          expect(y2).toBeLessThanOrEqual(a.source.height!);
        }
      }
  });
});
