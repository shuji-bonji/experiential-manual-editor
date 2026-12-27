/**
 * ツールチップ: title 属性（と SVG の <title> 要素）の文を、ブラウザー標準より短い待ち時間で表示する。
 *
 * ブラウザー標準のツールチップは表示までの時間を変えられないので、ポインターが乗っている間
 * （またはキーボードでフォーカスしている間）だけ title を空にし、同じ文を自前の要素で出す。
 * 離れたら title を元に戻すので、マークアップは title のままでよい。
 *
 * - 待ち時間: ポインターを乗せてから SHOW_DELAY ミリ秒。直前（QUICK_WINDOW ミリ秒以内）まで別のツールチップが
 *   出ていたときは待たない（隣のボタンへ移るときに遅れない）。キーボードのフォーカスでは待たない。
 * - 読み上げ: title を空にしている間は、同じ文を aria-description に入れる（SVG の <title> は aria-label）。
 * - 表示位置: 対象のすぐ下の中央。画面の下端に収まらないときは上。左右は画面の内側に収める。
 *   Popover API でページの最前面に出すので、<dialog> や overflow: hidden の中でも切れない。
 * - Esc・クリック・スクロールで消える。タッチ操作では出さない。
 */

/** ポインターを乗せてから表示するまでの時間（ミリ秒） */
export const SHOW_DELAY = 150;
/** 直前のツールチップが消えてからこの時間（ミリ秒）以内なら、待たずに表示する */
export const QUICK_WINDOW = 300;

const GAP = 6;
const MARGIN = 4;

type Trigger = 'hover' | 'focus';

interface Active {
  el: Element;
  trigger: Trigger;
  text: string;
  /** SVG の <title> 要素を外しているとき、その要素 */
  svgTitle?: Element;
  /** こちらで aria-description / aria-label を足したか */
  addedDescription: boolean;
  addedLabel: boolean;
  observer?: MutationObserver;
  timer?: ReturnType<typeof setTimeout>;
  /** Esc やクリックで消した後は、離れるまで出し直さない */
  dismissed: boolean;
}

let active: Active | undefined;
let tip: HTMLElement | undefined;
let lastHidden = -Infinity;
const seen = new WeakSet<Event>();

/** title の文を整える（SVG の <title> は字下げや空行を含むことがある） */
export function tooltipText(raw: string | null | undefined): string {
  return (raw ?? '')
    .split('\n')
    .map((line) => line.trim())
    .filter((line) => line !== '')
    .join('\n');
}

/** 対象の矩形とツールチップの大きさから、表示位置（左上）を決める */
export function tooltipPosition(
  target: { left: number; top: number; right: number; bottom: number },
  size: { width: number; height: number },
  viewport: { width: number; height: number }
): { left: number; top: number } {
  const below = target.bottom + GAP;
  const above = target.top - GAP - size.height;
  const top = below + size.height <= viewport.height - MARGIN || above < MARGIN ? below : above;
  const center = (target.left + target.right) / 2 - size.width / 2;
  const left = Math.max(MARGIN, Math.min(center, viewport.width - size.width - MARGIN));
  return { left, top: Math.max(MARGIN, Math.min(top, viewport.height - size.height - MARGIN)) };
}

function svgTitleOf(el: Element): Element | undefined {
  for (const child of el.children) {
    if (child.localName === 'title' && child.namespaceURI === 'http://www.w3.org/2000/svg') return child;
  }
  return undefined;
}

/** target から上にたどり、ツールチップの文を持つ最も近い要素を探す */
function findSource(target: EventTarget | null): { el: Element; svgTitle?: Element } | undefined {
  let el = target instanceof Element ? target : null;
  for (; el; el = el.parentElement) {
    if (el === active?.el) return active.svgTitle ? { el, svgTitle: active.svgTitle } : { el };
    if (el.namespaceURI === 'http://www.w3.org/2000/svg') {
      const svgTitle = svgTitleOf(el);
      if (svgTitle && tooltipText(svgTitle.textContent) !== '') return { el, svgTitle };
    } else if (tooltipText(el.getAttribute('title')) !== '') {
      return { el };
    }
  }
  return undefined;
}

