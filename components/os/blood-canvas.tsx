"use client";

import { forwardRef, useEffect, useImperativeHandle, useRef } from "react";

export type BloodCanvasHandle = {
  splatter: (x?: number, y?: number) => void;
};

type Drop = {
  x: number;
  y: number;
  r: number;
  vy: number;
  vx: number;
  life: number;
  stretch: number;
};

type Blob = {
  x: number;
  y: number;
  r: number;
  vx: number;
  vy: number;
};

export const BloodCanvas = forwardRef<BloodCanvasHandle, { active: boolean }>(function BloodCanvas(
  { active },
  ref,
) {
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const splatterRef = useRef<(x?: number, y?: number) => void>(() => {});

  useImperativeHandle(ref, () => ({
    splatter: (x, y) => splatterRef.current(x, y),
  }));

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const drops: Drop[] = [];
    const blobs: Blob[] = [];
    let width = 0;
    let height = 0;
    let frame = 0;
    let running = true;
    let pointer = { x: -100, y: -100, down: false };

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;
      canvas.width = Math.floor(width * dpr);
      canvas.height = Math.floor(height * dpr);
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };

    const spawnBlob = () => {
      blobs.push({
        x: Math.random() * width,
        y: height * 0.55 + Math.random() * height * 0.4,
        r: 28 + Math.random() * 70,
        vx: (Math.random() - 0.5) * 0.35,
        vy: (Math.random() - 0.5) * 0.2,
      });
    };

    const addDrop = (x: number, y: number, burst = false) => {
      const count = burst ? 14 : 1;
      for (let i = 0; i < count; i += 1) {
        drops.push({
          x: x + (burst ? (Math.random() - 0.5) * 36 : 0),
          y: y + (burst ? (Math.random() - 0.5) * 18 : 0),
          r: burst ? 2 + Math.random() * 7 : 1.4 + Math.random() * 2.4,
          vy: burst ? -1 - Math.random() * 3 : 0.4 + Math.random() * 0.8,
          vx: burst ? (Math.random() - 0.5) * 3.2 : (Math.random() - 0.5) * 0.3,
          life: 1,
          stretch: burst ? 1 : 1.6 + Math.random(),
        });
      }
      if (drops.length > 420) drops.splice(0, drops.length - 420);
    };

    splatterRef.current = (x, y) => {
      addDrop(x ?? width * (0.3 + Math.random() * 0.4), y ?? height * 0.28, true);
    };

    const onMove = (event: PointerEvent) => {
      pointer = { x: event.clientX, y: event.clientY, down: pointer.down };
      if (!reduce && Math.random() > 0.55) addDrop(event.clientX, event.clientY);
    };
    const onDown = (event: PointerEvent) => {
      pointer.down = true;
      const target = event.target as HTMLElement | null;
      if (target?.closest("[data-os-chrome]")) return;
      addDrop(event.clientX, event.clientY, true);
    };
    const onUp = () => {
      pointer.down = false;
    };

    resize();
    for (let i = 0; i < (reduce ? 3 : 7); i += 1) spawnBlob();

    const tick = () => {
      if (!running) return;
      frame = requestAnimationFrame(tick);
      ctx.fillStyle = active ? "rgba(8, 1, 3, 0.22)" : "rgba(8, 1, 3, 0.08)";
      ctx.fillRect(0, 0, width, height);

      for (const blob of blobs) {
        blob.x += blob.vx;
        blob.y += blob.vy + Math.sin((blob.x + frame) * 0.01) * 0.08;
        if (blob.x < -80) blob.x = width + 40;
        if (blob.x > width + 80) blob.x = -40;
        if (blob.y < height * 0.35) blob.vy = Math.abs(blob.vy);
        if (blob.y > height + 40) blob.vy = -Math.abs(blob.vy);
        const glow = ctx.createRadialGradient(blob.x, blob.y, 4, blob.x, blob.y, blob.r);
        glow.addColorStop(0, "rgba(168, 18, 36, 0.55)");
        glow.addColorStop(0.45, "rgba(110, 8, 22, 0.28)");
        glow.addColorStop(1, "rgba(40, 0, 6, 0)");
        ctx.fillStyle = glow;
        ctx.beginPath();
        ctx.arc(blob.x, blob.y, blob.r, 0, Math.PI * 2);
        ctx.fill();
      }

      if (!reduce && Math.random() > 0.82) {
        addDrop(Math.random() * width, -8);
      }

      for (let i = drops.length - 1; i >= 0; i -= 1) {
        const drop = drops[i]!;
        drop.vy += 0.045;
        drop.x += drop.vx;
        drop.y += drop.vy;
        drop.life -= 0.004;
        if (drop.y > height + 20 || drop.life <= 0) {
          drops.splice(i, 1);
          continue;
        }
        ctx.fillStyle = `rgba(176, 16, 34, ${0.35 + drop.life * 0.5})`;
        ctx.beginPath();
        ctx.ellipse(drop.x, drop.y, drop.r, drop.r * drop.stretch, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = `rgba(255, 120, 130, ${0.18 * drop.life})`;
        ctx.beginPath();
        ctx.ellipse(drop.x - drop.r * 0.25, drop.y - drop.r * 0.3, drop.r * 0.28, drop.r * 0.22, 0, 0, Math.PI * 2);
        ctx.fill();
      }

      const pool = ctx.createLinearGradient(0, height - 90, 0, height);
      pool.addColorStop(0, "rgba(90, 4, 14, 0)");
      pool.addColorStop(1, "rgba(92, 6, 16, 0.72)");
      ctx.fillStyle = pool;
      ctx.fillRect(0, height - 90, width, 90);

      if (pointer.x > 0) {
        const sheen = ctx.createRadialGradient(pointer.x, pointer.y, 0, pointer.x, pointer.y, 46);
        sheen.addColorStop(0, "rgba(210, 40, 58, 0.16)");
        sheen.addColorStop(1, "rgba(210, 40, 58, 0)");
        ctx.fillStyle = sheen;
        ctx.beginPath();
        ctx.arc(pointer.x, pointer.y, 46, 0, Math.PI * 2);
        ctx.fill();
      }
    };

    window.addEventListener("resize", resize);
    window.addEventListener("pointermove", onMove);
    window.addEventListener("pointerdown", onDown);
    window.addEventListener("pointerup", onUp);
    frame = requestAnimationFrame(tick);

    return () => {
      running = false;
      cancelAnimationFrame(frame);
      window.removeEventListener("resize", resize);
      window.removeEventListener("pointermove", onMove);
      window.removeEventListener("pointerdown", onDown);
      window.removeEventListener("pointerup", onUp);
    };
  }, [active]);

  return <canvas ref={canvasRef} className="pointer-events-none fixed inset-0 z-0" aria-hidden />;
});
