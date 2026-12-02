import React, { useEffect, useRef } from "react";
import "./TraceXParticleOrb.css";

const clamp = (v, min, max) => Math.min(max, Math.max(min, v));
const rand = (min, max) => min + Math.random() * (max - min);

function randomNormal() {
  const u = Math.max(Math.random(), 0.00001);
  const v = Math.random();

  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * v);
}

/* =========================================
   TRACEX LOGO PARTICLE GENERATOR
   Logo PNG is used only as a particle mask.
========================================= */

function loadLogoParticles(src = "/tracex.png") {
  return new Promise((resolve) => {
    const image = new Image();

    image.onload = () => {
      try {
        const maxSide = 720;

        const scale = Math.min(
          maxSide / image.naturalWidth,
          maxSide / image.naturalHeight,
          1
        );

        const w = Math.max(1, Math.round(image.naturalWidth * scale));
        const h = Math.max(1, Math.round(image.naturalHeight * scale));

        const offscreen = document.createElement("canvas");
        offscreen.width = w;
        offscreen.height = h;

        const ctx = offscreen.getContext("2d", {
          willReadFrequently: true,
        });

        if (!ctx) {
          resolve([]);
          return;
        }

        ctx.drawImage(image, 0, 0, w, h);

        const pixels = ctx.getImageData(0, 0, w, h).data;

        // Detect transparent background.
        let transparent = 0;
        const samples = Math.min(500, w * h);

        for (let i = 0; i < samples; i++) {
          const index = Math.floor((i / samples) * w * h) * 4;

          if (pixels[index + 3] < 245) {
            transparent++;
          }
        }

        const hasTransparency = transparent > samples * 0.015;

        // Estimate background luminance.
        let borderLum = 0;
        let borderCount = 0;

        const addBorder = (x, y) => {
          const i = (y * w + x) * 4;

          borderLum +=
            0.2126 * pixels[i] +
            0.7152 * pixels[i + 1] +
            0.0722 * pixels[i + 2];

          borderCount++;
        };

        const borderStep = Math.max(
          1,
          Math.floor(Math.min(w, h) / 45)
        );

        for (let x = 0; x < w; x += borderStep) {
          addBorder(x, 0);
          addBorder(x, h - 1);
        }

        for (let y = 0; y < h; y += borderStep) {
          addBorder(0, y);
          addBorder(w - 1, y);
        }

        borderLum /= Math.max(1, borderCount);

        // Generate individual particles from logo pixels.
        const points = [];
        const step = 3;

        const longestSide = Math.max(w, h);
        const half = longestSide / 2;

        for (let y = 0; y < h; y += step) {
          for (let x = 0; x < w; x += step) {
            const i = (y * w + x) * 4;

            const r = pixels[i];
            const g = pixels[i + 1];
            const b = pixels[i + 2];

            const alpha = pixels[i + 3] / 255;

            const luminance =
              0.2126 * r +
              0.7152 * g +
              0.0722 * b;

            let strength;

            if (hasTransparency) {
              strength = alpha;
            } else {
              strength = clamp(
                (Math.abs(luminance - borderLum) - 22) / 125,
                0,
                1
              );
            }

            if (strength < 0.18) continue;

            // Create constellation-style gaps.
            if (Math.random() > 0.72) continue;

            // Each logo particle begins at a scattered position INSIDE
            // the globe, then travels to its exact logo destination.
            const scatterAngle = rand(0, Math.PI * 2);
            const scatterRadius = Math.sqrt(Math.random()) * 0.88;

            points.push({
              x: ((x - w / 2) / half) * 0.58,
              y: ((y - h / 2) / half) * 0.58,
              startX: Math.cos(scatterAngle) * scatterRadius,
              startY: Math.sin(scatterAngle) * scatterRadius,
              size: rand(0.15, 0.28),
              // Small depth variation gives the logo a volumetric particle body.
              z: rand(-0.075, 0.075),
              opacity: 0.85 + strength * 0.15,
              phase: rand(0, Math.PI * 2),
              delay: rand(0, 0.22),
            });
          }
        }

        resolve(points);
      } catch (error) {
        console.warn("TRACEX logo particle error:", error);
        resolve([]);
      }
    };

    image.onerror = () => {
      console.warn("Could not load /tracex.png");
      resolve([]);
    };

    image.src = src;
  });
}

/* =========================================
   OUTER GLOBE PARTICLES
========================================= */

