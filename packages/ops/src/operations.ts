/**
 * 操作の一覧。ops.ts の編集の関数 1 つにつき、名前・説明・名前付きの引数（JSON Schema）・戻り値の種類を 1 件書く。
 *
 * - Editor の画面は ops.ts の関数を直接呼ぶ（引数は位置で渡す）。
 * - 画面以外（CLI、LLM のツール呼び出し、変更の提案の JSON）は、この一覧の名前と名前付きの引数で呼ぶ（apply.ts の applyOperation）。
 *   どちらも同じ関数を通るので、結果は同じになる。
 * - `args` は JSON Schema なので、LLM のツール定義の inputSchema にそのまま使える。
 * - Manual を読むだけの関数（assetUsage・findScreen など）と、Manual を受け取らない newManual は、一覧に入れていない。
 *
 * 文字列の引数のうち「空文字で消す」と書いたものは、空文字を渡すと、その項目を JSON から取り除く。
 */
import type { Manual } from '@shuji-bonji/experiential-manual-model';
import * as ops from './ops';
import { OpError, type Added, type AdmonitionOwner, type BlockPath, type ScopeTarget } from './ops';
import type { ArgsSchema, JsonSchema } from './schema';

/** 戻り値の種類。manual: 新しい Manual だけ、added: 作ったものの id も返す、dropped: 取り除いた件数も返す */
export type OperationReturns = 'manual' | 'added' | 'dropped';

export interface OperationDefinition {
  /** 操作の名前（ops.ts の関数名と同じ） */
  name: string;
  /** 何をする操作か（LLM のツール定義の description に使う） */
  description: string;
  /** 名前付きの引数 */
  args: ArgsSchema;
  returns: OperationReturns;
  /** 検査を通った引数で、ops.ts の関数を呼ぶ。対象が見つからないときなどは OpError を投げる */
  run(manual: Manual, args: Record<string, any>): Manual | Added | { manual: Manual; dropped: number };
}

// ---------------------------------------------------------------------------
// 引数の部品
// ---------------------------------------------------------------------------

const str = (description: string): JsonSchema => ({ type: 'string', description });
const int = (description: string): JsonSchema => ({ type: 'integer', description });
const num = (description: string): JsonSchema => ({ type: 'number', description });

const topicId = str('Topic の id');
const screenId = str('画面の id');
const hotspotId = str('ホットスポットの id');
const stepId = str('手順の id');
const assetId = str('素材の id');
const scopeId = str('適用範囲の id');
const groupId = str('目次のまとまりの id');
const delta = int('動かす数。-1 で 1 つ前（上）へ、1 で 1 つ後ろ（下）へ');
const index = int('0 から数えた位置');

const TOPIC_KINDS = ['description', 'procedure', 'screenFlow', 'troubleshooting'] as const;
const BLOCK_KINDS = ['section', 'para', 'list', 'table', 'figure', 'admonition'] as const;
const SHAPES = ['rect', 'circle', 'poly'] as const;
const ACTIONS = ['press', 'input', 'read'] as const;
const LEVELS = ['warning', 'caution', 'note'] as const;

const coords: JsonSchema = {
  type: 'array',
  items: { type: 'number' },
  description: '画像の元の大きさの画素で書いた座標。rect は [x1, y1, x2, y2]、circle は [cx, cy, r]、poly は [x1, y1, x2, y2, …]（6 個以上の偶数個）'
};

const blockPath: JsonSchema = {
  type: 'array',
  items: { type: 'integer' },
  minItems: 1,
  description: 'Topic の blocks の中の位置を、0 から数えた添字の列で書く。例: [1, 0] は blocks[1].children[0]'
};
const blockId = str('Block の id。path の代わりに指定できる（id の無い Block は path で指す）');

const owner: JsonSchema = {
  type: 'object',
  description: '注意書きを付ける先。手順なら { kind: "step", topicId, stepId }、画面なら { kind: "screen", topicId, screenId }',
  properties: { kind: { type: 'string', enum: ['step', 'screen'] }, topicId, stepId, screenId },
  required: ['kind', 'topicId'],
  additionalProperties: false
};

