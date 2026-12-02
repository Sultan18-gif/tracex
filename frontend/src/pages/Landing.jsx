
import React from "react";
import TraceXParticleOrb from "../components/TraceXParticleOrb.jsx";
import TraceXAmbientParticles from "../components/TraceXAmbientParticles.jsx";
import "../styles/TraceXLanding.css";

/* =========================================
   BLOCKCHAIN NETWORK GRAPH
   Used ONLY in the final Security section
========================================= */

function TransactionNetworkGraph() {
  const nodes = [
    { id: "W1", x: 300, y: 205, type: "main", label: "SUSPICIOUS WALLET" },
    { id: "W2", x: 145, y: 90, type: "normal", label: "WALLET 02" },
    { id: "W3", x: 465, y: 85, type: "exchange", label: "EXCHANGE A" },
    { id: "W4", x: 115, y: 300, type: "risk", label: "HIGH RISK" },
    { id: "W5", x: 475, y: 300, type: "normal", label: "WALLET 05" },
    { id: "W6", x: 300, y: 55, type: "normal", label: "WALLET 06" },
    { id: "W7", x: 300, y: 355, type: "exchange", label: "EXCHANGE B" },
    { id: "W8", x: 65, y: 190, type: "normal", label: "WALLET 08" },
    { id: "W9", x: 540, y: 190, type: "risk", label: "FLAGGED" },
  ];

  const connections = [
    [0, 1], [0, 2], [0, 3], [0, 4],
    [0, 5], [0, 6], [0, 7], [0, 8],
    [1, 5], [2, 4], [3, 7], [4, 6],
    [2, 8], [3, 6],
  ];

  return (
    <div className="tx-network-visual">

      <div className="tx-network-topbar">
        <div>
          <span className="tx-live-dot" />
          NETWORK INVESTIGATION
        </div>
        <span className="tx-network-status">DEMO GRAPH</span>
      </div>

      <div className="tx-network-canvas">

        <div className="tx-network-grid" />

        <svg
          className="tx-network-svg"
          viewBox="0 0 600 410"
          role="img"
          aria-label="Illustrative blockchain wallet transaction network"
        >
          <defs>
            <filter id="txNetworkNodeGlow">
              <feGaussianBlur stdDeviation="4" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
          </defs>

          {/* TRANSACTION CONNECTIONS */}
          {connections.map(([a, b], index) => {
            const from = nodes[a];
            const to = nodes[b];

            return (
              <g key={`${from.id}-${to.id}`}>
                <line
                  x1={from.x}
                  y1={from.y}
                  x2={to.x}
                  y2={to.y}
                  className="tx-network-edge"
                />

                <circle
                  r="3"
                  className="tx-network-particle"
                >
                  <animateMotion
                    dur={`${3 + (index % 3)}s`}
                    repeatCount="indefinite"
                    path={`M${from.x},${from.y} L${to.x},${to.y}`}
                  />
                </circle>
              </g>
            );
          })}

          {/* WALLET NODES */}
          {nodes.map((node) => (
            <g
              key={node.id}
              className={`tx-network-node node-${node.type}`}
            >
              {node.type === "main" && (
                <circle
                  cx={node.x}
                  cy={node.y}
                  r="34"
                  className="tx-network-main-pulse"
                />
              )}

              <circle
                cx={node.x}
                cy={node.y}
                r={node.type === "main" ? 23 : 13}
                className="tx-network-node-circle"
                filter="url(#txNetworkNodeGlow)"
              />

              <text
                x={node.x}
                y={node.y + 4}
                textAnchor="middle"
                className="tx-network-node-text"
              >
                {node.type === "main"
                  ? "!"
                  : node.type === "exchange"
                  ? "E"
                  : "W"}
              </text>

              <text
                x={node.x}
                y={node.y + (node.type === "main" ? 51 : 30)}
                textAnchor="middle"
                className="tx-network-node-label"
              >
                {node.label}
              </text>
            </g>
          ))}
        </svg>

        {/* LEGEND */}
        <div className="tx-network-legend">
          <span>
            <i className="legend-normal" />
            Wallet
          </span>
          <span>
            <i className="legend-exchange" />
            Exchange
          </span>
          <span>
            <i className="legend-risk" />
            Suspicious
          </span>
        </div>

      </div>

      {/* SAMPLE NETWORK STATISTICS */}
      <div className="tx-network-footer">
        <div>
          <span className="tx-network-footer-label">
            CONNECTED NODES
          </span>
          <strong>09</strong>
        </div>

        <div>
          <span className="tx-network-footer-label">
            TRANSACTION LINKS
          </span>
          <strong>14</strong>
        </div>

        <div>
          <span className="tx-network-footer-label">
            FLAGGED NODES
          </span>
          <strong className="tx-risk-number">02</strong>
        </div>
      </div>

      <div className="tx-network-disclaimer">
        ILLUSTRATIVE TRANSACTION NETWORK · SAMPLE DATA
      </div>

    </div>
  );
}

