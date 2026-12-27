import { describe, expect, it } from 'vitest';
import { tooltipPosition, tooltipText } from '../src/components/tooltip.js';

const viewport = { width: 1000, height: 600 };
const size = { width: 100, height: 24 };

describe('tooltipText', () => {
  it('SVG の <title> の字下げと空行を取り除く', () => {
    expect(tooltipText('\n    画面 1 — 開始\n    \n    ホットスポット 3 個\n  ')).toBe('画面 1 — 開始\nホットスポット 3 個');
  });
  it('title が無いときは空文字', () => {
    expect(tooltipText(null)).toBe('');
    expect(tooltipText('   ')).toBe('');
  });
});

describe('tooltipPosition', () => {
  it('対象のすぐ下の中央に出す', () => {
    expect(tooltipPosition({ left: 400, right: 440, top: 100, bottom: 130 }, size, viewport)).toEqual({ left: 370, top: 136 });
  });
  it('下に収まらないときは上に出す', () => {
    expect(tooltipPosition({ left: 400, right: 440, top: 560, bottom: 590 }, size, viewport)).toEqual({ left: 370, top: 530 });
  });
  it('左端と右端では画面の内側に収める', () => {
    expect(tooltipPosition({ left: 0, right: 20, top: 100, bottom: 130 }, size, viewport).left).toBe(4);
    expect(tooltipPosition({ left: 980, right: 1000, top: 100, bottom: 130 }, size, viewport).left).toBe(896);
  });
  it('画面より高い対象でも、画面の中に出す', () => {
    const pos = tooltipPosition({ left: 400, right: 440, top: -50, bottom: 700 }, size, viewport);
    expect(pos.top).toBeGreaterThanOrEqual(4);
    expect(pos.top + size.height).toBeLessThanOrEqual(596);
  });
});
