import { useEffect, useRef } from "react";
import "../styles/TraceXScrollScene.css";
export default function TraceXScrollScene() {
  
const CIRCUITS = [
  "M180 180 V45 L164 29",
  "M180 180 V57 L198 39 V18",
  "M180 180 V76 L155 51 V25",
  "M180 145 H145 L127 127 H60",
  "M180 158 H135 L117 140 H30",
  "M180 173 H130 L112 155 H12",
  "M180 180 H119 L100 161 H8",
  "M180 188 H130 L112 205 H12",
  "M180 202 H135 L117 220 H30",
  "M180 215 H145 L127 233 H60",
  "M180 220 V260 L155 285 V338",
  "M180 220 V287 L198 305 V338",
  "M180 145 H215 L233 127 H300",
  "M180 158 H225 L243 140 H330",
  "M180 173 H230 L248 155 H350",
  "M180 180 H350",
  "M180 188 H230 L248 205 H350",
  "M180 202 H225 L243 220 H330",
  "M180 215 H215 L233 233 H300",
  "M180 180 L205 220 L230 245 V338",
];

const CIRCUIT_NODES = [
  [164, 29], [198, 18], [155, 25],
  [60, 127], [30, 140], [12, 155], [8, 161],
  [12, 205], [30, 220], [60, 233],
  [155, 338], [198, 338], [300, 127],
  [330, 140], [350, 155], [350, 180],
  [350, 205], [330, 220], [300, 233], [230, 338],
];

const EMBLEM = [
  "M 112 126 C 132 107 150 120 180 120 C 210 120 228 107 248 126",
  "M 143 137 H 166 L 180 154 L 194 137 H 217",
  "M 166 137 V 190 L 180 202 L 194 190 V 137",
  "M 143 153 L 119 175 L 141 195",
  "M 217 153 L 241 175 L 219 195",
  "M 155 210 L 180 229 L 205 210",
];

const EMBLEM_NODES = [
  [112, 126],
  [248, 126],
  [141, 195],
  [219, 195],
  [180, 229],
];

const clamp = (value, min = 0, max = 1) =>
  Math.max(min, Math.min(max, value));

const smooth = (start, end, value) => {
  const t = clamp((value - start) / (end - start));
  return t * t * (3 - 2 * t);
};

  const sectionRef = useRef(null);
  const canvasRef = useRef(null);
  const svgRef = useRef(null);

  useEffect(() => {
    const section = sectionRef.current;
    const canvas = canvasRef.current;
    const svg = svgRef.current;
    const ctx = canvas?.getContext("2d");

    if (!section || !canvas || !svg || !ctx) return;

    let rafId;
    let width = 0;
    let height = 0;
    let particles = [];
    let previous = 0;
    let elapsed = 0;
    let lastProgress = -1;

    const duration = 12000;
    const reducedMotion = window.matchMedia(
      "(prefers-reduced-motion: reduce)"
    ).matches;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = window.innerWidth;
      height = window.innerHeight;

      canvas.width = width * dpr;
      canvas.height = height * dpr;
      canvas.style.width = `${width}px`;
      canvas.style.height = `${height}px`;

      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      particles = Array.from({ length: 150 }, () => ({
        x: Math.random() * width,
        y: Math.random() * height,
        radius: Math.random() * 1.4 + 0.3,
        alpha: Math.random() * 0.45 + 0.12,
        speed: Math.random() * 0.32 + 0.06,
        phase: Math.random() * Math.PI * 2,
      }));
    };

    const applyProgress = (p) => {
      p = clamp(p);
      if (Math.abs(p - lastProgress) < 0.001) return;
      lastProgress = p;

      const orbit = 1 - smooth(0.25, 0.43, p);
      const network =
        smooth(0.23, 0.48, p) *
        (1 - smooth(0.56, 0.73, p));

      const emblem = smooth(0.57, 0.82, p);
      const beam = smooth(0.82, 0.91, p);
      const logo = smooth(0.88, 0.98, p);

      section.style.setProperty("--orbit", orbit);
      section.style.setProperty("--network", network);
      section.style.setProperty("--emblem", emblem);
      section.style.setProperty("--beam", beam);
      section.style.setProperty("--logo", logo);
      section.style.setProperty(
        "--network-scale",
        1 - smooth(0.48, 0.73, p) * 0.12
      );

      svg.querySelectorAll("[data-circuit]").forEach((path) => {
        const start = Number(path.dataset.start);
        const end = Number(path.dataset.end);
        const t = smooth(start, end, p);

        path.style.strokeDashoffset = String(1 - t);
        path.style.opacity = String(t);
      });

      svg.querySelectorAll("[data-emblem]").forEach((path) => {
        const start = Number(path.dataset.start);
        const end = Number(path.dataset.end);
        const t = smooth(start, end, p);

        path.style.strokeDashoffset = String(1 - t);
        path.style.opacity = String(t);
      });
    };

    const drawParticles = () => {
      ctx.clearRect(0, 0, width, height);

      particles.forEach((particle) => {
        ctx.beginPath();
        ctx.arc(
          particle.x,
          particle.y,
          particle.radius,
          0,
          Math.PI * 2
        );

        ctx.fillStyle = `rgba(105, 211, 255, ${particle.alpha})`;
        ctx.fill();

        if (!reducedMotion) {
          particle.y -= particle.speed;
          particle.x +=
            Math.sin(particle.y * 0.008 + particle.phase) * 0.12;

          if (particle.y < -4) {
            particle.y = height + 4;
            particle.x = Math.random() * width;
          }
        }
      });
    };

    const animate = (now) => {
      if (previous) {
        elapsed += Math.min(now - previous, 50);
      }
      previous = now;

      const progress = reducedMotion
        ? 1
        : clamp(elapsed / duration);

      applyProgress(progress);
      drawParticles();

      if (!reducedMotion && progress < 1) {
        rafId = requestAnimationFrame(animate);
      }
    };

    resize();
    applyProgress(0);

    window.addEventListener("resize", resize);
    rafId = requestAnimationFrame(animate);

    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, []);

  return (
    <section
      ref={sectionRef}
      className="tx-scroll-section"
      aria-label="TRACEX cinematic logo reveal"
    >
      <div className="tx-scroll-sticky">
        <canvas
          ref={canvasRef}
          className="tx-scroll-particles"
          aria-hidden="true"
        />

        <div className="tx-scroll-grid" />

        <div className="tx-cinematic-vignette" />

        <svg
          ref={svgRef}
          className="tx-animation-svg"
          viewBox="0 0 360 360"
          role="img"
          aria-label="TRACEX emblem animation"
        >
          <defs>
            <linearGradient
              id="txLineGradient"
              x1="0"
              y1="0"
              x2="1"
              y2="1"
            >
              <stop offset="0%" stopColor="#d9fbff" />
              <stop offset="48%" stopColor="#38caff" />
              <stop offset="100%" stopColor="#ffffff" />
            </linearGradient>

            <radialGradient id="txCoreGlow">
              <stop offset="0%" stopColor="#bdf7ff" stopOpacity=".9" />
              <stop offset="100%" stopColor="#00aaff" stopOpacity="0" />
            </radialGradient>
          </defs>

          <g className="tx-orbit-layer">
            <circle
              className="tx-orbit-ring"
              cx="180"
              cy="180"
              r="132"
            />
            <circle
              className="tx-orbit-ring tx-orbit-dashed"
              cx="180"
              cy="180"
              r="106"
            />

            <path
              className="tx-orbit-path"
              d="M64 178 C90 90 224 72 282 151 C324 210 197 274 83 190 C55 169 75 125 125 106"
            />

            <path
              className="tx-orbit-path tx-orbit-path-two"
              d="M70 191 C119 105 234 108 278 171 C307 218 185 257 83 190 C55 170 83 122 145 103"
            />

            {Array.from({ length: 46 }, (_, i) => {
              const angle = i * 2.39996;
              const radius = 48 + (i % 16) * 5;

              return (
                <circle
                  key={i}
                  className="tx-orbit-particle"
                  cx={180 + Math.cos(angle) * radius}
                  cy={180 + Math.sin(angle) * radius}
                  r={i % 6 === 0 ? 1.7 : 0.8}
                />
              );
            })}
          </g>

          <g className="tx-network-layer">
            {CIRCUITS.map((d, i) => (
              <path
                key={i}
                className="tx-circuit-path"
                d={d}
                pathLength="1"
                data-circuit
                data-start={0.25 + (i % 5) * 0.009}
                data-end={0.49 + (i % 4) * 0.012}
              />
            ))}

            {CIRCUIT_NODES.map(([x, y], i) => (
              <g key={i} className="tx-circuit-node">
                <circle cx={x} cy={y} r="3.1" />
                <circle className="tx-node-ring" cx={x} cy={y} r="6.3" />
              </g>
            ))}
          </g>

          <g className="tx-emblem-layer">
            {EMBLEM.map((d, i) => (
              <path
                key={i}
                className="tx-emblem-path"
                d={d}
                pathLength="1"
                data-emblem
                data-start={0.59 + i * 0.014}
                data-end={0.80 + i * 0.014}
              />
            ))}

            {EMBLEM_NODES.map(([x, y], i) => (
              <g key={i} className="tx-emblem-node">
                <circle cx={x} cy={y} r="3.5" />
                <circle
                  className="tx-emblem-node-ring"
                  cx={x}
                  cy={y}
                  r="6.5"
                />
              </g>
            ))}

            <circle
              className="tx-emblem-center"
              cx="180"
              cy="180"
              r="5.5"
            />
          </g>

          <circle
            className="tx-core-flash"
            cx="180"
            cy="180"
            r="65"
            fill="url(#txCoreGlow)"
          />
        </svg>

        <div className="tx-energy-beam" />

        <div className="tx-final-logo">
          <div className="tx-final-wordmark">TRACEX</div>
        </div>
      </div>
    </section>
  );
}