/* =========================================
   FEATURES DATA
========================================= */

const features = [
  {
    number: "01",
    title: "Wallet Intelligence",
    description:
      "Investigate suspicious cryptocurrency wallet addresses and analyse their blockchain activity.",
    tag: "WALLET ANALYSIS",
  },
  {
    number: "02",
    title: "Fraud Detection",
    description:
      "Identify suspicious transaction patterns and uncover wallets associated with potential fraud.",
    tag: "RISK DETECTION",
  },
  {
    number: "03",
    title: "Network Tracing",
    description:
      "Visualise connections between wallets and follow transaction paths across blockchain networks.",
    tag: "BLOCKCHAIN GRAPH",
  },
  {
    number: "04",
    title: "Intelligent Risk Scoring",
    description:
      "Generate risk insights from wallet behaviour, transaction history and investigation signals.",
    tag: "RISK INTELLIGENCE",
  },
];

/* =========================================
   WORKFLOW DATA
========================================= */

const steps = [
  {
    number: "01",
    title: "Submit a wallet",
    description:
      "Enter a suspicious cryptocurrency wallet address to begin an investigation.",
  },
  {
    number: "02",
    title: "Analyse blockchain activity",
    description:
      "Trace transactions, inspect wallet interactions and explore connected addresses.",
  },
  {
    number: "03",
    title: "Identify suspicious patterns",
    description:
      "Examine risk indicators and discover potentially fraud-linked connections.",
  },
  {
    number: "04",
    title: "Generate investigation insights",
    description:
      "Review the analysis and use the findings to support your investigation.",
  },
];

/* =========================================
   MAIN LANDING PAGE
========================================= */

