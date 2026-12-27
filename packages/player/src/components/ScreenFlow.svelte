<!--
  P-1 画面遷移: 通った画面の列（パン屑）、ステージ、右の欄、戻る・最初から・ヒント。
  状態は runtime の createFlow が持ち、この部品は描くだけ。
  行き先が手順（Step）のときは画面を変えず、onleave で外に知らせる（外枠が P-2 を開く）。
-->
<script lang="ts">
  import type { Hotspot, Manual } from '@shuji-bonji/experiential-manual-model';
  import { createFlow, type FlowState, type PressResult } from '../runtime/flow.js';
  import { assetSize } from '../runtime/assets.js';
  import { findScreen, type Target } from '../runtime/lookup.js';
  import type { ScopeSelection } from '../runtime/scope.js';
  import ScreenPane from './ScreenPane.svelte';
  import Stage from './Stage.svelte';
  import { t, type Lang } from './text.js';

  interface Props {
    manual: Manual;
    topicId: string;
    /** 最初に開く画面の id */
    startScreen?: string;
    scope?: ScopeSelection;
    hints?: boolean;
    /**
     * 練習の表示（試作）。読み手が自分で押す場所を探す形にする:
     * 画面の説明を「やること」として画像の上に出し、右の「押せる場所」の一覧（答えの一覧になる）を出さない。
     * ホットスポットの外を押したときにも返事をし、先へ進む場所が無い画面に着いたら「できました」を出す
     */
    practice?: boolean;
    /** 練習の表示で、「できました」の横に出す「次へ」の行き先（外枠が、目次の次の Topic を渡す） */
    next?: { title: string; go: () => void };
    baseUrl?: string | URL;
    lang?: Lang;
    /** 行き先が手順のとき */
    onleave?: (target: Target) => void;
    /** 画面が変わったとき */
    onchange?: (state: FlowState) => void;
    /** 素材の URL と大きさを外から与える（Stage に渡す） */
    resolveAsset?: (assetRef: string) => { url?: string; width?: number; height?: number } | undefined;
  }

  let {
    manual,
    topicId,
    startScreen,
    scope = {},
    hints = $bindable(false),
    practice = false,
    next,
    baseUrl,
    lang = 'ja',
    onleave,
    onchange,
    resolveAsset
  }: Props = $props();

  const flow = $derived.by(() => {
    const options = startScreen !== undefined ? { startScreen, scope } : { scope };
    return createFlow(manual, topicId, options);
  });

  let view = $state<FlowState | undefined>();
  let last = $state<PressResult | undefined>();
  /** 練習の表示で、今の画面でホットスポットの外を押した回数 */
  let misses = $state(0);
  /** 練習の表示で、今の画面までに押した回数（外れも数える） */
  let presses = $state(0);

  $effect(() => {
    last = undefined;
    if (!flow) {
      view = undefined;
      return;
    }
    return flow.subscribe((s) => {
      view = s;
    });
  });

  $effect(() => {
    flow?.setScope(scope);
  });

  /** 練習の表示で、文字を書いている途中の「入力」のホットスポット */
  let typing = $state<Hotspot | undefined>();
  let typed = $state('');
  let emptyInput = $state(false);
  let stageWidth = $state(0);

  /** 入力欄を置く場所（画像に対する割合）と、文字の大きさ */
  const typingBox = $derived.by(() => {
    if (!typing || !view?.screen) return undefined;
    const size = resolveAsset?.(view.screen.assetRef) ?? assetSize(manual, view.screen.assetRef);
    const width = size?.width ?? 1280;
    const height = size?.height ?? 1024;
    const c = typing.coords;
    let x1: number, y1: number, x2: number, y2: number;
    if (typing.shape === 'circle') {
      const [cx = 0, cy = 0, r = 0] = c;
      [x1, y1, x2, y2] = [cx - r, cy - r, cx + r, cy + r];
    } else {
      const xs = c.filter((_, i) => i % 2 === 0);
      const ys = c.filter((_, i) => i % 2 === 1);
      [x1, y1, x2, y2] = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
    }
    const scale = stageWidth > 0 ? stageWidth / width : 1;
    return {
      left: (x1 / width) * 100,
      top: (y1 / height) * 100,
      width: ((x2 - x1) / width) * 100,
      height: ((y2 - y1) / height) * 100,
      font: Math.max(11, Math.min(18, (y2 - y1) * scale * 0.45))
    };
  });

  function focusNow(node: HTMLInputElement) {
    node.focus();
  }

  function submitTyping(e: SubmitEvent) {
    e.preventDefault();
    if (!typing) return;
    if (typed.trim() === '') {
      emptyInput = true;
      return;
    }
    const h = typing;
    typing = undefined;
    commit(h);
  }

  function cancelTyping() {
    typing = undefined;
    typed = '';
    emptyInput = false;
  }

  function press(h: Hotspot) {
    // 練習の表示では、「入力」の場所を押すと、その場所に入力欄を出す。書いて Enter を押すと進む
    if (practice && h.action === 'input' && h.transition) {
      typing = h;
      typed = '';
      emptyInput = false;
      last = undefined;
      return;
    }
    typing = undefined;
    commit(h);
  }

  function commit(h: Hotspot) {
    if (!flow) return;
    const r = flow.press(h.id);
    last = r;
    presses += 1;
    if (r.type === 'moved') misses = 0;
    if (r.type === 'moved' && view) onchange?.(view);
    if (r.type === 'step') onleave?.({ kind: 'step', ...r.target });
  }

  /** 練習の表示で、ホットスポットの外を押したとき */
  function miss(e: MouseEvent) {
    if (!practice || done) return;
    // ホットスポットを押したときは、Stage が伝播を止めているのでここには来ない
    if ((e.target as Element | null)?.closest?.('[data-hotspot], .typing')) return;
    typing = undefined;
    last = undefined;
    misses += 1;
    presses += 1;
  }

  function back() {
    flow?.back();
    typing = undefined;
    last = undefined;
    misses = 0;
    if (view) onchange?.(view);
  }
  function restart() {
    flow?.restart();
    typing = undefined;
    last = undefined;
    misses = 0;
    presses = 0;
    if (view) onchange?.(view);
  }

  const message = $derived.by(() => {
    if (!last) return '';
    switch (last.type) {
      case 'moved':
        return last.condition ? t(lang, 'flow.condition', { text: last.condition }) : '';
      case 'noTransition':
        return t(lang, 'flow.noTransition');
      case 'read':
        // 説明のためのホットスポット。ラベルが説明そのものなので、それを出す。練習の表示では、ラベルを返事としてそのまま出す
        if (practice) return last.hotspot.description ?? last.hotspot.label ?? last.hotspot.id;
        return t(lang, 'flow.read', { label: last.hotspot.label ?? last.hotspot.id });
      case 'notFound':
        return t(lang, 'flow.notFound', { to: last.to });
      case 'notApplicable':
        return last.condition ? `${t(lang, 'flow.notApplicable')}（${last.condition}）` : t(lang, 'flow.notApplicable');
      case 'step':
        return t(lang, 'flow.step', { title: last.target.topic.title });
      default:
        return '';
    }
  });

  /** 練習の表示で、先へ進む場所（遷移のあるホットスポット）が無い画面に着いたか */
  const done = $derived(practice && !!view?.screen && !view.pressable.some((p) => p.hotspot.action !== 'read' && p.target));
  const missMessage = $derived(misses === 0 ? '' : t(lang, misses >= 2 && !hints ? 'practice.missHint' : 'practice.miss'));

  const caption = (id: string) => findScreen(manual, id)?.screen.caption ?? id;
