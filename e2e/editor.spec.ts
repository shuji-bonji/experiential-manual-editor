/**
 * 主な流れの E2E（設計書 6 節の手順 8）。
 * 1. 開く → 描く → つなぐ → 体験 → 保存（新規のマニュアルで、画面の流れを 1 つ作る。保存は zip）
 * 2. 2021 年の JSON（79 画面）を開き、遷移の地図・検査・素材の引き出しが読める
 * 3. 券売機の例で、手順・困ったとき・説明を 1 つずつ書き足し、保存した JSON が検査に通る
 * 4. ヘルプ（editor 自身の体験型マニュアル）
 * 5. 作業場所（設計書 13 節）: 取り込んだ画像と編集中の内容が、再読み込みの後も残る
 * 6. マニュアルのファイル（.emanual。設計書 13.4 節）: 保存して開き直すと画像ごと戻る。構成の違うものは開かない
 * 7. 展開したフォルダーから取り込む
 * 8. HTML としてエクスポートしたものを file:// で開き、押して進める
 * 9. 知らせ: 「保存しました」は 5 秒で消え、エラーは「閉じる」を押すまで残る
 * 10. 体験で、手順・説明・困ったときの図（素材の画像）が表示される
 * 11. CLI（packages/cli）が書き出した .emanual を開き、体験で押して進める
 * 12. 目次のまとまり（model 0.5.0）: 見出しを足して Topic を入れ、並べ替えると、保存した JSON に残る（読み手の目次の見出しは 4 で確かめる）
 */
import { mkdirSync, mkdtempSync, readFileSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { expect, test, type Download, type Page } from '@playwright/test';
import { validateManual, type Manual } from '@shuji-bonji/experiential-manual-model';
import { makePng } from './png';
import { unzip, zipStore } from '../src/lib/zip';
import { run as emanual } from '../packages/cli/src/main';

/** 2021 年の JSON だけが入ったフォルダー（「展開したフォルダーから取り込む」で読む） */
const LEGACY_DIR = new URL('../src/lib/fixtures/', import.meta.url).pathname;

/** テストが書き出すファイルの置き場所。名前を英数字だけにする（テストの題名を含むパスは、ロケールによって Chromium が読めないことがある） */
const tempDir = (): string => mkdtempSync(join(tmpdir(), 'eme-e2e-'));

/** 「ファイル」のメニューを開いて、項目を選ぶ */
async function fileMenu(page: Page, item: 'new' | 'open' | 'import-folder' | 'save' | 'export-html'): Promise<void> {
  await page.getByTestId('file-menu').click();
  await page.getByTestId(item).click();
}

/** 「保存」で落ちてきた zip を開き、manual.json と、zip の中のファイルの一覧を返す */
async function savedBundle(page: Page): Promise<{ manual: Manual; files: string[]; name: string }> {
  const download = page.waitForEvent('download');
  await fileMenu(page, 'save');
  const d: Download = await download;
  const path = await d.path();
  if (!path) throw new Error('ダウンロードのファイルがありません');
  const entries = await unzip(new Uint8Array(readFileSync(path)));
  const json = entries.find((e) => e.path === 'manual.json');
  if (!json) throw new Error('zip に manual.json がありません');
  return { manual: JSON.parse(new TextDecoder().decode(json.data)) as Manual, files: entries.map((e) => e.path).sort(), name: d.suggestedFilename() };
}

async function downloadedManual(page: Page): Promise<Manual> {
  return (await savedBundle(page)).manual;
}

test.beforeEach(async ({ page }) => {
  page.on('dialog', (d) => d.accept());
  // 保存先を選ぶ OS の画面はテストから操作できないので、File System Access API が無いブラウザーとして動かす（保存はダウンロードになる）
  await page.addInitScript(() => {
    delete (window as { showOpenFilePicker?: unknown }).showOpenFilePicker;
    delete (window as { showSaveFilePicker?: unknown }).showSaveFilePicker;
  });
  await page.goto('/');
});

test('開く → 描く → つなぐ → 体験 → 保存', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));

  // 新規のマニュアルに、画面の流れの Topic を 1 つ足す
  await fileMenu(page, 'new');
  await page.getByTestId('add-topic').click();
  await expect(page.getByTestId('tree-topic')).toHaveCount(1);
  await expect(page.getByTestId('topic-title')).toHaveValue(/Topic/);

  // 画面を 2 枚足す（画像ファイルを選ぶ）
  await page.getByTestId('add-screen-input').setInputFiles([
    { name: 'step1.png', mimeType: 'image/png', buffer: makePng(800, 500) },
    { name: 'step2.png', mimeType: 'image/png', buffer: makePng(800, 500, [200, 120, 60]) }
  ]);
  await expect(page.getByTestId('tree-screen')).toHaveCount(2);
  await page.getByTestId('tree-screen').nth(0).click();
  await expect(page.getByTestId('edit-stage')).toContainText('STEP1');

  // 矩形のホットスポットを描く
  await page.getByTestId('tool-rect').click();
  const img = page.locator('[data-testid="screen-canvas"] img');
  const box = await img.boundingBox();
  if (!box) throw new Error('画面の画像が表示されていません');
  await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.6, { steps: 8 });
  await page.mouse.up();
  await expect(page.getByTestId('hotspot-form')).toBeVisible();
  await expect(page.getByTestId('hotspot-label')).toBeFocused();
  await page.getByTestId('hotspot-label').fill('180円');

  // 遷移先を STEP2 にする
  await page.getByTestId('hotspot-transition').selectOption({ label: 'STEP2' });
  await expect(page.getByTestId('issues')).toContainText(/問題なし|問題/);

  // 体験に切り替えてホットスポットを押すと STEP2 へ進み、編集に戻すと STEP2 が選ばれている
  await page.getByTestId('mode-play').click();
  const play = page.getByTestId('play');
  await expect(play.locator('[data-screen]')).toHaveCount(1);
  await play.locator('[data-hotspot]').first().click();
  await expect(play).toContainText('STEP2');
  await page.getByTestId('mode-edit').click();
  await expect(page.getByTestId('edit-stage')).toContainText('STEP2');

  // 保存（ダウンロード）した JSON が manual-model の検査に通る
  const manual = await downloadedManual(page);
  const v = validateManual(manual);
  expect(v.errors).toEqual([]);
  expect(manual.topics).toHaveLength(1);
  const screens = manual.topics[0].screens ?? [];
  expect(screens).toHaveLength(2);
  expect(screens[0].hotspots[0]).toMatchObject({ shape: 'rect', label: '180円', transition: { to: screens[1].id } });
  expect(manual.assets?.[0].source).toMatchObject({ path: 'assets/step1.png', width: 800, height: 500 });
  expect(errors).toEqual([]);
});

