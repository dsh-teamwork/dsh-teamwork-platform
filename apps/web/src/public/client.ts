/**
 * The one script the prerendered public pages load (src/public/render.tsx):
 * browser analytics, and the controls src/public/controls.tsx draws: the
 * language menu, the theme button, the copy buttons, and the home page's tide print.
 */

import { PERSON_AVATAR_STYLE as STYLE, personAvatar, personFaceArt, personInitial, pickPersonFace } from '@dsh-teamwork/shared';

import { startAnalytics } from '@/lib/analytics';
import type { Schemas } from '@/lib/api';
import { otherTheme, readTheme, setTheme, watchSystemTheme } from '@/lib/theme';

import { personalizeDownload } from './download';
import { followTide } from './tide';

void startAnalytics();

watchSystemTheme();
personalizeDownload(document, navigator);

// Only load the visible walkthrough. A deliberate pause survives scrolling and tab changes.
for (const button of document.querySelectorAll<HTMLButtonElement>('button[data-demo]')) {
  const video = button.closest('figure')?.querySelector('video');
  const src = video?.dataset.src;
  if (!video || !src) continue;
  const motion = window.matchMedia('(prefers-reduced-motion: reduce)');
  let visible = false;
  let enabled = !motion.matches;
  const update = () => {
    if (!visible || !enabled || document.hidden) {
      video.pause();
      return;
    }
    if (!video.src) video.src = src;
    video.muted = true;
    // Browsers may block autoplay. The play button remains available.
    void video.play().catch(() => button.removeAttribute('data-playing'));
  };
  video.addEventListener('play', () => button.setAttribute('data-playing', ''));
  video.addEventListener('pause', () => button.removeAttribute('data-playing'));
  video.addEventListener('error', () => {
    button.hidden = true;
    video.removeAttribute('src');
    video.load();
    enabled = false;
  });
  button.hidden = false;
  button.addEventListener('click', () => {
    enabled = video.paused;
    update();
  });
  motion.addEventListener('change', () => {
    if (motion.matches) {
      enabled = false;
      update();
    }
  });
  document.addEventListener('visibilitychange', update);
  new IntersectionObserver(([entry]) => {
    visible = entry.isIntersecting;
    update();
  }).observe(video);
}

// The link works without JS. Remember an explicit choice for the console, too.
for (const item of document.querySelectorAll<HTMLAnchorElement>('a[data-locale]')) {
  item.addEventListener('click', async (event) => {
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) return;
    event.preventDefault();
    const current = item.getAttribute('aria-current') === 'page';
    if (current) item.closest('details')?.removeAttribute('open');
    const target = new URL(item.href);
    // Home anchors are shared; documentation headings are translated.
    if (target.pathname === '/' || target.pathname === '/en/') target.hash = location.hash;
    try {
      const res = await fetch('/api/locale', {
        method: 'POST',
        signal: AbortSignal.timeout(3000),
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ locale: item.dataset.locale }),
      });
      if (!res.ok) console.warn('Could not save console language', res.status);
    } catch (error) {
      console.warn('Could not save console language', error);
    }
    if (!current) location.assign(target);
  });
}

// The theme button switches between light and dark; its icon follows `.dark`.
for (const button of document.querySelectorAll<HTMLButtonElement>('button[data-theme-toggle]')) {
  button.addEventListener('click', () => setTheme(otherTheme(readTheme())));
}

for (const products of document.querySelectorAll<HTMLDetailsElement>('[data-products]')) {
  let preview = false;
  products.addEventListener('pointerenter', (event) => {
    preview = event.pointerType === 'mouse' && !!products.closest('nav') && !products.open;
    if (preview) products.open = true;
  });
  products.querySelector('summary')?.addEventListener('click', (event) => {
    if (preview && products.open && event.detail) event.preventDefault();
    preview = false;
  });
  products.addEventListener('pointerleave', (event) => {
    if (event.pointerType === 'mouse' && !products.matches(':focus-within')) products.open = false;
  });
  products.addEventListener('focusout', (event) => {
    if (!products.contains(event.relatedTarget as Node | null)) products.open = false;
  });
}

// An open menu (<details data-menu>) closes on a click outside it, or on Escape.
document.addEventListener('click', (event) => {
  for (const menu of document.querySelectorAll<HTMLDetailsElement>('details[data-menu][open]')) {
    if (!menu.contains(event.target as Node) || (event.target as Element).closest('a')) menu.open = false;
  }
});
document.addEventListener('keydown', (event) => {
  if (event.key !== 'Escape') return;
  for (const menu of document.querySelectorAll<HTMLDetailsElement>('details[data-menu][open]')) menu.open = false;
});

// The copy buttons: the text beside each is selected instead when the clipboard is refused.
for (const button of document.querySelectorAll<HTMLButtonElement>('button[data-copy]')) {
  const label = button.textContent;
  button.addEventListener('click', async () => {
    try {
      await navigator.clipboard.writeText(button.dataset.copy ?? '');
      button.textContent = '✓';
      setTimeout(() => (button.textContent = label), 1500);
    } catch {
      const code = button.parentElement?.querySelector('pre, code');
      if (code) window.getSelection()?.selectAllChildren(code);
    }
  });
}

