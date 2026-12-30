/**
 * The woodcut follows the reader into deep water. At the surface, the swells
 * travel through the engraved water independently of the reader's scroll.
 */

export function followTide(story: HTMLElement) {
  const surface = story.querySelector<HTMLElement>('.tide-surface')!;
  const swimZone = story.querySelector<HTMLElement>('.tide-swim-zone')!;
  const traveller = swimZone.querySelector<SVGSVGElement>('.whale-traveller')!;
  traveller.pauseAnimations();
  const deep = story.querySelector<HTMLElement>('.tide-deep')!;
  const arrival = story.querySelector<HTMLElement>('.tide-arrival')!;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let surfaceHeight = 1;
  let surfaceEnd = 0;
  let assetStart = 0;
  let podStart = 0;
  let frame = 0;
  const unit = (value: number) => Math.max(0, Math.min(1, value));

  function paint() {
    frame = 0;
    const y = window.scrollY;
    const inWater = y >= surfaceEnd && y + innerHeight <= podStart;
    swimZone.classList.toggle('whale-in-water', inWater);
    if (inWater && !document.hidden && !reduced.matches) {
      if (traveller.animationsPaused()) {
        if (!traveller.querySelector('animate')) addSwimStroke(traveller);
        traveller.unpauseAnimations();
      }
    } else if (!traveller.animationsPaused()) {
      traveller.pauseAnimations();
    }
    swimZone.classList.toggle('whale-in-deep', y > assetStart + innerHeight * .5);
    const dive = reduced.matches ? 0 : unit(y / surfaceHeight);
    surface.style.setProperty('--wave-lift', -dive * 22 + '%');
  }
  function schedule() {
    if (!frame) frame = requestAnimationFrame(paint);
  }
  function measure() {
    surfaceHeight = Math.max(1, surface.offsetHeight);
    const surfaceBottom = surface.getBoundingClientRect().bottom;
    const arrivalTop = arrival.getBoundingClientRect().top;
    swimZone.style.setProperty('--swim-start', (surfaceBottom - story.getBoundingClientRect().top) + 'px');
    swimZone.style.setProperty('--swim-length', (arrivalTop - surfaceBottom) + 'px');
    surfaceEnd = surfaceBottom + scrollY;
    podStart = arrivalTop + scrollY;
    assetStart = deep.getBoundingClientRect().top + scrollY - innerHeight;
    schedule();
  }
  animateWater(surface, reduced);
  measure();
  new ResizeObserver(measure).observe(story);
  window.addEventListener('resize', measure);
  window.addEventListener('scroll', schedule, { passive: true });
  reduced.addEventListener('change', schedule);
  document.addEventListener('visibilitychange', schedule);
}

/** Bend all three outlines along the same spine so the fins stay attached. */
function addSwimStroke(whale: SVGSVGElement) {
  for (const path of whale.querySelectorAll('clipPath path')) {
    const outline = path.getAttribute('d')!;
    const poses = Array.from({ length: 12 }, (_, step) => {
      const phase = 2 * Math.PI * step / 12;
      // The outlines use absolute x/y pairs. The wave arrives later and
      // travels farther at the tail than at the heavier head.
      return outline.replace(/(\d+) (\d+)/g, (_, x: string, y: string) => {
        const aft = 1 - Number(x) / 600;
        const lift = (6 + 34 * aft * aft) * Math.sin(phase - 3.4 * aft);
        return x + ' ' + (Number(y) + lift).toFixed(2);
      });
    });
    const stroke = document.createElementNS('http://www.w3.org/2000/svg', 'animate');
    stroke.setAttribute('attributeName', 'd');
    stroke.setAttribute('dur', '8s');
    stroke.setAttribute('repeatCount', 'indefinite');
    stroke.setAttribute('values', [...poses, poses[0]].join(';'));
    path.append(stroke);
  }
}

// The shoulder dives before the dorsal fin. As the spine turns away, the
// flukes rotate into view, then sink through the same foreground swell.
function ease(t: number) {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
}

const flukes = new Path2D('M-5 2 C-31 -18 -79 -7 -124 -34 C-112 -4 -90 13 -56 20 Q-14 27 -6 64 L-2 106 L44 106 C27 72 17 41 36 26 C65 9 99 14 120 -45 C94 -20 39 -22 6 -2 L1 7Z');
const ridges = new Path2D('M-116 -28 Q-91 3 -49 11 Q-6 21 1 57 M-99 -18 Q-87 -4 -46 7 Q-8 15 0 40 M-87 -16 Q-32 -8 -8 11 M111 -35 C87 -1 36 -7 14 22 M98 -24 Q88 -13 55 -6 Q29 0 17 11 M21 36 Q30 14 58 9 Q88 3 102 -18 M5 22 Q4 46 19 81 M11 27 Q10 48 24 75');

