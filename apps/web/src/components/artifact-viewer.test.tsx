// @vitest-environment jsdom
import { act, type ReactNode, type RefObject, useEffect } from 'react';
import { createRoot, type Root } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';

import type { Schemas } from '@/lib/api';
import { setEditionArtifacts } from '@/lib/edition';

import { ArtifactFrame } from './artifact-viewer';

(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
let container: HTMLDivElement;
let root: Root;
const artifact = { id: 'a', title: 'Report' } as Schemas['ArtifactDetail'];
beforeEach(() => {
  container = document.body.appendChild(document.createElement('div'));
  root = createRoot(container);
});
afterEach(() => {
  act(() => root.unmount());
  container.remove();
  setEditionArtifacts(undefined);
});
const render = () => act(() => root.render(<ArtifactFrame teamId="t" artifact={artifact} version={3} url="https://content.test/a/x/" />));

it('shows the frame alone where no edition wraps it', () => {
  render();
  expect(container.firstElementChild?.tagName).toBe('IFRAME');
});

it("hands an edition's wrapper the frame it shows, the artifact and the version", () => {
  const seen = vi.fn();
  function Wrap({ frame, version, teamId, children }: { frame: RefObject<HTMLIFrameElement | null>; version: number; teamId: string; children: ReactNode }) {
    useEffect(() => seen(frame.current, version, teamId), [frame, version, teamId]);
    return <div data-edition>{children}</div>;
  }
  setEditionArtifacts({ frame: Wrap });
  render();
  const iframe = container.querySelector('[data-edition] > iframe');
  expect(iframe).not.toBeNull();
  expect(seen).toHaveBeenCalledWith(iframe, 3, 't');
});

it("hands an edition's wrapper the stage's ways to open its rail tab and read the artifact again, and none elsewhere", () => {
  const seen = vi.fn();
  function Wrap({ openTab, reload, children }: { openTab?: (id: string) => void; reload?: () => void; children: ReactNode }) {
    useEffect(() => seen(openTab, reload), [openTab, reload]);
    return <>{children}</>;
  }
  setEditionArtifacts({ frame: Wrap });
  render();
  expect(seen).toHaveBeenLastCalledWith(undefined, undefined);
  const openTab = vi.fn(), reload = vi.fn();
  act(() => root.render(<ArtifactFrame teamId="t" artifact={artifact} version={3} url="https://content.test/a/x/" openTab={openTab} reload={reload} />));
  expect(seen).toHaveBeenLastCalledWith(openTab, reload);
});