// Public HTML is shared by sign-in state, never by person. Read the current avatar privately in the browser.
const accountAvatar = document.querySelector<HTMLAnchorElement>('[data-account-avatar]');
if (accountAvatar) {
  void fetch('/api/auth/session', { credentials: 'same-origin', cache: 'no-store' }).then(async (response) => {
    if (!response.ok) return; // Keep the account-link fallback when the session cannot be read.
    const { user } = await response.json() as Schemas['Session'];
    if (!user) { accountAvatar.remove(); return; }
    const avatar = personAvatar(user.image, user.id);
    const art = avatar.kind === 'art' ? avatar.art : personFaceArt(pickPersonFace(user.id));
    const svg = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    svg.setAttribute('viewBox', `0 0 ${STYLE.size} ${STYLE.size}`);
    svg.setAttribute('aria-hidden', 'true');
    svg.classList.add('size-full');
    const shape = (tag: string, attrs: Record<string, string | number>) => {
      const node = document.createElementNS(svg.namespaceURI, tag);
      for (const [key, value] of Object.entries(attrs)) node.setAttribute(key, String(value));
      return node;
    };
    svg.append(shape('rect', { width: STYLE.size, height: STYLE.size, fill: art.plate }));
    const head = shape('g', { transform: art.transform });
    head.append(shape('path', { d: art.hair, fill: art.accent, opacity: STYLE.hairOpacity }), shape('path', { d: art.face, fill: STYLE.paper, opacity: STYLE.faceOpacity }));
    const initial = shape('text', { x: 16, y: 16.5, 'text-anchor': 'middle', 'dominant-baseline': 'central', fill: STYLE.paper, 'font-size': 14, 'font-weight': 600 });
    initial.textContent = personInitial(user.name, user.email);
    svg.append(head, initial);
    accountAvatar.replaceChildren(svg);
    if (avatar.kind === 'image') {
      const image = new Image();
      image.alt = '';
      image.referrerPolicy = 'no-referrer';
      image.className = 'size-full object-cover';
      image.onload = () => accountAvatar.replaceChildren(image);
      // A refused or deleted image leaves the same deterministic face as the console.
      image.src = avatar.src;
    }
  }).catch(() => {
    // Offline: retain the neutral account icon and working account link.
  });
}

// Native scroll carries the content through the water column. Only the ink
// layers need an offset. Measure the document again when its content reflows.
const story = document.querySelector<HTMLElement>('.tide-story');
if (story) followTide(story);

// Public pages are prerendered. Leave the finished reports in place without JS
// or motion, and drive both independent walkthroughs from one pausable clock.
function playReportDemo(demo: HTMLElement) {
  const pause = demo.querySelector<HTMLInputElement>('input')!;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const devices = [...demo.querySelectorAll<HTMLElement>('[data-delay]')].map(device => {
    const screen = device.querySelector<HTMLElement>('.review-screen')!;
    const cursor = device.querySelector<HTMLElement>('.review-cursor');
    const cues = [...device.querySelectorAll<HTMLElement>('[data-at], [data-until], [data-click]')].map(node => ({
      node, start: Number(node.dataset.at ?? 0), end: Number(node.dataset.until ?? Infinity),
      click: Number(node.dataset.click), duration: Number(node.dataset.type),
      text: node.dataset.type ? node.textContent : '',
    }));
    const delay = Number(device.dataset.delay);
    return (seconds: number) => {
      const t = Math.max(0, seconds - delay);
      let target: HTMLElement | undefined;
      let approach = 0;
      for (const { node, start, end, click, duration, text } of cues) {
        const visible = t >= start && t < end;
        node.toggleAttribute('hidden', !visible);
        if (!visible) continue;
        if (text) {
          const progress = Math.min(1, (t - start) / duration);
          // Short bursts, with a pause between phrases while composing a request.
          const typed = duration > 1 ? progress + .022 * Math.sin(progress * 12 * Math.PI) : progress;
          const value = progress === 1 ? text : text.slice(0, Math.floor(typed * text.length));
          if (node.textContent !== value) node.textContent = value;
        }
        if (Number.isNaN(click)) continue;
        node.classList.toggle('pressed', t >= click && t < click + .28);
        if (cursor && t >= click - .65 && t < click + .28 && !node.closest('[hidden]')) {
          target = node;
          approach = Math.max(0, (click - t - .08) / .57) ** 2;
        }
      }
      if (!cursor) return;
      cursor.style.opacity = target ? String(1 - approach) : '0';
      if (target) {
        const rect = target.getBoundingClientRect();
        const bounds = screen.getBoundingClientRect();
        cursor.style.left = `${rect.left - bounds.left + rect.width * .54 - approach * bounds.width * .16}px`;
        cursor.style.top = `${rect.top - bounds.top + rect.height * .5 + approach * bounds.height * .08}px`;
      }
    };
  });
  let elapsed = 0;
  let previous = 0;
  let frame = 0;
  let visible = false;
  function draw(now: number) {
    frame = requestAnimationFrame(draw);
    if (now - previous < 32) return;
    if (previous) elapsed = (elapsed + (now - previous) / 1000) % 19;
    previous = now;
    for (const update of devices) update(elapsed);
  }
  function sync() {
    cancelAnimationFrame(frame);
    previous = 0;
    demo.classList.toggle('playing-tour', !reduced.matches);
    for (const update of devices) update(reduced.matches ? 18 : elapsed);
    if (visible && !document.hidden && !pause.checked && !reduced.matches) frame = requestAnimationFrame(draw);
  }
  new IntersectionObserver(([entry]) => { visible = entry.isIntersecting; sync(); }).observe(demo);
  pause.addEventListener('change', sync);
  reduced.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  sync();
}
const demo = document.querySelector<HTMLElement>('.report-demo');
if (demo) playReportDemo(demo);
