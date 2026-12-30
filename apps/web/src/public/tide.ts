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

// Back to front. Each animal has its own surfacing period and depth plane.
const pod = [
  { start: .82, size: .31, level: .33, period: 22, phase: .18 },
  { start: .66, size: .55, level: .39, period: 27, phase: -.41 },
  { start: .21, size: 1, level: .48, period: 31, phase: .04 },
];

function paintSurface(ctx: CanvasRenderingContext2D, whale: HTMLCanvasElement, width: number, height: number, time: number) {
  ctx.clearRect(0, 0, width, height);
  const span = Math.min(540, width * (width < 640 ? .64 : .39));
  for (const { start, size, level, period, phase } of pod) {
    if (width < 640 && size < .5) continue;
    const near = size === 1;
    const length = near ? Math.min(1320, Math.max(width * .92, Math.min(840, width * 1.55))) : span * size;
    const speed = Math.min(11, width / 105) * (.55 + .45 * size);
    const distance = width + length;
    const x = (distance + start * width + length / 2 + time * speed) % distance - length;
    const cycle = (time / period + phase) * Math.PI * 2;
    const depth = (1 - Math.cos(cycle)) / 2;
    const horizon = height * level;
    const crest = (u: number) => horizon + size * (5 * Math.sin(u / 78 - time * .46)
      + 2.4 * Math.sin(u / 32 + time * .6) + 1.2 * Math.sin(u / 14 - time * .77));
    // Shear strips around the spine. The flukes travel farther than the head.
    const top = crest(x + length * .65) + length * (near ? depth * .049 - .089 : depth * .103 - .102);
    // Let the main whale's tail trail the descent without lifting the shoulders.
    const tailRise = near ? length * .012 * Math.max(0, Math.sin(cycle)) ** 2 : 0;
    const lift = (aft: number) => aft * aft * Math.sin(.71 * time - aft * 3.5 + period) * Math.min(length, 540) * .058
      - tailRise * (Math.max(0, aft - .4) / .6) ** 2;
    ctx.save();
    ctx.globalAlpha = (.32 + .57 * size) * (1 - depth * .45);
    const scale = ctx.getTransform().a;
    // Adjacent strips share a device-pixel edge to avoid alpha seams.
    const pixels = Math.round(length * scale);
    const end = Math.min(pixels, Math.ceil((width - x) * scale));
    for (let left = Math.max(0, Math.floor(-x * scale)); left < end; left += 12) {
      const strip = Math.min(12, end - left);
      const aft = 1 - left / pixels;
      const y = lift(aft);
      const slope = (lift(aft - strip / pixels) - y) * scale / strip;
      ctx.setTransform(1, slope, 0, 1, Math.round(scale * x) + left, scale * (top + y));
      ctx.drawImage(whale, left / pixels * whale.width, 0, strip / pixels * whale.width, whale.height, 0, 0, strip, pixels * .325);
    }
    ctx.restore();

    // A translucent swell crosses each swimmer. The ink fades with depth.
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

    // Short, broken glints spread behind the shoulder while the back is up.
    ctx.globalAlpha = Math.max(0, 1 - depth * 3);
    ctx.strokeStyle = 'white';
    ctx.beginPath();
    for (let j = 0; j < 32; j++) {
      const u = x + length * (.3 + .61 * ((j * .618) % 1)) - (time * 4 + j * 19) % 24;
      const y = crest(u) + size * (j % 7);
      ctx.moveTo(u, y);
      ctx.lineTo(u + length * (.012 + (j % 4) * .012), y + Math.sin(j));
    }
    ctx.stroke();
    ctx.globalAlpha = 1;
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
