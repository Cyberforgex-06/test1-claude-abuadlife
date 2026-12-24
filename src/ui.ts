// Small DOM helpers.
export function esc(v: unknown): string {
  return String(v ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]!);
}

export const app = () => document.getElementById('app')!;

export function render(html: string) {
  app().innerHTML = html;
  window.scrollTo(0, 0);
}

export function $<T extends HTMLElement = HTMLElement>(sel: string, root: ParentNode = document): T {
  return root.querySelector(sel) as T;
}

export function on(sel: string, event: string, fn: (e: Event, el: HTMLElement) => void, root: ParentNode = document) {
  root.querySelectorAll<HTMLElement>(sel).forEach((el) => el.addEventListener(event, (e) => fn(e, el)));
}

let toastTimer: number | undefined;
export function toast(message: string) {
  document.querySelector('.toast')?.remove();
  const el = document.createElement('div');
  el.className = 'toast';
  el.setAttribute('role', 'status');
  el.textContent = message;
  document.body.appendChild(el);
  clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => el.remove(), 3500);
}

export function showError(container: HTMLElement | null, message: string) {
  if (!container) return toast(message);
  container.innerHTML = `<div class="error" role="alert">${esc(message)}</div>`;
}

export function setBusy(btn: HTMLButtonElement | null, busy: boolean, label?: string) {
  if (!btn) return;
  if (busy) { btn.dataset.label = btn.textContent ?? ''; btn.textContent = label ?? 'Please wait…'; btn.disabled = true; }
  else { btn.textContent = btn.dataset.label ?? btn.textContent; btn.disabled = false; }
}
