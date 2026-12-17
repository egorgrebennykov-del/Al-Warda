import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router";
import { useAuth } from "../../context/AuthContext";
import { useLanguage } from "../../context/languageContext";
import { WHEEL_SPIN_STORAGE_KEY } from "../../context/UserCouponsContext";
import {
  computeWheelRotation,
  WHEEL_JACKPOT_PERCENT,
  WHEEL_SEGMENT_ANGLE,
  WHEEL_SEGMENTS,
} from "../../../utils/fortuneWheel";
import "./FortuneWheel.css";

const DISMISSED_SESSION_KEY = "alwarda_wheel_dismissed_session";

const WHEEL_COPY = {
  ru: {
    badge: "Эксклюзивная акция",
    title: "Золотое Колесо Фортуны",
    subtitle: "Испытайте удачу и заберите персональную скидку до −25% на первый заказ",
    spin: "Крутить",
    spinning: "Крутится...",
    registerToClaim: "Зарегистрироваться, чтобы забрать",
    winHeadline: (pct) => `Поздравляем! Ваш выигрыш: −${pct}%`,
    winTtl: "Купон действует 24 часа с момента регистрации и применится автоматически.",
    closeLabel: "Закрыть",
    error: "Не удалось запустить колесо. Попробуйте ещё раз.",
  },
  en: {
    badge: "Exclusive Welcome Offer",
    title: "Al-Warda Golden Fortune",
    subtitle: "Spin the wheel to unlock an instant personal discount up to −25%",
    spin: "Spin",
    spinning: "Spinning...",
    registerToClaim: "Register to Claim",
    winHeadline: (pct) => `Congratulations! You won −${pct}%`,
    winTtl: "Your coupon is valid for 24 hours after registration and applies automatically.",
    closeLabel: "Close",
    error: "Could not spin the wheel right now. Please try again.",
  },
  bg: {
    badge: "Ексклузивна оферта",
    title: "Златното Колело на Късмета",
    subtitle: "Завъртете колелото и спечелете лична отстъпка до −25%",
    spin: "Завърти",
    spinning: "Върти се...",
    registerToClaim: "Регистрирайте се, за да получите",
    winHeadline: (pct) => `Поздравления! Спечелихте −${pct}%`,
    winTtl: "Купонът важи 24 часа след регистрацията и се прилага автоматично.",
    closeLabel: "Затвори",
    error: "Възникна грешка при завъртането. Опитайте отново.",
  },
  ro: {
    badge: "Ofertă Exclusivă",
    title: "Roata de Aur a Norocului",
    subtitle: "Învârte roata și câștigă o reducere personală de până la −25%",
    spin: "Învârte",
    spinning: "Se învârte...",
    registerToClaim: "Înregistrează-te pentru a revendica",
    winHeadline: (pct) => `Felicitări! Ai câștigat −${pct}%`,
    winTtl: "Cuponul este valabil 24 de ore după înregistrare și se aplică automat.",
    closeLabel: "Închide",
    error: "Nu s-a putut învârti roata. Încearcă din nou.",
  },
  el: {
    badge: "Αποκλειστική Προσφορά",
    title: "Χρυσός Τροχός της Τύχης",
    subtitle: "Γυρίστε τον τροχό και κερδίστε προσωπική έκπτωση έως −25%",
    spin: "Περιστροφή",
    spinning: "Περιστρέφεται...",
    registerToClaim: "Εγγραφείτε για να το λάβετε",
    winHeadline: (pct) => `Συγχαρητήρια! Κερδίσατε −${pct}%`,
    winTtl: "Το κουπόνι ισχύει για 24 ώρες μετά την εγγραφή και εφαρμόζεται αυτόματα.",
    closeLabel: "Κλείσιμο",
    error: "Δεν ήταν δυνατή η περιστροφή. Δοκιμάστε ξανά.",
  },
  hu: {
    badge: "Exkluzív Ajánlat",
    title: "Arany Szerencsekerék",
    subtitle: "Pörgesse meg a kereket, és nyerjen akár −25% személyes kedvezményt",
    spin: "Pörgetés",
    spinning: "Pörög...",
    registerToClaim: "Regisztráljon az átvételhez",
    winHeadline: (pct) => `Gratulálunk! Nyereménye: −${pct}%`,
    winTtl: "A kupon a regisztrációtól számított 24 óráig érvényes, és automatikusan aktiválódik.",
    closeLabel: "Bezárás",
    error: "Nem sikerült megpörgetni a kereket. Próbálja újra.",
  },
};

function polarToCartesian(cx, cy, r, angleDeg) {
  const rad = ((angleDeg - 90) * Math.PI) / 180;
  return { x: cx + r * Math.cos(rad), y: cy + r * Math.sin(rad) };
}

function buildWedgePath(cx, cy, r, startDeg, endDeg) {
  const start = polarToCartesian(cx, cy, r, endDeg);
  const end = polarToCartesian(cx, cy, r, startDeg);
  const largeArc = endDeg - startDeg <= 180 ? "0" : "1";
  return `M ${cx} ${cy} L ${start.x} ${start.y} A ${r} ${r} 0 ${largeArc} 0 ${end.x} ${end.y} Z`;
}