test('2021 年の JSON を開くと、遷移の地図・検査・素材が読める', async ({ page }) => {
  await page.getByTestId('import-folder-input').setInputFiles(LEGACY_DIR);
  await expect(page.getByTestId('tree-topic')).toHaveCount(5);

  // 遷移の地図: 1 つ目の Topic は 14 画面
  await page.getByTestId('drawer-map').click();
  await expect(page.getByTestId('flow-map')).toBeVisible();
  await expect(page.getByTestId('map-node')).toHaveCount(14);
  await expect(page.getByTestId('map-unreachable')).toHaveCount(0);
  // ノードを押すとその画面が選ばれる
  const node = page.getByTestId('map-node').nth(2);
  const label = (await node.locator('text.label').textContent())?.replace('…', '').trim() ?? '';
  await node.click();
  await expect(page.getByTestId('edit-stage-empty').or(page.getByTestId('edit-stage'))).toBeVisible();
  await expect(page.locator('.tree .row-item.selected')).toContainText(label);

  // 画面を 1 枚消すと、地図に到達不可と参照切れが赤く出て、検査に項目が並ぶ
  await page.getByTestId('tree-screen').nth(1).click();
  await page.getByRole('button', { name: 'この画面を削除' }).click();
  await expect(page.getByTestId('map-unreachable')).toBeVisible();
  await expect(page.getByTestId('map-broken')).toBeVisible();
  await page.getByTestId('drawer-check').click();
  await expect(page.getByTestId('issue-err').first()).toBeVisible();
  await expect(page.getByTestId('issue-map').first()).toBeVisible();
  await page.getByTestId('issue-map').first().click();
  await expect(page.locator('.node.selected')).toHaveCount(1);
  await page.getByTestId('undo').click();

  // 素材: 画像の無い素材が一覧に出る
  await page.getByTestId('drawer-assets').click();
  await expect(page.getByTestId('asset-card').first()).toBeVisible();
  expect(await page.getByTestId('asset-card').count()).toBeGreaterThan(60);
});

test('券売機の例で、手順・困ったとき・説明を書き足して保存できる', async ({ page }) => {
  await page.getByTestId('help').click();
  await page.getByTestId('open-example').click();
  await expect(page.getByTestId('description-editor')).toBeVisible();
  const topics = page.getByTestId('tree-topic');

  // E-2 手順: 最後の手順で Enter → 文を書く → Tab で一段深く
  await topics.nth(2).click();
  await expect(page.getByTestId('procedure-editor')).toBeVisible();
  const before = await page.getByTestId('step-text').count();
  await page.getByTestId('step-text').last().click();
  await page.keyboard.press('End');
  await page.keyboard.press('Enter');
  await page.keyboard.type('新しい手順です');
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('step-text')).toHaveCount(before + 1);
  await expect(page.locator('li.step.selected')).toHaveClass(/depth-1/);
  await page.locator('li.step.selected input.expected').fill('扉が開く');
  await page.getByTestId('add-branch').click();
  await expect(page.locator('[data-testid="branch"]')).toHaveCount(1);

  // E-4 困ったとき: 問いを足し、答えと行き先を付ける
  await topics.nth(3).click();
  await expect(page.getByTestId('step-question').first()).toBeVisible();
  await page.getByTestId('add-step').click();
  await page.keyboard.type('電源は入っていますか？');
  await page.getByTestId('add-answer').last().click();
  await page.getByTestId('answer-text').last().fill('いいえ');
  await page.getByTestId('answer-target').last().selectOption({ index: 1 });

  // E-3 説明: 段落と表を足す
  await topics.nth(0).click();
  await expect(page.getByTestId('description-editor')).toBeVisible();
  const blocks = await page.locator('[data-testid^="block-"]').count();
  await page.getByTestId('add-block-para').last().click();
  await page.keyboard.type('新しい段落です。');
  await page.getByTestId('add-block-table').last().click();
  await page.locator('[data-testid="block-table"]').last().locator('td input').first().fill('見出し A');
  await expect(page.locator('[data-testid^="block-"]')).toHaveCount(blocks + 2);

  // 保存した JSON に入っていて、検査に通る
  const manual = await downloadedManual(page);
  expect(validateManual(manual).errors).toEqual([]);
  const proc = manual.topics.find((t) => t.kind === 'procedure')!;
  const added = proc.steps!.flatMap((s) => s.children ?? []).find((s) => s.text === '新しい手順です');
  expect(added).toMatchObject({ expected: '扉が開く' });
  expect(added?.next).toHaveLength(1);
  const ts = manual.topics.find((t) => t.kind === 'troubleshooting')!;
  expect(ts.steps!.at(-1)).toMatchObject({ question: '電源は入っていますか？', text: '電源は入っていますか？' });
  expect(ts.steps!.at(-1)?.answers?.[0]).toMatchObject({ text: 'いいえ' });
  const desc = manual.topics.find((t) => t.kind === 'description')!;
  expect(desc.blocks!.some((b) => b.kind === 'para' && b.text === '新しい段落です。')).toBe(true);
  expect(desc.blocks!.some((b) => b.kind === 'table' && b.rows?.[0]?.[0] === '見出し A')).toBe(true);
});