function tipElement(el: Element): HTMLElement {
  const root = el.getRootNode();
  const parent = root instanceof ShadowRoot ? root : el.ownerDocument.body;
  if (!tip || tip.ownerDocument !== el.ownerDocument) {
    tip = el.ownerDocument.createElement('div');
    tip.className = 'em-tooltip';
    tip.setAttribute('aria-hidden', 'true');
    if ('popover' in tip) tip.setAttribute('popover', 'manual');
    // Shadow DOM の中でも外でも同じ見た目になるよう、スタイルは要素に直接書く
    tip.style.cssText = [
      'position: fixed',
      'inset: auto',
      'margin: 0',
      'z-index: 2147483647',
      'max-width: min(22rem, calc(100vw - 8px))',
      'padding: 0.25rem 0.5rem',
      'border: 0',
      'border-radius: 4px',
      'background: #1c2330',
      'color: #ffffff',
      'font: 0.8rem/1.4 system-ui, -apple-system, "Hiragino Sans", "Yu Gothic UI", "Noto Sans JP", sans-serif',
      'white-space: pre-line',
      'overflow-wrap: anywhere',
      'box-shadow: 0 2px 8px rgb(0 0 0 / 0.25)',
      'pointer-events: none'
    ].join(';');
  }
  if (tip.parentNode !== parent) parent.append(tip);
  return tip;
}

function show(a: Active) {
  if (a !== active || a.dismissed || !a.el.isConnected) return;
  const el = tipElement(a.el);
  el.textContent = a.text;
  el.style.display = 'block';
  el.style.left = '0px';
  el.style.top = '0px';
  if (typeof el.showPopover === 'function') {
    // 後から開いた <dialog> より手前に出すため、毎回開き直す
    if (el.matches(':popover-open')) el.hidePopover();
    el.showPopover();
  }
  const view = el.ownerDocument.defaultView;
  const size = el.getBoundingClientRect();
  const pos = tooltipPosition(a.el.getBoundingClientRect(), size, {
    width: view?.innerWidth ?? size.width,
    height: view?.innerHeight ?? size.height
  });
  el.style.left = `${pos.left}px`;
  el.style.top = `${pos.top}px`;
}

function hide() {
  if (active?.timer !== undefined) {
    clearTimeout(active.timer);
    active.timer = undefined;
  }
  if (!tip || tip.style.display === 'none') return;
  if (typeof tip.hidePopover === 'function' && tip.matches(':popover-open')) tip.hidePopover();
  tip.style.display = 'none';
  lastHidden = performance.now();
}

/** title を空にし、読み上げ用の属性へ同じ文を写す */
function strip(a: Active) {
  if (a.svgTitle) {
    a.svgTitle.remove();
    if (!a.el.hasAttribute('aria-label') && !a.el.hasAttribute('aria-labelledby')) {
      a.el.setAttribute('aria-label', a.text);
      a.addedLabel = true;
    }
    return;
  }
  a.el.setAttribute('title', '');
  if (a.addedDescription || (!a.el.hasAttribute('aria-description') && a.el.getAttribute('aria-label') !== a.text)) {
    a.el.setAttribute('aria-description', a.text);
    a.addedDescription = true;
  }
}

function activate(source: { el: Element; svgTitle?: Element }, trigger: Trigger) {
  deactivate();
  const { el, svgTitle } = source;
  const text = tooltipText(svgTitle ? svgTitle.textContent : el.getAttribute('title'));
  if (text === '') return;
  const a: Active = { el, trigger, text, addedDescription: false, addedLabel: false, dismissed: false, ...(svgTitle ? { svgTitle } : {}) };
  active = a;
  strip(a);
  if (!svgTitle && typeof MutationObserver === 'function') {
    // 表示中にアプリが title を書き換えたら（例: 「拡大」→「縮小」）、その文に追随する
    a.observer = new MutationObserver(() => {
      const now = el.getAttribute('title');
      if (now === '') return;
      if (now === null) {
        // アプリが title を取り除いた。離れるときに古い文を戻さない
        a.text = '';
        if (a.addedDescription) el.removeAttribute('aria-description');
        a.addedDescription = false;
        hide();
        return;
      }
      a.text = tooltipText(now);
      strip(a);
      if (tip && tip.style.display !== 'none') show(a);
    });
    a.observer.observe(el, { attributes: true, attributeFilter: ['title'] });
  }
  const wait = trigger === 'focus' || performance.now() - lastHidden <= QUICK_WINDOW ? 0 : SHOW_DELAY;
  if (wait === 0) show(a);
  else a.timer = setTimeout(() => show(a), wait);
}