function getSegmentStyle(percent, idx) {
  if (percent === WHEEL_JACKPOT_PERCENT) {
    return {
      fill: "url(#wardaJackpotGrad)",
      text: "#1a1105",
      stroke: "#fff2a8",
      strokeWidth: 2,
      isJackpot: true,
    };
  }
  if (percent === 20) {
    return { fill: "#5a1b27", text: "#ffe394", stroke: "#d4af37", strokeWidth: 1, isJackpot: false };
  }
  if (percent === 15) {
    return { fill: "#2e2115", text: "#f7d77e", stroke: "#b79033", strokeWidth: 1, isJackpot: false };
  }
  return {
    fill: idx % 2 === 0 ? "#14100c" : "#1c1610",
    text: "#e5c573",
    stroke: "#7b6024",
    strokeWidth: 1,
    isJackpot: false,
  };
}

const CONFETTI_PIECES = Array.from({ length: 24 }, (_, i) => {
  const angle = (i / 24) * Math.PI * 2;
  const dist = 75 + (i % 4) * 35;
  const colors = ["#ffd700", "#fff2a8", "#e5b842", "#ff9e44", "#f8e29c"];
  return {
    tx: `${Math.round(Math.cos(angle) * dist)}px`,
    ty: `${Math.round(Math.sin(angle) * dist - 30)}px`,
    rot: `${(i % 2 === 0 ? 1 : -1) * (240 + i * 25)}deg`,
    color: colors[i % colors.length],
    delay: `${(i % 5) * 0.04}s`,
  };
});

