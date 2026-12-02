import { useState, useRef, useEffect, useCallback } from "react";
import { bustProductImageCache } from "../../../utils/perfumesLite";

const DEFAULT_PAD_PCT = "7.0%";
const DEFAULT_FLACON_SCALE = "1.18";
const FLACON_METRICS_CACHE = new Map();
let sharedMeasureCanvas = null;

/**
 * Renders a luxury perfume card stage with a bottom-grounded cutout flacon,
 * golden horizon glow, and a dedicated non-overlapping floor reflection.
 */
export default function PerfumeCardMedia({
  src,
  alt = "",
  loading = "lazy",
  onMissingImage,
  children,
}) {
  const mediaRef = useRef(null);
  const imgRef = useRef(null);
  const [prevSrc, setPrevSrc] = useState(src);
  const [overrideSrc, setOverrideSrc] = useState(null);
  const [padPct, setPadPct] = useState(DEFAULT_PAD_PCT);
  const [flaconScale, setFlaconScale] = useState(DEFAULT_FLACON_SCALE);
  const [loaded, setLoaded] = useState(false);
  const [nearViewport, setNearViewport] = useState(() => loading === "eager");

  if (src !== prevSrc) {
    setPrevSrc(src);
    setOverrideSrc(null);
    setPadPct(DEFAULT_PAD_PCT);
    setFlaconScale(DEFAULT_FLACON_SCALE);
    setLoaded(false);
  }

  useEffect(() => {
    if (nearViewport || loading === "eager") return undefined;
    const el = mediaRef.current;
    if (!el || typeof IntersectionObserver === "undefined") {
      setNearViewport(true);
      return undefined;
    }
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries.some((entry) => entry.isIntersecting)) {
          setNearViewport(true);
          observer.disconnect();
        }
      },
      // Preload cards at least 2 rows (~1100px) ahead of the visible viewport
      { rootMargin: "1100px 0px" },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, [nearViewport, loading]);

  const effectiveLoading = nearViewport ? "eager" : loading;

  const activeSrc = overrideSrc || bustProductImageCache(src);
  const generatedMatch =
    !overrideSrc && typeof activeSrc === "string"
      ? /^(\/assets\/img\/generated-products\/[a-f0-9]{64})\.(png|webp)(\?.*)?$/i.exec(
          activeSrc,
        )
      : null;
  const cardOptimizedSrc = generatedMatch
    ? `${generatedMatch[1]}-card.webp${generatedMatch[3] || ""}`
    : activeSrc;
  const fullWebpSrc = generatedMatch
    ? `${generatedMatch[1]}.webp${generatedMatch[3] || ""}`
    : null;

  const measureFlacon = useCallback((imgEl) => {
    if (!imgEl) return;
    if (mediaRef.current) {
      mediaRef.current.classList.remove("is-processing-photo");
    }
    const cacheKey = imgEl.currentSrc || imgEl.src || "";
    const cached = cacheKey ? FLACON_METRICS_CACHE.get(cacheKey) : null;
    if (cached) {
      setPadPct(cached.padPct);
      setFlaconScale(cached.flaconScale);
      setLoaded(true);
      imgEl.style.opacity = "1";
      return;
    }
    try {
      const nw = imgEl.naturalWidth || 0;
      const nh = imgEl.naturalHeight || 0;
      if (nw > 0 && nh > 0) {
        const s = 64;
        if (!sharedMeasureCanvas) {
          sharedMeasureCanvas = document.createElement("canvas");
          sharedMeasureCanvas.width = s;
          sharedMeasureCanvas.height = s;
        }
        const ctx = sharedMeasureCanvas.getContext("2d", { willReadFrequently: true });
        if (ctx) {
          ctx.clearRect(0, 0, s, s);
          ctx.drawImage(imgEl, 0, 0, s, s);
          const data = ctx.getImageData(0, 0, s, s).data;
          let topY = s;
          let bottomY = -1;
          let leftX = s;
          let rightX = -1;
          for (let y = 0; y < s; y++) {
            for (let x = 0; x < s; x++) {
              if (data[(y * s + x) * 4 + 3] > 20) {
                if (y < topY) topY = y;
                if (y > bottomY) bottomY = y;
                if (x < leftX) leftX = x;
                if (x > rightX) rightX = x;
              }
            }
          }
          if (bottomY >= topY && rightX >= leftX) {
            const pct = Math.max(0, Math.min(35, ((s - 1 - bottomY) / s) * 100));
            const nextPadPct = `${pct.toFixed(2)}%`;
            const visH = (bottomY - topY + 1) / s;
            const visW = (rightX - leftX + 1) / s;
            const targetHScale = 1.02 / Math.max(0.25, visH);
            const maxWScale = 1.02 / Math.max(0.25, visW);
            const normScale = Math.max(1.08, Math.min(1.48, targetHScale, maxWScale));
            const nextFlaconScale = normScale.toFixed(3);
            if (cacheKey) {
              FLACON_METRICS_CACHE.set(cacheKey, {
                padPct: nextPadPct,
                flaconScale: nextFlaconScale,
              });
            }
            setPadPct(nextPadPct);
            setFlaconScale(nextFlaconScale);
          }
        }
      }
    } catch {
      // Keep default grounded scale/padding if pixel read is blocked
    }
    setLoaded(true);
    imgEl.style.opacity = "1";
  }, []);

  useEffect(() => {
    const imgEl = imgRef.current;
    if (imgEl && imgEl.complete && imgEl.naturalWidth > 0 && !loaded) {
      measureFlacon(imgEl);
    }
  }, [activeSrc, loaded, measureFlacon]);

  const handleLoad = (e) => {
    const imgEl = e.currentTarget;
    if (typeof window !== "undefined" && typeof window.requestAnimationFrame === "function") {
      window.requestAnimationFrame(() => measureFlacon(imgEl));
    } else {
      measureFlacon(imgEl);
    }
  };

  const handleError = (e) => {
    const imgEl = e.currentTarget;
    if (generatedMatch && !imgEl.dataset.triedFull) {
      imgEl.dataset.triedFull = "1";
      setOverrideSrc(activeSrc);
      return;
    }
    const cleanPath = String(src || "").split("?")[0];
    if (
      !imgEl.dataset.triedGh &&
      cleanPath.startsWith("/assets/img/generated-products/")
    ) {
      imgEl.dataset.triedGh = "1";
      setOverrideSrc(
        `https://raw.githubusercontent.com/egorgrebennykov-del/Al-Warda/main/Al-Warda/public${cleanPath.replace(/\.webp$/, ".png")}`,
      );
      return;
    }
    if (onMissingImage) {
      onMissingImage(e);
    } else {
      const card = mediaRef.current?.closest(".warda-perfume-card");
      if (card) card.style.display = "none";
    }
  };

  return (
    <div
      ref={mediaRef}
      className="warda-perfume-card__media"
      style={{
        "--card-flacon-pad-pct": padPct,
        "--card-flacon-scale": flaconScale,
      }}
    >
      {children}
      <div className="warda-perfume-card__bottom-glow" aria-hidden="true">
        <img
          src="/assets/img/stage/bottom_glow_stage.webp"
          alt=""
          className="warda-perfume-card__bottom-glow-img"
          width="288"
          height="288"
          loading={effectiveLoading}
          decoding="async"
        />
      </div>
      <div className="warda-perfume-card__processing" aria-hidden="true">
        <span className="warda-perfume-card__processing-ring" />
      </div>

      <div className="warda-perfume-card__stage">
        {cardOptimizedSrc && (
          <img
            ref={imgRef}
            src={cardOptimizedSrc}
            srcSet={
              fullWebpSrc
                ? `${cardOptimizedSrc} 480w, ${fullWebpSrc} 1024w`
                : undefined
            }
            sizes={fullWebpSrc ? "(max-width: 640px) 220px, 288px" : undefined}
            alt={alt}
            crossOrigin={overrideSrc ? "anonymous" : undefined}
            className="warda-perfume-card__img"
            width="288"
            height="288"
            loading={effectiveLoading}
            decoding="async"
            onLoad={handleLoad}
            onError={handleError}
          />
        )}
        <span className="warda-perfume-card__horizon" aria-hidden="true" />
      </div>

      <div className="warda-perfume-card__reflection" aria-hidden="true">
        {loaded && cardOptimizedSrc && (
          <img
            src={cardOptimizedSrc}
            alt=""
            className="warda-perfume-card__reflection-img"
            width="288"
            height="288"
            loading={effectiveLoading}
            decoding="async"
          />
        )}
      </div>
    </div>
  );
}