test('ヘルプは editor 自身の体験型マニュアルで、押して進める', async ({ page }) => {
  await page.getByTestId('help').click();
  const dialog = page.getByTestId('help-dialog');
  await expect(dialog).toBeVisible();
  await expect(dialog.locator('.em-stage')).toBeVisible();
  // 最初の Topic（画面の見かた）の「ファイル」のホットスポットを押すと、次の画面へ進む
  const before = await dialog.locator('.em-stage').getAttribute('data-screen');
  await dialog.locator('[data-hotspot]').nth(3).click();
  await expect(dialog.locator('.em-stage')).not.toHaveAttribute('data-screen', before ?? '');
  // 目次から手順・説明・困ったときを開ける
  await dialog.getByRole('button', { name: /ホットスポットを描く/ }).click();
  await expect(dialog).toContainText('作図の道具');
  await dialog.getByRole('button', { name: /保存されるもの/ }).click();
  await expect(dialog).toContainText('前回の続き');
  await dialog.getByRole('button', { name: /困ったとき$/ }).last().click();
  await expect(dialog).toContainText('画像なし');
  // 目次には 8 つの見出しが出て、見出しの下に Topic が並ぶ
  await expect(dialog.locator('nav.toc h3')).toHaveText(['はじめに', '画面の流れを作る', '手順を書く', '説明を書く', '困ったときを書く', '共通の操作', 'ファイル', '知っておくこと']);
  await expect(dialog.getByRole('list', { name: '説明を書く' }).getByRole('button')).toHaveCount(3);
  // 「例として開く」で editor に読み込める
  await page.getByTestId('help-open-example').click();
  await expect(dialog).toBeHidden();
  await expect(page.getByTestId('tree-topic')).toHaveCount(35);
  await expect(page.getByTestId('tree-group')).toHaveCount(8);
  await expect(page.getByTestId('filename')).toContainText('help.emanual');
});

/** 作業場所（OPFS）にある、いま開いている 1 冊の中身を読む */
async function workspaceBook(page: Page): Promise<{ manual: string; files: string[] } | undefined> {
  return page.evaluate(async () => {
    const raw = localStorage.getItem('experiential-manual-editor:session:v1');
    if (!raw) return undefined;
    const { bookId } = JSON.parse(raw) as { bookId: string };
    try {
      const root = await navigator.storage.getDirectory();
      const book = await (await root.getDirectoryHandle('books')).getDirectoryHandle(bookId);
      const manual = await (await (await book.getFileHandle('manual.json')).getFile()).text();
      const files: string[] = [];
      const walk = async (dir: FileSystemDirectoryHandle, prefix: string) => {
        // @ts-expect-error TypeScript の標準の型定義に、ディレクトリーの列挙が無い版がある
        for await (const [name, handle] of dir.entries()) {
          if (handle.kind === 'directory') await walk(handle, `${prefix}${name}/`);
          else files.push(prefix + name);
        }
      };
      await walk(book, '');
      return { manual, files: files.sort() };
    } catch {
      return undefined;
    }
  });
}

test('作業場所: 取り込んだ画像と編集中の内容が、再読み込みの後も残る', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));

  await fileMenu(page, 'new');
  await page.getByTestId('add-topic').click();
  await page.getByTestId('add-screen-input').setInputFiles([
    { name: 'step1.png', mimeType: 'image/png', buffer: makePng(800, 500) },
    { name: 'step2.png', mimeType: 'image/png', buffer: makePng(640, 400, [200, 120, 60]) }
  ]);
  await expect(page.getByTestId('tree-screen')).toHaveCount(2);

  // 画像は assets/ にコピーされ、manual.json は少し待ってから書かれる
  await expect
    .poll(async () => (await workspaceBook(page))?.files, { timeout: 10_000 })
    .toEqual(['assets/step1.png', 'assets/step2.png', 'manual.json']);
  await expect.poll(async () => (await workspaceBook(page))?.manual ?? '', { timeout: 10_000 }).toContain('assets/step2.png');

  // 再読み込みすると、尋ねられずに続きから始まり、画像も表示される
  await page.reload();
  await expect(page.getByTestId('tree-screen')).toHaveCount(2);
  await page.getByTestId('tree-screen').nth(1).click();
  const img = page.locator('[data-testid="screen-canvas"] img');
  await expect(img).toBeVisible();
  await expect.poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBe(640);
  await expect(page.getByTestId('draft-banner')).toHaveCount(0);

  // 保存した zip には manual.json と画像が入り、path は manual.json からの相対パス（assets/…）
  const saved = await savedBundle(page);
  expect(saved.files).toEqual(['assets/step1.png', 'assets/step2.png', 'manual.json']);
  expect(saved.manual.assets?.map((a) => a.source.path)).toEqual(['assets/step1.png', 'assets/step2.png']);
  expect(validateManual(saved.manual).errors).toEqual([]);

  // 新規にすると、前の 1 冊は作業場所から消える（一覧から選ぶ形は後の版）
  await fileMenu(page, 'new');
  await expect(page.getByTestId('tree-screen')).toHaveCount(0);
  await expect.poll(async () => (await workspaceBook(page))?.files, { timeout: 10_000 }).toEqual(['manual.json']);
  const books = await page.evaluate(async () => {
    const root = await navigator.storage.getDirectory();
    const dir = await root.getDirectoryHandle('books');
    const names: string[] = [];
    // @ts-expect-error TypeScript の標準の型定義に、ディレクトリーの列挙が無い版がある
    for await (const name of dir.keys()) names.push(name);
    return names.length;
  });
  expect(books).toBe(1);
  expect(errors).toEqual([]);
});

