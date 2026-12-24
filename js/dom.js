import { addDays } from './rules.js';
export const esc = t => String(t).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);
export const el = html => { const t = document.createElement('template'); t.innerHTML = html.trim(); return t.content.firstElementChild; };
export const plural = (n, one, many = one + 's') => `${n} ${n === 1 ? one : many}`;
export const dayName = (d, today) => (d === addDays(today, 1) ? 'tomorrow' : 'on ' + new Date(d + 'T12:00').toLocaleDateString('en-GB', { day: 'numeric', month: 'long' }));
export const SPEAKER = '<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M4 9.5v5h3.5L12 18.5v-13L7.5 9.5zM15.5 9a4 4 0 0 1 0 6M18 6.5a7.6 7.6 0 0 1 0 11"/></svg>';
export const LANTERN = on => `<svg class="lamp${on ? ' is-lit' : ''}" viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path class="glass" d="M8 9h8v8.5H8z"/><path d="M7 9h10M7 17.5h10M8 9v8.5M16 9v8.5M9 9l1.4-3h3.2L15 9M12 6V3.5M8.5 20.5h7M10 17.5v3M14 17.5v3" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round"/></svg>`;

// What lies under a panel or under the sea cannot be tapped, typed in or read out.
export const cover = () => { const at = id => document.getElementById(id), sheet = !!document.querySelector('.veil'); at('home').inert = sheet || !at('stage').hidden; at('stage').inert = sheet; };

// A panel over the page. It takes the keyboard with it, closes with Escape or a tap outside, and gives the focus back.
export function openSheet(content, { label, onClose, wide = false } = {}) {
  const back = document.activeElement, wrap = el(`<div class="veil"><section class="sheet${wide ? ' is-wide' : ''}" role="dialog" aria-modal="true" aria-label="${esc(label)}"><button type="button" class="close" aria-label="Close"><svg viewBox="0 0 24 24" width="22" height="22" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg></button></section></div>`), box = wrap.firstElementChild;
  box.append(content); document.getElementById('sheets').append(wrap); document.body.classList.add('has-sheet'); cover();
  const close = () => { if (!wrap.isConnected) return; wrap.remove(); removeEventListener('keydown', keys, true); document.body.classList.toggle('has-sheet', !!document.querySelector('.veil')); cover(); if (back && back.isConnected) back.focus({ preventScroll: true }); if (onClose) onClose(); };
  const keys = e => {
    if (wrap !== document.getElementById('sheets').lastElementChild) return;
    if (e.key === 'Escape') { e.preventDefault(); e.stopPropagation(); close(); }
    if (e.key === 'Tab') { const all = [...box.querySelectorAll('button, input, select, summary, a[href], [tabindex="0"]')].filter(x => !x.disabled && x.offsetParent !== null), first = all[0], last = all[all.length - 1]; if (e.shiftKey && document.activeElement === first) { e.preventDefault(); last.focus(); } else if (!e.shiftKey && document.activeElement === last) { e.preventDefault(); first.focus(); } }
  };
  addEventListener('keydown', keys, true);
  wrap.addEventListener('click', e => { if (e.target === wrap) close(); }); box.querySelector('.close').addEventListener('click', close);
  (box.querySelector('[data-first]') || box.querySelector('.close')).focus({ preventScroll: true });
  return { box, close };
}
export function note(text, { actions = [], time = 5000 } = {}) {
  const n = el(`<div class="note"><span>${esc(text)}</span></div>`), gone = () => n.remove();
  for (const a of actions) { const b = el(`<button type="button">${esc(a.label)}</button>`); b.addEventListener('click', () => { gone(); a.do && a.do(); }); n.append(b); }
  document.getElementById('notes').append(n); if (time) setTimeout(gone, time); return gone;
}
