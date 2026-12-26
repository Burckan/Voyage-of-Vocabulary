// The game as an app: "Install the app" button, a copy for use without a connection (sw.js) and updates.
import { el, openSheet, note } from './dom.js';
export const APP_BUILD = 'c786e2d222';
const ua = navigator.userAgent, isIOS = /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1), isMacSafari = !isIOS && /Macintosh/.test(ua) && /Version\/[\d.]+.*Safari/.test(ua) && !/Chrome|Chromium|Edg|Firefox/.test(ua);
const standalone = () => matchMedia('(display-mode: standalone)').matches || navigator.standalone === true;
const button = document.getElementById('to-install'); let prompt = null;
const refresh = () => { button.hidden = standalone() || !(prompt || isIOS || isMacSafari); };
addEventListener('beforeinstallprompt', e => { e.preventDefault(); prompt = e; refresh(); });
addEventListener('appinstalled', () => { prompt = null; refresh(); note('Installed. You can now open Voyage from its icon.'); });
button.addEventListener('click', async () => {
  if (prompt) { const p = prompt; prompt = null; try { p.prompt(); await p.userChoice; } catch (_) {} return refresh(); }
  const steps = isIOS ? ['Tap the <b>Share</b> button of the browser.', 'Scroll down and tap <b>Add to Home Screen</b>.', 'Tap <b>Add</b>. The game appears on your Home Screen as <b>Voyage</b>.'] : ['In the menu bar, choose <b>File</b>, then <b>Add to Dock</b>.', 'Click <b>Add</b>. The game opens from the Dock as <b>Voyage</b>.'];
  openSheet(el(`<div><h2>Install the app</h2><ol class="steps">${steps.map(s => `<li>${s}</li>`).join('')}</ol><p>Open the app once while you are online. After that it also works without a connection.</p><p>The app keeps its own lanterns, so install it before you light many of them here.</p></div>`), { label: 'Install the app' });
});
refresh();

if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost') && !new URLSearchParams(location.search).has('nosw')) {
  let asked = false, touched = false; for (const t of ['pointerdown', 'keydown']) addEventListener(t, () => { touched = true; }, { capture: true, once: true });
  const update = reg => { if (!reg.waiting) return location.reload(); asked = true; reg.waiting.postMessage({ type: 'skip-waiting' }); };
  // A page nobody has touched changes to the new version by itself. Once the player has started, only a notice appears.
  const offerUpdate = reg => (touched ? note('A new version of the game is ready.', { time: 0, actions: [{ label: 'Update now', do: () => update(reg) }, { label: 'Later' }] }) : update(reg));
  navigator.serviceWorker.addEventListener('controllerchange', () => { if (asked) location.reload(); });
  navigator.serviceWorker.addEventListener('message', e => { if (e.data && e.data.type === 'voice-saved' && e.data.fresh) note('The game is saved on this device and works without a connection.'); });
  addEventListener('load', () => navigator.serviceWorker.register('sw.js').then(reg => {
    const watch = sw => sw && sw.addEventListener('statechange', () => { if (sw.state === 'installed' && navigator.serviceWorker.controller) offerUpdate(reg); });
    if (reg.waiting && navigator.serviceWorker.controller) offerUpdate(reg); watch(reg.installing); reg.addEventListener('updatefound', () => watch(reg.installing));
    navigator.serviceWorker.ready.then(r => r.active && r.active.postMessage({ type: 'save-voice' }));
    let checked = Date.now(); document.addEventListener('visibilitychange', () => { if (!document.hidden && Date.now() - checked > 18e5) { checked = Date.now(); reg.update().catch(() => {}); } });
  }).catch(() => {}));
}