test('マニュアルのファイル: 保存して開き直すと画像ごと戻る。構成の違うものは開かない', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));

  // 題名を付け、画面を 2 枚足して保存する
  await fileMenu(page, 'new');
  await page.getByTestId('tree-root').click();
  await page.getByTestId('manual-title').fill('Kenbaiki: guide');
  await page.getByTestId('add-topic').click();
  await page.getByTestId('add-screen-input').setInputFiles([
    { name: 'step1.png', mimeType: 'image/png', buffer: makePng(800, 500) },
    { name: 'step2.png', mimeType: 'image/png', buffer: makePng(640, 400, [200, 120, 60]) }
  ]);
  await expect(page.getByTestId('tree-screen')).toHaveCount(2);
  await expect(page.getByTestId('filename')).toContainText('Kenbaiki- guide.emanual ●');

  const download = page.waitForEvent('download');
  await fileMenu(page, 'save');
  const d = await download;
  expect(d.suggestedFilename()).toBe('Kenbaiki- guide.emanual');
  const zipPath = join(tempDir(), 'saved.emanual');
  await d.saveAs(zipPath);
  await expect(page.getByTestId('filename')).toHaveText('Kenbaiki- guide.emanual');

  // 新規にしてから、保存した zip を開く。画面と画像が戻る
  await fileMenu(page, 'new');
  await expect(page.getByTestId('tree-screen')).toHaveCount(0);
  await page.getByTestId('open-input').setInputFiles(zipPath);
  await expect(page.getByTestId('tree-screen')).toHaveCount(2);
  await expect(page.getByTestId('filename')).toHaveText('saved.emanual');
  await page.getByTestId('tree-screen').nth(1).click();
  const img = page.locator('[data-testid="screen-canvas"] img');
  await expect(img).toBeVisible();
  await expect.poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBe(640);
  await expect(page.getByText('画像が見つからない素材')).toHaveCount(0);

  // 最上位にフォルダーが 1 段あり、OS のごみが混ざった zip（ほかの道具で作り直したもの）も開ける
  const entries = await unzip(new Uint8Array(readFileSync(zipPath)));
  const rezipped = zipStore([
    ...entries.map((e) => ({ path: `券売機/${e.path}`, data: e.data })),
    { path: '__MACOSX/券売機/._manual.json', data: new Uint8Array([0]) },
    { path: '券売機/.DS_Store', data: new Uint8Array([0]) }
  ]);
  await fileMenu(page, 'new');
  await page.getByTestId('open-input').setInputFiles({ name: '券売機.zip', mimeType: 'application/zip', buffer: Buffer.from(rezipped) });
  await expect(page.getByTestId('tree-screen')).toHaveCount(2);
  await expect(page.getByTestId('filename')).toHaveText('券売機.emanual');
  await expect.poll(async () => (await workspaceBook(page))?.files).toEqual(['assets/step1.png', 'assets/step2.png', 'manual.json']);

  // 使わない素材を足してから整理する。作業場所には画像が残るが、保存する zip には入らない
  await page.getByTestId('drawer-assets').click();
  await page.getByTestId('assets-add-input').setInputFiles([{ name: 'unused.png', mimeType: 'image/png', buffer: makePng(100, 100) }]);
  await expect.poll(async () => (await workspaceBook(page))?.files).toContain('assets/unused.png');
  await page.getByTestId('assets-prune').click();
  const pruned = await savedBundle(page);
  expect(pruned.files).toEqual(['assets/step1.png', 'assets/step2.png', 'manual.json']);
  expect((await workspaceBook(page))?.files).toContain('assets/unused.png');

  // マニュアルのファイルでないものは、理由を出して開かない（前の 1 冊はそのまま残る）
  const reject = async (file: { name: string; buffer: Buffer }, message: RegExp) => {
    await page.getByTestId('open-input').setInputFiles({ ...file, mimeType: 'application/octet-stream' });
    await expect(page.getByText(message).last()).toBeVisible();
    await expect(page.getByTestId('tree-screen')).toHaveCount(2);
    await expect(page.getByTestId('filename')).toContainText('券売機.emanual');
  };
  // zip でない（manual の JSON 単体）
  await reject({ name: 'only.emanual', buffer: Buffer.from(JSON.stringify(pruned.manual)) }, /マニュアルのファイル（\.emanual）ではない/);
  // zip だが manual.json が無い
  await reject({ name: 'no-manual.emanual', buffer: Buffer.from(zipStore([{ path: 'assets/a.png', data: makePng(10, 10) }])) }, /manual\.json が入っていない/);
  // manual.json と assets/ 以外のものが入っている
  await reject(
    { name: 'extra.emanual', buffer: Buffer.from(zipStore([...entries, { path: 'index.html', data: new Uint8Array([60]) }, { path: 'img/x.png', data: makePng(10, 10) }])) },
    /以外のものが 2 件.*img\/x\.png、index\.html/
  );
  // 壊れた zip
  await reject({ name: 'broken.emanual', buffer: Buffer.from('PK\u0003\u0004broken') }, /zip として読めません/);
  // manual.json が 2021 年の JSON
  await reject({ name: 'legacy.emanual', buffer: Buffer.from(zipStore([{ path: 'manual.json', data: readFileSync(join(LEGACY_DIR, 'legacy-2021.json')) }])) }, /マニュアルのファイル（\.emanual）ではない/);
  expect(errors).toEqual([]);
});

