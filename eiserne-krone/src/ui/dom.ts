// Kleine DOM-Hilfen. Spieltexte werden immer escaped, bevor sie in HTML-Strings landen.

export function esc(v: unknown): string {
  return String(v).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]!));
}

export function el<K extends keyof HTMLElementTagNameMap>(tag: K, cls?: string, html?: string): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (html !== undefined) e.innerHTML = html;
  return e;
}

export function fmt(n: number): string {
  const r = Math.round(n);
  return Math.abs(r) >= 10000 ? `${(r / 1000).toFixed(1).replace('.', ',')}k` : String(r);
}

export function signed(n: number): string {
  const r = Math.round(n);
  return r > 0 ? `+${r}` : String(r);
}

let toastTimer = 0;
export function toast(text: string, error = false, ms = 2600): void {
  document.querySelectorAll('.toast').forEach((t) => t.remove());
  const t = el('div', `toast${error ? ' err' : ''}`);
  t.textContent = text;
  t.setAttribute('role', 'status');
  document.body.appendChild(t);
  window.clearTimeout(toastTimer);
  toastTimer = window.setTimeout(() => t.remove(), ms);
  t.addEventListener('click', () => t.remove());
}

/** Modaler Dialog; liefert eine Schließfunktion. */
export function modal(html: string, onClick: (target: HTMLElement, close: () => void) => void, dismissable = true): () => void {
  const m = el('div', 'modal', `<div class="box" role="dialog" aria-modal="true">${html}</div>`);
  const close = () => m.remove();
  m.addEventListener('click', (e) => {
    const t = e.target as HTMLElement;
    if (t === m && dismissable) { close(); return; }
    const b = t.closest('[data-act]') as HTMLElement | null;
    if (b && !(b as HTMLButtonElement).disabled) onClick(b, close);
  });
  document.body.appendChild(m);
  (m.querySelector('button:not([disabled])') as HTMLElement | null)?.focus();
  return close;
}

/** Bestätigungsdialog (ersetzt das blockierte window.confirm). */
export function confirmDialog(title: string, text: string, okLabel: string): Promise<boolean> {
  return new Promise((resolve) => {
    modal(`<h2>${esc(title)}</h2><p class="text">${esc(text)}</p><div class="row" style="margin-top:12px">
      <button data-act="no">Abbrechen</button><button class="primary" data-act="yes">${esc(okLabel)}</button></div>`,
    (b, close) => { close(); resolve(b.dataset.act === 'yes'); });
  });
}
