"use client";

import { useEffect, useRef } from "react";
import { num, type Source } from "@/lib/lab";
import { a1c, glucoseWest } from "@/lib/sample";
import { glucoseFactor } from "@/lib/units";

// Every character belongs to one sample file and one of its records. Loose, it
// lies in that file's heap. Arranged, it helps draw one of these shapes.
export const shapes = ["Cubes", "Scatter", "Bars", "Signals"] as const;
export type Shape = (typeof shapes)[number] | "Messy";
// The lab colors used throughout the workspace.
export const tones = ["#7aa9ff", "#59d9c6", "#ffb275"];
const ground = "#07090e";
const navy = "#07102a";
const cells = 16;
const shades = 6;
const sprite = 32;

type Loose = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  turn: number;
  depth: number;
  char: number;
};
type Scrap = Loose & { age: number };
type Particle = Loose & {
  index: number;
  lab: number;
  face: number;
  u: number;
  v: number;
  seed: number;
  delay: number;
  // Its record's place in the sample data, for the plots.
  sugar: number;
  result: number;
  bin: number;
  rank: number;
  fit: number;
  // Where it is heading: a point, two axes for the glyph, and a brightness.
  tx: number;
  ty: number;
  axes: number[];
  lit: number;
  // Still printed on its face, rather than in flight.
  flat: boolean;
};
export type Pile = {
  arrange: (shape: Shape) => void;
  move: (on: boolean) => void;
  toss: (word: string, x: number) => void;
};

const clamp = (n: number, a: number, b: number) =>
  Math.max(a, Math.min(b, n));
const noise = (n: number) => {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};
function blend(from: string, to: string, t: number) {
  const at = (s: string, i: number) =>
    parseInt(s.slice(1 + i * 2, 3 + i * 2), 16);
  const mix = [0, 1, 2].map((i) =>
    Math.round(at(from, i) + (at(to, i) - at(from, i)) * t),
  );
  return `rgb(${mix.join(" ")})`;
}
function contents(source: Source) {
  const rows = source.rows.map((r) =>
    source.headers.map((h) => r[h]).join(","),
  );
  return [source.headers.join(","), ...rows].join("|").replace(/\s/g, "");
}