function paintWhale(ctx: CanvasRenderingContext2D, whale: HTMLCanvasElement, width: number, horizon: number, time: number) {
  const t = (time + 2) % 17;
  const length = Math.min(1320, Math.max(width * .92, Math.min(840, width * 1.55)));
  const turn = ease((t - 4) / 5);
  const x = width * .31 - length * (.65 - .28 * turn) + (t - 2) * Math.min(12, width * .013);
  const scale = ctx.getTransform().a;
  const pixels = Math.round(length * scale);
  const end = Math.min(pixels, Math.ceil((width - x) * scale));
  // A wave of flex travels from the head (u = 1) towards the tail.
  const spine = (u: number) => {
    const arch = (u - .64 + (t - 4) * .067) / .18;
    const dive = ease((t - 8.9 + u * 6) / 3.3);
    return horizon + length * (-.09 + .12 * dive + .1 * (1 - ease(t / 2))
      - .048 * Math.exp(-arch * arch) * turn + .004 * Math.sin(t * 1.3 + u * 6));
  };
  ctx.save();
  ctx.globalAlpha = .88 * ease(t / 2) * (1 - ease((t - 8) / 2));
  for (let left = Math.max(0, Math.floor(-x * scale)); left < end; left += 12) {
    const strip = Math.min(12, end - left);
    const y = spine(left / pixels);
    const slope = (spine((left + strip) / pixels) - y) * scale / strip;
    ctx.setTransform(1, slope, 0, 1, Math.round(scale * x) + left, scale * y);
    ctx.drawImage(whale, left / pixels * whale.width, 0, strip / pixels * whale.width, whale.height, 0, 0, strip, pixels * .325);
  }
  ctx.restore();

  const rise = ease((t - 6.2) / 3.8);
  const sink = ease((t - 10) / 5.5);
  const span = Math.min(1.22, width / 730, horizon / 110);
  const tail = width * .33 + (t - 9) * 9;
  ctx.save();
  ctx.globalAlpha = .9 * ease(rise * 2) * (1 - sink ** 3);
  ctx.translate(tail, horizon + span * (70 - 112 * rise + 123 * sink));
  const angle = -.53 + .7 * rise - .33 * sink;
  ctx.rotate(angle);
  ctx.scale(span * (.48 + .52 * rise - .16 * sink), span);
  const ink = ctx.createLinearGradient(0, -38, 0, 60);
  ink.addColorStop(0, '#668cac');
  ink.addColorStop(.6, '#28466b');
  ink.addColorStop(1, '#537494');
  ctx.fillStyle = ink;
  ctx.fill(flukes);
  // Water sheds from the trailing edges, vertically even as the flukes roll.
  ctx.save();
  ctx.globalAlpha *= .55 * (1 - ease((t - 9.5) / 2));
  ctx.strokeStyle = '#83abc9';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  for (let j = 0; j < 18; j++) {
    const u = 33 + (j * 17) % 58;
    const fall = (time * 66 + j * 13) % 36;
    const edge = (j % 2 ? 26 : 30) - .004 * u * u;
    const x0 = (j % 2 ? u : -u) + fall * Math.sin(angle);
    ctx.moveTo(x0, edge + fall);
    ctx.lineTo(x0 + 8 * Math.sin(angle), edge + fall + 8);
  }
  ctx.stroke();
  ctx.restore();
  ctx.clip(flukes);
  ctx.strokeStyle = '#cce2edbb';
  ctx.lineWidth = 1.6;
  ctx.stroke(ridges);
  ctx.restore();
  return { center: x + length * .57, length, tail, rise, sink, visibility: ease(t / 2) * (1 - ease((t - 6) / 3)) };
}