test('展開したフォルダーから取り込むと、画像の path が assets/ に揃い、保存するとマニュアルのファイルになる', async ({ page }) => {
  // 画像が img/ にあり、関係のないファイルも混ざったフォルダー
  const dir = join(tempDir(), 'kenbaiki-folder');
  mkdirSync(`${dir}/img`, { recursive: true });
  const manual: Manual = {
    id: 'folder-test',
    title: 'フォルダーの例',
    version: { number: '1.0' },
    language: 'ja',
    assets: [
      { id: 'img-1', kind: 'image', source: { path: 'img/top.png', mediaType: 'image/png' } },
      { id: 'img-2', kind: 'image', source: { path: 'img/none.png', mediaType: 'image/png' } }
    ],
    topics: [{ id: 't1', kind: 'screenFlow', title: '画面の流れ', startScreenRef: 's1', screens: [{ id: 's1', assetRef: 'img-1', caption: 'TOP', hotspots: [] }] }]
  } as Manual;
  writeFileSync(`${dir}/manual.json`, JSON.stringify(manual));
  writeFileSync(`${dir}/img/top.png`, makePng(320, 200));
  writeFileSync(`${dir}/img/unrelated.png`, makePng(10, 10));
  writeFileSync(`${dir}/index.html`, '<p>x</p>');
  writeFileSync(`${dir}/.DS_Store`, 'x');

  await page.getByTestId('import-folder-input').setInputFiles(dir);
  await expect(page.getByTestId('tree-screen')).toHaveCount(1);
  await expect(page.getByTestId('filename')).toHaveText('kenbaiki-folder.emanual ●');
  const img = page.locator('[data-testid="screen-canvas"] img');
  await expect.poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBe(320);
  // Manual が指している画像だけが、assets/ に入る
  await expect.poll(async () => (await workspaceBook(page))?.files).toEqual(['assets/top.png', 'manual.json']);
  await expect(page.getByText('画像が見つからない素材が 1 件')).toBeVisible();

  // 保存したファイルは manual.json ＋ assets/ の構成で、そのまま「開く」で開ける
  const saved = await savedBundle(page);
  expect(saved.name).toBe('kenbaiki-folder.emanual');
  expect(saved.files).toEqual(['assets/top.png', 'manual.json']);
  expect(saved.manual.assets?.map((a) => a.source.path)).toEqual(['assets/top.png', 'assets/none.png']);
  await expect(page.getByText('画像の無い素材が 1 件')).toBeVisible();
  await expect(page.getByTestId('filename')).toHaveText('kenbaiki-folder.emanual');
});

