/** テスト用: Editor に同梱のサンプルを読む */
import { readFileSync } from 'node:fs';
import type { Manual } from '@shuji-bonji/experiential-manual-model';

export function loadKenbaiki(): Manual {
  return JSON.parse(
    readFileSync(new URL('../../../static/examples/kenbaiki.manual.json', import.meta.url), 'utf8')
  ) as Manual;
}