function paintSurface(ctx: CanvasRenderingContext2D, whale: HTMLCanvasElement, width: number, height: number, time: number) {
  ctx.clearRect(0, 0, width, height);
  for (const [size, level] of [[.31, .33], [.55, .39], [1, .48]]) {
    const near = size === 1;
    const horizon = height * level;
    const crest = (u: number) => horizon + size * (5 * Math.sin(u / 78 - time * .46)
      + 2.4 * Math.sin(u / 32 + time * .6) + 1.2 * Math.sin(u / 14 - time * .77));
    const wake = near && paintWhale(ctx, whale, width, horizon, time);
    const sea = ctx.createLinearGradient(0, horizon, 0, height);
    sea.addColorStop(0, near ? '#82b4da80' : '#a6cbe54a');
    if (near) sea.addColorStop(.22, '#92bfe0df');
    sea.addColorStop(.58, near ? '#a2c9e5' : '#d4e8f599');
    sea.addColorStop(1, '#e1eef8');
    ctx.beginPath();
    for (let u = 0; u < width + 6; u += 6) ctx.lineTo(u, crest(u));
    ctx.lineTo(width, height);
    ctx.lineTo(0, height);
    ctx.fillStyle = sea;
    ctx.fill();
    ctx.strokeStyle = '#ffffffbc';
    ctx.lineWidth = 1;
    ctx.stroke();

    if (wake) {
      // Contract the trail around the last visible part of the tail.
      const { center, length, tail, rise, sink, visibility } = wake;
      const spread = length * .6 * visibility + 190 * rise;
      ctx.globalAlpha = Math.max(visibility, rise * (1 - sink));
      ctx.strokeStyle = 'white';
      ctx.beginPath();
      for (let j = 0; j < 32; j++) {
        const u = center + (tail - center) * rise + spread * ((j * .618) % 1 - .5);
        const y = crest(u) + j % 7;
        ctx.moveTo(u, y);
        ctx.lineTo(u + 4 + (j % 4) * 7, y + Math.sin(j));
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    const lines = size === 1 ? 36 : 7;
    for (let j = 0; j < lines; j++) {
      ctx.beginPath();
      const offset = (j + 1) * size * 3.1;
      for (let u = 0; u < width + 8; u += 8) {
        ctx.lineTo(u, crest(u + offset * .6) + offset + size * Math.sin(j * .55 + u / 43 + time * .3));
      }
      ctx.strokeStyle = j % 3 === 0 ? '#4079a438' : '#ffffff77';
      ctx.lineWidth = .36 + size * .48;
      ctx.setLineDash([11 + j * 3, 4, 23 + j * 2, 3 + j % 8]);
      ctx.lineDashOffset = j * 37 - time * 3;
      ctx.stroke();
    }
    ctx.setLineDash([]);
  }
}

function animateWater(surface: HTMLElement, reduced: MediaQueryList) {
  const water = surface.querySelector<HTMLElement>('.tide-water')!;
  const pause = surface.parentElement!.querySelector<HTMLInputElement>('.report-demo input')!;
  const [fallback, image] = water.querySelectorAll('img');
  const canvas = water.querySelector('canvas')!;
  const ctx = canvas.getContext('2d');
  // Rasterize the print once rather than repainting the SVG per strip.
  const whale = document.createElement('canvas');
  const ink = whale.getContext('2d');
  if (!ctx || !ink) return;
  whale.width = 1600;
  whale.height = 520;
  let visible = false;
  let frame = 0;
  let time = 0;
  let previous = 0;
  let width = 0;
  let height = 0;

  const draw = (now: number) => {
    frame = requestAnimationFrame(draw);
    if (previous && now - previous < 1000 / 30 - 1) return;
    if (previous) time += (now - previous) / 1000;
    previous = now;
    paintSurface(ctx, whale, width, height, time);
  };
  const sync = () => {
    cancelAnimationFrame(frame);
    previous = 0;
    if (!visible || document.hidden || !width || !height) return;
    paintSurface(ctx, whale, width, height, time);
    if (!reduced.matches && !pause.checked) frame = requestAnimationFrame(draw);
  };
  const start = () => {
    ink.drawImage(image, 0, 0);
    fallback.hidden = true;
    canvas.hidden = false;
    new ResizeObserver(([entry]) => {
      ({ width, height } = entry.contentRect);
      const scale = Math.min(devicePixelRatio, 2);
      canvas.width = Math.ceil(width * scale);
      canvas.height = Math.ceil(height * scale);
      ctx.scale(scale, scale);
      sync();
    }).observe(water);
    new IntersectionObserver(([entry]) => {
      visible = entry.isIntersecting;
      sync();
    }).observe(water);
    reduced.addEventListener('change', sync);
    pause.addEventListener('change', sync);
    document.addEventListener('visibilitychange', sync);
  };
  if (image.complete && image.naturalWidth) start();
  else image.addEventListener('load', start, { once: true });
}