function createSphereParticles() {
  const particles = [];
  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  // Outer spherical shell.
  for (let i = 0; i < 3600; i++) {
    const y = 1 - (2 * (i + 0.5)) / 3600;
    const ring = Math.sqrt(1 - y * y);
    const angle = goldenAngle * i;

    const x = Math.cos(angle) * ring;
    const z = Math.sin(angle) * ring;

    const band = y + 0.28 * x + 0.07 * Math.sin(angle * 2);

    const strength = Math.exp(
      -(band * band) / 0.055
    );

    particles.push({
      x,
      y,
      z,
      radius: 1,
      size: rand(0.25, 0.78),
      opacity: 0.12 + strength * 0.63,
      layer: "shell",
    });
  }

  // Diagonal energy stream.
  for (let i = 0; i < 1900; i++) {
    const x = rand(-0.91, 0.91);

    const maxY = Math.sqrt(1 - x * x) * 0.86;
    const y = rand(-maxY, maxY);

    const band = -0.28 * x + 0.07 * Math.sin(x * 5.5);

    const z = band + randomNormal() * 0.075;

    const length = Math.sqrt(x * x + y * y + z * z);

    if (length > 0.97) continue;

    particles.push({
      x: x / length,
      y: y / length,
      z: z / length,
      radius: 0.98,
      size: rand(0.28, 0.88),
      opacity: rand(0.32, 0.85),
      layer: "stream",
    });
  }

  // Outer halo.
  for (let i = 0; i < 1050; i++) {
    const y = 1 - (2 * (i + 0.5)) / 1050;
    const ring = Math.sqrt(1 - y * y);
    const angle = goldenAngle * i + 0.7;

    particles.push({
      x: Math.cos(angle) * ring,
      y,
      z: Math.sin(angle) * ring,
      radius: rand(1.03, 1.17),
      size: rand(0.18, 0.58),
      opacity: rand(0.08, 0.26),
      layer: "halo",
    });
  }

  return particles;
}

/* =========================================
   INNER GLOBE PARTICLES
========================================= */

function createInnerSphereParticles() {
  const particles = [];
  const count = 1450;

  const goldenAngle = Math.PI * (3 - Math.sqrt(5));

  for (let i = 0; i < count; i++) {
    const y = 1 - (2 * (i + 0.5)) / count;
    const ring = Math.sqrt(1 - y * y);
    const angle = goldenAngle * i;

    particles.push({
      x: Math.cos(angle) * ring,
      y,
      z: Math.sin(angle) * ring,
      size: rand(0.25, 0.68),
      opacity: rand(0.22, 0.58),
    });
  }

  return particles;
}

/* =========================================
   MOVING BACKGROUND STARFIELD
========================================= */

function createStarfield(count = 230) {
  return Array.from({ length: count }, () => ({
    x: Math.random(),
    y: Math.random(),
    depth: rand(0.25, 1),
    size: rand(0.35, 1.35),
    opacity: rand(0.18, 0.72),
    vx: rand(-0.000018, 0.000018),
    vy: rand(-0.000014, 0.000014),
    phase: rand(0, Math.PI * 2),
  }));
}

/* =========================================
   PARTICLE GLOBE RENDERER
========================================= */