test('HTML としてエクスポートすると、1 つの HTML になり、file:// で開いて押して進める', async ({ page, context }) => {
  // 画面 2 枚と、STEP1 → STEP2 のホットスポットを作る
  await fileMenu(page, 'new');
  await page.getByTestId('tree-root').click();
  await page.getByTestId('manual-title').fill('Export test');
  await page.getByTestId('add-topic').click();
  await page.getByTestId('add-screen-input').setInputFiles([
    { name: 'step1.png', mimeType: 'image/png', buffer: makePng(800, 500) },
    { name: 'step2.png', mimeType: 'image/png', buffer: makePng(640, 400, [200, 120, 60]) }
  ]);
  await expect(page.getByTestId('tree-screen')).toHaveCount(2);
  await page.getByTestId('tree-screen').nth(0).click();
  await page.getByTestId('tool-rect').click();
  const stage = page.locator('[data-testid="screen-canvas"] img');
  const box = await stage.boundingBox();
  if (!box) throw new Error('画面の画像が表示されていません');
  await page.mouse.move(box.x + box.width * 0.25, box.y + box.height * 0.3);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width * 0.5, box.y + box.height * 0.6, { steps: 8 });
  await page.mouse.up();
  await page.getByTestId('hotspot-label').fill('next');
  await page.getByTestId('hotspot-transition').selectOption({ label: 'STEP2' });

  // エクスポートしても、保存先と「未保存」の印は変わらない
  const download = page.waitForEvent('download');
  await fileMenu(page, 'export-html');
  const d = await download;
  expect(d.suggestedFilename()).toBe('Export test.html');
  const htmlPath = join(tempDir(), 'export.html');
  await d.saveAs(htmlPath);
  await expect(page.getByText(/Export test\.html をダウンロードしました/)).toBeVisible();
  await expect(page.getByTestId('filename')).toHaveText('Export test.emanual ●');

  // 1 つのファイルで完結している（外のファイルを読まない）
  const html = readFileSync(htmlPath, 'utf8');
  expect(html).toContain('<title>Export test</title>');
  expect(html).not.toMatch(/<script[^>]+src=|<link[^>]+href=|sourceMappingURL/);
  expect(html.match(/data:image\/png;base64,/g)?.length).toBe(2);

  // file:// で開く。ネットワークには何も取りに行かず、ホットスポットを押すと STEP2 へ進む
  const viewer = await context.newPage();
  const errors: string[] = [];
  const requests: string[] = [];
  viewer.on('pageerror', (e) => errors.push(String(e)));
  viewer.on('request', (r) => requests.push(r.url()));
  await viewer.goto(`file://${htmlPath}`);
  await expect(viewer.locator('experiential-manual')).toBeVisible();
  await expect(viewer.locator('[data-screen]')).toHaveCount(1);
  await expect(viewer.locator('experiential-manual')).toContainText('STEP1');
  const shown = viewer.locator('[data-screen] img').first();
  await expect.poll(() => shown.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBe(800);
  await viewer.locator('[data-hotspot]').first().click();
  await expect(viewer.locator('experiential-manual')).toContainText('STEP2');
  await expect.poll(() => viewer.locator('[data-screen] img').first().evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBe(640);
  expect(requests.filter((u) => !u.startsWith('file://') && !u.startsWith('data:'))).toEqual([]);
  expect(requests.filter((u) => u.startsWith('file://'))).toHaveLength(1);
  expect(errors).toEqual([]);
});

test('知らせ: 「保存しました」は 5 秒で消え、エラーは「閉じる」を押すまで残る', async ({ page }) => {
  await fileMenu(page, 'new');
  await page.getByTestId('tree-root').click();
  await page.getByTestId('manual-title').fill('Notice test');

  // エラー（マニュアルのファイルでないものを開く）は、画面の上の帯に出る
  await page.getByTestId('open-input').setInputFiles({ name: 'x.emanual', mimeType: 'application/octet-stream', buffer: Buffer.from('not a zip') });
  const error = page.getByTestId('banner').filter({ hasText: 'マニュアルのファイル（.emanual）ではない' });
  await expect(error).toBeVisible();

  // 「ダウンロードしました」は、画面の隅に重ねて出る。出ても消えても、ステージの位置は動かない
  const columns = page.locator('.columns');
  const before = await columns.boundingBox();
  const download = page.waitForEvent('download');
  await fileMenu(page, 'save');
  await download;
  const toast = page.getByTestId('toast').filter({ hasText: 'Notice test.emanual をダウンロードしました' });
  await expect(toast).toBeVisible();
  expect(await columns.boundingBox()).toEqual(before);

  // マウスを載せている間は消えない。外すと、そこから 5 秒で消える
  await toast.hover();
  await page.waitForTimeout(6000);
  await expect(toast).toBeVisible();
  await page.mouse.move(5, 300);
  await page.waitForTimeout(3000);
  await expect(toast).toBeVisible();
  await expect(toast).toBeHidden({ timeout: 4000 });
  expect(await columns.boundingBox()).toEqual(before);

  // エラーは残っていて、「閉じる」で消える
  await expect(error).toBeVisible();
  await error.getByRole('button').click();
  await expect(error).toBeHidden();
});

test('体験で、手順と説明の図が表示される（画像は作業場所から読む）', async ({ page }) => {
  const dir = join(tempDir(), 'figures');
  mkdirSync(`${dir}/assets`, { recursive: true });
  const manual: Manual = {
    id: 'figure-test',
    title: '図の例',
    version: { number: '1.0' },
    language: 'ja',
    assets: [{ id: 'img-1', kind: 'image', source: { path: 'assets/fig.png', mediaType: 'image/png' }, alt: '図 1' }],
    topics: [
      { id: 't-proc', kind: 'procedure', title: '手順', steps: [{ id: 's1', text: 'スイッチを入れる', assetRefs: ['img-1'] }] },
      { id: 't-desc', kind: 'description', title: '説明', blocks: [{ kind: 'figure', id: 'b1', assetRef: 'img-1', title: '図 1' }] },
      { id: 't-fault', kind: 'troubleshooting', title: '困ったとき', steps: [{ id: 'r1', text: '電源を確かめる', assetRefs: ['img-1'] }] }
    ]
  } as Manual;
  writeFileSync(`${dir}/manual.json`, JSON.stringify(manual));
  writeFileSync(`${dir}/assets/fig.png`, makePng(320, 200));

  await page.getByTestId('import-folder-input').setInputFiles(dir);
  await expect(page.getByTestId('tree-topic')).toHaveCount(3);
  await page.getByTestId('mode-play').click();
  for (const n of [0, 1, 2]) {
    await page.getByTestId('tree-topic').nth(n).click();
    const img = page.locator('.em-fig.image img').first();
    await expect(img).toBeVisible();
    await expect.poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth), { message: `Topic ${n} の図` }).toBe(320);
  }
});

test('CLI が書き出した .emanual を開くと、画面・画像・ホットスポットが入っていて、体験で押して進める', async ({ page }) => {
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(String(e)));

  // 操作の列の JSON と画像のフォルダーから、CLI で .emanual を作る
  const dir = tempDir();
  mkdirSync(join(dir, 'shots'));
  writeFileSync(join(dir, 'shots', 'top.png'), makePng(800, 500));
  writeFileSync(join(dir, 'shots', 'done.png'), makePng(640, 400, [200, 120, 60]));
  writeFileSync(
    join(dir, 'ops.json'),
    JSON.stringify({
      source: 'e2e',
      operations: [
        { op: 'addAsset', args: { filename: 'assets/top.png', alt: 'TOP' } },
        { op: 'addAsset', args: { filename: 'assets/done.png', alt: 'DONE' } },
        { op: 'addTopic', args: { kind: 'screenFlow', title: 'CLI flow' } },
        { op: 'addScreen', args: { topicId: 'topic-1', assetId: 'asset-1', caption: 'TOP' } },
        { op: 'addScreen', args: { topicId: 'topic-1', assetId: 'asset-2', caption: 'DONE' } },
        { op: 'addHotspot', args: { topicId: 'topic-1', screenId: 'screen-1', shape: 'rect', coords: [100, 100, 400, 300], label: 'next' } },
        { op: 'setTransition', args: { topicId: 'topic-1', screenId: 'screen-1', hotspotId: 'hotspot-1', to: 'screen-2' } }
      ]
    })
  );
  const out: string[] = [];
  const code = await emanual(['apply', 'ops.json', '--id', 'cli-made', '--title', 'CLI made', '--assets', 'shots', '--out', 'cli-made.emanual', '--json'], {
    cwd: dir,
    out: (text) => out.push(text),
    err: (text) => out.push(text)
  });
  expect(out.join('\n')).toContain('"written": true');
  expect(code).toBe(0);

  // Editor で開く。画面 2 枚と画像が入っていて、検査の問題は無い
  await page.getByTestId('open-input').setInputFiles(join(dir, 'cli-made.emanual'));
  await expect(page.getByTestId('filename')).toHaveText('cli-made.emanual');
  await expect(page.getByTestId('tree-screen')).toHaveCount(2);
  await page.getByTestId('tree-screen').nth(1).click();
  const img = page.locator('[data-testid="screen-canvas"] img');
  await expect.poll(() => img.evaluate((el) => (el as HTMLImageElement).naturalWidth)).toBe(640);
  await expect(page.getByText('画像が見つからない素材')).toHaveCount(0);
  await expect(page.getByTestId('issues')).toContainText('問題なし');

  // 体験でホットスポットを押すと、2 枚目へ進む
  await page.getByTestId('tree-screen').nth(0).click();
  await page.getByTestId('mode-play').click();
  const play = page.getByTestId('play');
  await play.locator('[data-hotspot]').first().click();
  await expect(play).toContainText('DONE');
  await page.getByTestId('mode-edit').click();

  // 保存し直しても、CLI が書いた中身と変わらない
  const saved = await savedBundle(page);
  expect(saved.files).toEqual(['assets/done.png', 'assets/top.png', 'manual.json']);
  expect(saved.manual.topics[0].screens?.[0].hotspots[0]).toMatchObject({ shape: 'rect', coords: [100, 100, 400, 300], label: 'next', transition: { to: 'screen-2' } });
  expect(saved.manual.assets?.[0].source).toMatchObject({ path: 'assets/top.png', mediaType: 'image/png', width: 800, height: 500 });
  expect(validateManual(saved.manual).ok).toBe(true);
  expect(errors).toEqual([]);
});

