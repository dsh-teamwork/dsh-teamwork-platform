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

function ease(t: number) {
  const u = Math.min(1, Math.max(0, t));
  return u * u * (3 - 2 * u);
}

// Three-quarter view, swimming left. Each pose follows the same landmarks:
// two cubic arcs meet at the dorsal fin and end at the flukes. The last
// curve returns down the thick underside of the stock. Zero is the waterline.
const dive = [
  { at: 0, back: [0, 80, 58, -92, 303, -38, 496, -13, 584, 0, 653, 31, 696, 62], stock: [746, 85, 712, 122, 636, 140] },
  { at: 5, back: [48, 80, 105, -34, 248, -51, 337, -44, 436, -36, 526, 12, 582, 58], stock: [659, 79, 589, 121, 547, 140] },
  { at: 9, back: [112, 80, 146, 20, 174, -7, 209, -24, 306, -73, 427, -74, 507, 38], stock: [583, 85, 519, 119, 479, 140] },
  { at: 11, back: [170, 80, 186, 42, 201, 22, 222, 3, 282, -55, 370, -97, 447, -36], stock: [511, 14, 487, 85, 454, 140] },
  { at: 13.5, back: [217, 90, 240, 65, 254, 49, 268, 31, 313, -30, 336, -73, 391, -76], stock: [457, -20, 431, 44, 416, 140] },
  { at: 16, back: [254, 110, 277, 87, 298, 67, 314, 43, 341, 2, 352, -32, 362, -61], stock: [428, 1, 438, 59, 439, 140] },
  { at: 20, back: [280, 140, 305, 125, 315, 117, 327, 107, 352, 80, 358, 51, 359, 38], stock: [426, 101, 440, 112, 447, 148] },
];

function paintWhale(ctx: CanvasRenderingContext2D, width: number, horizon: number, time: number) {
  const t = (time + 5) % 30 - 5;
  if (t >= dive[dive.length - 1].at) return;
  // Interpolate neighboring poses with shared tangents, so the back keeps
  // moving through the arch instead of stopping at each keyframe.
  const i = dive.findIndex(pose => pose.at > Math.max(0, t));
  const a = dive[i - 1], b = dive[i];
  const before = dive[Math.max(0, i - 2)], after = dive[Math.min(dive.length - 1, i + 1)];
  const duration = b.at - a.at;
  const u = Math.max(0, t - a.at) / duration;
  const curve = (part: 'back' | 'stock') => a[part].map((v, j) => {
    const next = b[part][j];
    const from = (next - before[part][j]) / (b.at - before.at);
    const to = (after[part][j] - v) / (after.at - a.at);
    return v + (next - v) * ease(u) + duration * u * (1 - u) * ((1 - u) * from - u * to);
  });
  const [x, y, ax, ay, bx, by, fin, fy, cx, cy, dx, dy, root, ry] = curve('back');
  const [ex, ey, fx, foot, end, bottom] = curve('stock');
  const size = Math.min(1.12, width / 810, horizon / 104);
  ctx.save();
  ctx.translate(width * .35 - size * (355 + 4 * t), horizon * (2 - ease((t + 5) / 5)));
  ctx.scale(size, size);
  ctx.globalAlpha = ease((t + 5) / 2) * (1 - ease((t - 18) / 2));

  const body = new Path2D();
  body.moveTo(x, y);
  body.bezierCurveTo(ax, ay, bx, by, fin, fy);
  body.quadraticCurveTo(fin + 9, fy - 2, fin + 15, fy - 11);
  body.quadraticCurveTo(fin + 12, fy - 3, fin + 21, fy);
  body.bezierCurveTo(cx, cy, dx, dy, root, ry);

  // Seen almost edge-on at first, the broad blade reveals its underside
  // only as the stock steepens. Keep one tip foreshortened throughout.
  const lift = ease((t - 9) / 4.5);
  const fold = ease((t - 12) / 5);
  const near = root - 14 * lift - 66 * fold;
  const tip = root + 202 - 40 * fold;
  const ty = ry + 42 * (1 - lift) - 7 * fold;
  const depth = 15 + 21 * fold;
  body.bezierCurveTo(root + 4, ry - 2, near + 28, ry + 4, near, ry - 18 * fold);
  body.quadraticCurveTo(near + 38, ry - 9 - 7 * fold, root + 33, ry - 4);
  body.lineTo(root + 41, ry + 1);
  body.bezierCurveTo(root + 61, ry - 9, tip - 45, ty + 6, tip, ty);
  body.bezierCurveTo(tip - 36, ty + 15, root + 92, ry + depth - 4, root + 78, ry + depth + 9);
  body.bezierCurveTo(ex, ey, fx, foot, end, bottom);
  body.lineTo(x, bottom);
  body.closePath();
  const ink = ctx.createLinearGradient(0, -82, 0, 36);
  ink.addColorStop(0, '#6489a568');
  ink.addColorStop(.68, '#42698778');
  ink.addColorStop(1, '#4d79984d');
  ctx.fillStyle = ink;
  ctx.fill(body);
  ctx.clip(body);
  ctx.strokeStyle = '#e0f1fa64';
  ctx.lineWidth = 1.2;
  for (const offset of [5, 10, 17, 26]) {
    ctx.beginPath();
    ctx.moveTo(x, y + offset);
    ctx.bezierCurveTo(ax + offset, ay + offset, bx, by + offset, fin, fy + offset);
    ctx.bezierCurveTo(cx, cy + offset, dx + offset, dy + offset, root + offset, ry + offset);
    ctx.stroke();
  }
  ctx.beginPath();
  ctx.moveTo(near + 8, ry - 14 * fold);
  ctx.quadraticCurveTo(root + 32, ry + depth * .42, tip - 10, ty + 1);
  ctx.moveTo(root + 22, ry + depth * .75);
  ctx.quadraticCurveTo(root + 82, ry + depth * .54, tip - 30, ty + 4);
  ctx.stroke();
  ctx.restore();
}

function paintSurface(ctx: CanvasRenderingContext2D, width: number, height: number, time: number) {
  ctx.clearRect(0, 0, width, height);
  for (const [size, level] of [[.31, .33], [.55, .39], [1, .48]]) {
    const near = size === 1;
    const horizon = height * level;
    const crest = (u: number) => horizon + size * (3.5 * Math.sin(u / 78 - time * .32)
      + 1.7 * Math.sin(u / 32 + time * .4) + .8 * Math.sin(u / 14 - time * .51));
    if (near) paintWhale(ctx, width, horizon, time);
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
  const fallback = water.querySelector('img')!;
  const canvas = water.querySelector('canvas')!;
  const ctx = canvas.getContext('2d');
  if (!ctx) return;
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
    paintSurface(ctx, width, height, time);
  };
  const sync = () => {
    cancelAnimationFrame(frame);
    previous = 0;
    if (!visible || document.hidden || !width || !height) return;
    paintSurface(ctx, width, height, time);
    if (!reduced.matches && !pause.checked) frame = requestAnimationFrame(draw);
  };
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
}
