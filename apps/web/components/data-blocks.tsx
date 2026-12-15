"use client";

import { useEffect, useRef, useState } from "react";
import { Pause, Play, RotateCcw } from "lucide-react";

// Project a grid of individual character sprites onto each visible cube face.
const chars = "01{}[]<>#%/+:.*=x0123456789";
const ink = [
  "#1f4ab6",
  "#2661ec",
  "#4185ff",
  "#62adff",
  "#89dcff",
  "#cdedff",
  "#f7feff",
];
const W = 720,
  H = 620;
function glyphs() {
  const atlas = document.createElement("canvas");
  atlas.width = chars.length * 28;
  atlas.height = ink.length * 32;
  const pen = atlas.getContext("2d")!;
  pen.font = "bold 25px Consolas, monospace";
  pen.textBaseline = "middle";
  pen.textAlign = "center";
  ink.forEach((color, i) => {
    pen.fillStyle = color;
    for (let j = 0; j < chars.length; j++)
      pen.fillText(chars[j], 14 + j * 28, i * 32 + 17);
  });
  return atlas;
}
type V = [number, number];
const random = (n: number) => {
  const x = Math.sin(n * 12.9898 + 78.233) * 43758.5453;
  return x - Math.floor(x);
};
const clamp = (n: number) => Math.max(0, Math.min(1, n));
const smooth = (n: number) => clamp(n) ** 2 * (3 - 2 * clamp(n));
function renderer(canvas: HTMLCanvasElement) {
  const ctx = canvas.getContext("2d")!;
  const atlas = glyphs();
  const seeds = Array.from({ length: 4800 }, (_, i) => random(i));
  function path(points: V[], color: string, width = 1, fill?: string) {
    ctx.beginPath();
    points.forEach(([x, y], i) => (i ? ctx.lineTo(x, y) : ctx.moveTo(x, y)));
    if (fill) {
      ctx.closePath();
      ctx.fillStyle = fill;
      ctx.fill();
    }
    ctx.strokeStyle = color;
    ctx.lineWidth = width;
    ctx.stroke();
  }
  function symbol(
    c: number,
    tone: number,
    x: number,
    y: number,
    w = 10,
    h = 12,
  ) {
    ctx.drawImage(
      atlas,
      (c % chars.length) * 28,
      tone * 32,
      28,
      32,
      x - w / 2,
      y - h / 2,
      w,
      h,
    );
  }
  return function draw(time: number, mx: number, my: number, entry: number) {
    const scale = canvas.width / W;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    ctx.clearRect(0, 0, W, H);
    const x = 360 + mx * 12,
      y = 300 + my * 9;
    const halo = ctx.createRadialGradient(x, y, 20, x, y, 315);
    halo.addColorStop(0, "#1054ff44");
    halo.addColorStop(0.68, "#0d56ff17");
    halo.addColorStop(1, "#0a4ed600");
    ctx.fillStyle = halo;
    ctx.fillRect(0, 0, W, H);
    // The grid and packets share the same 2:1 projection as the blocks.
    ctx.save();
    ctx.translate(x, 474 + my * 4);
    for (let i = -11; i <= 11; i++) {
      const a = i * 34;
      for (const direction of [-1, 1]) {
        const grad = ctx.createLinearGradient(-354, 0, 354, 0);
        grad.addColorStop(0, "#3575ff00");
        grad.addColorStop(0.5, "#448cff24");
        grad.addColorStop(1, "#3575ff00");
        ctx.strokeStyle = grad;
        ctx.lineWidth = 0.75;
        ctx.globalAlpha = Math.max(0, 1 - Math.abs(i) * 0.095);
        ctx.beginPath();
        ctx.moveTo(-354, a - 177 * direction);
        ctx.lineTo(354, a + 177 * direction);
        ctx.stroke();
      }
    }
    ctx.restore();
    for (let i = 0; i < 210; i++) {
      const u = seeds[i] * 700 + 10,
        v = seeds[i + 240] * 570 + 15;
      const pulse = 0.5 + 0.5 * Math.sin(3 * time + seeds[i + 420] * 30);
      ctx.globalAlpha =
        (0.15 + 0.52 * pulse) * clamp(Math.min(u, 720 - u, v, 610 - v) / 85);
      if (i % 6 === 0) symbol(Math.floor(time + i * 71), 2, u, v, 9, 10);
      else {
        ctx.fillStyle = i % 4 ? "#5d9fff" : "#b4dfff";
        ctx.fillRect(u, v, 1.6, 1.6);
      }
    }
    ctx.globalAlpha = 1;
    const rise = Math.sin(time * 0.98) * 7;
    const spread = (1 - Math.cos(time * 0.8)) * 0.5;
    const centers: V[] = [
      [x - 131 - spread * 9, y + 82 + rise + Math.sin(time * 1.3) * 4],
      [x + 131 + spread * 9, y + 82 + rise + Math.cos(time * 1.4) * 4],
      [x, y - 128 + rise - spread * 14],
    ];
    centers.forEach(([cx, cy], k) => {
      const flank = k === 0 ? -1 : 1;
      const [ax, ay] = k === 2 ? [cx, cy - 125] : [cx + flank * 111, cy + 42];
      const [bx, by] = k === 2 ? [cx, 8] : [ax + flank * 112, ay + 56];
      for (let j = -2; j <= 2; j++) {
        const dx = k === 2 ? j * 12 : 0,
          dy = k === 2 ? 0 : j * 13;
        path(
          [
            [ax + dx, ay + dy],
            [bx + dx, by + dy],
          ],
          "#378dff24",
          0.8,
        );
        for (let n = 0; n < 9; n++) {
          const u =
            (n / 9 + time * (0.22 + 0.05 * j) + k * 0.27 + Math.abs(j) * 0.12) %
            1;
          ctx.globalAlpha = Math.sin(Math.PI * u) * 0.77;
          symbol(
            Math.floor(k * 80 + n * 12 + Math.abs(j) * 15 + time * 3),
            (n % 3) + 2,
            ax + dx + (bx - ax) * u,
            ay + dy + (by - ay) * u,
            10,
            11,
          );
        }
        ctx.globalAlpha = 1;
      }
    });
    const order = [0, 1, 2];
    for (const k of order) {
      const [cx, cy] = centers[k];
      const amount = smooth((entry - k * 0.12) / 0.88);
      const a = 118,
        b = 64 + my * 3,
        c = 135;
      const skew = mx * 6;
      const top: V = [cx + skew, cy - b - c * 0.5],
        left: V = [cx - a, cy - c * 0.5],
        front: V = [cx - skew, cy + b - c * 0.5],
        right: V = [cx + a, cy - c * 0.5];
      const bottom: V = [front[0], front[1] + c];
      const outline: V[] = [
        top,
        right,
        [right[0], right[1] + c],
        bottom,
        [left[0], left[1] + c],
        left,
        top,
      ];
      ctx.save();
      ctx.globalAlpha = amount;
      ctx.shadowBlur = 26 * scale;
      ctx.shadowColor = "#1a64ff";
      path(outline, "#357bff", 1.3, "#081741");
      ctx.shadowBlur = 0;
      ctx.restore();
      function face(o: V, u: V, v: V, f: number) {
        const p: V = [u[0] - o[0], u[1] - o[1]],
          q: V = [v[0] - o[0], v[1] - o[1]];
        const end: V = [u[0] + q[0], u[1] + q[1]];
        ctx.globalAlpha = amount;
        path(
          [o, u, end, v, o],
          ["#b2e4ff", "#5d98ff", "#396bfe"][f],
          1.1,
          ["#1246b1", "#0a2875", "#07194d"][f],
        );
        ctx.save();
        ctx.transform(
          p[0] / 144,
          p[1] / 144,
          q[0] / 144,
          q[1] / 144,
          o[0],
          o[1],
        );
        const sheen = ctx.createLinearGradient(0, 0, 144, 144);
        sheen.addColorStop(0, ["#73c5ff88", "#2d83ff66", "#0058ef55"][f]);
        sheen.addColorStop(0.6, "#0654ff03");
        sheen.addColorStop(1, "#0e58ff44");
        ctx.fillStyle = sheen;
        ctx.fillRect(0, 0, 144, 144);
        const cols = 16,
          rows = f === 0 ? 14 : 13;
        for (let j = 0; j < rows; j++)
          for (let i = 0; i < cols; i++) {
            const seed = seeds[700 + k * 760 + f * 240 + j * cols + i];
            const local = smooth((amount - seed * 0.4) * 1.7);
            const tx = ((i + 0.5) * 144) / cols,
              ty = ((j + 0.5) * 144) / rows;
            const edge = i === 0 || i === cols - 1 || j === 0 || j === rows - 1;
            const phase =
              i * 0.044 + j * 0.038 - time * 0.36 + k * 0.17 + f * 0.52;
            const pulse = Math.pow(
              Math.max(0, Math.cos(phase * Math.PI * 2)),
              7,
            );
            const scan = clamp(
              1 -
                Math.abs(
                  ((time * 0.22 + seed * 0.022 + k * 0.33) % 1) * 1.8 -
                    j / rows -
                    0.35,
                ) *
                  9,
            );
            const color = Math.min(
              6,
              Math.max(
                0,
                Math.floor(
                  [3.3, 1.4, 0.42][f] +
                    seed * 2.2 +
                    pulse * 2.1 +
                    scan * 2 +
                    (edge ? 1.4 : 0),
                ),
              ),
            );
            const tick = Math.floor(time * (1.7 + seed * 3.2) + seed * 11);
            const code = Math.floor(seed * 183 + tick * 11);
            ctx.globalAlpha = (0.64 + seed * 0.36) * (0.25 + 0.75 * local);
            symbol(
              code,
              color,
              tx + (1 - local) * (seed - 0.5) * 210,
              ty + (1 - local) * (110 + seed * 140),
              11.7,
              11.5,
            );
          }
        ctx.restore();
        ctx.globalAlpha = 1;
      }
      face(left, front, [left[0], left[1] + c], 1);
      face(front, right, bottom, 2);
      face(top, right, left, 0);
      ctx.globalAlpha = amount;
      path([left, front, right], "#9cdfff", 1.25);
      path([front, bottom], "#88bcff", 1.2);
      for (const pt of [front, top, bottom, left, right]) {
        ctx.fillStyle = "#e1f7ff";
        ctx.fillRect(pt[0] - 1.5, pt[1] - 1.5, 3, 3);
      }
      ctx.globalAlpha = 1;
    }
  };
}