test('目次のまとまり: 見出しを足して Topic を入れ、並べ替えると、保存した JSON に残る', async ({ page }) => {
  await page.getByTestId('help').click();
  await page.getByTestId('open-example').click();
  await expect(page.getByTestId('description-editor')).toBeVisible();
  const topics = page.getByTestId('tree-topic');
  await expect(topics).toHaveCount(4);
  // まとまりが無い間は、Topic のインスペクターに「目次のまとまり」の欄を出さない
  await topics.nth(2).click();
  await expect(page.getByTestId('topic-title')).toBeVisible();
  await expect(page.getByTestId('topic-group')).toHaveCount(0);

  // まとまりを 2 つ足し、見出しを書き直す
  await page.getByTestId('add-group').click();
  await page.getByTestId('add-group').click();
  const titles = page.getByTestId('tree-group-title');
  await titles.nth(0).fill('係員の作業');
  await titles.nth(1).fill('困ったとき');
  // 3 番目（前面扉を開ける）を「係員の作業」に、4 番目（きっぷが出てこない）を「困ったとき」に入れる
  await page.getByTestId('topic-group').selectOption({ label: '係員の作業' });
  await topics.nth(2).click();
  await page.getByTestId('topic-group').selectOption({ label: '困ったとき' });
  // 構成ツリーは目次の順: まとまりに入っていない 2 つ → 係員の作業 → 困ったとき
  await expect(topics).toHaveText([/券売機の概要/, /乗換案内から/, /前面扉を開ける/, /きっぷが出てこない/]);
  // 「困ったとき」を上へ動かすと、Topic の順も入れ替わる
  await page.getByRole('button', { name: 'まとまり「困ったとき」を上へ' }).click();
  await expect(topics).toHaveText([/券売機の概要/, /乗換案内から/, /きっぷが出てこない/, /前面扉を開ける/]);

  // 保存した JSON に残り、検査に誤りが無い。Topic の本体の並び（topics）は変わらない
  const saved = await downloadedManual(page);
  expect(saved.topicGroups).toEqual([
    { id: 'group-2', title: '困ったとき', topicRefs: ['topic-no-ticket'] },
    { id: 'group-1', title: '係員の作業', topicRefs: ['topic-open-door'] }
  ]);
  expect(saved.topics.map((x) => x.id)).toEqual(['topic-overview', 'topic-buy', 'topic-open-door', 'topic-no-ticket']);
  expect(validateManual(saved).errors).toEqual([]);

  // まとまりを消しても、Topic は残る
  await page.getByTestId('tree-group-remove').first().click();
  await page.getByTestId('tree-group-remove').first().click();
  await expect(page.getByTestId('tree-group')).toHaveCount(0);
  await expect(topics).toHaveCount(4);
  expect((await downloadedManual(page)).topicGroups).toBeUndefined();
});

