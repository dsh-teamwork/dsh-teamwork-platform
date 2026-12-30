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

// The origin is the tail stock. The whole back pitches as one rigid form.
// Only the projected span and tilt of the flukes change as the whale turns.
const back = new Path2D(`M0 -10 C78 -24 152 -34 210 -46 Q222 -50 215 -61
  Q229 -61 242 -51 C275 -46 364 -78 485 -78 C609 -78 665 -51 714 -48
  Q771 -44 823 -12 Q842 8 790 47 C606 164 309 55 208 38 Q86 20 0 16`);
const grain = new Path2D(`M12 -4 Q128 -14 217 -43 M55 0 Q170 -13 240 -38
  M236 -46 C340 -44 408 -90 596 -64 M267 -42 C345 -45 443 -84 574 -63
  M310 -44 Q452 -73 534 -62 M401 -52 Q530 -73 686 -38 M350 -44 Q488 -64 613 -47
  M118 2 Q215 -17 263 -35 M269 -33 Q338 -39 394 -48 M520 -57 Q584 -54 646 -36
  M375 -38 Q521 -58 672 -23 M614 -51 Q655 -43 711 -41`);

function paintWhale(ctx: CanvasRenderingContext2D, width: number, horizon: number, time: number) {
  const t = (time + 5) % 27;
  const size = Math.min(1.09, width / 795);
  const turn = ease((t - 6) / 10);
  const roll = ease((t - 11.8) / 4.2);
  const sink = ease((t - 16) / 8);
  const x = width * .24 + size * (t * 10 + 40 * turn - 180);
  const y = horizon + size * (50 - 71 * turn - 9 * (turn - roll))
    + horizon * (1 - ease(t / 5) + sink);
  const pitch = .17 * turn + .29 * roll + .06 * sink;
  ctx.save();
  ctx.globalAlpha = ease(t / 2) * (1 - ease((t - 23) / 3));
  ctx.translate(x, y);
  ctx.rotate(pitch);
  ctx.scale(size, size);

  // Continue from the underside of the stock back to its upper edge. The
  // notch and both tips stay on this same contour, even below the waterline.
  const body = new Path2D(back);
  const tip = 42 - 30 * roll;
  const far = -6 + 61 * roll;
  const high = -11 - 58 * roll;
  body.bezierCurveTo(-38, 9, -77, tip + 32, -130, tip);
  body.bezierCurveTo(-81, tip + 1, -53, -8, -31, -3);
  body.lineTo(-25, 2);
  body.bezierCurveTo(-23, -8, -17 + 29 * roll, high + 28 * roll, far, high);
  body.quadraticCurveTo(far + 4 - 8 * roll, high + 28 * roll, 0, -10);
  body.closePath();
  ctx.fillStyle = '#557c9c70';
  ctx.fill(body);
  ctx.clip(body);
  ctx.strokeStyle = '#e0f1fa69';
  ctx.lineWidth = 1.35;
  ctx.stroke(grain);
  ctx.beginPath();
  ctx.moveTo(-125, tip + 2);
  ctx.bezierCurveTo(-76, tip + 17, -53, 1, 85, -5);
  ctx.moveTo(-105, tip + 6);
  ctx.quadraticCurveTo(-44, 2, 32, 5);
  ctx.moveTo(far - 3, high + 3);
  ctx.quadraticCurveTo(-12, -5, -15, -6);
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