function drawParticleSphere(
  canvas,
  particles,
  innerParticles,
  logoParticles,
  interaction
) {
  const ctx = canvas.getContext("2d");

  if (!ctx) {
    return {
      requestRender: () => {},
      destroy: () => {},
    };
  }

  let width = 0;
  let height = 0;

  let animationFrame = null;
  let lastFrameTime = 0;
  let startTime = 0;

  let visible = !document.hidden;
  let destroyed = false;

  const FPS_INTERVAL = 1000 / 45;

  const motionPreference = window.matchMedia(
    "(prefers-reduced-motion: reduce)"
  );

  let reducedMotion = motionPreference.matches;

  /* =========================================
     RESIZE CANVAS
  ========================================= */

  const resize = () => {
    if (destroyed) return;

    const bounds = canvas.getBoundingClientRect();

    const dpr = Math.min(
      window.devicePixelRatio || 1,
      1.5
    );

    width = bounds.width;
    height = bounds.height;

    if (!width || !height) return;

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    render(performance.now());
  };

  /* =========================================
     MOUSE / TOUCH PARTICLE REACTION
  ========================================= */

  const reactToPointer = (x, y, strength = 1) => {
    if (!interaction.pointerActive) {
      return { x, y };
    }

    const pointerX = interaction.pointerX * width;
    const pointerY = interaction.pointerY * height;

    const dx = x - pointerX;
    const dy = y - pointerY;

    const distance = Math.sqrt(dx * dx + dy * dy);

    const influenceRadius = 95;

    if (distance >= influenceRadius || distance < 0.001) {
      return { x, y };
    }

    const influence = Math.pow(
      1 - distance / influenceRadius,
      2
    );

    // Push particles away from the pointer.
    const push = influence * 5 * strength;

    return {
      x: x + (dx / distance) * push,
      y: y + (dy / distance) * push,
    };
  };

  /* =========================================
     TRACEX CONSTELLATION LOGO
  ========================================= */

  const drawLogoParticles = (cx, cy, radius, elapsed, cosY, sinY, cosX, sinX) => {
    if (!logoParticles.length) return;

    const scale = clamp(radius / 240, 0.72, 1.25);

    ctx.save();

    ctx.globalCompositeOperation = "lighter";

    // The centre logo assembles on the globe itself.
    // Particles begin scattered inside the sphere and converge into
    // the TRACEX logo over the first 2.1 seconds after the globe appears.
    const gatherDuration = 2100;
    for (const point of logoParticles) {
      const localProgress = reducedMotion
        ? 1
        : clamp(
            (elapsed - point.delay * 1000) / gatherDuration,
            0,
            1
          );
      const particleEase = 1 - Math.pow(1 - localProgress, 3);

      const shimmer =
        0.78 +
        Math.sin(elapsed * 0.002 + point.phase) * 0.22;

      const alpha = clamp(
        point.opacity * shimmer * (0.35 + particleEase * 0.65),
        0.18,
        1
      );

      // Gather from scattered points into a shallow 3D logo volume.
      const localX =
        point.startX + (point.x - point.startX) * particleEase;
      const localY =
        point.startY + (point.y - point.startY) * particleEase;

      // The logo has a little front/back depth instead of being a flat canvas overlay.
      const localZ = point.z || 0;

      // Rotate logo particles using the same X/Y angles as the globe.
      const rotatedX = localX * cosY - localZ * sinY;
      const rotatedZ = localX * sinY + localZ * cosY;
      const rotatedY = localY * cosX - rotatedZ * sinX;
      const depth = localY * sinX + rotatedZ * cosX;

      // Perspective makes the front of the logo feel closer than its rear.
      const perspective = 1 / (1 - depth * 0.18);

      let x = cx + rotatedX * radius * perspective;
      let y = cy + rotatedY * radius * perspective;

      // A subtle inward sparkle as particles approach their destinations.
      const convergeGlow = (1 - particleEase) * 1.2;
      const depthScale = clamp(0.88 + (depth + 0.15) * 0.32, 0.78, 1.08);
      const size = point.size * scale * depthScale * (1 + convergeGlow * 0.25);

      // Slightly dim the rear-facing particles to reveal the logo's depth.
      const depthAlpha = clamp(0.72 + (depth + 1) * 0.22, 0.68, 1);
      const finalAlpha = alpha * depthAlpha;

      // The logo stars also respond to the pointer.
      const reaction = reactToPointer(x, y, 1.25);

      x = reaction.x;
      y = reaction.y;

      // Soft cyan glow.
      ctx.beginPath();

      ctx.fillStyle = `rgba(72, 217, 255, ${finalAlpha * 0.20})`;

      ctx.arc(
        x,
        y,
        size * 1.7,
        0,
        Math.PI * 2
      );

      ctx.fill();

      // Individual bright star core.
      ctx.beginPath();

      ctx.fillStyle = `rgba(225, 250, 255, ${finalAlpha})`;

      ctx.arc(
        x,
        y,
        size,
        0,
        Math.PI * 2
      );

      ctx.fill();
    }

    ctx.restore();

    ctx.globalCompositeOperation = "source-over";
  };

  /* =========================================
     MAIN RENDER
  ========================================= */

  const render = (timestamp) => {
    if (!width || !height || destroyed) return;

    if (!startTime) startTime = timestamp;

    const elapsed = timestamp - startTime;

    ctx.clearRect(0, 0, width, height);

    const cx = width / 2;
    const cy = height / 2;

    const zoom = interaction.zoom || 1;

    const radius = Math.min(width, height) * 0.405 * zoom;

    /* USER-CONTROLLED GLOBE ROTATION */

    // No automatic rotation or mouse-hover tilt.
    // The globe and its 3D TRACEX logo move only while the user drags.
    const rotationY = interaction.rotationY;
    const rotationX = interaction.rotationX - 0.12;

    const cosY = Math.cos(rotationY);
    const sinY = Math.sin(rotationY);

    const cosX = Math.cos(rotationX);
    const sinX = Math.sin(rotationX);

    /* BACKGROUND BLUE GLOW */

    const glow = ctx.createRadialGradient(
      cx,
      cy,
      radius * 0.1,
      cx,
      cy,
      radius * 1.12
    );

    glow.addColorStop(0, "rgba(22, 140, 255, 0.105)");
    glow.addColorStop(0.58, "rgba(72, 217, 255, 0.045)");
    glow.addColorStop(1, "rgba(0, 0, 0, 0)");

    ctx.fillStyle = glow;
    ctx.fillRect(0, 0, width, height);

    /* =========================================
       OUTER GLOBE
    ========================================= */

    const projected = [];

    for (const p of particles) {
      const rx = p.x * cosY - p.z * sinY;
      const rz = p.x * sinY + p.z * cosY;

      const ry = p.y * cosX - rz * sinX;

      const depth = p.y * sinX + rz * cosX;

      const perspective = 1 / (1 - depth * 0.12);

      let x = cx + rx * radius * p.radius * perspective;
      let y = cy + ry * radius * p.radius * perspective;

      // Interactive movement of outer globe particles.
      const reaction = reactToPointer(x, y, 1);

      x = reaction.x;
      y = reaction.y;

      const front = clamp((depth + 1) / 2, 0, 1);

      const alpha = clamp(
        p.opacity * (0.28 + front * 0.95),
        0.025,
        0.95
      );

      const cool = clamp((rx + 1) / 2, 0, 1);

      const red = Math.round(35 + cool * 38);
      const green = Math.round(132 + cool * 88);
      const blue = Math.round(220 + cool * 35);

      const size =
        p.size *
        (0.5 + front * 0.7) *
        (p.layer === "halo" ? 0.85 : 1);

      projected.push({
        x,
        y,
        depth,
        alpha,
        size,
        red,
        green,
        blue,
      });
    }

    projected.sort((a, b) => a.depth - b.depth);

    for (const p of projected) {
      ctx.beginPath();

      ctx.fillStyle = `rgba(${p.red}, ${p.green}, ${p.blue}, ${p.alpha})`;

      ctx.arc(
        p.x,
        p.y,
        p.size,
        0,
        Math.PI * 2
      );

      ctx.fill();
    }

    /* =========================================
       INNER GLOBE
    ========================================= */

    const innerRadius = radius * 0.67;

    const innerY =
      rotationY * -1.42 +
      elapsed * (reducedMotion ? 0 : 0.000035);

    const innerX = rotationX * 0.72;

    const iCosY = Math.cos(innerY);
    const iSinY = Math.sin(innerY);

    const iCosX = Math.cos(innerX);
    const iSinX = Math.sin(innerX);

    const innerProjected = [];

    for (const p of innerParticles) {
      const rx = p.x * iCosY - p.z * iSinY;
      const rz = p.x * iSinY + p.z * iCosY;

      const ry = p.y * iCosX - rz * iSinX;

      const depth = p.y * iSinX + rz * iCosX;

      const front = clamp((depth + 1) / 2, 0, 1);

      const perspective = 1 / (1 - depth * 0.1);

      let particleX = cx + rx * innerRadius * perspective;
      let particleY = cy + ry * innerRadius * perspective;

      // Interactive movement of inner globe particles.
      const reaction = reactToPointer(
        particleX,
        particleY,
        0.85
      );

      particleX = reaction.x;
      particleY = reaction.y;

      innerProjected.push({
        x: particleX,
        y: particleY,
        depth,
        size: p.size * (0.55 + front * 0.7),
        alpha: p.opacity * (0.22 + front * 0.82),
      });
    }

    innerProjected.sort((a, b) => a.depth - b.depth);

    ctx.save();

    ctx.globalCompositeOperation = "lighter";

    for (const p of innerProjected) {
      ctx.beginPath();

      ctx.fillStyle = `rgba(72, 217, 255, ${clamp(
        p.alpha,
        0.04,
        0.8
      )})`;

      ctx.arc(
        p.x,
        p.y,
        p.size,
        0,
        Math.PI * 2
      );

      ctx.fill();
    }

    ctx.restore();

    /* =========================================
       CENTRED TRACEX LOGO PARTICLE FORMATION
    ========================================= */

    drawLogoParticles(
      cx,
      cy,
      innerRadius * 1.18,
      elapsed,
      cosY,
      sinY,
      cosX,
      sinX
    );
  };

  /* =========================================
     ANIMATION CONTROL
  ========================================= */

  const stopAnimation = () => {
    if (animationFrame !== null) {
      cancelAnimationFrame(animationFrame);
      animationFrame = null;
    }
  };

  const tick = (timestamp) => {
    animationFrame = null;

    if (!visible || destroyed) return;

    if (timestamp - lastFrameTime >= FPS_INTERVAL) {
      render(timestamp);
      lastFrameTime = timestamp;
    }

    if (!reducedMotion || interaction.dragging) {
      animationFrame = requestAnimationFrame(tick);
    }
  };

  const requestRender = () => {
    if (!visible || destroyed) return;

    if (reducedMotion) {
      render(performance.now());
      return;
    }

    if (animationFrame === null) {
      animationFrame = requestAnimationFrame(tick);
    }
  };

  const startAnimation = () => {
    stopAnimation();

    render(performance.now());

    lastFrameTime = 0;

    if (!reducedMotion && visible) {
      animationFrame = requestAnimationFrame(tick);
    }
  };

  /* PAGE VISIBILITY */

  const handleVisibility = () => {
    visible = !document.hidden;

    if (visible) {
      startAnimation();
    } else {
      stopAnimation();
    }
  };

  /* REDUCED MOTION */

  const handleMotionPreference = (event) => {
    reducedMotion = event.matches;
    startAnimation();
  };

  const observer = new ResizeObserver(resize);

  observer.observe(canvas);

  document.addEventListener(
    "visibilitychange",
    handleVisibility
  );

  motionPreference.addEventListener(
    "change",
    handleMotionPreference
  );

  resize();
  startAnimation();

  return {
    requestRender,

    destroy: () => {
      destroyed = true;

      stopAnimation();

      observer.disconnect();

      document.removeEventListener(
        "visibilitychange",
        handleVisibility
      );

      motionPreference.removeEventListener(
        "change",
        handleMotionPreference
      );
    },
  };
}