test('体験の表示中は、追加・削除・並べ替えができず、選択と文言・遷移先の編集はできる', async ({ page }) => {
  await page.getByTestId('help').click();
  await page.getByTestId('open-example').click();
  const topics = page.getByTestId('tree-topic');
  await expect(topics).toHaveCount(4);
  // 画面の流れの Topic（乗換案内から…）を選ぶ
  await topics.nth(1).click();
  const screens = page.getByTestId('tree-screen');
  const screenCount = await screens.count();
  expect(screenCount).toBeGreaterThan(1);
  await expect(page.getByTestId('tree-locked')).toHaveCount(0);
  await expect(page.getByTestId('add-topic')).toBeEnabled();

  await page.getByTestId('mode-play').click();
  await expect(page.getByTestId('play')).toBeVisible();
  // 構成ツリー: 追加と並べ替えは押せず、理由が出る
  await expect(page.getByTestId('tree-locked')).toBeVisible();
  await expect(page.getByTestId('add-topic')).toBeDisabled();
  await expect(page.getByTestId('add-group')).toBeDisabled();
  await expect(page.getByTestId('add-screen')).toBeDisabled();
  await expect(page.getByTestId('add-screen-blank')).toBeDisabled();
  for (const b of await page.locator('nav.tree .actions button').all()) await expect(b).toBeDisabled();
  // 画面を選ぶことはできる。インスペクター（画面）: 削除は押せない
  await screens.nth(1).click();
  await expect(page.getByTestId('screen-remove')).toBeDisabled();
  // 選ぶことはできる。Topic のインスペクター: 題名は書き直せ、種類の変更と削除はできない
  await topics.nth(1).click();
  await expect(page.getByTestId('topic-kind')).toBeDisabled();
  await expect(page.getByTestId('topic-remove')).toBeDisabled();
  await page.getByTestId('topic-title').fill('乗換案内（体験中に書き直し）');
  await expect(topics.nth(1)).toHaveText(/体験中に書き直し/);
  // 体験は続いていて、ホットスポットを押すと進む
  await page.locator('[data-testid="play"] [data-hotspot]').first().click();
  await expect(topics).toHaveCount(4);
  await expect(screens).toHaveCount(screenCount);

  // 「編集」に戻すと、すべて押せる
  await page.getByTestId('mode-edit').click();
  await expect(page.getByTestId('tree-locked')).toHaveCount(0);
  await expect(page.getByTestId('add-topic')).toBeEnabled();
  await expect(page.getByTestId('add-screen-blank')).toBeEnabled();
  await page.getByTestId('add-screen-blank').click();
  await expect(screens).toHaveCount(screenCount + 1);
});

test('ツールチップ: 乗せるとすぐ出て、キーボードのフォーカスでも出て、画面の端やダイアログの中でも切れない', async ({ page }) => {
  await page.getByTestId('help').click();
  await page.getByTestId('open-example').click();
  await expect(page.getByTestId('tree-topic')).toHaveCount(4);
  const tip = page.locator('.em-tooltip');
  const inViewport = async () => {
    const box = await tip.boundingBox();
    expect(box).not.toBeNull();
    expect(box!.x).toBeGreaterThanOrEqual(0);
    expect(box!.y).toBeGreaterThanOrEqual(0);
    expect(box!.x + box!.width).toBeLessThanOrEqual(1400);
    expect(box!.y + box!.height).toBeLessThanOrEqual(900);
  };

  // 「元に戻す」（画面の上の帯）: 乗せると 0.5 秒以内に出る。乗せている間、ブラウザー標準のツールチップは出ない（title が空）
  const redo = page.locator('header button[title], header button[aria-description]').filter({ hasText: '↷' });
  const redoText = await redo.getAttribute('title');
  expect(redoText).toBeTruthy();
  await redo.hover({ force: true });
  await expect(tip).toBeVisible({ timeout: 500 });
  await expect(tip).toHaveText(redoText!);
  await expect(redo).toHaveAttribute('title', '');
  await expect(redo).toHaveAttribute('aria-description', redoText!);
  await inViewport();
  // 離れると消え、title が元に戻る
  await page.mouse.move(700, 500);
  await expect(tip).toBeHidden();
  await expect(redo).toHaveAttribute('title', redoText!);
  await expect(redo).not.toHaveAttribute('aria-description');

  // 画面の左端（構成ツリーの題名）でも、画面の内側に出る
  await page.getByTestId('tree-root').hover();
  await expect(tip).toBeVisible({ timeout: 500 });
  await inViewport();
  // Esc で消える
  await page.keyboard.press('Escape');
  await expect(tip).toBeHidden();
  await page.mouse.move(700, 500);

  // キーボードのフォーカスでも出る
  await page.getByTestId('tree-root').focus();
  await page.keyboard.press('Shift+Tab');
  await page.keyboard.press('Tab');
  await expect(tip).toBeVisible({ timeout: 500 });
  await expect(page.getByTestId('tree-root')).toHaveAttribute('title', '');
  await page.keyboard.press('Tab');
  await expect(page.getByTestId('tree-root')).not.toHaveAttribute('title', '');

  // 体験の表示中に押せなくなったボタンは、理由がツールチップに出る
  await page.getByTestId('tree-topic').nth(1).click();
  await page.getByTestId('mode-play').click();
  // スクロールするとツールチップは消えるので、先に見える位置へ寄せ、スクロールのイベントが済んでから乗せる
  await page.getByTestId('add-topic').scrollIntoViewIfNeeded();
  await page.evaluate(() => new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r))));
  await page.getByTestId('add-topic').hover({ force: true });
  await expect(tip).toBeVisible({ timeout: 500 });
  await expect(tip).not.toHaveText('');
  await page.mouse.move(700, 500);
  await page.getByTestId('mode-edit').click();

  // ヘルプ（ダイアログの中の Player）: ホットスポットの名前が、ダイアログより手前に出る
  await page.getByTestId('help').click();
  const dialog = page.getByTestId('help-dialog');
  const hotspot = dialog.locator('[data-hotspot]').nth(3);
  const label = await hotspot.getAttribute('aria-label');
  await hotspot.hover();
  await expect(tip).toBeVisible({ timeout: 500 });
  await expect(tip).toHaveText(label!);
  await expect(hotspot.locator('title')).toHaveCount(0);
  await inViewport();
  const onTop = await tip.evaluate((el) => {
    const r = el.getBoundingClientRect();
    // pointer-events: none なので elementFromPoint には出ない。最前面（top layer）にあることを :popover-open で確かめる
    return el.matches(':popover-open') && r.width > 0;
  });
  expect(onTop).toBe(true);
  await page.mouse.move(5, 5);
  await expect(tip).toBeHidden();
  await expect(hotspot.locator('title')).toHaveCount(1);
});
