
import { useEffect, useRef } from "react";
import {
  Map as MapLibreMap,
  setWorkerUrl,
} from "maplibre-gl";

import maplibreWorker from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import "maplibre-gl/dist/maplibre-gl.css";

setWorkerUrl(maplibreWorker);

const CARTO_STYLE_URL =
  "https://basemaps.cartocdn.com/gl/dark-matter-gl-style/style.json";

const WORLD_LAND_URL =
  "https://raw.githubusercontent.com/nvkelso/natural-earth-vector/master/geojson/ne_50m_land.geojson";

const COUNTRY_BORDERS_URL =
  "https://raw.githubusercontent.com/datasets/geo-countries/master/data/countries.geojson";

export default function LandingGlobeMap() {
  const containerRef = useRef(null);

  useEffect(() => {
    if (!containerRef.current) return;

    const map = new MapLibreMap({
      container: containerRef.current,
      style: CARTO_STYLE_URL,
      center: [10, 22],
      zoom: 1.5,
      minZoom: -2,
      maxZoom: 5,
      projection: { type: "globe" },
      renderWorldCopies: false,
      interactive: false,
      attributionControl: false,
      canvasContextAttributes: { antialias: true },
    });

    let rotationFrame;
    let previousTime = 0;
    let loaded = false;

    map.on("style.load", () => {
      map.setProjection({ type: "globe" });

      // Hide the original CARTO map layers.
      const layers = map.getStyle()?.layers || [];

      layers.forEach((layer) => {
        try {
          if (layer.type === "background") {
            map.setPaintProperty(
              layer.id,
              "background-color",
              "rgba(0,0,0,0)"
            );
          } else {
            map.setLayoutProperty(
              layer.id,
              "visibility",
              "none"
            );
          }
        } catch {
          // Ignore unsupported layer properties.
        }
      });

      // WORLD LAND
      map.addSource("landing-world-land", {
        type: "geojson",
        data: WORLD_LAND_URL,
      });

      // Soft blue continents.
      map.addLayer({
        id: "landing-world-land-fill",
        type: "fill",
        source: "landing-world-land",
        paint: {
          "fill-color": "#3986ad",
          "fill-opacity": 0.62,
          "fill-outline-color": "#64c9e8",
        },
      });

      // Subtle coastline.
      map.addLayer({
        id: "landing-world-land-outline",
        type: "line",
        source: "landing-world-land",
        paint: {
          "line-color": "#70cce8",
          "line-width": 0.6,
          "line-opacity": 0.35,
        },
      });

      // COUNTRY BORDERS
      map.addSource("landing-country-borders", {
        type: "geojson",
        data: COUNTRY_BORDERS_URL,
      });

      // Faint country boundary lines.
      map.addLayer({
        id: "landing-country-border-lines",
        type: "line",
        source: "landing-country-borders",
        paint: {
          "line-color": "#65c5df",
          "line-width": 0.45,
          "line-opacity": 0.22,
        },
      });

      // Subtle globe atmosphere.
      if (typeof map.setFog === "function") {
        map.setFog({
          color: "#061b32",
          "high-color": "#167eae",
          "space-color": "rgba(0,0,0,0)",
          "horizon-blend": 0.12,
        });
      }
    });

    map.on("load", () => {
      loaded = true;
      map.resize();
    });

    // SLOW, SMOOTH GLOBE ROTATION
    const rotate = (time) => {
      if (loaded && previousTime) {
        const elapsed = Math.min(time - previousTime, 50);
        const center = map.getCenter();

        const longitude =
          ((center.lng + elapsed * 0.001 + 180) % 360 + 360) % 360 - 180;

        map.setCenter([longitude, center.lat]);
      }

      previousTime = time;
      rotationFrame = requestAnimationFrame(rotate);
    };

    rotationFrame = requestAnimationFrame(rotate);

    // RESPONSIVE MAP
    const resizeObserver = new ResizeObserver(() => {
      map.resize();
    });

    resizeObserver.observe(containerRef.current);

    return () => {
      cancelAnimationFrame(rotationFrame);
      resizeObserver.disconnect();
      map.remove();
    };
  }, []);

  return (
    <div
      ref={containerRef}
      className="tx-landing-live-map"
      aria-label="Animated 3D world map"
    />
  );
}