function deactivate() {
  const a = active;
  if (!a) return;
  hide();
  active = undefined;
  a.observer?.disconnect();
  if (a.svgTitle) {
    if (a.el.isConnected && !a.svgTitle.isConnected && !svgTitleOf(a.el)) a.el.prepend(a.svgTitle);
    if (a.addedLabel) a.el.removeAttribute('aria-label');
    return;
  }
  if (a.text !== '' && a.el.getAttribute('title') === '') a.el.setAttribute('title', a.text);
  if (a.addedDescription) a.el.removeAttribute('aria-description');
}

function dismiss() {
  if (!active) return;
  active.dismissed = true;
  hide();
}

function first(e: Event): boolean {
  if (seen.has(e)) return false;
  seen.add(e);
  return true;
}

function onPointerOver(e: PointerEvent) {
  if (!first(e) || e.pointerType === 'touch') return;
  if (active && !active.el.isConnected) deactivate();
  const source = findSource(e.target);
  if (!source) {
    if (active?.trigger === 'hover') deactivate();
    return;
  }
  if (source.el === active?.el) return;
  // キーボードでフォーカスしている要素のツールチップは、別の要素にポインターが乗ったら譲る
  activate(source, 'hover');
}

function onPointerOut(e: PointerEvent) {
  if (!first(e) || active?.trigger !== 'hover') return;
  const to = e.relatedTarget;
  if (to instanceof Node && active.el.contains(to)) return;
  deactivate();
}

function onFocusIn(e: FocusEvent) {
  if (!first(e)) return;
  const target = e.target;
  if (!(target instanceof Element)) return;
  let keyboard = true;
  try {
    keyboard = target.matches(':focus-visible');
  } catch {
    /* :focus-visible を知らない環境では、フォーカスのたびに出す */
  }
  if (!keyboard) return;
  const source = findSource(target);
  if (!source || source.el === active?.el) return;
  activate(source, 'focus');
}

function onFocusOut(e: FocusEvent) {
  if (!first(e) || active?.trigger !== 'focus') return;
  deactivate();
}

function onKeyDown(e: KeyboardEvent) {
  if (!first(e)) return;
  if (e.key === 'Escape') dismiss();
}

function onPress(e: Event) {
  if (!first(e)) return;
  dismiss();
  // 押した結果、対象が画面から消えたとき（削除ボタンなど）は pointerout が来ないので、次の描画で片付ける
  queueMicrotask(() => {
    if (active && !active.el.isConnected) deactivate();
  });
}

let scrollListeners = 0;
function onScroll() {
  dismiss();
}

/**
 * root の中の title をツールチップとして表示する。戻り値を呼ぶと止める。
 * Svelte では `{@attach tooltips}` または `use:tooltips` で使える。入れ子に付けても、表示は 1 つだけになる。
 */
export function tooltips(root: HTMLElement): () => void {
  const view = root.ownerDocument.defaultView;
  root.addEventListener('pointerover', onPointerOver);
  root.addEventListener('pointerout', onPointerOut);
  root.addEventListener('focusin', onFocusIn);
  root.addEventListener('focusout', onFocusOut);
  root.addEventListener('keydown', onKeyDown);
  root.addEventListener('pointerdown', onPress);
  root.addEventListener('click', onPress);
  if (scrollListeners++ === 0) view?.addEventListener('scroll', onScroll, { capture: true, passive: true });
  return () => {
    root.removeEventListener('pointerover', onPointerOver);
    root.removeEventListener('pointerout', onPointerOut);
    root.removeEventListener('focusin', onFocusIn);
    root.removeEventListener('focusout', onFocusOut);
    root.removeEventListener('keydown', onKeyDown);
    root.removeEventListener('pointerdown', onPress);
    root.removeEventListener('click', onPress);
    if (--scrollListeners === 0) view?.removeEventListener('scroll', onScroll, { capture: true });
    if (active && root.contains(active.el)) deactivate();
  };
}
