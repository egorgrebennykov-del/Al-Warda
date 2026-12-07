import { useState } from "react";
import { useFavorites } from "../../context/FavoritesContext";
import { useLanguage } from "../../context/languageContext";
import "./FavoriteButton.css";

const LABELS = {
  ru: { add: "Добавить в избранное", remove: "Убрать из избранного" },
  bg: { add: "Добави в любими", remove: "Премахни от любими" },
  en: { add: "Add to favorites", remove: "Remove from favorites" },
  ro: { add: "Adaugă la favorite", remove: "Elimină de la favorite" },
  el: { add: "Προσθήκη στα αγαπημένα", remove: "Αφαίρεση από τα αγαπημένα" },
  hu: { add: "Hozzáadás a kedvencekhez", remove: "Eltávolítás a kedvencekből" },
};

export default function FavoriteButton({ perfume, className = "", size = "sm" }) {
  const { isFavorite, toggleFavorite } = useFavorites();
  const { language } = useLanguage();
  const [popping, setPopping] = useState(false);

  if (!perfume) return null;
  const active = isFavorite(perfume);
  const langKey = String(language || "en").toLowerCase().slice(0, 2);
  const texts = LABELS[langKey] || LABELS.en;
  const label = active ? texts.remove : texts.add;

  const handleClick = async (e) => {
    e.preventDefault();
    e.stopPropagation();
    setPopping(true);
    setTimeout(() => setPopping(false), 320);
    await toggleFavorite(perfume);
  };

  return (
    <button
      type="button"
      className={`warda-fav-btn warda-fav-btn--${size} ${active ? "is-active" : ""} ${popping ? "is-popping" : ""} ${className}`.trim()}
      onClick={handleClick}
      aria-label={label}
      aria-pressed={active}
      title={label}
    >
      <svg
        viewBox="0 0 24 24"
        width={size === "lg" ? 20 : 16}
        height={size === "lg" ? 20 : 16}
        fill={active ? "currentColor" : "none"}
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
        aria-hidden="true"
      >
        <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
      </svg>
    </button>
  );
}