export default function Landing() {
  return (
    <main className="tx-landing">

      <TraceXAmbientParticles />

      {/* BACKGROUND */}
      <div className="tx-background-grid" />
      <div className="tx-background-glow tx-glow-one" />
      <div className="tx-background-glow tx-glow-two" />

      {/* NAVBAR */}
      <header className="tx-navbar">

        <a href="#home" className="tx-brand">
          <img src="/tracex-symbol.png" alt="TRACEX" />
          <span>TRACEX</span>
        </a>

        <nav className="tx-nav-links">
          <a href="#about">ABOUT</a>
          <a href="#features">FEATURES</a>
          <a href="#workflow">HOW IT WORKS</a>
          <a href="#security">SECURITY</a>
        </nav>

        <a href="/login" className="tx-nav-button">
          GET STARTED <span>↗</span>
        </a>

      </header>

      {/* =================================
          HERO SECTION
      ================================= */}

      <section className="tx-hero" id="home">

        <div className="tx-hero-top-label">
          <span className="tx-live-dot" />
          BLOCKCHAIN INTELLIGENCE PLATFORM
        </div>

        <div className="tx-landing-globe">
          <TraceXParticleOrb />
        </div>

        <div className="tx-hero-information">

          <div className="tx-hero-left">

            <div className="tx-eyebrow">
              <span />
              THE FUTURE OF CRYPTO INVESTIGATION
            </div>

            <h1>
              Trace the truth.
              <br />
              <span>Expose the fraud.</span>
            </h1>

            <p>
              Investigate suspicious cryptocurrency wallets, uncover
              fraud-linked transactions and explore blockchain connections
              with intelligent risk analysis.
            </p>

            <div className="tx-hero-actions">

              <a href="/login" className="tx-primary-button">
                START INVESTIGATION
                <span>↗</span>
              </a>

              <a href="#about" className="tx-secondary-button">
                EXPLORE PLATFORM
                <span>↓</span>
              </a>

            </div>
          </div>

          <div className="tx-hero-right">

            <span className="tx-right-caption">
              REAL-TIME BLOCKCHAIN INTELLIGENCE
            </span>

            <p>
              From a single suspicious wallet to an entire network of
              transactions — discover the connections that matter.
            </p>

            <div className="tx-hero-status">
              <span className="tx-status-indicator" />
              INTELLIGENCE SYSTEM ACTIVE
            </div>

          </div>

        </div>

        <a href="#about" className="tx-scroll-indicator">
          <span>SCROLL TO EXPLORE</span>
          <i />
        </a>

      </section>

      {/* =================================
          SECOND SECTION: ABOUT / INTELLIGENCE ENGINE

          RESTORED ORIGINAL DESIGN
      ================================= */}

      <section
        className="tx-about-section tx-about-redesign"
        id="about"
      >

        <div className="tx-about-content">

          {/* LEFT DESCRIPTION */}
          <div className="tx-about-description">

            <div className="tx-section-heading tx-about-copy-heading">

              <span className="tx-section-label">
                01 / ABOUT TRACEX
              </span>

              <h2>
                Blockchain
                <br />
                transparency.
                <br />
                <span>Built for investigation.</span>
              </h2>

              <div className="tx-about-heading-rule" />

            </div>

            <p>
              TRACEX is a blockchain investigation and cryptocurrency
              fraud detection platform designed to help users examine
              suspicious wallet addresses and understand transaction
              relationships.
            </p>

            <p>
              By combining blockchain analytics, network visualisation
              and intelligent risk assessment, TRACEX turns complex
              transaction data into meaningful investigation insights.
            </p>

            <a
              href="/login"
              className="tx-text-link tx-about-explore"
            >
              EXPLORE TRACEX <span>↗</span>
            </a>

          </div>

          {/* RIGHT: ORIGINAL INTELLIGENCE ENGINE */}
          <div className="tx-about-visual tx-intelligence-redesign">

            <div className="tx-intelligence-heading">

              <span className="tx-intelligence-kicker">
                TRACEX / INTELLIGENCE CORE
              </span>

              <h3>
                Inside the <span>TRACEX Intelligence Engine</span>
              </h3>

              <p>
                Connecting suspicious wallets, tracking blockchain
                activity, and uncovering fraud networks.
              </p>

              <div className="tx-intelligence-heading-line" />

            </div>

            <div className="tx-intelligence-stage">

              <div className="tx-stage-halo" />

              {/* ORIGINAL ORBITAL RINGS */}
              <div className="tx-about-orbit orbit-one" />
              <div className="tx-about-orbit orbit-two" />
              <div className="tx-orbit-sweep" />

              {/* ORIGINAL CONNECTION LINES */}
              <svg
                className="tx-intelligence-connectors"
                viewBox="0 0 720 430"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path d="M360 210 L265 115 L220 115" />
                <path d="M360 210 L475 210 L520 210" />
                <path d="M360 210 L265 315 L220 315" />

                <circle cx="265" cy="115" r="4" />
                <circle cx="475" cy="210" r="4" />
                <circle cx="265" cy="315" r="4" />
              </svg>

              {/* CENTRAL TRACEX SYMBOL */}
              <div className="tx-about-center">
                <span className="tx-center-aura" />

                <img
                  src="/tracex-symbol.png"
                  alt="TRACEX symbol"
                />
              </div>

              {/* WALLET INTELLIGENCE */}
              <article className="tx-intel-card tx-intel-wallet">

                <span className="tx-intel-icon">
                  <svg viewBox="0 0 48 48">
                    <path d="M7 14h29a4 4 0 0 1 4 4v19H10a5 5 0 0 1-5-5V11a4 4 0 0 1 4-4h25v7" />
                    <path d="M31 22h13v11H31a5.5 5.5 0 0 1 0-11Z" />
                    <circle cx="34" cy="27.5" r="1.5" />
                  </svg>
                </span>

                <div>
                  <span className="tx-intel-label">
                    01 / WALLET INTELLIGENCE
                  </span>

                  <p>
                    Analyze suspicious wallet addresses and identify
                    risk indicators.
                  </p>
                </div>

              </article>

              {/* BLOCKCHAIN ANALYTICS */}
              <article className="tx-intel-card tx-intel-chain">

                <span className="tx-intel-icon">
                  <svg viewBox="0 0 48 48">
                    <path d="m24 4 10 6v12l-10 6-10-6V10l10-6Z" />
                    <path d="m14 22 10 6v12l-10 6-10-6V28l10-6Z" />
                    <path d="m34 22 10 6v12l-10 6-10-6V28l10-6Z" />
                  </svg>
                </span>

                <div>
                  <span className="tx-intel-label">
                    02 / BLOCKCHAIN ANALYTICS
                  </span>

                  <p>
                    Trace transactions and discover connections across
                    blockchain networks.
                  </p>
                </div>

              </article>

              {/* RISK DETECTION */}
              <article className="tx-intel-card tx-intel-risk">

                <span className="tx-intel-icon">
                  <svg viewBox="0 0 48 48">
                    <path d="M24 4 40 10v12c0 11-7 18-16 22C15 40 8 33 8 22V10l16-6Z" />
                    <path d="m16 24 6 6 11-12" />
                  </svg>
                </span>

                <div>
                  <span className="tx-intel-label">
                    03 / RISK DETECTION
                  </span>

                  <p>
                    Generate risk scores and highlight potentially
                    fraudulent activity.
                  </p>
                </div>

              </article>

            </div>

            {/* ORIGINAL CTA */}
            

          </div>

        </div>

      </section>

      {/* =================================
          FEATURES
      ================================= */}

      <section className="tx-features-section" id="features">

        <div className="tx-section-heading tx-features-heading">

          <span className="tx-section-label">
            02 / PLATFORM CAPABILITIES
          </span>

          <h2>
            Powerful tools.
            <br />
            <span>Clearer investigations.</span>
          </h2>

          <p>
            Everything you need to investigate suspicious blockchain
            activity in one intelligent platform.
          </p>

        </div>

        <div className="tx-feature-grid">

          {features.map((feature) => (
            <article
              className="tx-feature-card"
              key={feature.number}
            >

              <div className="tx-feature-card-top">
                <span>{feature.number}</span>
                <span className="tx-feature-arrow">↗</span>
              </div>

              <div className="tx-feature-icon">
                {feature.number === "01" && "◈"}
                {feature.number === "02" && "⌁"}
                {feature.number === "03" && "◎"}
                {feature.number === "04" && "⌘"}
              </div>

              <span className="tx-feature-tag">
                {feature.tag}
              </span>

              <h3>{feature.title}</h3>

              <p>{feature.description}</p>

              <div className="tx-card-bottom-line" />

            </article>
          ))}

        </div>

      </section>

      {/* =================================
          WORKFLOW
      ================================= */}

      <section className="tx-workflow-section" id="workflow">

        <div className="tx-workflow-intro">

          <span className="tx-section-label">
            03 / INVESTIGATION WORKFLOW
          </span>

          <h2>
            From wallet address
            <br />
            <span>to actionable insight.</span>
          </h2>

          <p>
            A streamlined investigation process that helps you explore
            suspicious cryptocurrency activity step by step.
          </p>

        </div>

        <div className="tx-workflow-list">

          {steps.map((step) => (
            <div
              className="tx-workflow-item"
              key={step.number}
            >

              <span className="tx-workflow-number">
                {step.number}
              </span>

              <div className="tx-workflow-copy">
                <h3>{step.title}</h3>
                <p>{step.description}</p>
              </div>

              <span className="tx-workflow-arrow">↗</span>

            </div>
          ))}

        </div>

      </section>

      {/* =================================
          LAST SECTION: SECURITY

          NETWORK GRAPH ON LEFT
          ORIGINAL CONTENT ON RIGHT
      ================================= */}

      <section className="tx-security-section" id="security">

        <div className="tx-security-frame">

          {/* LEFT: BLOCKCHAIN NETWORK GRAPH */}
          <div className="tx-security-orb tx-security-network">

            <TransactionNetworkGraph />

          </div>

          {/* RIGHT: ORIGINAL SECURITY CONTENT */}
          <div className="tx-security-content">

            <span className="tx-section-label">
              04 / INTELLIGENCE & TRANSPARENCY
            </span>

            <h2>
              Every transaction
              <br />
              leaves a trail.
            </h2>

            <p>
              Explore blockchain activity, understand wallet relationships
              and use risk indicators to support informed cryptocurrency
              fraud investigations.
            </p>

            <a href="/login" className="tx-primary-button">
              ENTER TRACEX
              <span>↗</span>
            </a>

          </div>

        </div>

      </section>

      {/* =================================
          FOOTER
      ================================= */}

      <footer className="tx-footer">

        <div className="tx-footer-top">

          <a href="#home" className="tx-brand">
            <img src="/tracex-symbol.png" alt="TRACEX" />
            <span>TRACEX</span>
          </a>

          <p>
            Blockchain intelligence.
            <br />
            Investigations made clearer.
          </p>

          <a href="#home" className="tx-back-top">
            BACK TO TOP ↑
          </a>

        </div>

        <div className="tx-footer-bottom">

          <div className="tx-footer-legal">
            <span>
              © {new Date().getFullYear()} TRACEX
            </span>

            <a
              href="https://github.com/Sultan18-gif/tracex"
              className="tx-footer-github"
              target="_blank"
              rel="noreferrer"
              aria-label="Open the TraceX project on GitHub"
            >
              <svg viewBox="0 0 16 16" aria-hidden="true">
                <path d="M8 0a8 8 0 0 0-2.53 15.59c.4.07.55-.17.55-.38v-1.49c-2.23.49-2.7-.95-2.7-.95-.36-.93-.89-1.18-.89-1.18-.73-.5.06-.49.06-.49.81.06 1.23.83 1.23.83.72 1.23 1.89.88 2.35.67.07-.52.28-.88.51-1.08-1.78-.2-3.65-.89-3.65-3.96 0-.87.31-1.58.82-2.14-.08-.2-.36-1.02.08-2.12 0 0 .67-.21 2.2.82A7.7 7.7 0 0 1 8 3.87c.68 0 1.36.09 2 .27 1.53-1.03 2.2-.82 2.2-.82.44 1.1.16 1.92.08 2.12.51.56.82 1.27.82 2.14 0 3.08-1.87 3.76-3.66 3.96.29.25.54.73.54 1.48v2.19c0 .21.14.46.55.38A8 8 0 0 0 8 0Z" />
              </svg>
              <span>GITHUB</span>
            </a>
          </div>

          <span>
            CRYPTO FRAUD INVESTIGATION PLATFORM
          </span>

          <span>
            BUILT FOR BLOCKCHAIN TRANSPARENCY
          </span>

        </div>

      </footer>

    </main>
  );
}
