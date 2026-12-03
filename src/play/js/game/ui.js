// Tiny DOM helpers: modal cards, toasts, and click actions by data-act.

/** Escapes text for HTML. */
export function esc(s) {
  return String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
}

/** Wires a root element so that clicking [data-act=name] calls actions[name](element). */
export function bindActions(root, getActions) {
  root.addEventListener('click', (e) => {
    const el = e.target.closest('[data-act]');
    if (!el || !root.contains(el) || el.disabled) return;
    const fn = getActions()[el.dataset.act];
    if (fn) { e.preventDefault(); fn(el); }
  });
}

/** Modal card + toast. */
export class Ui {
  constructor(modalEl, toastEl) {
    this.modalEl = modalEl; this.card = modalEl.querySelector('.card'); this.toastEl = toastEl;
    this.actions = {};
    bindActions(this.card, () => this.actions);
  }
  /** Shows a card with the given HTML; buttons call actions by data-act. */
  modal(html, actions = {}, opts = {}) {
    this.actions = actions;
    this.card.className = 'card' + (opts.wide ? ' wide' : '') + (opts.cls ? ' ' + opts.cls : '');
    this.card.innerHTML = html;
    this.modalEl.hidden = false;
    this.card.scrollTop = 0;
  }
  /** Hides the card. */
  closeModal() { this.modalEl.hidden = true; this.actions = {}; this.card.innerHTML = ''; }
  /** True while a card is open. */
  get open() { return !this.modalEl.hidden; }
  /** Shows a short message for 3.5 s. */
  toast(s) {
    this.toastEl.textContent = s; this.toastEl.classList.add('show');
    clearTimeout(this.tt); this.tt = setTimeout(() => this.toastEl.classList.remove('show'), 3500);
  }
}