</script>

{#if view?.screen}
  <section class="em-flow">
    <header>
      <h2>{view.topic.title}</h2>
<!-- 練習の表示では、通った画面の列を出さない（行ったり来たりするので長くなる） -->
      {#if !practice}
        <ol class="trail" aria-label="trail">
          {#each view.trail as id, i (i)}
            <li class:current={i === view.trail.length - 1}>{caption(id)}</li>
          {/each}
        </ol>
      {/if}
    </header>
    {#if practice}
      {#if view.topic.summary}<p class="goal">{view.topic.summary}</p>{/if}
      <div class="task" class:done>
        <p class="what"><span class="tag">{t(lang, done ? 'practice.done' : 'practice.task')}</span>{view.screen.description ?? ''}</p>
        <p class="reply" role="status" aria-live="polite">
          {#if typing}{t(lang, emptyInput ? 'practice.typeEmpty' : 'practice.type')}{:else}{message || missMessage}{/if}
        </p>
        {#if done && next}
          <button type="button" class="next" onclick={next.go}>{t(lang, 'practice.next', { title: next.title })} →</button>
        {/if}
      </div>
      <!-- 外れた場所を押したことを知るために、画像の全体で click を受ける。キーボードでは、ホットスポットを Tab で順に移れる -->
      <!-- svelte-ignore a11y_click_events_have_key_events, a11y_no_static_element_interactions -->
      <div class="stage wide" onclick={miss} bind:clientWidth={stageWidth}>
        <Stage {manual} screen={view.screen} {baseUrl} {hints} onpress={press} {resolveAsset} />
        {#if typing && typingBox}
          <form
            class="typing"
            style="left: {typingBox.left}%; top: {typingBox.top}%; width: {typingBox.width}%; height: {typingBox.height}%"
            onsubmit={submitTyping}
          >
            <input
              type="text"
              bind:value={typed}
              aria-label={typing.label ?? typing.id}
              style="font-size: {typingBox.font}px"
              onkeydown={(e) => e.key === 'Escape' && cancelTyping()}
              use:focusNow
            />
          </form>
        {/if}
      </div>
    {:else}
    <div class="body">
      <div class="stage">
        <Stage {manual} screen={view.screen} {baseUrl} {hints} onpress={press} {resolveAsset} />
        {#if message}<p class="msg" role="status">{message}</p>{/if}
      </div>
      <ScreenPane screen={view.screen} pressable={view.pressable} {lang} onpress={press} />
    </div>
    {/if}
    <footer>
      <button type="button" disabled={!view.canBack} onclick={back}>← {t(lang, 'flow.back')}</button>
      <button type="button" disabled={!view.canBack} onclick={restart}>{t(lang, 'flow.restart')}</button>
      {#if practice}<span class="count">{t(lang, 'practice.count', { n: String(presses) })}</span>{/if}
      <label><input type="checkbox" bind:checked={hints} /> {t(lang, 'flow.hints')}</label>
    </footer>
  </section>
{:else}
  <p class="em-flow muted">{t(lang, 'manual.noTopic', { id: topicId })}</p>
{/if}

<style>
  .em-flow {
    container-type: inline-size;
    font: 0.95rem/1.6 var(--em-font, system-ui, sans-serif);
    color: var(--em-text, #1c2330);
  }
  header {
    display: flex;
    flex-wrap: wrap;
    align-items: baseline;
    gap: 0.5rem 1rem;
    margin-bottom: 0.75rem;
  }
  h2 {
    margin: 0;
    font-size: 1.2rem;
  }
  .trail {
    list-style: none;
    display: flex;
    flex-wrap: wrap;
    gap: 0.25rem;
    margin: 0 0 0 auto;
    padding: 0;
    font-size: 0.85rem;
    color: var(--em-muted, #5d6878);
  }
  .trail li + li::before {
    content: '›';
    margin-right: 0.25rem;
  }
  .trail .current {
    color: var(--em-text, #1c2330);
    font-weight: 600;
  }
  .body {
    display: grid;
    grid-template-columns: minmax(0, 2fr) minmax(14rem, 1fr);
    gap: 1rem;
    align-items: start;
  }
  @container (max-width: 44rem) {
    .body {
      grid-template-columns: minmax(0, 1fr);
    }
  }
  .goal {
    margin: 0 0 0.6rem;
    color: var(--em-muted, #5d6878);
  }
  /* 画像が縦に長いので、下へ送っても「やること」と返事が見えるように、上に留める */
  .task {
    position: sticky;
    top: 0;
    z-index: 1;
    margin: 0 0 0.6rem;
    padding: 0.6rem 0.8rem;
    border: 1px solid var(--em-accent, #1f5fbf);
    border-left-width: 6px;
    border-radius: var(--em-radius, 6px);
    background: var(--em-accent-soft, #dbe8fb);
  }
  .task.done {
    border-color: var(--em-ok, #1b7f4b);
    background: var(--em-ok-soft, #dff3e8);
  }
  .task p {
    margin: 0;
  }
  .task .what {
    font-size: 1.05rem;
    font-weight: 600;
  }
  .task .tag {
    display: inline-block;
    margin-right: 0.6em;
    padding: 0 0.6em;
    border-radius: 999px;
    background: var(--em-accent, #1f5fbf);
    color: var(--em-surface, #fff);
    font-size: 0.8rem;
    font-weight: 600;
    vertical-align: 0.1em;
  }
  .task.done .tag {
    background: var(--em-ok, #1b7f4b);
  }
  /* 返事の行は、文が無いときも高さを保つ（文が出たときに画像が下へ動くと、押す場所がずれる） */
  .task .reply {
    min-height: 1.6em;
    margin-top: 0.25rem;
    color: var(--em-warn, #8a5a00);
  }
  .stage.wide {
    position: relative;
    cursor: default;
  }
  .typing {
    position: absolute;
    margin: 0;
  }
  .typing input {
    box-sizing: border-box;
    width: 100%;
    height: 100%;
    min-height: 1.6em;
    padding: 0 0.4em;
    font-family: inherit;
    color: var(--em-text, #1c2330);
    background: var(--em-surface, #fff);
    border: 2px solid var(--em-accent, #1f5fbf);
    border-radius: 4px;
    outline: none;
    box-shadow: 0 0 0 3px var(--em-accent-soft, #dbe8fb);
  }
  .task .next {
    margin-top: 0.4rem;
    font: inherit;
    font-weight: 600;
    padding: 0.3rem 0.9rem;
    color: var(--em-surface, #fff);
    background: var(--em-ok, #1b7f4b);
    border: none;
    border-radius: var(--em-radius, 6px);
    cursor: pointer;
  }
  .count {
    color: var(--em-muted, #5d6878);
    font-size: 0.85rem;
  }
  .msg {
    margin: 0.5rem 0 0;
    color: var(--em-warn, #8a5a00);
  }
  footer {
    display: flex;
    flex-wrap: wrap;
    align-items: center;
    gap: 0.5rem 1rem;
    margin-top: 0.75rem;
    padding-top: 0.5rem;
    border-top: 1px solid var(--em-border, #d3d9e2);
  }
  footer button {
    font: inherit;
    color: inherit;
    padding: 0.3rem 0.8rem;
    border: 1px solid var(--em-border, #d3d9e2);
    border-radius: var(--em-radius, 6px);
    background: var(--em-surface, #fff);
    cursor: pointer;
  }
  footer button:disabled {
    opacity: 0.5;
    cursor: default;
  }
  footer label {
    margin-left: auto;
    display: flex;
    align-items: center;
    gap: 0.3rem;
  }
  .muted {
    color: var(--em-muted, #5d6878);
  }
</style>