/* =========================================
   TRACEX INTERACTIVE COMPONENT
========================================= */

export default function TraceXParticleOrb({ className = "" }) {
  const canvasRef = useRef(null);
  const rootRef = useRef(null);
  const rendererRef = useRef(null);
  const resetFrameRef = useRef(null);

  const interactionRef = useRef({
    rotationY: 0,
    rotationX: 0,
    velocityY: 0,
    velocityX: 0,
    zoom: 1,

    dragging: false,

    lastX: 0,
    lastY: 0,

    pointerX: 0.5,
    pointerY: 0.5,
    pointerActive: false,
  });

  /* =========================================
     INITIALIZE PARTICLE SYSTEM
  ========================================= */

  useEffect(() => {
    const canvas = canvasRef.current;

    if (!canvas) return undefined;

    let cancelled = false;
    let renderer = null;

    const startRenderer = (logoParticles) => {
      if (cancelled) return;

      renderer = drawParticleSphere(
        canvas,
        createSphereParticles(),
        createInnerSphereParticles(),
        logoParticles,
        interactionRef.current
      );

      rendererRef.current = renderer;
    };

    loadLogoParticles("/tracex.png").then(startRenderer);


    return () => {
      cancelled = true;


      renderer?.destroy();

      rendererRef.current = null;
    };
  }, []);

  /* =========================================
     RESET GLOBE WHEN SCROLLED OUT OF VIEW
     The globe and its centre logo share these
     rotation values, so both return together.
  ========================================= */

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return undefined;

    let disposed = false;
    let observer;

    const returnToFront = () => {
      const state = interactionRef.current;
      if (state.dragging) return;

      if (resetFrameRef.current !== null) {
        cancelAnimationFrame(resetFrameRef.current);
        resetFrameRef.current = null;
      }

      const fromX = state.rotationX;
      const fromY = state.rotationY;
      const fromZoom = state.zoom || 1;
      const start = performance.now();
      const duration = 700;

      state.velocityX = 0;
      state.velocityY = 0;
      state.pointerActive = false;

      const animateBack = (now) => {
        if (disposed) return;
        const progress = Math.min(1, (now - start) / duration);
        const eased = 1 - Math.pow(1 - progress, 3);

        state.rotationX = fromX * (1 - eased);
        state.rotationY = fromY * (1 - eased);
        state.zoom = fromZoom + (1 - fromZoom) * eased;
        rendererRef.current?.requestRender();

        if (progress < 1) {
          resetFrameRef.current = requestAnimationFrame(animateBack);
        } else {
          state.rotationX = 0;
          state.rotationY = 0;
          state.zoom = 1;
          resetFrameRef.current = null;
          rendererRef.current?.requestRender();
        }
      };

      resetFrameRef.current = requestAnimationFrame(animateBack);
    };

    observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) returnToFront();
      },
      { threshold: 0.05 }
    );

    observer.observe(root);

    return () => {
      disposed = true;
      observer?.disconnect();
      if (resetFrameRef.current !== null) {
        cancelAnimationFrame(resetFrameRef.current);
        resetFrameRef.current = null;
      }
    };
  }, []);

  /* =========================================
     POINTER ENTER
  ========================================= */

  const handlePointerEnter = (event) => {
    const state = interactionRef.current;

    const rect = event.currentTarget.getBoundingClientRect();

    state.pointerX = clamp(
      (event.clientX - rect.left) / rect.width,
      0,
      1
    );

    state.pointerY = clamp(
      (event.clientY - rect.top) / rect.height,
      0,
      1
    );

    state.pointerActive = true;

    rendererRef.current?.requestRender();
  };

  /* =========================================
     POINTER DOWN
  ========================================= */

  const handlePointerDown = (event) => {
    if (event.pointerType === "mouse" && event.button !== 0) {
      return;
    }

    const state = interactionRef.current;

    const rect = event.currentTarget.getBoundingClientRect();

    state.dragging = true;

    state.lastX = event.clientX;
    state.lastY = event.clientY;

    state.pointerX = clamp(
      (event.clientX - rect.left) / rect.width,
      0,
      1
    );

    state.pointerY = clamp(
      (event.clientY - rect.top) / rect.height,
      0,
      1
    );

    state.pointerActive = true;

    state.velocityX = 0;
    state.velocityY = 0;

    event.currentTarget.setPointerCapture(event.pointerId);

    event.currentTarget.classList.add("is-dragging");

    rendererRef.current?.requestRender();
  };

  /* =========================================
     POINTER MOVE
  ========================================= */

  const handlePointerMove = (event) => {
    const state = interactionRef.current;

    const rect = event.currentTarget.getBoundingClientRect();

    // Track mouse and touch coordinates.
    state.pointerX = clamp(
      (event.clientX - rect.left) / rect.width,
      0,
      1
    );

    state.pointerY = clamp(
      (event.clientY - rect.top) / rect.height,
      0,
      1
    );

    state.pointerActive = true;

    // Rotate both globes while dragging.
    if (state.dragging) {
      const dx = event.clientX - state.lastX;
      const dy = event.clientY - state.lastY;

      state.rotationY += dx * 0.008;

      state.rotationX = clamp(
        state.rotationX + dy * 0.006,
        -0.85,
        0.85
      );

      state.velocityY = 0;
      state.velocityX = 0;

      state.lastX = event.clientX;
      state.lastY = event.clientY;
    }

    rendererRef.current?.requestRender();
  };

  /* =========================================
     POINTER UP
  ========================================= */

  const handlePointerUp = (event) => {
    const state = interactionRef.current;

    state.dragging = false;
    state.velocityX = 0;
    state.velocityY = 0;

    event.currentTarget.classList.remove("is-dragging");

    if (event.currentTarget.hasPointerCapture(event.pointerId)) {
      event.currentTarget.releasePointerCapture(event.pointerId);
    }

    rendererRef.current?.requestRender();
  };

  /* =========================================
     POINTER LEAVE
  ========================================= */

  const handlePointerLeave = (event) => {
    const state = interactionRef.current;

    // Keep interaction active while a pointer is captured for dragging.
    if (state.dragging) return;

    // Touch devices will react while touching the globe.
    if (event.pointerType === "touch") {
      state.pointerActive = false;
      rendererRef.current?.requestRender();
      return;
    }

    state.pointerActive = false;

    rendererRef.current?.requestRender();
  };

  /* =========================================
     COMPONENT
  ========================================= */

  return (
    <div ref={rootRef} className={`tx-particle-orb ${className}`.trim()}>
      <canvas
        ref={canvasRef}
        className="tx-particle-orb__canvas"
        onPointerEnter={handlePointerEnter}
        onPointerDown={handlePointerDown}
        onPointerMove={handlePointerMove}
        onPointerUp={handlePointerUp}
        onPointerCancel={handlePointerUp}
        onPointerLeave={handlePointerLeave}
        aria-label="Interactive TRACEX particle globe. Move or touch to disturb particles, drag to rotate, and drag to rotate."
        role="img"
      />
    </div>
  );
}