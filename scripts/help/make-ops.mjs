/**
 * ヘルプの Topic と文（scripts/help/topics.mjs）を、操作の列の JSON（help/ops.json）にする（ヘルプを作る処理の後半）。
 *
 * 使い方: npm run help:ops
 *   - help/shots.json（scripts/help/shots.mjs が書く）を読み、Topic が使っている図だけを素材にする
 *   - できた help/ops.json は、npm run emanual -- apply に渡す（npm run help:build）
 *
 * 4 種類の Topic（手順・困ったとき・説明・画面の流れ）を操作の列にできる。書き方は topics.mjs の先頭にある。
 * topics.mjs が { practice: id } と書いた Topic は、help/practice.json（scripts/help/practice.mjs が書く）の場面を画面の流れにする。
 * 操作が付ける id（asset-1、topic-1、step-1 …）は「まだ使われていない最小の番号」で決まるので、
 * 空のマニュアルに適用する前提で、足した順に数えて後ろの操作から指す。
 */
import { existsSync, readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { groups, manual, topics } from './topics.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const { shots } = JSON.parse(readFileSync(`${ROOT}help/shots.json`, 'utf8'));
const shotByName = new Map(shots.map((s) => [s.name, s]));
// 「やってみる」形の場面（scripts/help/practice.mjs が書く）
const practiceFile = `${ROOT}help/practice.json`;
const practice = existsSync(practiceFile) ? JSON.parse(readFileSync(practiceFile, 'utf8')) : { images: [], topics: [] };
const practiceById = new Map(practice.topics.map((t) => [t.id, t]));
const practiceAlt = new Map(practice.images.map((i) => [i.file, i.alt]));
/** { practice: id } と書かれた Topic の場面を返す */
function practiceOf(topic) {
  const found = practiceById.get(topic.practice);
  if (!found) fail(topic, `場面「${topic.practice}」が help/practice.json にありません。先に npm run help:practice を実行してください。`);
  return found;
}

const operations = [];
const op = (name, args) => operations.push({ op: name, args });
const count = { asset: 0, group: 0, topic: 0, step: 0, screen: 0, hotspot: 0, block: 0 };
const next = (kind) => `${kind}-${++count[kind]}`;
const fail = (topic, text) => {
  throw new Error(`「${topic.title}」: ${text}`);
};

if (manual.description) op('updateManual', { description: manual.description });

// ---- 素材: Topic が使っている図を、最初に出てくる順に足す ---------------------------------
const assetIds = new Map();
const eachStep = (steps, fn) => steps.forEach((s) => (fn(s), eachStep(s.children ?? [], fn)));
const eachBlock = (blocks, fn) => blocks.forEach((b) => (fn(b), eachBlock(b.children ?? [], fn)));
function useShot(topic, name) {
  const shot = shotByName.get(name);
  if (!shot) fail(topic, `図「${name}」が help/shots.json にありません。`);
  if (!assetIds.has(name)) {
    op('addAsset', { filename: `assets/${shot.file}`, alt: shot.alt });
    assetIds.set(name, next('asset'));
  }
  return shot;
}
/** 「やってみる」形の場面の画像を、素材にする */
function usePracticeImage(file) {
  const name = `practice:${file}`;
  if (!assetIds.has(name)) {
    op('addAsset', { filename: `assets/${file}`, alt: practiceAlt.get(file) ?? file });
    assetIds.set(name, next('asset'));
  }
  return assetIds.get(name);
}
for (const topic of topics) {
  if (topic.practice) {
    for (const screen of practiceOf(topic).screens) usePracticeImage(screen.image);
    continue;
  }
  eachStep(topic.steps ?? [], (step) => (step.figures ?? []).forEach((name) => useShot(topic, name)));
  eachBlock(topic.blocks ?? [], (block) => block.figure && useShot(topic, block.figure));
  for (const screen of topic.screens ?? []) useShot(topic, screen.shot);
}

// ---- 手順（procedure）と、困ったとき（troubleshooting）-------------------------------------
function addStepsOf(topic, topicId) {
  const keys = new Map(); // 分岐と答えの行き先に使う名前 → 手順の id
  const later = []; // 手順をすべて足してから付ける、分岐と答え
  const addSteps = (steps, parentStepId) => {
    for (const step of steps) {
      op('addStep', parentStepId ? { topicId, text: step.text, parentStepId } : { topicId, text: step.text });
      const stepId = next('step');
      if (step.key) {
        if (keys.has(step.key)) fail(topic, `key「${step.key}」が 2 回使われています。`);
        keys.set(step.key, stepId);
      }
      const patch = {};
      if (step.expected) patch.expected = step.expected;
      if (step.question) patch.question = step.question;
      if (Object.keys(patch).length > 0) op('updateStep', { topicId, stepId, ...patch });
      for (const name of step.figures ?? []) op('addStepAsset', { topicId, stepId, assetId: assetIds.get(name) });
      for (const note of step.notes ?? []) op('addAdmonition', { owner: { kind: 'step', topicId, stepId }, level: note.level, text: note.text });
      for (const b of step.next ?? []) later.push({ kind: 'branch', stepId, ...b });
      for (const a of step.answers ?? []) later.push({ kind: 'answer', stepId, ...a });
      addSteps(step.children ?? [], stepId);
    }
  };
  addSteps(topic.steps ?? []);
  for (const x of later) {
    const to = keys.get(x.to);
    if (!to) fail(topic, `行き先「${x.to}」という key の手順がありません。`);
    if (x.kind === 'answer') op('addAnswer', { topicId, stepId: x.stepId, text: x.text, to });
    else op('addStepBranch', x.condition ? { topicId, stepId: x.stepId, to, condition: x.condition } : { topicId, stepId: x.stepId, to });
  }
}

// ---- 説明（description）--------------------------------------------------------------------
function addBlocksOf(topic, topicId) {
  const addBlocks = (blocks, parentBlockId) => {
    for (const block of blocks) {
      op('addBlock', parentBlockId ? { topicId, kind: block.kind, parentBlockId } : { topicId, kind: block.kind });
      const blockId = next('block');
      const patch = {};
      for (const key of ['title', 'text', 'items', 'ordered', 'rows', 'level']) if (block[key] !== undefined) patch[key] = block[key];
      if (block.figure) patch.assetId = assetIds.get(block.figure);
      op('updateBlock', { topicId, blockId, ...patch });
      if (block.children) addBlocks(block.children, blockId);
    }
  };
  addBlocks(topic.blocks ?? []);
}

// ---- 画面の流れ（screenFlow）---------------------------------------------------------------
function addScreensOf(topic, topicId) {
  const keys = new Map(); // 遷移先に使う名前 → 画面の id
  const later = []; // 画面をすべて足してから付ける、遷移
  for (const screen of topic.screens ?? []) {
    const shot = shotByName.get(screen.shot);
    op('addScreen', { topicId, assetId: assetIds.get(screen.shot), caption: screen.caption });
    const screenId = next('screen');
    if (keys.has(screen.key)) fail(topic, `key「${screen.key}」が 2 回使われています。`);
    keys.set(screen.key, screenId);
    if (screen.description) op('updateScreen', { topicId, screenId, description: screen.description });
    for (const note of screen.notes ?? []) op('addAdmonition', { owner: { kind: 'screen', topicId, screenId }, level: note.level, text: note.text });
    for (const h of screen.hotspots ?? []) {
      const coords = shot.marks[h.at];
      if (!coords) fail(topic, `図「${screen.shot}」に、位置「${h.at}」がありません。`);
      op('addHotspot', { topicId, screenId, shape: 'rect', coords, label: h.label, action: h.to ? 'press' : 'read' });
      const hotspotId = next('hotspot');
      if (h.to) later.push({ screenId, hotspotId, to: h.to });
    }
  }
  for (const x of later) {
    const to = keys.get(x.to);
    if (!to) fail(topic, `遷移先「${x.to}」という key の画面がありません。`);
    op('setTransition', { topicId, screenId: x.screenId, hotspotId: x.hotspotId, to });
  }
}

// ---- 「やってみる」形の画面の流れ（help/practice.json の場面を、そのまま操作にする）--------
function addPracticeOf(topic, topicId) {
  const keys = new Map();
  const later = [];
  for (const screen of practiceOf(topic).screens) {
    op('addScreen', { topicId, assetId: usePracticeImage(screen.image), caption: screen.caption });
    const screenId = next('screen');
    keys.set(screen.key, screenId);
    op('updateScreen', { topicId, screenId, description: screen.description });
    for (const h of screen.hotspots) {
      // 返事だけの場所は、名前（label）とは別に、返事の文（description）を持つ
      op('addHotspot', { topicId, screenId, shape: 'rect', coords: h.coords, label: h.label, action: h.action, ...(h.text ? { description: h.text } : {}) });
      const hotspotId = next('hotspot');
      if (h.to) later.push({ screenId, hotspotId, to: h.to });
    }
  }
  for (const x of later) {
    const to = keys.get(x.to);
    if (!to) fail(topic, `遷移先「${x.to}」という key の場面がありません。`);
    op('setTransition', { topicId, screenId: x.screenId, hotspotId: x.hotspotId, to });
  }
}

// ---- 目次のまとまりと Topic: まとまりを足し、その中に Topic を足す ---------------------------
for (const group of groups) {
  op('addTopicGroup', { title: group.title });
  const groupId = next('group');
  for (const topic of group.topics) {
    if (topic.practice) {
      const found = practiceOf(topic);
      op('addTopic', { kind: 'screenFlow', title: found.title, groupId });
      const topicId = next('topic');
      op('updateTopic', { topicId, summary: found.summary });
      addPracticeOf(topic, topicId);
      continue;
    }
    op('addTopic', { kind: topic.kind, title: topic.title, groupId });
    const topicId = next('topic');
    if (topic.summary) op('updateTopic', { topicId, summary: topic.summary });
    if (topic.kind === 'procedure' || topic.kind === 'troubleshooting') addStepsOf(topic, topicId);
    else if (topic.kind === 'description') addBlocksOf(topic, topicId);
    else if (topic.kind === 'screenFlow') addScreensOf(topic, topicId);
    else fail(topic, `種類 ${topic.kind} は、操作の列にできません。`);
  }
}

const out = `${ROOT}help/ops.json`;
writeFileSync(out, JSON.stringify({ source: 'scripts/help/make-ops.mjs', operations }, null, 2) + '\n');
console.log(`操作 ${operations.length} 個を ${out} に書き出しました（まとまり ${count.group}、Topic ${count.topic}、手順 ${count.step}、画面 ${count.screen}、ホットスポット ${count.hotspot}、Block ${count.block}、図 ${count.asset}）。`);
