import { useState, useEffect } from "react";

// Yasmin's visual emotion map: connects state expressions to authentic avatar portraits.
// Greeting/welcoming for hello & introductions; happy/friendly for recommendations;
// speaking/confident for explanations; thinking/loading for searches; concerned for errors.
export const CANONICAL_EMOTION_MAP = {
  // Greetings & Welcome (signature waving pose)
  greeting: "greeting",
  welcoming: "greeting",

  // Warmth, Joy & Delight
  happy: "happy",
  smiling: "happy",
  friendly: "happy",
  blushing: "blushing",
  shy: "blushing",
  laughing: "laughing",
  laughting: "laughing",
  success: "laughing",

  // Conversation, Explanation & Fragrance Notes
  speaking: "speaking",
  confident: "speaking",
  curious: "speaking",

  // Reflection & Searching
  thinking: "thinking",
  loading: "concerned",

  // Wonder & Surprise
  surprised: "surprised",
  confused: "surprised",

  // Calm & Attentive Listening
  neutral: "neutral",
  messageRead: "neutral",

  // Empathy, Support & Alerts
  concerned: "concerned",
  reassuring: "concerned",
  sad: "blushing",
  error: "surprised",
};

export function getCanonicalEmotion(emotion) {
  if (!emotion) return "greeting";
  const normalized = String(emotion).trim();
  return CANONICAL_EMOTION_MAP[normalized] || "greeting";
}

export default function WardaCharacter({
  emotion = "greeting",
  size = 130,
  className = "",
  onClick,
  alt = "Yasmin - Al-Warda Fragrance Concierge",
}) {
  const [imgError, setImgError] = useState(false);

  const cleanEmotion = getCanonicalEmotion(emotion);

  useEffect(() => {
    setImgError(false);
  }, [cleanEmotion]);

  const imageSrc = imgError
    ? "/assets/img/warda_assistant/greeting.webp"
    : `/assets/img/warda_assistant/${cleanEmotion}.webp`;

  return (
    <div
      className={`warda-character warda-character--${cleanEmotion} ${className}`}
      onClick={onClick}
      style={{
        width: typeof size === "number" ? `${size}px` : size,
        height: typeof size === "number" ? `${size}px` : size,
      }}
      role={onClick ? "button" : "img"}
      tabIndex={onClick ? 0 : undefined}
      aria-label={alt}
    >
      <div className="warda-character__aura" aria-hidden="true" />
      <img
        src={imageSrc}
        alt={alt}
        className="warda-character__image"
        loading="lazy"
        decoding="async"
        onError={(e) => {
          if (!e.target.src.includes("greeting.webp")) {
            e.target.src = "/assets/img/warda_assistant/greeting.webp";
          } else {
            setImgError(true);
          }
        }}
        draggable={false}
      />
    </div>
  );
}
