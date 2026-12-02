
import React, { useEffect, useRef } from "react";

const random = (min, max) =>
  min + Math.random() * (max - min);

export default function TraceXAmbientParticles() {
  const canvasRef = useRef(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let width = 0;
    let height = 0;
    let animationFrame;
    let destroyed = false;
    let stars = [];

    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    // Create particles across the entire landing page.
    const createStars = () => {
      const count = Math.min(
        380,
        Math.max(150, Math.floor((width * height) / 6500))
      );

      stars = Array.from({ length: count }, () => ({
        x: random(0, width),
        y: random(0, height),
        size: random(0.4, 1.5),
        opacity: random(0.15, 0.55),
        speedX: random(-0.13, 0.13),
        speedY: random(-0.18, 0.18),
        phase: random(0, Math.PI * 2),
      }));
    };

    // Canvas covers the complete landing page height.
    const resize = () => {
      if (destroyed) return;

      width = window.innerWidth;
      height = Math.max(
        document.documentElement.scrollHeight,
        document.body.scrollHeight
      );

      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);

      canvas.width = Math.round(width * dpr);
      canvas.height = Math.round(height * dpr);

      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      createStars();
      draw(performance.now(), false);
    };

    // Draw and animate stars over the whole page.
    const draw = (time, animate = true) => {
      if (destroyed) return;

      ctx.clearRect(0, 0, width, height);

      for (const star of stars) {
        if (animate && !reducedMotion) {
          star.x += star.speedX;
          star.y += star.speedY;

          if (star.x < 0) star.x = width;
          if (star.x > width) star.x = 0;

          if (star.y < 0) star.y = height;
          if (star.y > height) star.y = 0;
        }

        const twinkle = reducedMotion
          ? 1
          : 0.75 + Math.sin(time * 0.001 + star.phase) * 0.2;

        ctx.beginPath();

        ctx.fillStyle = `rgba(105, 195, 255, ${
          star.opacity * twinkle
        })`;

        ctx.arc(
          star.x,
          star.y,
          star.size,
          0,
          Math.PI * 2
        );

        ctx.fill();
      }
    };

    const animate = (time) => {
      if (destroyed) return;

      draw(time, true);

      if (!reducedMotion) {
        animationFrame = requestAnimationFrame(animate);
      }
    };

    const handleResize = () => resize();

    const resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(document.documentElement);

    window.addEventListener("resize", handleResize);

    resize();

    if (!reducedMotion) {
      animationFrame = requestAnimationFrame(animate);
    }

    return () => {
      destroyed = true;

      cancelAnimationFrame(animationFrame);
      resizeObserver.disconnect();

      window.removeEventListener("resize", handleResize);
    };
  }, []);

  return (
    <canvas
      ref={canvasRef}
      className="tx-ambient-particles"
      aria-hidden="true"
    />
  );
}