export default function DataBlocks() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const [paused, pause] = useState(false);
  const replay = useRef(false);
  const hold = useRef(false);
  useEffect(() => {
    const node = canvas.current!;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const paint = renderer(node);
    let frame = 0,
      previous = 0,
      time = 0,
      entry = 0,
      x = 0,
      y = 0,
      mx = 0,
      my = 0,
      visible = true;
    function render() {
      paint(time, x, y, entry);
    }
    function loop(now: number) {
      frame = 0;
      if (!visible || document.hidden || hold.current) return;
      if (!previous) previous = now;
      const dt = (now - previous) / 1000;
      if (dt >= 1 / 62) {
        const step = Math.min(dt, 0.065);
        previous = now;
        time += step;
        if (replay.current) {
          entry = 0;
          replay.current = false;
        }
        entry += step * 1.1;
        x += (mx - x) * 0.1;
        y += (my - y) * 0.1;
        render();
      }
      frame = requestAnimationFrame(loop);
    }
    function play() {
      cancelAnimationFrame(frame);
      previous = 0;
      frame = requestAnimationFrame(loop);
    }
    function motion() {
      hold.current = reduced.matches;
      pause(reduced.matches);
      entry = reduced.matches ? 2 : 0.2;
      render();
      play();
    }
    function size() {
      const ratio = Math.min(2, window.devicePixelRatio || 1);
      node.width = Math.max(1, Math.round(node.clientWidth * ratio));
      node.height = Math.round((node.width * H) / W);
      render();
    }
    const resize = new ResizeObserver(size);
    const observer = new IntersectionObserver(([item]) => {
      visible = item.isIntersecting;
      play();
    });
    function point(e: PointerEvent) {
      const r = node.getBoundingClientRect();
      mx = ((e.clientX - r.left) / r.width) * 2 - 1;
      my = ((e.clientY - r.top) / r.height) * 2 - 1;
    }
    function leave() {
      mx = 0;
      my = 0;
    }
    node.addEventListener("pointermove", point);
    node.addEventListener("pointerleave", leave);
    node.addEventListener("numa-play", play);
    reduced.addEventListener("change", motion);
    document.addEventListener("visibilitychange", play);
    resize.observe(node);
    observer.observe(node);
    size();
    motion();
    return () => {
      resize.disconnect();
      observer.disconnect();
      cancelAnimationFrame(frame);
      node.removeEventListener("pointermove", point);
      node.removeEventListener("pointerleave", leave);
      node.removeEventListener("numa-play", play);
      document.removeEventListener("visibilitychange", play);
      reduced.removeEventListener("change", motion);
    };
  }, []);
  function toggle(value: boolean) {
    hold.current = value;
    pause(value);
    canvas.current?.dispatchEvent(new Event("numa-play"));
  }
  return (
    <div className="blockArt">
      <canvas
        ref={canvas}
        width="720"
        height="620"
        aria-label="Three floating cubes made of animated ASCII data, arranged like the Numa logo"
        role="img"
      />
      <div className="motionButtons">
        <button
          onClick={() => {
            replay.current = true;
            toggle(false);
          }}
          title="Replay assembly"
          aria-label="Replay assembly"
        >
          <RotateCcw size={14} />
        </button>
        <button
          onClick={() => toggle(!paused)}
          title={paused ? "Play animation" : "Pause animation"}
          aria-label={paused ? "Play animation" : "Pause animation"}
        >
          {paused ? <Play size={14} /> : <Pause size={14} />}
        </button>
      </div>
    </div>
  );
}
