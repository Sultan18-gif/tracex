
export function startTraceXAnimation(canvas, onComplete) {
  if (!canvas) return () => {};

  const ctx = canvas.getContext("2d");
  if (!ctx) return () => {};

  let animationFrame;
  let startTime = null;
  let width = 0;
  let height = 0;
  let stopped = false;

  const duration = 10000;
  const reducedMotion = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  ).matches;

  const particles = Array.from({ length: 150 }, () => ({
    angle: Math.random() * Math.PI * 2,
    radius: 25 + Math.random() * 260,
    speed: 0.15 + Math.random() * 0.7,
    size: 0.5 + Math.random() * 1.8,
    alpha: 0.2 + Math.random() * 0.8,
  }));

  const resize = () => {
    const rect = canvas.getBoundingClientRect();
    const dpr = Math.min(window.devicePixelRatio || 1, 2);

    width = rect.width;
    height = rect.height;

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  };

  function draw(timestamp) {
    if (stopped) return;

    if (startTime === null) startTime = timestamp;

    const elapsed = reducedMotion
      ? duration
      : timestamp - startTime;

    const time = elapsed / 1000;

    ctx.clearRect(0, 0, width, height);

    const cx = width / 2;
    const cy = height * 0.43;
    const scale = Math.min(width / 500, height / 450, 1.1);

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    // Central energy field
    const glow = ctx.createRadialGradient(
      0, 0, 5, 0, 0, 190
    );

    glow.addColorStop(0, "rgba(0, 205, 255, 0.19)");
    glow.addColorStop(0.45, "rgba(0, 120, 255, 0.08)");
    glow.addColorStop(1, "rgba(0, 20, 70, 0)");

    ctx.fillStyle = glow;
    ctx.fillRect(-220, -220, 440, 440);

    // Orbiting particles
    particles.forEach((p) => {
      const progress = Math.min(time / 1.8, 1);
      const radius = p.radius * progress;
      const angle = p.angle + time * p.speed;

      const x = Math.cos(angle) * radius;
      const y = Math.sin(angle) * radius * 0.72;

      ctx.beginPath();
      ctx.arc(x, y, p.size, 0, Math.PI * 2);

      ctx.fillStyle = `rgba(76, 224, 255, ${
        p.alpha * Math.min(time / 0.8, 1)
      })`;

      ctx.shadowColor = "#00bfff";
      ctx.shadowBlur = 10;
      ctx.fill();
    });

    ctx.shadowBlur = 0;

    // Circular HUD segments
    if (time > 0.3) {
      const progress = Math.min((time - 0.3) / 1.8, 1);

      ctx.lineWidth = 1;
      ctx.strokeStyle = "rgba(48, 199, 255, 0.7)";
      ctx.shadowColor = "#00bfff";
      ctx.shadowBlur = 12;

      for (let i = 0; i < 8; i++) {
        const start = (Math.PI * 2 * i) / 8;
        const end = start + 0.42 * progress;

        ctx.beginPath();
        ctx.arc(0, 0, 120 + (i % 3) * 9, start, end);
        ctx.stroke();
      }

      ctx.shadowBlur = 0;
    }

    // Circuit energy pulses
    if (time > 1.4 && time < 8) {
      const circuitProgress = Math.min(
        (time - 1.4) / 2.3,
        1
      );

      for (let i = 0; i < 24; i++) {
        const angle = (i / 24) * Math.PI * 2;
        const inner = 38;
        const outer = 45 + circuitProgress * 105;

        const x1 = Math.cos(angle) * inner;
        const y1 = Math.sin(angle) * inner;
        const x2 = Math.cos(angle) * outer;
        const y2 = Math.sin(angle) * outer;

        ctx.beginPath();
        ctx.moveTo(x1, y1);
        ctx.lineTo(x2, y2);

        ctx.strokeStyle =
          "rgba(35, 190, 255, 0.45)";
        ctx.lineWidth = 1.3;
        ctx.shadowColor = "#00aaff";
        ctx.shadowBlur = 7;
        ctx.stroke();

        // Glowing circuit nodes
        ctx.beginPath();
        ctx.arc(x2, y2, 1.8, 0, Math.PI * 2);
        ctx.fillStyle = "#8af3ff";
        ctx.fill();
      }
    }

    // Horizontal energy sweep
    if (time >= 4.5 && time <= 7.8) {
      const progress = (time - 4.5) / 3.3;
      const beamY = -15 + progress * 30;

      const beam = ctx.createLinearGradient(
        -230, 0, 230, 0
      );

      beam.addColorStop(0, "rgba(0, 170, 255, 0)");
      beam.addColorStop(0.35, "rgba(0, 200, 255, 0.3)");
      beam.addColorStop(0.5, "rgba(235, 255, 255, 1)");
      beam.addColorStop(0.65, "rgba(0, 200, 255, 0.3)");
      beam.addColorStop(1, "rgba(0, 170, 255, 0)");

      ctx.fillStyle = beam;
      ctx.shadowColor = "#00dfff";
      ctx.shadowBlur = 22;
      ctx.fillRect(-230, beamY, 460, 2);
    }

    ctx.restore();

    if (elapsed >= duration) {
      stopped = true;
      onComplete?.();
      return;
    }

    animationFrame = requestAnimationFrame(draw);
  }

  resize();
  window.addEventListener("resize", resize);
  animationFrame = requestAnimationFrame(draw);

  return () => {
    stopped = true;
    cancelAnimationFrame(animationFrame);
    window.removeEventListener("resize", resize);
    ctx.clearRect(0, 0, width, height);
  };
}
