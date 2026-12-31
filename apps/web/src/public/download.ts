// The static menu stays usable without JavaScript or a recognizable mobile OS.
export function personalizeDownload(doc: Document, device: Pick<Navigator, 'userAgent' | 'maxTouchPoints'>) {
  const menu = doc.querySelector('details[data-app-download]');
  if (!menu) return;
  const { userAgent, maxTouchPoints } = device;
  const ios = /iPhone|iPad|iPod/i.test(userAgent) || (/Macintosh/i.test(userAgent) && maxTouchPoints > 1);
  const store = /Android/i.test(userAgent) ? 'android' : ios ? 'ios' : null;
  if (!store) return;

  const link = menu.querySelector<HTMLAnchorElement>(`a[data-store="${store}"]`);
  const summary = menu.querySelector('summary');
  const icon = link?.querySelector('svg');
  const label = summary?.textContent?.trim();
  if (!link || !summary || !icon || !label) return;

  // Keep the localized call to action and the store's original URL and icon.
  link.className = summary.className;
  link.setAttribute('aria-label', `${label} · ${link.title}`);
  link.replaceChildren(icon, label);
  menu.replaceWith(link);
}
