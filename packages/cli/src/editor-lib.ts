/**
 * Editor の src/lib にある、画面に依存しない関数のうち、CLI が使うもの。
 *
 * .emanual の読み書き（zip.ts・bundle.ts）は、ROADMAP の段階 D の順 1 で packages/player へ移す予定。
 * 移したら、ここの import 元だけを直す。
 */
export { buildBundle, checkBundle, BUNDLE_EXT } from '../../../src/lib/bundle';
export { looksLikeZip, unzip } from '../../../src/lib/zip';
export { parseManualText, serializeManual } from '../../../src/lib/io';
export { toIssueRows } from '../../../src/lib/issues';
export { ASSETS_DIR, pathSegments } from '../../../src/lib/workspace';