export default function FortuneWheel() {
  const { isLoggedIn, loading: authLoading } = useAuth();
  const { language } = useLanguage();
  const location = useLocation();
  const navigate = useNavigate();

  const copy = WHEEL_COPY[language] || WHEEL_COPY.ru;

  const [isOpen, setIsOpen] = useState(false);
  const [spinning, setSpinning] = useState(false);
  const [rotation, setRotation] = useState(0);
  const [result, setResult] = useState(null);
  const [showWin, setShowWin] = useState(false);
  const [error, setError] = useState("");
  const spinTimerRef = useRef(null);

  const isAuthPage = /^\/(login|sign-up|join)(?:\/|$)/i.test(location.pathname || "");
  const isWheelVisible = isOpen && !isLoggedIn && !isAuthPage;

  useEffect(() => {
    if (typeof document === "undefined") return undefined;
    document.body.classList.toggle("warda-wheel-open", isWheelVisible);
    return () => {
      document.body.classList.remove("warda-wheel-open");
    };
  }, [isWheelVisible]);

  useEffect(() => {
    if (authLoading || isLoggedIn || isAuthPage) {
      setIsOpen(false);
      return;
    }
    try {
      if (window.sessionStorage.getItem(DISMISSED_SESSION_KEY) === "1") return;
      if (window.localStorage.getItem(WHEEL_SPIN_STORAGE_KEY)) return;
    } catch {}
    const timer = setTimeout(() => setIsOpen(true), 650);
    return () => clearTimeout(timer);
  }, [authLoading, isLoggedIn, isAuthPage]);

  useEffect(() => {
    return () => {
      if (spinTimerRef.current) clearTimeout(spinTimerRef.current);
    };
  }, []);

  const wedges = useMemo(() => {
    return WHEEL_SEGMENTS.map((pct, idx) => {
      const startDeg = idx * WHEEL_SEGMENT_ANGLE;
      const endDeg = startDeg + WHEEL_SEGMENT_ANGLE;
      const midDeg = startDeg + WHEEL_SEGMENT_ANGLE / 2;
      const style = getSegmentStyle(pct, idx);
      return {
        idx,
        pct,
        path: buildWedgePath(0, 0, 142, startDeg, endDeg),
        midDeg,
        style,
      };
    });
  }, []);

  const handleClose = () => {
    setIsOpen(false);
    try {
      window.sessionStorage.setItem(DISMISSED_SESSION_KEY, "1");
    } catch {}
  };

  const handleSpin = async () => {
    if (spinning || showWin) return;
    setError("");
    setSpinning(true);
    try {
      const res = await fetch("/api/promo/wheel/spin", {
        method: "POST",
        credentials: "same-origin",
        headers: { "Content-Type": "application/json" },
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok || !Number.isInteger(data.segmentIndex)) {
        throw new Error(data?.error || "Spin failed");
      }

      const offset = 0.28 + Math.random() * 0.44;
      const targetRot = computeWheelRotation(rotation, data.segmentIndex, offset, 6);
      setResult(data);
      setRotation(targetRot);

      try {
        window.localStorage.setItem(
          WHEEL_SPIN_STORAGE_KEY,
          JSON.stringify({
            spinToken: data.spinToken,
            percent: data.percent,
            segmentIndex: data.segmentIndex,
            expiresAt: data.expiresAt,
          }),
        );
      } catch {}

      spinTimerRef.current = setTimeout(() => {
        setSpinning(false);
        setShowWin(true);
      }, 4900);
    } catch {
      setSpinning(false);
      setError(copy.error);
    }
  };

  const handleRegisterToClaim = () => {
    setIsOpen(false);
    navigate("/sign-up");
  };

  if (!isWheelVisible) return null;

  return (
    <div
      className="warda-wheel-overlay"
      role="dialog"
      aria-modal="true"
      aria-label={copy.title}
    >
      <div className="warda-wheel-modal">
        <button
          type="button"
          className="warda-wheel-close"
          onClick={handleClose}
          aria-label={copy.closeLabel}
          title={copy.closeLabel}
        >
          ×
        </button>

        <div className="warda-wheel-banner">
          <span className="warda-wheel-badge">{copy.badge}</span>
          <h2 className="warda-wheel-title">{copy.title}</h2>
          <p className="warda-wheel-subtitle">{copy.subtitle}</p>
        </div>

        <div className="warda-wheel-stage">
          <div className="warda-wheel-pointer" aria-hidden="true" />
          <div
            className="warda-wheel-rotor"
            style={{ transform: `rotate(${rotation}deg)` }}
          >
            <svg viewBox="-160 -160 320 320" className="warda-wheel-svg">
              <defs>
                <linearGradient id="wardaJackpotGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#fff1a6" />
                  <stop offset="48%" stopColor="#ffd24c" />
                  <stop offset="100%" stopColor="#c48a12" />
                </linearGradient>
                <radialGradient id="wardaHubGrad" cx="50%" cy="40%" r="60%">
                  <stop offset="0%" stopColor="#fff2b3" />
                  <stop offset="60%" stopColor="#d4af37" />
                  <stop offset="100%" stopColor="#7a570f" />
                </radialGradient>
              </defs>

              <circle cx="0" cy="0" r="154" fill="#17110b" stroke="#d4af37" strokeWidth="4" />
              {wedges.map((w) => (
                <g key={w.idx}>
                  <path
                    d={w.path}
                    fill={w.style.fill}
                    stroke={w.style.stroke}
                    strokeWidth={w.style.strokeWidth}
                  />
                  <g transform={`rotate(${w.midDeg}) translate(0, -104)`}>
                    <text
                      x="0"
                      y="0"
                      textAnchor="middle"
                      dominantBaseline="central"
                      fill={w.style.text}
                      fontFamily="Cinzel, Georgia, serif"
                      fontWeight={w.style.isJackpot ? "900" : "700"}
                      fontSize={w.style.isJackpot ? "18" : "15"}
                    >
                      -{w.pct}%
                    </text>
                    {w.style.isJackpot && (
                      <text
                        x="0"
                        y="17"
                        textAnchor="middle"
                        dominantBaseline="central"
                        fill="#301e04"
                        fontSize="11"
                        fontWeight="800"
                      >
                        ★ VIP
                      </text>
                    )}
                  </g>
                </g>
              ))}

              {/* Rim studs */}
              {Array.from({ length: 22 }, (_, i) => {
                const pos = polarToCartesian(0, 0, 148, (i * 360) / 22);
                return (
                  <circle
                    key={i}
                    cx={pos.x}
                    cy={pos.y}
                    r={i % 2 === 0 ? 3.2 : 2.2}
                    fill={i % 2 === 0 ? "#ffe799" : "#b88a24"}
                  />
                );
              })}

              <circle cx="0" cy="0" r="24" fill="url(#wardaHubGrad)" stroke="#fff2b3" strokeWidth="2" />
              <circle cx="0" cy="0" r="10" fill="#17110b" stroke="#ffd700" strokeWidth="1.5" />
            </svg>
          </div>
        </div>

        {showWin && result ? (
          <div className="warda-wheel-win-area">
            <div className="warda-wheel-confetti" aria-hidden="true">
              {CONFETTI_PIECES.map((c, idx) => (
                <span
                  key={idx}
                  style={{
                    "--tx": c.tx,
                    "--ty": c.ty,
                    "--rot": c.rot,
                    "--c": c.color,
                    animationDelay: c.delay,
                  }}
                />
              ))}
            </div>
            <button
              type="button"
              className="warda-wheel-claim-btn"
              onClick={handleRegisterToClaim}
            >
              {copy.registerToClaim}
            </button>
            <div className="warda-wheel-win-card">
              <div className="warda-wheel-win-value">
                {copy.winHeadline(result.percent)}
              </div>
              <p className="warda-wheel-win-note">{copy.winTtl}</p>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className="warda-wheel-spin-btn"
            onClick={handleSpin}
            disabled={spinning}
          >
            {spinning ? copy.spinning : copy.spin}
          </button>
        )}

        {error && <p className="warda-wheel-error" role="alert">{error}</p>}
      </div>
    </div>
  );
}
