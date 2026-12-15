"use client";

import { useEffect, useRef } from "react";

// A heatmap written in digits: each cell prints the height of a slowly moving
// surface, 0 to 9, and cells lying on a contour line light up.
const vertex = `attribute vec2 p; void main() { gl_Position = vec4(p, 0.0, 1.0); }`;
const fragment = `
precision highp float;
uniform vec2 size, cell, pointer;
uniform float time, scroll, press;
uniform sampler2D digits;
float hash(vec2 p) {
  p = fract(p * vec2(123.34, 456.21));
  p += dot(p, p + 45.32);
  return fract(p.x * p.y);
}
float noise(vec2 p) {
  vec2 i = floor(p), f = fract(p);
  f = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
  return mix(
    mix(hash(i), hash(i + vec2(1, 0)), f.x),
    mix(hash(i + vec2(0, 1)), hash(i + vec2(1, 1)), f.x), f.y);
}
void main() {
  vec2 at = vec2(gl_FragCoord.x, size.y - gl_FragCoord.y);
  vec2 id = floor(at / cell), inside = fract(at / cell);
  vec2 q = (id + 0.5) * cell;
  vec2 s = (q + vec2(0.0, scroll * 0.45)) / (cell.y * 17.0);
  vec2 bend = vec2(noise(s * 0.7 + time * 0.05), noise(s * 0.7 + 9.0 - time * 0.04));
  float h = 0.72 * noise(s + bend * 1.5 + vec2(time * 0.06, 0.0))
    + 0.28 * noise(s * 2.3 - bend + vec2(0.0, time * 0.08));
  float near = length(q - pointer) / (cell.y * 11.0);
  h += 0.34 * press * exp(-near * near);
  h = clamp((h - 0.14) / 0.84, 0.0, 0.999);
  float digit = floor(h * 10.0);
  float ink = texture2D(digits, vec2((digit + inside.x) / 10.0, inside.y)).a;
  float edge = abs(fract(h * 10.0) - 0.5) * 2.0;
  float contour = smoothstep(0.74, 1.0, edge);
  float sparkle = step(0.994, hash(id + floor(time * 1.5)));
  float light = 0.06 + 0.2 * h * h + contour * (0.12 + 0.5 * h * h) + sparkle * 0.35;
  light += 0.22 * press * exp(-near * near * 1.6);
  vec3 low = vec3(0.17, 0.36, 0.86), high = vec3(0.5, 0.84, 1.0);
  gl_FragColor = vec4(mix(low, high, h), 1.0) * ink * light;
}`;