function createPile(canvas: HTMLCanvasElement, sources: Source[]) {
  const ctx = canvas.getContext("2d")!;
  const files = sources.map(contents);
  const alphabet = [...new Set(files.join("") + ".csvtxljonparque")];
  const palette = [...tones, "#ffffff", navy];
  const atlas = document.createElement("canvas");
  function drawAtlas() {
    atlas.width = alphabet.length * sprite;
    atlas.height = palette.length * shades * sprite;
    const pen = atlas.getContext("2d")!;
    pen.font = '29px "Departure Mono", Consolas, monospace';
    pen.textAlign = "center";
    pen.textBaseline = "middle";
    palette.forEach((tone, p) => {
      for (let s = 0; s < shades; s++) {
        pen.fillStyle =
          tone === navy
            ? navy
            : blend(ground, tone, 0.42 + (0.58 * s) / (shades - 1));
        alphabet.forEach((c, i) =>
          pen.fillText(c, (i + 0.5) * sprite, (p * shades + s + 0.5) * sprite),
        );
      }
    });
  }
  drawAtlas();

  const particles: Particle[] = [];
  files.forEach((file, lab) => {
    const unit = sources[lab].headers.find((h) => h.startsWith("Glucose"))!;
    // A code such as -999 still rains down as text but is never plotted.
    const readings = sources[lab].rows.filter((r) => num(r[a1c]) > 0);
    const stacked = Array<number>(8).fill(0);
    for (let i = 0; i < cells * cells * 3; i++) {
      const index = particles.length;
      const row =
        readings[Math.floor((i * readings.length) / (cells * cells * 3))];
      const sugar =
        num(row[unit]) * (unit === glucoseWest ? glucoseFactor : 1);
      const result = num(row[a1c]);
      const bin = clamp(Math.floor((result - 4.6) / 0.75), 0, 7);
      particles.push({
        index,
        lab,
        face: Math.floor(i / (cells * cells)),
        v: Math.floor(i / cells) % cells,
        u: i % cells,
        char: alphabet.indexOf(file[i % file.length]),
        seed: noise(index),
        depth: noise(index + 9000) ** 0.62,
        delay: noise(index + 4000) * 34 + lab * 9,
        turn: (noise(index + 2000) - 0.5) * 5,
        x: 0,
        y: 0,
        vx: 0,
        vy: 0,
        fit: 0,
        flat: false,
        sugar,
        result,
        bin,
        rank: stacked[bin]++,
        tx: 0,
        ty: 0,
        axes: [1, 0, 0, 1],
        lit: 4,
      });
    }
  });
  let scraps: Scrap[] = [];
  const perLab = cells * cells * 3;
  const bars = Array.from({ length: 24 }, (_, i) =>
    particles.filter((p) => p.lab === Math.floor(i / 8) && p.bin === i % 8),
  );
  const traces = Array.from({ length: 24 }, (_, i) =>
    particles.slice(i * 96, i * 96 + 96),
  );

  let width = 0,
    height = 0,
    ratio = 1,
    side = 100,
    middle = [0, 0],
    heaps: { x: number; spread: number; tall: number }[] = [],
    tidy = false,
    shape: Shape = "Messy",
    solid = 0,
    formed = 0,
    since = 0,
    time = 0,
    glow = 0;
  const pointer = { x: -999, y: -999, vx: 0, vy: 0 };

  const surface = (x: number) =>
    heaps.reduce(
      (s, h) => s + h.tall * Math.exp(-(((x - h.x) / h.spread) ** 2) / 2),
      5,
    );
  const rest = (p: Loose) => height - 5 - surface(p.x) * p.depth;
  // Front corner of each cube, stacked like the logo.
  const front = (lab: number) => [
    middle[0] + [0, -0.93, 0.93][lab] * side,
    middle[1] +
      [-0.82, 0.8, 0.8][lab] * side +
      Math.sin(time * 0.02 + lab * 1.7) * 4,
  ];
  // Top, left and right faces: an origin, then two edges.
  function face(lab: number, n: number) {
    const [x, y] = front(lab),
      a = side * 0.866,
      b = side * 0.5;
    if (n === 0) return [x - a, y - b, a, -b, a, b];
    if (n === 1) return [x - a, y - b, a, b, 0, side];
    return [x, y, a, -b, 0, side];
  }
  const allFaces = () => [0, 1, 2].map((l) => [0, 1, 2].map((n) => face(l, n)));
  // The plots share one slowly turning camera, in a box about two units wide.
  const view = { cy: 1, sy: 0, ct: 1, st: 0, size: 1.6, lift: 0 };
  function look() {
    const yaw =
        shape === "Signals"
          ? -0.2 + 0.12 * Math.sin(time * 0.006)
          : -0.55 + 0.28 * Math.sin(time * 0.0065),
      tilt = { Signals: 0.72, Bars: 0.56 }[shape as string] ?? 0.36;
    [view.size, view.lift] = {
      Scatter: [1.6, 0.2],
      Bars: [1.42, 0.12],
      Signals: [1.8, 0.22],
    }[shape as string] ?? [1.6, 0];
    view.cy = Math.cos(yaw);
    view.sy = Math.sin(yaw);
    view.ct = Math.cos(tilt);
    view.st = Math.sin(tilt);
  }
  function project(x: number, y: number, z: number) {
    const back = x * view.sy + z * view.cy,
      depth = back * view.ct - y * view.st,
      lens = 4.6 / (4.6 + depth),
      scale = side * view.size * lens;
    return [
      middle[0] + (x * view.cy - z * view.sy) * scale,
      middle[1] - view.lift * side - (y * view.ct + back * view.st) * scale,
      depth,
      lens,
    ];
  }
  const floor = -0.85;
  const bar = { wide: 0.23, level: 0.088, perLevel: 8 };
  const barLeft = (bin: number) => (bin - 3.5) * 0.31 - bar.wide / 2;
  const barFront = (lab: number) => (lab - 1) * 0.62 - bar.wide / 2;
  const traceDepth = (trace: number) => (11.5 - trace) * 0.092;
  // Instrument traces, eight for each file, with peaks that breathe.
  function signal(trace: number, x: number) {
    const lab = Math.floor(trace / 8);
    let y = 0;
    for (let k = 0; k < 5; k++) {
      const centre =
        noise(k * 7 + lab * 31) * 1.6 -
        0.8 +
        0.2 * Math.sin(time * 0.009 + trace * 0.22 + k * 2);
      const tall =
        0.5 * Math.sin(time * 0.014 + trace * 0.42 + k * 1.9) ** 2 +
        0.12 * noise(trace * 5 + k);
      y += tall * Math.exp(-(((x - centre) / (0.05 + 0.018 * k)) ** 2));
    }
    return y - 0.5 + 0.012 * Math.sin(x * 61 + time * 0.11 + trace * 2);
  }
  function aim(faces: number[][][]) {
    look();
    for (const p of particles) {
      if (shape === "Cubes") {
        const f = faces[p.lab][p.face],
          u = (p.u + 0.5) / cells,
          v = (p.v + 0.5) / cells,
          k = 1.5 / cells;
        p.tx = f[0] + f[2] * u + f[4] * v;
        p.ty = f[1] + f[3] * u + f[5] * v;
        ease(p, f[2] * k, f[3] * k, f[4] * k, f[5] * k);
        const wave =
          Math.max(
            0,
            Math.sin(
              p.u * 0.28 + p.v * 0.22 + p.face * 1.4 - time * 0.028 + p.lab,
            ),
          ) ** 6;
        p.lit = [4, 3.4, 1.6][p.face] + p.seed * 1.2 + wave * 2.2;
      } else if (shape === "Scatter") {
        // A record's characters huddle around its measurement.
        const a = noise(p.index + 5000) * 6.283,
          b = noise(p.index + 6000) * 2 - 1,
          ring = Math.sqrt(1 - b * b),
          radius = 0.062 * Math.cbrt(p.seed);
        const [x, y, depth, lens] = project(
          (p.sugar - 165) * 0.0145 + radius * ring * Math.cos(a),
          (p.result - 7.4) * 0.26 + radius * b,
          (p.lab - 1) * 0.7 + radius * ring * Math.sin(a),
        );
        const g = side * 0.074 * lens;
        p.tx = x;
        p.ty = y;
        ease(p, g, 0, 0, g);
        p.lit = 3.9 - depth * 1.3 + p.seed;
      } else if (shape === "Bars") {
        // Characters climb the two walls in view, so height counts records.
        const spot = p.rank % bar.perLevel,
          onFront = spot < 4,
          step = bar.wide / 4,
          along = ((spot % 4) + 0.5) * step,
          x = barLeft(p.bin) + (onFront ? along : bar.wide),
          z = barFront(p.lab) + (onFront ? 0 : along),
          y =
            floor + (Math.floor(p.rank / bar.perLevel) + 0.5) * bar.level;
        const here = project(x, y, z),
          next = onFront
            ? project(x + step, y, z)
            : project(x, y, z + step),
          below = project(x, y - bar.level, z);
        p.tx = here[0];
        p.ty = here[1];
        ease(
          p,
          (next[0] - here[0]) * 1.5,
          (next[1] - here[1]) * 1.5,
          (below[0] - here[0]) * 1.15,
          (below[1] - here[1]) * 1.15,
        );
        p.lit = (onFront ? 3.6 : 1.8) + p.seed * 1.3;
      } else {
        const i = p.index % perLab,
          trace = p.lab * 8 + Math.floor(i / 96),
          x = ((i % 96) / 95) * 2.1 - 1.05,
          y = signal(trace, x);
        const [tx, ty, , lens] = project(x, y, traceDepth(trace)),
          g = side * 0.062 * lens;
        p.tx = tx;
        p.ty = ty;
        ease(p, g, 0, 0, g);
        p.lit = 2.6 + Math.max(0, y + 0.45) * 7;
      }
    }
  }
  function ease(p: Particle, ...to: number[]) {
    for (let i = 0; i < 4; i++) p.axes[i] += (to[i] - p.axes[i]) * 0.14;
  }
  // Mostly a bell around the file's own heap, with a few strays.
  function scatter(p: Particle) {
    const bell =
      [100, 200, 300, 400].reduce((s, n) => s + noise(p.index + n), 0) - 2;
    const stray = noise(p.index + 600) < 0.14;
    const h = heaps[p.lab];
    const x = Math.abs(h.x + bell * h.spread * (stray ? 5 : 1.75));
    // Fold back at the edges so nothing clumps against them.
    return clamp(x > width ? 2 * width - x : x, 6, width - 6);
  }
  function layout() {
    const wide = width > 900;
    side = wide
      ? Math.min(width * 0.118, height * 0.195)
      : Math.min(width * 0.19, height * 0.1);
    middle = wide
      ? [width * 0.735, height * 0.5]
      : [width / 2, height - side * 2.35];
    heaps = (wide ? [0.5, 0.72, 0.92] : [0.18, 0.5, 0.82]).map((x, i) => ({
      x: x * width,
      spread: width * (wide ? 0.075 : 0.13),
      tall: height * (wide ? [0.27, 0.36, 0.25] : [0.16, 0.22, 0.17])[i],
    }));
  }
  function gust(p: Loose, reach: number, shove: number) {
    const dx = p.x - pointer.x,
      dy = p.y - pointer.y,
      d = Math.hypot(dx, dy);
    if (d > reach) return;
    const near = 1 - d / reach,
      power = near * shove * (0.08 + p.depth * 0.1);
    p.vx += (dx / (d + 1)) * power + pointer.vx * 0.05 * near;
    p.vy += (dy / (d + 1)) * power - power * 0.7;
  }
  function fall(p: Loose) {
    p.vy += 0.5;
    p.x += p.vx;
    p.y += p.vy;
    if (p.x < 5 || p.x > width - 5) {
      p.vx *= -0.5;
      p.x = clamp(p.x, 5, width - 5);
    }
    const floor = rest(p);
    if (p.y >= floor) {
      p.y = floor;
      p.vy = p.vy > 5 ? p.vy * -0.22 : 0;
      p.vx *= 0.6;
    } else {
      p.vx *= 0.985;
      p.turn += p.vx * 0.02;
    }
  }
  function step() {
    time++;
    since++;
    glow *= 0.94;
    if (tidy) {
      aim(allFaces());
      formed = Math.min(1, formed + 1 / 95);
    }
    solid += ((shape === "Cubes" ? 1 : 0) - solid) * (shape === "Cubes" ? 0.05 : 0.2);
    const reach = width > 900 ? 105 : 70;
    const shove = Math.min(30, Math.hypot(pointer.vx, pointer.vy));
    for (const p of particles) {
      if (shove > 0.5) gust(p, reach, shove);
      if (tidy && since > p.delay) {
        const pull = 0.016 + p.seed * 0.016;
        p.vx = (p.vx + (p.tx - p.x) * pull) * 0.83;
        p.vy = (p.vy + (p.ty - p.y) * pull) * 0.83;
        p.x += p.vx;
        p.y += p.vy;
        p.fit += (1 - p.fit) * 0.06;
        p.flat =
          shape === "Cubes" &&
          p.fit > 0.8 &&
          Math.hypot(p.tx - p.x, p.ty - p.y) < side * 0.12;
      } else {
        p.fit *= 0.86;
        p.flat = false;
        fall(p);
      }
    }
    // Tossed scraps join the heap, or get pulled into the finished dataset.
    scraps = scraps.filter((s) => {
      if (shove > 0.5) gust(s, reach, shove);
      // Scraps pop up before the finished cubes draw them in.
      if (!tidy || Math.min(since, ++s.age) < 22) {
        fall(s);
        return true;
      }
      const dx = middle[0] - s.x,
        dy = middle[1] - s.y,
        d = Math.hypot(dx, dy) + 1;
      s.vx = (s.vx + (dx / d) * 1.5) * 0.95;
      s.vy = (s.vy + (dy / d) * 1.5) * 0.95;
      s.x += s.vx;
      s.y += s.vy;
      if (d > side * 0.8) return true;
      glow = 1;
      return false;
    });
    pointer.vx *= 0.8;
    pointer.vy *= 0.8;
  }
  function draw() {
    if (!width) return;
    const order = [0, 1, 2];
    const faces = allFaces();
    const wide = width > 900;
    const loose = wide ? 18 : 12;
    const done = [0, 0, 0];
    for (const p of particles) done[p.lab] += p.fit / (cells * cells * 3);

    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.clearRect(0, 0, width, height);
    for (const lab of order)
      faces[lab].forEach(([x, y, a, b, c, d], n) => {
        ctx.globalAlpha =
          solid ** 3 *
          done[lab] ** 4 *
          Math.min(1, [0.9, 0.2, 0.07][n] + glow * 0.25);
        ctx.fillStyle = tones[lab];
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x + a, y + b);
        ctx.lineTo(x + a + c, y + b + d);
        ctx.lineTo(x + c, y + d);
        ctx.fill();
      });
    ctx.globalAlpha = 1;
    const stamp = (char: number, tone: number, shade: number, size: number) =>
      ctx.drawImage(
        atlas,
        char * sprite,
        (tone * shades + shade) * sprite,
        sprite,
        sprite,
        -size / 2,
        -size / 2,
        size,
        size,
      );
    const polygon = (points: number[][]) => {
      ctx.beginPath();
      for (const [x, y] of points) ctx.lineTo(x, y);
      ctx.closePath();
    };
    const glyph = (p: Particle) => {
      // Blend from a tumbled character to one printed on its face.
      const m = p.fit,
        [ax, ay, bx, by] = p.axes,
        c = Math.cos(p.turn) * loose * (1 - m),
        s = Math.sin(p.turn) * loose * (1 - m);
      ctx.setTransform(
        ratio * (c + ax * m),
        ratio * (s + ay * m),
        ratio * (-s + bx * m),
        ratio * (c + by * m),
        ratio * p.x,
        ratio * p.y,
      );
      const lit = p.lit + glow * 2;
      const dusty = 1.4 + p.depth * 2.6 + p.seed;
      const shade = clamp(dusty + (lit - dusty) * m, 0, shades - 1);
      const tone = p.face === 0 && p.flat && done[p.lab] > 0.9 && solid > 0.75 ? 4 : p.lab;
      stamp(p.char, tone, Math.floor(shade), 1);
    };
    const plain = () => ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    const built = formed ** 4;
    if (shape === "Scatter" || shape === "Bars") {
      plain();
      ctx.strokeStyle = "#4d78c4";
      ctx.lineWidth = 1;
      ctx.globalAlpha = 0.34 * formed;
      ctx.beginPath();
      for (let i = 0; i <= 8; i++) {
        const t = -1.3 + (i * 2.6) / 8;
        for (const [from, to] of [
          [project(t, floor, -1.1), project(t, floor, 1.1)],
          [
            project(-1.3, floor, (t * 1.1) / 1.3),
            project(1.3, floor, (t * 1.1) / 1.3),
          ],
        ]) {
          ctx.moveTo(from[0], from[1]);
          ctx.lineTo(to[0], to[1]);
        }
      }
      ctx.stroke();
      ctx.globalAlpha = 1;
    }
    if (shape === "Bars") {
      // Far row first, then left to right, so near bars cover far ones.
      for (const lab of [2, 1, 0])
        for (let bin = 0; bin < 8; bin++) {
          const group = bars[lab * 8 + bin];
          if (!group.length) continue;
          const x = barLeft(bin),
            z = barFront(lab),
            w = bar.wide,
            top =
              floor + Math.ceil(group.length / bar.perLevel) * bar.level;
          const a = project(x, top, z),
            b = project(x + w, top, z),
            c = project(x + w, top, z + w),
            d = project(x, top, z + w),
            e = project(x, floor, z),
            f = project(x + w, floor, z),
            g = project(x + w, floor, z + w);
          plain();
          for (const [points, alpha] of [
            [[a, b, f, e], 0.24],
            [[b, c, g, f], 0.1],
            [[a, b, c, d], 0.92],
          ] as const) {
            polygon(points as unknown as number[][]);
            ctx.globalAlpha = built;
            ctx.fillStyle = ground;
            ctx.fill();
            ctx.globalAlpha = built * Math.min(1, alpha + glow * 0.3);
            ctx.fillStyle = tones[lab];
            ctx.fill();
          }
          ctx.globalAlpha = 1;
          group.forEach(glyph);
        }
    } else if (shape === "Signals") {
      traces.forEach((group, trace) => {
        // Each trace hides the ones behind it, like ridges.
        const z = traceDepth(trace);
        const left = project(-1.05, -0.62, z),
          right = project(1.05, -0.62, z);
        plain();
        polygon([left, ...group.map((p) => [p.x, p.y]), right]);
        ctx.globalAlpha = built * 0.94;
        ctx.fillStyle = ground;
        ctx.fill();
        ctx.beginPath();
        for (const p of group) ctx.lineTo(p.x, p.y);
        ctx.globalAlpha = built * Math.min(1, 0.8 + glow * 0.2);
        ctx.strokeStyle = tones[group[0].lab];
        ctx.lineWidth = 1.2;
        ctx.stroke();
        ctx.globalAlpha = 1;
        group.forEach(glyph);
      });
    } else particles.forEach(glyph);
    for (const s of scraps) {
      ctx.setTransform(ratio, 0, 0, ratio, ratio * s.x, ratio * s.y);
      ctx.rotate(s.turn);
      stamp(s.char, 3, shades - 1, loose * 1.15);
    }
    // File names travel with their characters.
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0);
    ctx.font = `${wide ? 14 : 11}px "Departure Mono", Consolas, monospace`;
    ctx.textAlign = "center";
    for (const lab of order) {
      const [cubeX, cubeY] = front(lab),
        h = heaps[lab],
        m = done[lab],
        heapY = height - surface(h.x) - 20,
        x = cubeX * solid + (middle[0] + (lab - 1) * side * 1.15) * (1 - solid),
        y =
          (cubeY + (lab ? side + 28 : -side - 16)) * solid +
          (height - 14) * (1 - solid);
      const name = sources[lab].name.split(" · ")[0],
        atX = h.x + (x - h.x) * m,
        atY = heapY + (y - heapY) * m,
        room = ctx.measureText(name).width / 2 + 7;
      ctx.globalAlpha = 0.85;
      ctx.fillStyle = ground;
      ctx.fillRect(atX - room, atY - 15, room * 2, 21);
      ctx.globalAlpha = 1;
      ctx.fillStyle = tones[lab];
      ctx.fillText(name, atX, atY);
    }
  }
  return {
    step,
    draw,
    drawAtlas,
    pointer,
    // Jump straight to the resting arrangement, for still mode.
    settle() {
      scraps = [];
      solid = shape === "Cubes" ? 1 : 0;
      formed = 1;
      for (let i = 0; tidy && i < 40; i++) aim(allFaces());
      for (const p of particles) {
        if (tidy) {
          p.x = p.tx;
          p.y = p.ty;
        } else {
          p.x = scatter(p);
          p.y = rest(p);
        }
        p.fit = +tidy;
        p.flat = shape === "Cubes";
        p.vx = p.vy = 0;
      }
    },
    resize() {
      const before = width;
      width = canvas.clientWidth || 1;
      height = canvas.clientHeight || 1;
      ratio = Math.min(2, window.devicePixelRatio || 1);
      canvas.width = Math.round(width * ratio);
      canvas.height = Math.round(height * ratio);
      layout();
      if (before) for (const p of particles) p.x *= width / before;
      return !before;
    },
    rain() {
      for (const p of particles) {
        p.x = scatter(p);
        p.y = -20 - p.seed * height * 0.7;
      }
    },
    arrange(next: Shape) {
      if (next === shape) return;
      const on = next !== "Messy";
      // Only a fresh start from the heaps needs the staggered lift.
      since = on && tidy ? 100 : 0;
      if (on && tidy)
        for (const p of particles) {
          const dx = p.x - middle[0],
            dy = p.y - middle[1];
          p.vx += -dy * 0.05 * (0.4 + p.seed);
          p.vy += dx * 0.05 * (0.4 + p.seed);
        }
      shape = next;
      formed = 0;
      tidy = on;
      if (on) return;
      // Aim each character back at its own heap as the cubes come apart.
      for (const p of particles) {
        p.vx = (scatter(p) - p.x) / 46;
        p.vy = -4 - p.seed * 9;
      }
    },
    burst(x: number, y: number) {
      const reach = width > 900 ? 210 : 130;
      for (const p of [...particles, ...scraps]) {
        const dx = p.x - x,
          dy = p.y - y,
          d = Math.hypot(dx, dy);
        if (d > reach) continue;
        const power = (1 - d / reach) * 24;
        p.vx += (dx / (d + 1)) * power;
        p.vy += (dy / (d + 1)) * power - power * 0.6;
      }
    },
    toss(word: string, x: number) {
      for (let i = 0; i < 42; i++)
        scraps.push({
          char: Math.max(0, alphabet.indexOf(word[i % word.length])),
          x: clamp(x + (Math.random() - 0.5) * 60, 8, width - 8),
          y: height - 8,
          vx: (Math.random() - 0.5) * 9,
          vy: -11 - Math.random() * 11,
          turn: (Math.random() - 0.5) * 3,
          depth: 0.6 + Math.random() * 0.45,
          age: 0,
        });
      scraps = scraps.slice(-420);
    },
  };
}