const target: JsonSchema = {
  type: 'object',
  description:
    '適用範囲を付ける先。{ kind: "topic", topicId }、{ kind: "step", topicId, stepId }、{ kind: "screen", topicId, screenId }、{ kind: "block", topicId, path または blockId } のいずれか',
  properties: { kind: { type: 'string', enum: ['topic', 'step', 'screen', 'block'] }, topicId, stepId, screenId, path: blockPath, blockId },
  required: ['kind', 'topicId'],
  additionalProperties: false
};

function define(
  name: string,
  description: string,
  properties: Record<string, JsonSchema>,
  required: string[],
  returns: OperationReturns,
  run: OperationDefinition['run']
): OperationDefinition {
  return { name, description, args: { type: 'object', properties, required, additionalProperties: false }, returns, run };
}

/** 引数のうち、渡されたものだけを取り出す（渡されなかった項目を「消す」と解釈しないため） */
function pick(args: Record<string, any>, keys: string[]): Record<string, any> {
  return Object.fromEntries(keys.filter((k) => args[k] !== undefined).map((k) => [k, args[k]]));
}

function need<T>(value: T | undefined, message: string): T {
  if (value === undefined) throw new OpError(message);
  return value;
}

/** path か blockId から、Block の位置を求める */
function resolveBlockPath(m: Manual, topic: string, a: { path?: BlockPath; blockId?: string }): BlockPath {
  if (a.path !== undefined) return a.path;
  const id = need(a.blockId, 'path か blockId のどちらかを指定してください');
  const t = need(
    m.topics.find((x) => x.id === topic),
    `Topic "${topic}" が見つかりません`
  );
  return need(ops.findBlockPath(t, id), `Block "${id}" が見つかりません`);
}

function toOwner(a: Record<string, any>): AdmonitionOwner {
  if (a.kind === 'step') return { kind: 'step', topicId: a.topicId, stepId: need(a.stepId, 'kind が "step" のときは stepId を指定してください') };
  return { kind: 'screen', topicId: a.topicId, screenId: need(a.screenId, 'kind が "screen" のときは screenId を指定してください') };
}

function toTarget(m: Manual, a: Record<string, any>): ScopeTarget {
  if (a.kind === 'topic') return { kind: 'topic', topicId: a.topicId };
  if (a.kind === 'step') return { kind: 'step', topicId: a.topicId, stepId: need(a.stepId, 'kind が "step" のときは stepId を指定してください') };
  if (a.kind === 'screen') return { kind: 'screen', topicId: a.topicId, screenId: need(a.screenId, 'kind が "screen" のときは screenId を指定してください') };
  return { kind: 'block', topicId: a.topicId, path: resolveBlockPath(m, a.topicId, a) };
}

// ---------------------------------------------------------------------------
// 一覧
// ---------------------------------------------------------------------------

