/**
 * Cropping a picture into an avatar (docs/adr/0085-an-account-uploads-its-avatar.md):
 * the picture covers a square view, dragged to place it and zoomed with a
 * slider, under a circle showing what the avatar keeps. Saving draws the
 * square at AVATAR_SIDE pixels and encodes it as WebP where the browser can,
 * else PNG, then JPEG if that is still over the server's limit.
 */

import { ZoomIn, ZoomOut } from 'lucide-react';
import { useEffect, useRef, useState, type PointerEvent } from 'react';
import { useTranslations } from 'use-intl';

import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

/** The side of the square the server is sent, in pixels. */
export const AVATAR_SIDE = 512;
/** The largest avatar the server accepts (team.AvatarMaxBytes). */
export const AVATAR_MAX_BYTES = 512 << 10;
const VIEW = 256;
const MAX_ZOOM = 3;

interface Size {
  w: number;
  h: number;
}
interface Point {
  x: number;
  y: number;
}

/** How many view pixels one picture pixel is at a zoom: at 1 the picture's short side fills the view. */
export function scaleOf(picture: Size, view: number, zoom: number) {
  return (view / Math.min(picture.w, picture.h)) * zoom;
}

/** The picture's top-left corner in the view, kept where the picture still covers the whole view. */
export function clampOffset(offset: Point, picture: Size, view: number, zoom: number): Point {
  const s = scaleOf(picture, view, zoom);
  return {
    x: Math.min(0, Math.max(view - picture.w * s, offset.x)),
    y: Math.min(0, Math.max(view - picture.h * s, offset.y)),
  };
}

/** The square of the picture, in its own pixels, that the view shows. */
export function sourceSquare(offset: Point, picture: Size, view: number, zoom: number) {
  const s = scaleOf(picture, view, zoom);
  return { x: (0 - offset.x) / s, y: (0 - offset.y) / s, side: view / s };
}

function encode(canvas: HTMLCanvasElement, type: string, quality?: number) {
  return new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, type, quality));
}

/**
 * The dialog that crops `file`, mounted afresh for each file; onSave is given
 * the encoded square and answers whether to close. An account's picture is
 * shown in a circle and a team's icon (ADR 0086) in a rounded square, so each
 * previews the shape it is drawn in.
 */
export function AvatarCrop({ file, kind = 'account', onCancel, onSave }: { file: File; kind?: 'account' | 'team'; onCancel: () => void; onSave: (picture: Blob) => Promise<boolean> }) {
  const t = useTranslations('account');
  const tTeam = useTranslations('team.icon');
  const [picture, setPicture] = useState<(Size & { image: HTMLImageElement; url: string }) | null>(null);
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState<Point>({ x: 0, y: 0 });
  const [saving, setSaving] = useState(false);
  // A file the browser cannot draw (HEIC, say) never loads; say so.
  const [unreadable, setUnreadable] = useState(false);
  const drag = useRef<{ start: Point; from: Point } | null>(null);

  useEffect(() => {
    const url = URL.createObjectURL(file);
    const image = new Image();
    image.onerror = () => setUnreadable(true);
    image.onload = () => {
      const size = { w: image.naturalWidth, h: image.naturalHeight };
      const s = scaleOf(size, VIEW, 1);
      // Centred to start with.
      setOffset({ x: (VIEW - size.w * s) / 2, y: (VIEW - size.h * s) / 2 });
      setPicture({ ...size, image, url });
    };
    image.src = url;
    return () => URL.revokeObjectURL(url);
  }, [file]);

  function zoomTo(next: number) {
    if (!picture) return;
    // Zoom about the view's centre, so the middle of the crop stays put.
    const before = scaleOf(picture, VIEW, zoom);
    const after = scaleOf(picture, VIEW, next);
    const centre = { x: (VIEW / 2 - offset.x) / before, y: (VIEW / 2 - offset.y) / before };
    setZoom(next);
    setOffset(clampOffset({ x: VIEW / 2 - centre.x * after, y: VIEW / 2 - centre.y * after }, picture, VIEW, next));
  }

  function move(e: PointerEvent<HTMLDivElement>) {
    if (!drag.current || !picture) return;
    const { start, from } = drag.current;
    setOffset(clampOffset({ x: from.x + e.clientX - start.x, y: from.y + e.clientY - start.y }, picture, VIEW, zoom));
  }

  async function save() {
    if (!picture) return;
    setSaving(true);
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = AVATAR_SIDE;
    const square = sourceSquare(offset, picture, VIEW, zoom);
    canvas.getContext('2d')?.drawImage(picture.image, square.x, square.y, square.side, square.side, 0, 0, AVATAR_SIDE, AVATAR_SIDE);
    // A browser that cannot write WebP answers with PNG, which a photo can
    // push past the limit; JPEG then keeps it small.
    let blob = await encode(canvas, 'image/webp', 0.9);
    if (!blob || blob.size > AVATAR_MAX_BYTES) blob = await encode(canvas, 'image/jpeg', 0.85);
    if (blob && (await onSave(blob))) onCancel();
    setSaving(false);
  }

  const s = picture ? scaleOf(picture, VIEW, zoom) : 1;
  return (
    <Dialog open onOpenChange={(open) => !open && !saving && onCancel()}>
      <DialogContent className="sm:max-w-sm">
        <DialogHeader>
          <DialogTitle>{kind === 'team' ? tTeam('cropTitle') : t('avatarTitle')}</DialogTitle>
          <DialogDescription>{kind === 'team' ? tTeam('cropHint') : t('avatarHint')}</DialogDescription>
        </DialogHeader>
        {unreadable && <p className="text-sm text-destructive">{t('avatarUnreadable')}</p>}
        <div
          className="relative mx-auto touch-none overflow-hidden rounded-lg bg-muted select-none"
          style={{ width: VIEW, height: VIEW, cursor: picture ? 'grab' : undefined }}
          onPointerDown={(e) => {
            if (!picture) return;
            e.currentTarget.setPointerCapture(e.pointerId);
            drag.current = { start: { x: e.clientX, y: e.clientY }, from: offset };
          }}
          onPointerMove={move}
          onPointerUp={() => (drag.current = null)}
          onPointerCancel={() => (drag.current = null)}
        >
          {picture && (
            <img
              src={picture.url}
              alt=""
              draggable={false}
              className="pointer-events-none absolute top-0 left-0 max-w-none"
              style={{ width: picture.w * s, height: picture.h * s, transform: `translate(${offset.x}px, ${offset.y}px)` }}
            />
          )}
          {/* What the picture keeps: the shape it is drawn in, the rest dimmed. */}
          <div aria-hidden className={cn('pointer-events-none absolute inset-0 shadow-[0_0_0_999px_rgb(0_0_0/0.5)] ring-2 ring-white', kind === 'team' ? 'rounded-[22%]' : 'rounded-full')} />
        </div>
        <label className="flex items-center gap-3">
          <ZoomOut className="size-4 text-muted-foreground" aria-hidden />
          <span className="sr-only">{t('avatarZoom')}</span>
          <input
            type="range"
            min={1}
            max={MAX_ZOOM}
            step={0.01}
            value={zoom}
            disabled={!picture}
            onChange={(e) => zoomTo(Number(e.target.value))}
            className="flex-1 accent-[var(--brand)]"
          />
          <ZoomIn className="size-4 text-muted-foreground" aria-hidden />
        </label>
        <DialogFooter>
          <Button variant="outline" disabled={saving} onClick={onCancel}>
            {t('cancel')}
          </Button>
          <Button disabled={!picture || saving} onClick={() => void save()}>
            {t('avatarSave')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
