/**
 * ヘルプの Topic と文（scripts/help/topics.mjs）を、操作の列の JSON（help/ops.json）にする（ヘルプを作る処理の後半）。
 *
 * 使い方: npm run help:ops
 *   - help/shots/shots.json（scripts/help/shots.mjs が書く）を読み、Topic が使っている図だけを素材にする
 *   - できた help/ops.json は、npm run emanual -- apply に渡す（npm run help:build）
 *
 * 操作が付ける id（asset-1、topic-1、step-1 …）は「まだ使われていない最小の番号」で決まるので、
 * 空のマニュアルに適用する前提で、足した順に数えて後ろの操作から指す。
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { topics } from './topics.mjs';

const ROOT = fileURLToPath(new URL('../../', import.meta.url));
const { shots } = JSON.parse(readFileSync(`${ROOT}help/shots/shots.json`, 'utf8'));
const shotByName = new Map(shots.map((s) => [s.name, s]));

const operations = [];
const op = (name, args) => operations.push({ op: name, args });
const count = { asset: 0, topic: 0, step: 0 };
const next = (kind) => `${kind}-${++count[kind]}`;

// ---- 素材: Topic が使っている図を、最初に出てくる順に足す ---------------------------------
const assetIds = new Map();
const eachStep = (steps, fn) => steps.forEach((s) => (fn(s), eachStep(s.children ?? [], fn)));
for (const topic of topics) {
  eachStep(topic.steps ?? [], (step) => {
    for (const name of step.figures ?? []) {
      if (assetIds.has(name)) continue;
      const shot = shotByName.get(name);
      if (!shot) throw new Error(`「${topic.title}」が使っている図「${name}」が help/shots/shots.json にありません。`);
      op('addAsset', { filename: `assets/${shot.file}`, alt: shot.alt });
      assetIds.set(name, next('asset'));
    }
  });
}

// ---- Topic と手順 ------------------------------------------------------------------------
for (const topic of topics) {
  if (topic.kind !== 'procedure') throw new Error(`「${topic.title}」の種類 ${topic.kind} は、まだ操作の列にできません。`);
  op('addTopic', { kind: topic.kind, title: topic.title });
  const topicId = next('topic');
  if (topic.summary) op('updateTopic', { topicId, summary: topic.summary });

  const keys = new Map(); // 分岐の行き先に使う名前 → 手順の id
  const branches = []; // 手順をすべて足してから付ける
  const addSteps = (steps, parentStepId) => {
    for (const step of steps) {
      op('addStep', parentStepId ? { topicId, text: step.text, parentStepId } : { topicId, text: step.text });
      const stepId = next('step');
      if (step.key) {
        if (keys.has(step.key)) throw new Error(`「${topic.title}」の中で、key「${step.key}」が 2 回使われています。`);
        keys.set(step.key, stepId);
      }
      if (step.expected) op('updateStep', { topicId, stepId, expected: step.expected });
      for (const name of step.figures ?? []) op('addStepAsset', { topicId, stepId, assetId: assetIds.get(name) });
      for (const note of step.notes ?? []) op('addAdmonition', { owner: { kind: 'step', topicId, stepId }, level: note.level, text: note.text });
      for (const b of step.next ?? []) branches.push({ stepId, ...b });
      addSteps(step.children ?? [], stepId);
    }
  };
  addSteps(topic.steps);
  for (const b of branches) {
    const to = keys.get(b.to);
    if (!to) throw new Error(`「${topic.title}」の分岐の行き先「${b.to}」という key の手順がありません。`);
    op('addStepBranch', b.condition ? { topicId, stepId: b.stepId, to, condition: b.condition } : { topicId, stepId: b.stepId, to });
  }
}

const out = `${ROOT}help/ops.json`;
writeFileSync(out, JSON.stringify({ source: 'scripts/help/make-ops.mjs', operations }, null, 2) + '\n');
console.log(`操作 ${operations.length} 個を ${out} に書き出しました（Topic ${count.topic}、手順 ${count.step}、図 ${count.asset}）。`);