export const operations: readonly OperationDefinition[] = [
  // ---- Manual ----
  define(
    'updateManual',
    'マニュアルの題名・言語・説明・版を直す。description と versionDate は空文字で消す',
    {
      title: str('題名'),
      language: str('言語（例: ja）'),
      description: str('説明'),
      versionNumber: str('版の番号（例: 1.0）'),
      versionDate: str('版の日付（例: 2026-12-27）')
    },
    [],
    'manual',
    (m, a) => ops.updateManual(m, pick(a, ['title', 'language', 'description', 'versionNumber', 'versionDate']))
  ),

  // ---- Topic ----
  define(
    'addTopic',
    'Topic を末尾に足す。kind は description（説明）・procedure（手順）・screenFlow（画面の流れ）・troubleshooting（困ったとき）。groupId を渡すと、目次のそのまとまりの末尾に入れる。足した Topic の id（topic-N）を返す',
    {
      kind: { type: 'string', enum: TOPIC_KINDS, description: 'Topic の種類' },
      title: str('題名'),
      groupId: str('足した Topic を入れる、目次のまとまりの id（省くと、どのまとまりにも入れない）')
    },
    ['kind', 'title'],
    'added',
    (m, a) => ops.addTopic(m, a.kind, a.title, a.groupId)
  ),
  define(
    'updateTopic',
    'Topic の題名・要約・種類を直す。summary は空文字で消す',
    { topicId, title: str('題名'), summary: str('要約'), kind: { type: 'string', enum: TOPIC_KINDS, description: 'Topic の種類' } },
    ['topicId'],
    'manual',
    (m, a) => ops.updateTopic(m, a.topicId, pick(a, ['title', 'summary', 'kind']))
  ),
  define(
    'moveTopic',
    'Topic の、目次での並び順を動かす。まとまりに入っている Topic は、そのまとまりの中で動く。入っていない Topic は、入っていない Topic どうしの中で動く。端にあって動かせないときは何も変えない',
    { topicId, delta },
    ['topicId', 'delta'],
    'manual',
    (m, a) => ops.moveTopic(m, a.topicId, a.delta)
  ),
  define('removeTopic', 'Topic を消す。その中の画面・手順・Block も消え、目次のまとまりからも外れる', { topicId }, ['topicId'], 'manual', (m, a) =>
    ops.removeTopic(m, a.topicId)
  ),

  // ---- 目次のまとまり ----
  define(
    'addTopicGroup',
    '目次のまとまり（見出しと、その下に並べる Topic）を末尾に足す。足したまとまりの id（group-N）を返す。Topic は setTopicGroup か、addTopic の groupId で入れる',
    { title: str('目次に出す見出し') },
    ['title'],
    'added',
    (m, a) => ops.addTopicGroup(m, a.title)
  ),
  define('updateTopicGroup', '目次のまとまりの見出しを直す', { groupId, title: str('目次に出す見出し') }, ['groupId'], 'manual', (m, a) =>
    ops.updateTopicGroup(m, a.groupId, pick(a, ['title']))
  ),
  define(
    'moveTopicGroup',
    '目次のまとまりの並び順を動かす。端にあって動かせないときは何も変えない',
    { groupId, delta },
    ['groupId', 'delta'],
    'manual',
    (m, a) => ops.moveTopicGroup(m, a.groupId, a.delta)
  ),
  define(
    'removeTopicGroup',
    '目次のまとまりを消す。入っていた Topic は消えず、どのまとまりにも入っていない Topic になる',
    { groupId },
    ['groupId'],
    'manual',
    (m, a) => ops.removeTopicGroup(m, a.groupId)
  ),
  define(
    'setTopicGroup',
    'Topic を入れる目次のまとまりを決める。今のまとまりからは外れ、groupId のまとまりの末尾に入る。groupId に null を渡すと、どのまとまりにも入れない',
    { topicId, groupId: { type: ['string', 'null'], description: '目次のまとまりの id。null で、どのまとまりにも入れない' } },
    ['topicId', 'groupId'],
    'manual',
    (m, a) => ops.setTopicGroup(m, a.topicId, a.groupId)
  ),

  // ---- 素材 ----
  define(
    'addAsset',
    '素材（画像）を足す。filename は manual.json からの相対パス（例: assets/top.png）。同じパスが既にあれば top-2.png のように番号を足す。足した素材の id（asset-N）を返す',
    {
      filename: str('画像のパス（manual.json からの相対パス）'),
      mediaType: str('メディアタイプ（例: image/png）'),
      alt: str('代替テキスト'),
      hash: str('ファイルのハッシュ（sha256:… の形）'),
      width: int('画像の幅（画素）'),
      height: int('画像の高さ（画素）')
    },
    ['filename'],
    'added',
    (m, a) => ops.addAsset(m, { filename: a.filename, ...pick(a, ['mediaType', 'alt', 'hash', 'width', 'height']) })
  ),
  define(
    'updateAsset',
    '素材の代替テキストと出典を直す。どちらも空文字で消す',
    { assetId, alt: str('代替テキスト'), credit: str('出典') },
    ['assetId'],
    'manual',
    (m, a) => ops.updateAsset(m, a.assetId, pick(a, ['alt', 'credit']))
  ),
  define(
    'updateAssetSource',
    '素材の原本の項目（パス・メディアタイプ・ハッシュ・幅・高さ）を直す。data に null を渡すと、埋め込んであった data URL を外す',
    {
      assetId,
      path: str('画像のパス（manual.json からの相対パス）'),
      mediaType: str('メディアタイプ'),
      hash: str('ファイルのハッシュ（sha256:… の形）'),
      width: int('画像の幅（画素）'),
      height: int('画像の高さ（画素）'),
      data: { type: ['string', 'null'], description: '埋め込む data URL。null で外す' }
    },
    ['assetId'],
    'manual',
    (m, a) => ops.updateAssetSource(m, a.assetId, pick(a, ['path', 'mediaType', 'hash', 'width', 'height', 'data']))
  ),
  define(
    'removeAsset',
    '素材を 1 つ取り除く。参照している画面・手順・Block はそのまま残る（参照切れは検査で見つかる）',
    { assetId },
    ['assetId'],
    'manual',
    (m, a) => ops.removeAsset(m, a.assetId)
  ),
  define('removeUnusedAssets', 'どこからも参照されていない素材をすべて取り除く', {}, [], 'manual', (m) => ops.removeUnusedAssets(m)),

  // ---- 画面 ----
  define(
    'addScreen',
    '画面の流れの Topic に、素材の画像を使う画面を足す。Topic の最初の 1 枚は開始画面になる。足した画面の id（screen-N）を返す',
    { topicId, assetId, caption: str('画面の名前') },
    ['topicId', 'assetId'],
    'added',
    (m, a) => ops.addScreen(m, a.topicId, a.assetId, a.caption)
  ),
  define(
    'updateScreen',
    '画面の名前・説明・画像を直す。caption と description は空文字で消す',
    { topicId, screenId, caption: str('画面の名前'), description: str('説明'), assetId: str('差し替える画像の素材の id') },
    ['topicId', 'screenId'],
    'manual',
    (m, a) =>
      ops.updateScreen(m, a.topicId, a.screenId, { ...pick(a, ['caption', 'description']), ...(a.assetId !== undefined ? { assetRef: a.assetId } : {}) })
  ),
  define('setStartScreen', 'Topic の開始画面を決める', { topicId, screenId }, ['topicId', 'screenId'], 'manual', (m, a) =>
    ops.setStartScreen(m, a.topicId, a.screenId)
  ),
  define(
    'moveScreen',
    '画面の並び順を動かす。端にあって動かせないときは何も変えない',
    { topicId, screenId, delta },
    ['topicId', 'screenId', 'delta'],
    'manual',
    (m, a) => ops.moveScreen(m, a.topicId, a.screenId, a.delta)
  ),
  define(
    'removeScreen',
    '画面を消す。開始画面だったときは、残った最初の画面が開始画面になる。この画面を指す遷移は残る（検査で見つかる）',
    { topicId, screenId },
    ['topicId', 'screenId'],
    'manual',
    (m, a) => ops.removeScreen(m, a.topicId, a.screenId)
  ),

  // ---- ホットスポット ----
  define(
    'addHotspot',
    '画面にホットスポット（押す・入力する・読む場所）を足す。action を省くと press。足したホットスポットの id（hotspot-N）を返す',
    {
      topicId,
      screenId,
      shape: { type: 'string', enum: SHAPES, description: '形' },
      coords,
      label: str('ラベル'),
      description: str('説明（名前とは別に書く文）'),
      action: { type: 'string', enum: ACTIONS, description: '操作の種類' }
    },
    ['topicId', 'screenId', 'shape', 'coords'],
    'added',
    (m, a) => ops.addHotspot(m, a.topicId, a.screenId, { shape: a.shape, coords: a.coords, ...pick(a, ['label', 'description', 'action']) })
  ),
  define(
    'updateHotspot',
    'ホットスポットのラベル・説明・操作の種類・座標を直す。label・description・action は空文字で消す',
    {
      topicId,
      screenId,
      hotspotId,
      label: str('ラベル'),
      description: str('説明（名前とは別に書く文）'),
      action: { type: 'string', enum: [...ACTIONS, ''], description: '操作の種類' },
      coords
    },
    ['topicId', 'screenId', 'hotspotId'],
    'manual',
    (m, a) => ops.updateHotspot(m, a.topicId, a.screenId, a.hotspotId, pick(a, ['label', 'description', 'action', 'coords']))
  ),
  define(
    'moveHotspot',
    'ホットスポットを dx, dy（画像の画素）だけ動かす',
    { topicId, screenId, hotspotId, dx: num('横に動かす量（画素）'), dy: num('縦に動かす量（画素）') },
    ['topicId', 'screenId', 'hotspotId', 'dx', 'dy'],
    'manual',
    (m, a) => ops.moveHotspot(m, a.topicId, a.screenId, a.hotspotId, a.dx, a.dy)
  ),
  define(
    'scaleHotspots',
    '画面のすべてのホットスポットの座標を、縮尺 sx, sy で変換する（画像を差し替えて大きさが変わったときに使う）',
    {
      topicId,
      screenId,
      sx: { type: 'number', exclusiveMinimum: 0, description: '横の縮尺' },
      sy: { type: 'number', exclusiveMinimum: 0, description: '縦の縮尺' }
    },
    ['topicId', 'screenId', 'sx', 'sy'],
    'manual',
    (m, a) => ops.scaleHotspots(m, a.topicId, a.screenId, a.sx, a.sy)
  ),
  define('removeHotspot', 'ホットスポットを消す', { topicId, screenId, hotspotId }, ['topicId', 'screenId', 'hotspotId'], 'manual', (m, a) =>
    ops.removeHotspot(m, a.topicId, a.screenId, a.hotspotId)
  ),
  define(
    'setTransition',
    'ホットスポットに遷移先（画面の id か手順の id）を付ける。to に null を渡すと遷移を外す。遷移先があるかどうかは確かめない（検査で見つかる）',
    {
      topicId,
      screenId,
      hotspotId,
      to: { type: ['string', 'null'], description: '遷移先の画面の id か手順の id。null で外す' },
      label: str('遷移のラベル'),
      condition: str('遷移の条件')
    },
    ['topicId', 'screenId', 'hotspotId', 'to'],
    'manual',
    (m, a) => ops.setTransition(m, a.topicId, a.screenId, a.hotspotId, a.to, pick(a, ['label', 'condition']))
  ),
  define(
    'dropBrokenTransitions',
    '遷移先が画面にも手順にも無い遷移を、すべてのホットスポットから外す。外した件数を返す',
    {},
    [],
    'dropped',
    (m) => ops.dropBrokenTransitions(m)
  ),

  // ---- 手順 ----
  define(
    'addStep',
    '手順を末尾に足す。parentStepId を指定すると、その手順の子として足す。足した手順の id（step-N）を返す',
    { topicId, text: str('手順の文'), parentStepId: str('親にする手順の id') },
    ['topicId', 'text'],
    'added',
    (m, a) => ops.addStep(m, a.topicId, a.text, a.parentStepId)
  ),
  define(
    'insertStepAfter',
    '手順の直後に、同じ階層の手順を足す。足した手順の id（step-N）を返す',
    { topicId, stepId, text: str('手順の文') },
    ['topicId', 'stepId'],
    'added',
    (m, a) => ops.insertStepAfter(m, a.topicId, a.stepId, a.text)
  ),
  define(
    'updateStep',
    '手順の文・結果・問い・指す場所を直す。expected・question・targetRef は空文字で消す',
    {
      topicId,
      stepId,
      text: str('手順の文'),
      expected: str('操作した結果'),
      question: str('問い（困ったときの Topic で使う）'),
      targetRef: str('この手順が指すホットスポットか Block の id')
    },
    ['topicId', 'stepId'],
    'manual',
    (m, a) => ops.updateStep(m, a.topicId, a.stepId, pick(a, ['text', 'expected', 'question', 'targetRef']))
  ),
  define(
    'moveStep',
    '手順を、同じ階層の中で動かす。端にあって動かせないときは何も変えない',
    { topicId, stepId, delta },
    ['topicId', 'stepId', 'delta'],
    'manual',
    (m, a) => ops.moveStep(m, a.topicId, a.stepId, a.delta)
  ),
  define(
    'indentStep',
    '手順を、直前の手順の子にする（1 段下げる）。直前に同じ階層の手順が無いときは何も変えない',
    { topicId, stepId },
    ['topicId', 'stepId'],
    'manual',
    (m, a) => ops.indentStep(m, a.topicId, a.stepId)
  ),
  define(
    'outdentStep',
    '手順を、親の手順の直後に出す（1 段上げる）。最上位の手順のときは何も変えない',
    { topicId, stepId },
    ['topicId', 'stepId'],
    'manual',
    (m, a) => ops.outdentStep(m, a.topicId, a.stepId)
  ),
  define('removeStep', '手順を消す。子の手順も消える', { topicId, stepId }, ['topicId', 'stepId'], 'manual', (m, a) => ops.removeStep(m, a.topicId, a.stepId)),
  define(
    'setStepAssets',
    '手順の図を丸ごと置き換える。空の配列で図を無くす。素材があるかどうかは確かめない（検査で見つかる）',
    { topicId, stepId, assetIds: { type: 'array', items: { type: 'string' }, description: '図にする素材の id の並び' } },
    ['topicId', 'stepId', 'assetIds'],
    'manual',
    (m, a) => ops.setStepAssets(m, a.topicId, a.stepId, a.assetIds)
  ),
  define('addStepAsset', '手順に図を 1 つ足す。既に付いているときは何も変えない', { topicId, stepId, assetId }, ['topicId', 'stepId', 'assetId'], 'manual', (m, a) =>
    ops.addStepAsset(m, a.topicId, a.stepId, a.assetId)
  ),

  // ---- 手順の分岐 ----
  define(
    'addStepBranch',
    '手順の末尾に分岐（条件と行き先）を足す。行き先があるかどうかは確かめない（検査で見つかる）',
    { topicId, stepId, to: str('行き先の手順の id か画面の id'), condition: str('分岐の条件') },
    ['topicId', 'stepId', 'to'],
    'manual',
    (m, a) => ops.addStepBranch(m, a.topicId, a.stepId, a.to, a.condition)
  ),
  define(
    'updateStepBranch',
    '手順の分岐を直す。condition は空文字で消す',
    { topicId, stepId, index, to: str('行き先の手順の id か画面の id'), condition: str('分岐の条件') },
    ['topicId', 'stepId', 'index'],
    'manual',
    (m, a) => ops.updateStepBranch(m, a.topicId, a.stepId, a.index, pick(a, ['to', 'condition']))
  ),
  define('removeStepBranch', '手順の分岐を消す', { topicId, stepId, index }, ['topicId', 'stepId', 'index'], 'manual', (m, a) =>
    ops.removeStepBranch(m, a.topicId, a.stepId, a.index)
  ),

  // ---- 答え（困ったとき） ----
  define(
    'addAnswer',
    '問いを持つ手順に、答え（文と行き先）を足す',
    { topicId, stepId, text: str('答えの文（例: はい）'), to: str('行き先の手順の id') },
    ['topicId', 'stepId', 'text', 'to'],
    'manual',
    (m, a) => ops.addAnswer(m, a.topicId, a.stepId, a.text, a.to)
  ),
  define(
    'updateAnswer',
    '答えを直す。condition は空文字で消す',
    { topicId, stepId, index, text: str('答えの文'), to: str('行き先の手順の id'), condition: str('条件') },
    ['topicId', 'stepId', 'index'],
    'manual',
    (m, a) => ops.updateAnswer(m, a.topicId, a.stepId, a.index, pick(a, ['text', 'to', 'condition']))
  ),
  define('removeAnswer', '答えを消す', { topicId, stepId, index }, ['topicId', 'stepId', 'index'], 'manual', (m, a) =>
    ops.removeAnswer(m, a.topicId, a.stepId, a.index)
  ),
  define(
    'moveAnswer',
    '答えの並び順を動かす。端にあって動かせないときは何も変えない',
    { topicId, stepId, index, delta },
    ['topicId', 'stepId', 'index', 'delta'],
    'manual',
    (m, a) => ops.moveAnswer(m, a.topicId, a.stepId, a.index, a.delta)
  ),

  // ---- 説明の Block ----
  define(
    'addBlock',
    '説明の Topic に Block を足す。parentPath か parentBlockId を指定すると、その Block（section）の中に入る。index を省くと末尾に入る。足した Block の id（block-N）を返す',
    {
      topicId,
      kind: { type: 'string', enum: BLOCK_KINDS, description: 'Block の種類' },
      parentPath: { ...blockPath, description: '親にする Block の位置（添字の列）' },
      parentBlockId: str('親にする Block の id。parentPath の代わりに指定できる'),
      index: int('入れる位置（0 から数える）')
    },
    ['topicId', 'kind'],
    'added',
    (m, a) => {
      const parentPath =
        a.parentPath !== undefined || a.parentBlockId !== undefined ? resolveBlockPath(m, a.topicId, { path: a.parentPath, blockId: a.parentBlockId }) : undefined;
      return ops.addBlock(m, a.topicId, a.kind, { parentPath, index: a.index });
    }
  ),
  define(
    'updateBlock',
    'Block の中身を直す。Block は path か blockId で指す。title・text・assetId は空文字で消す',
    {
      topicId,
      path: blockPath,
      blockId,
      title: str('見出し（section）'),
      text: str('文（para・admonition）'),
      items: { type: 'array', items: { type: 'string' }, description: '箇条書きの項目（list）' },
      ordered: { type: 'boolean', description: '番号付きの箇条書きにするか（list）' },
      rows: { type: 'array', items: { type: 'array', items: { type: 'string' } }, description: '表の行（table）。1 行は文字列の配列' },
      assetId: str('図にする素材の id（figure）'),
      level: { type: 'string', enum: LEVELS, description: '注意書きの種類（admonition）' }
    },
    ['topicId'],
    'manual',
    (m, a) =>
      ops.updateBlock(m, a.topicId, resolveBlockPath(m, a.topicId, a), {
        ...pick(a, ['title', 'text', 'items', 'ordered', 'rows', 'level']),
        ...(a.assetId !== undefined ? { assetRef: a.assetId } : {})
      })
  ),
  define('removeBlock', 'Block を消す。Block は path か blockId で指す', { topicId, path: blockPath, blockId }, ['topicId'], 'manual', (m, a) =>
    ops.removeBlock(m, a.topicId, resolveBlockPath(m, a.topicId, a))
  ),
  define(
    'moveBlock',
    'Block を、同じ親の中で動かす。Block は path か blockId で指す。端にあって動かせないときは何も変えない',
    { topicId, path: blockPath, blockId, delta },
    ['topicId', 'delta'],
    'manual',
    (m, a) => ops.moveBlock(m, a.topicId, resolveBlockPath(m, a.topicId, a), a.delta)
  ),

  // ---- 注意書き ----
  define(
    'addAdmonition',
    '手順か画面に注意書きを足す',
    { owner, level: { type: 'string', enum: LEVELS, description: '注意書きの種類' }, text: str('注意書きの文') },
    ['owner', 'level', 'text'],
    'manual',
    (m, a) => ops.addAdmonition(m, toOwner(a.owner), a.level, a.text)
  ),
  define(
    'updateAdmonition',
    '手順か画面の注意書きを直す',
    { owner, index, level: { type: 'string', enum: LEVELS, description: '注意書きの種類' }, text: str('注意書きの文') },
    ['owner', 'index'],
    'manual',
    (m, a) => ops.updateAdmonition(m, toOwner(a.owner), a.index, pick(a, ['level', 'text']))
  ),
  define('removeAdmonition', '手順か画面の注意書きを消す', { owner, index }, ['owner', 'index'], 'manual', (m, a) =>
    ops.removeAdmonition(m, toOwner(a.owner), a.index)
  ),

  // ---- 適用範囲 ----
  define(
    'addScope',
    '適用範囲（例: 機種が MV-50 のとき）を足す。足した適用範囲の id（scope-N）を返す',
    {
      property: str('条件にする項目の名前（例: model）'),
      values: { type: 'array', items: { type: 'string' }, description: '当てはまる値の並び' },
      displayText: str('画面に出す名前')
    },
    ['property', 'values', 'displayText'],
    'added',
    (m, a) => ops.addScope(m, { property: a.property, values: a.values, displayText: a.displayText })
  ),
  define(
    'updateScope',
    '適用範囲を直す',
    {
      scopeId,
      property: str('条件にする項目の名前'),
      values: { type: 'array', items: { type: 'string' }, description: '当てはまる値の並び' },
      displayText: str('画面に出す名前')
    },
    ['scopeId'],
    'manual',
    (m, a) => ops.updateScope(m, a.scopeId, pick(a, ['property', 'values', 'displayText']))
  ),
  define('removeScope', '適用範囲を消す。Topic・手順・画面・Block に付けてあったものも外す', { scopeId }, ['scopeId'], 'manual', (m, a) =>
    ops.removeScope(m, a.scopeId)
  ),
  define(
    'setScopeRef',
    'Topic・手順・画面・Block に、適用範囲を付ける（on: true）か外す（on: false）',
    { target, scopeId, on: { type: 'boolean', description: 'true で付ける、false で外す' } },
    ['target', 'scopeId', 'on'],
    'manual',
    (m, a) => ops.setScopeRef(m, toTarget(m, a.target), a.scopeId, a.on)
  )
];

const byName = new Map(operations.map((o) => [o.name, o]));

/** 名前から操作の定義を引く。無ければ undefined */
export function findOperation(name: string): OperationDefinition | undefined {
  return byName.get(name);
}