export default function CharacterPile({
  sources,
  ready,
}: {
  sources: Source[];
  ready: (pile: Pile) => void;
}) {
  const canvas = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const node = canvas.current!,
      stage = node.parentElement!;
    const pile = createPile(node, sources);
    let frame = 0,
      last = 0,
      owed = 0,
      visible = true,
      alive = true,
      moving = !matchMedia("(prefers-reduced-motion: reduce)").matches;
    function loop(now: number) {
      frame = 0;
      if (!visible || !moving || document.hidden) return;
      owed += Math.min(50, last ? now - last : 17);
      last = now;
      const due = owed >= 16;
      for (; owed >= 16; owed -= 16) pile.step();
      if (due) pile.draw();
      frame = requestAnimationFrame(loop);
    }
    function play() {
      cancelAnimationFrame(frame);
      last = 0;
      frame = requestAnimationFrame(loop);
    }
    function still() {
      pile.settle();
      pile.draw();
    }
    function size() {
      const first = pile.resize();
      if (!moving) return still();
      if (first) pile.rain();
      pile.draw();
    }
    function spot(e: PointerEvent) {
      const box = node.getBoundingClientRect();
      return [e.clientX - box.left, e.clientY - box.top];
    }
    function brush(e: PointerEvent) {
      const [x, y] = spot(e),
        p = pile.pointer;
      if (p.x > -900) {
        p.vx = p.vx * 0.4 + (x - p.x) * 0.6;
        p.vy = p.vy * 0.4 + (y - p.y) * 0.6;
      }
      p.x = x;
      p.y = y;
    }
    function poke(e: PointerEvent) {
      if (!moving || (e.target as Element).closest("a, button")) return;
      const [x, y] = spot(e);
      pile.burst(x, y);
    }
    function leave() {
      Object.assign(pile.pointer, { x: -999, y: -999, vx: 0, vy: 0 });
    }
    const resize = new ResizeObserver(size);
    const observer = new IntersectionObserver(([item]) => {
      visible = item.isIntersecting;
      play();
    });
    stage.addEventListener("pointermove", brush);
    stage.addEventListener("pointerdown", poke);
    stage.addEventListener("pointerleave", leave);
    document.addEventListener("visibilitychange", play);
    size();
    resize.observe(node);
    observer.observe(node);
    document.fonts.load('29px "Departure Mono"').then(() => {
      if (!alive) return;
      pile.drawAtlas();
      pile.draw();
    });
    ready({
      arrange(shape) {
        pile.arrange(shape);
        if (!moving) still();
      },
      move(on) {
        moving = on;
        if (on) play();
        else still();
      },
      toss(word, x) {
        if (moving) pile.toss(word, x - node.getBoundingClientRect().left);
      },
    });
    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      resize.disconnect();
      observer.disconnect();
      stage.removeEventListener("pointermove", brush);
      stage.removeEventListener("pointerdown", poke);
      stage.removeEventListener("pointerleave", leave);
      document.removeEventListener("visibilitychange", play);
    };
  }, [sources, ready]);
  return (
    <canvas
      ref={canvas}
      role="img"
      aria-label="Characters from three sample lab files, gathering from loose heaps into the Numa cubes, a scatter plot, bars and instrument signals"
    />
  );
}
