/** Tiny typed DOM builder used across all UI modules. */

export type Child = Node | string | number | null | undefined | false | Child[];

export interface Props {
  class?: string;
  style?: string | Partial<Record<string, string>>;
  dataset?: Record<string, string>;
  attrs?: Record<string, string | number | boolean | undefined>;
  text?: string;
  html?: never; // intentionally unsupported: never inject raw HTML
  on?: Partial<{ [K in keyof HTMLElementEventMap]: (ev: HTMLElementEventMap[K]) => void }>;
}

export function h<K extends keyof HTMLElementTagNameMap>(
  tag: K,
  props: Props | null = null,
  ...children: Child[]
): HTMLElementTagNameMap[K] {
  const el = document.createElement(tag);
  if (props) {
    if (props.class) el.className = props.class;
    if (props.style !== undefined) {
      if (typeof props.style === 'string') {
        el.setAttribute('style', props.style);
      } else {
        for (const [k, v] of Object.entries(props.style)) {
          if (v !== undefined) el.style.setProperty(k, v);
        }
      }
    }
    if (props.dataset) {
      for (const [k, v] of Object.entries(props.dataset)) el.dataset[k] = v;
    }
    if (props.attrs) {
      for (const [k, v] of Object.entries(props.attrs)) {
        if (v === undefined || v === false) continue;
        el.setAttribute(k, v === true ? '' : String(v));
      }
    }
    if (props.text !== undefined) el.textContent = props.text;
    if (props.on) {
      for (const [type, handler] of Object.entries(props.on)) {
        if (handler) el.addEventListener(type, handler as EventListener);
      }
    }
  }
  append(el, children);
  return el;
}

export function append(parent: Node, children: Child[]): void {
  for (const c of children) {
    if (c === null || c === undefined || c === false) continue;
    if (Array.isArray(c)) append(parent, c);
    else if (c instanceof Node) parent.appendChild(c);
    else parent.appendChild(document.createTextNode(String(c)));
  }
}

export function clear(el: Element): void {
  while (el.firstChild) el.removeChild(el.firstChild);
}

export function button(
  label: Child,
  onClick: (ev: MouseEvent) => void,
  cls = '',
  attrs: Record<string, string | number | boolean | undefined> = {},
): HTMLButtonElement {
  return h(
    'button',
    { class: `ps1-btn ${cls}`.trim(), attrs: { type: 'button', ...attrs }, on: { click: onClick } },
    label,
  );
}

export function kbd(key: string): HTMLElement {
  return h('kbd', null, key);
}

export function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

export function fmtTime(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const m = Math.floor(s / 60);
  return `${m}:${String(s % 60).padStart(2, '0')}`;
}

export function fmtNum(n: number): string {
  return Math.floor(n).toLocaleString('en-US');
}

/** Returns true when the keyboard event originated in a text-entry control. */
export function isTypingTarget(t: EventTarget | null): boolean {
  if (!(t instanceof HTMLElement)) return false;
  if (t.isContentEditable) return true;
  if (t instanceof HTMLTextAreaElement || t instanceof HTMLSelectElement) return true;
  if (t instanceof HTMLInputElement) {
    return !['checkbox', 'radio', 'range', 'button', 'submit', 'file'].includes(t.type);
  }
  return false;
}

let toastTimer = 0;
export function toast(root: HTMLElement, message: string, ms = 1800): void {
  root.querySelector('.toast')?.remove();
  const t = h('div', { class: 'toast ps1-win', attrs: { role: 'status' } }, message);
  root.appendChild(t);
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t.remove(), ms);
}
