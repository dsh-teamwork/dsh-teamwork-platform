/**
 * The one script the prerendered public pages load (src/public/render.tsx):
 * browser analytics, and the controls src/public/controls.tsx draws: the
 * language menu, the theme button, the copy buttons, and the home page's tide print.
 */

import { PERSON_AVATAR_STYLE as STYLE, personAvatar, personFaceArt, personInitial, pickPersonFace } from '@dsh-teamwork/shared';

import { startAnalytics } from '@/lib/analytics';
import type { Schemas } from '@/lib/api';
import { otherTheme, readTheme, setTheme, watchSystemTheme } from '@/lib/theme';

import { followTide } from './tide';

void startAnalytics();

watchSystemTheme();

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

// The language menu (src/public/controls.tsx): writes the choice (the `locale`
// cookie, and the profile when signed in) and reloads, so the server picks the
// page in that language. A refusal leaves the page as it is.
for (const item of document.querySelectorAll<HTMLButtonElement>('button[data-locale]')) {
  item.addEventListener('click', async () => {
    if (item.getAttribute('aria-checked') === 'true') {
      item.closest('details')?.removeAttribute('open');
      return;
    }
    item.disabled = true;
    try {
      const res = await fetch('/api/locale', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ locale: item.dataset.locale }),
      });
      if (res.ok) {
        location.reload();
        return;
      }
    } catch {
      // Offline: handled below, as a refusal is.
    }
    item.disabled = false;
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