export default function DigitField({ moving }: { moving: boolean }) {
  const canvas = useRef<HTMLCanvasElement>(null);
  const run = useRef(moving);
  useEffect(() => {
    run.current = moving;
    canvas.current?.dispatchEvent(new Event("numa-play"));
  }, [moving]);
  useEffect(() => {
    const node = canvas.current!;
    const gl = node.getContext("webgl", { antialias: false });
    if (!gl) return;
    const program = gl.createProgram()!;
    for (const [type, code] of [
      [gl.VERTEX_SHADER, vertex],
      [gl.FRAGMENT_SHADER, fragment],
    ] as const) {
      const shader = gl.createShader(type)!;
      gl.shaderSource(shader, code);
      gl.compileShader(shader);
      gl.attachShader(program, shader);
    }
    gl.linkProgram(program);
    // The field is decoration, so without it the page simply stays plain.
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return;
    gl.useProgram(program);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    );
    const corner = gl.getAttribLocation(program, "p");
    gl.enableVertexAttribArray(corner);
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0);
    const at = (name: string) => gl.getUniformLocation(program, name);
    const uniforms = {
      size: at("size"),
      cell: at("cell"),
      pointer: at("pointer"),
      time: at("time"),
      scroll: at("scroll"),
      press: at("press"),
    };
    gl.bindTexture(gl.TEXTURE_2D, gl.createTexture());
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, gl.CLAMP_TO_EDGE);
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR);
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL, true);

    const width = 11,
      height = 16;
    let frame = 0,
      timer = 0,
      time = 20,
      last = 0,
      ratio = 1,
      press = 0,
      wanted = 0,
      x = 0,
      y = 0;
    const goal = { x: 0, y: 0 };
    function letters() {
      const sheet = document.createElement("canvas");
      sheet.width = 10 * Math.round(width * ratio);
      sheet.height = Math.round(height * ratio);
      const pen = sheet.getContext("2d")!;
      pen.font = `${11 * ratio}px "Departure Mono", Consolas, monospace`;
      pen.textAlign = "center";
      pen.textBaseline = "middle";
      pen.fillStyle = "#fff";
      for (let i = 0; i < 10; i++)
        pen.fillText(
          String(i),
          ((i + 0.5) * sheet.width) / 10,
          sheet.height / 2,
        );
      gl!.texImage2D(
        gl!.TEXTURE_2D,
        0,
        gl!.RGBA,
        gl!.RGBA,
        gl!.UNSIGNED_BYTE,
        sheet,
      );
    }
    function draw() {
      gl!.uniform2f(uniforms.size, node.width, node.height);
      gl!.uniform2f(
        uniforms.cell,
        Math.round(width * ratio),
        Math.round(height * ratio),
      );
      gl!.uniform2f(uniforms.pointer, x * ratio, y * ratio);
      gl!.uniform1f(uniforms.time, time);
      gl!.uniform1f(uniforms.scroll, window.scrollY * ratio);
      gl!.uniform1f(uniforms.press, press);
      gl!.drawArrays(gl!.TRIANGLES, 0, 3);
    }
    function size() {
      ratio = Math.min(1.5, window.devicePixelRatio || 1);
      node.width = Math.round(node.clientWidth * ratio);
      node.height = Math.round(node.clientHeight * ratio);
      gl!.viewport(0, 0, node.width, node.height);
      letters();
      draw();
    }
    function loop(now: number) {
      frame = 0;
      if (!run.current || document.hidden) return;
      const dt = last ? Math.min(0.1, (now - last) / 1000) : 0;
      last = now;
      time += dt;
      press += (wanted - press) * 0.12;
      x += (goal.x - x) * 0.16;
      y += (goal.y - y) * 0.16;
      draw();
      // Slow drift looks the same at half rate, for half the work.
      timer = window.setTimeout(() => {
        frame = requestAnimationFrame(loop);
      }, 24);
    }
    function play() {
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      last = 0;
      frame = requestAnimationFrame(loop);
    }
    function point(e: PointerEvent) {
      if (!wanted) {
        x = e.clientX;
        y = e.clientY;
      }
      goal.x = e.clientX;
      goal.y = e.clientY;
      wanted = 1;
    }
    function leave() {
      wanted = 0;
    }
    function scrolled() {
      if (!run.current) draw();
    }
    const resize = new ResizeObserver(size);
    resize.observe(node);
    window.addEventListener("pointermove", point);
    document.documentElement.addEventListener("pointerleave", leave);
    window.addEventListener("scroll", scrolled, { passive: true });
    document.addEventListener("visibilitychange", play);
    node.addEventListener("numa-play", play);
    let alive = true;
    document.fonts.load('11px "Departure Mono"').then(() => {
      if (alive) size();
    });
    play();
    return () => {
      alive = false;
      cancelAnimationFrame(frame);
      clearTimeout(timer);
      resize.disconnect();
      window.removeEventListener("pointermove", point);
      document.documentElement.removeEventListener("pointerleave", leave);
      window.removeEventListener("scroll", scrolled);
      document.removeEventListener("visibilitychange", play);
      node.removeEventListener("numa-play", play);
    };
  }, []);
  return <canvas ref={canvas} className="digits" aria-hidden="true" />;
}
