import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router";
import { useFavorites } from "../../context/FavoritesContext";
import { useLanguage } from "../../context/languageContext";
import { useCurrency } from "../../context/currencyContext";
import {
  getPerfumes,
  getCachedPerfumes,
  getPerfumeUrl,
  loadPublicMarketPrices,
} from "../../../utils/perfumes";
import { getDefaultCatalogPrice } from "../../../utils/perfumesLite";
import { useCartState } from "../../hooks/useCartState";
import { normalizeFavoritePerfumeId } from "../../../utils/favorites";
import PerfumeCardMedia from "../common/PerfumeCardMedia";
import FavoriteButton from "../common/FavoriteButton";
import CouponPrice from "../common/CouponPrice";
import "../common/ProductCardImages.css";
import "./Favorites.css";

const TEXTS = {
  ru: {
    title: "Избранное",
    emptyTitle: "В избранном пока пусто",
    emptyDesc: "Нажмите на сердечко возле любого аромата, чтобы сохранить его здесь.",
    explore: "Перейти в каталог",
    addToCart: "В корзину",
    inCart: "В корзине ✓",
    outOfStock: "Нет в наличии",
    countOne: "аромат",
    countFew: "аромата",
    countMany: "ароматов",
  },
  bg: {
    title: "Любими аромати",
    emptyTitle: "Все още нямате любими аромати",
    emptyDesc: "Натиснете сърчицето до всеки парфюм, за да го запазите тук.",
    explore: "Към каталога",
    addToCart: "Добави",
    inCart: "В количката ✓",
    outOfStock: "Няма в наличност",
    countOne: "парфюм",
    countFew: "парфюма",
    countMany: "парфюма",
  },
  en: {
    title: "Favorites",
    emptyTitle: "Your favorites list is empty",
    emptyDesc: "Tap the heart icon on any fragrance to save it here.",
    explore: "Explore Catalog",
    addToCart: "Add to Bag",
    inCart: "In Bag ✓",
    outOfStock: "Out of stock",
    countOne: "fragrance",
    countFew: "fragrances",
    countMany: "fragrances",
  },
  ro: {
    title: "Favorite",
    emptyTitle: "Lista de favorite este goală",
    emptyDesc: "Apăsați inima de lângă orice parfum pentru a-l salva aici.",
    explore: "Explorează catalogul",
    addToCart: "Adaugă în coș",
    inCart: "În coș ✓",
    outOfStock: "Stoc epuizat",
    countOne: "parfum",
    countFew: "parfumuri",
    countMany: "parfumuri",
  },
  el: {
    title: "Αγαπημένα",
    emptyTitle: "Δεν έχετε αγαπημένα αρώματα ακόμα",
    emptyDesc: "Πατήστε την καρδιά δίπλα σε οποιοδήποτε άρωμα για να το αποθηκεύσετε εδώ.",
    explore: "Προς τον κατάλογο",
    addToCart: "Προσθήκη",
    inCart: "Στο καλάθι ✓",
    outOfStock: "Εξαντλημένο",
    countOne: "άρωμα",
    countFew: "αρώματα",
    countMany: "αρώματα",
  },
  hu: {
    title: "Kedvencek",
    emptyTitle: "Még nincsenek kedvenc illatai",
    emptyDesc: "Kattintson a szív ikonra bármely parfümnél, hogy ide mentse.",
    explore: "Katalógus megtekintése",
    addToCart: "Kosárba",
    inCart: "Kosárban ✓",
    outOfStock: "Elfogyott",
    countOne: "parfüm",
    countFew: "parfüm",
    countMany: "parfüm",
  },
};

function formatCount(n, txt, lang) {
  if (lang === "ru") {
    const mod100 = n % 100;
    const mod10 = n % 10;
    if (mod100 >= 11 && mod100 <= 19) return `${n} ${txt.countMany}`;
    if (mod10 === 1) return `${n} ${txt.countOne}`;
    if (mod10 >= 2 && mod10 <= 4) return `${n} ${txt.countFew}`;
    return `${n} ${txt.countMany}`;
  }
  return `${n} ${n === 1 ? txt.countOne : txt.countMany}`;
}

export default function Favorites() {
  const { favorites, loading } = useFavorites();
  const { language } = useLanguage();
  const { formatPrice } = useCurrency();
  const { isInCart, toggleCart } = useCartState();
  const navigate = useNavigate();
  const [catalog, setCatalog] = useState(() => getCachedPerfumes() || []);
  const [catalogLoaded, setCatalogLoaded] = useState(
    () => Array.isArray(getCachedPerfumes()) && getCachedPerfumes().length > 0,
  );
  const [, setCartTick] = useState(0);

  const langKey = String(language || "en").toLowerCase().slice(0, 2);
  const txt = TEXTS[langKey] || TEXTS.en;

  useEffect(() => {
    let active = true;
    (async () => {
      await loadPublicMarketPrices().catch(() => {});
      const cached = getCachedPerfumes();
      if (Array.isArray(cached) && cached.length > 0) {
        if (active) {
          setCatalog(cached);
          setCatalogLoaded(true);
        }
        return;
      }
      const fetched = await getPerfumes().catch(() => []);
      if (active) {
        if (Array.isArray(fetched)) setCatalog(fetched);
        setCatalogLoaded(true);
      }
    })();
    const onCartUpdated = () => setCartTick((n) => n + 1);
    window.addEventListener("alwarda-cart-updated", onCartUpdated);
    return () => {
      active = false;
      window.removeEventListener("alwarda-cart-updated", onCartUpdated);
    };
  }, []);

  const catalogById = useMemo(() => {
    const map = new Map();
    for (const p of catalog) {
      if (p && p.id != null) {
        map.set(normalizeFavoritePerfumeId(p.id), p);
      }
    }
    return map;
  }, [catalog]);

  const resolvedFavorites = useMemo(
    () =>
      favorites.map((fav) => {
        const pid = normalizeFavoritePerfumeId(fav);
        const live = catalogById.get(pid);
        if (live) {
          const livePrice = getDefaultCatalogPrice(live, language) ?? Number(live.price || fav.price || 0);
          const unavailable =
            live.in_stock === false ||
            live.inStock === false ||
            Boolean(live.info?.googleTrends?.hiddenFromSite);
          return {
            ...live,
            perfume_id: pid,
            price: livePrice,
            link: getPerfumeUrl(live),
            isUnavailable: unavailable,
          };
        }
        return {
          id: pid,
          perfume_id: pid,
          name: fav.title || "Fragrance",
          title: fav.title || "Fragrance",
          brand: fav.brand || "Al-Warda",
          image: fav.image || "",
          price: Number(fav.price || 0),
          link: fav.link || `/perfume/${pid}`,
          isUnavailable: catalogLoaded && catalog.length > 0,
        };
      }),
    [favorites, catalogById, catalogLoaded, catalog.length, language],
  );

  const handleAddToCart = async (perfume, e) => {
    e.preventDefault();
    e.stopPropagation();
    await toggleCart(perfume, { quantity: 1, language }).catch(() => {});
    setCartTick((n) => n + 1);
  };

  return (
    <section className="favorites section container">
      <div className="favorites__inner">
        <header className="favorites__header">
          <h1 className="favorites__title">{txt.title}</h1>
          {!loading && (
            <p className="favorites__count">
              {formatCount(resolvedFavorites.length, txt, langKey)}
            </p>
          )}
        </header>

        {loading ? (
          <div className="favorites__loading" />
        ) : resolvedFavorites.length === 0 ? (
          <div className="favorites__empty">
            <svg
              width="44"
              height="44"
              viewBox="0 0 24 24"
              fill="none"
              stroke="#d4af37"
              strokeWidth="1.5"
              strokeLinecap="round"
              strokeLinejoin="round"
              aria-hidden="true"
            >
              <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
            </svg>
            <h2 className="favorites__empty-title">{txt.emptyTitle}</h2>
            <p className="favorites__empty-desc">{txt.emptyDesc}</p>
            <Link to="/featured" className="favorites__explore-btn">
              {txt.explore}
            </Link>
          </div>
        ) : (
          <div className="favorites__grid">
            {resolvedFavorites.map((perfume) => {
              const productUrl = perfume.link || getPerfumeUrl(perfume);
              const unavailable = Boolean(perfume.isUnavailable);
              const alreadyInCart = !unavailable && isInCart(perfume, "full");
              return (
                <article
                  key={perfume.perfume_id || perfume.id}
                  className={`warda-perfume-card favorites__card ${unavailable ? "favorites__card--unavailable" : ""}`}
                  onClick={(e) => {
                    if (unavailable || e.target.closest("a, button")) return;
                    navigate(productUrl);
                  }}
                >
                  <FavoriteButton
                    perfume={perfume}
                    className="warda-fav-btn--card"
                  />
                  {unavailable && (
                    <span className="favorites__oos-badge">{txt.outOfStock}</span>
                  )}
                  <Link
                    to={unavailable ? "#" : productUrl}
                    className="favorites__media-link"
                    tabIndex={-1}
                    aria-hidden="true"
                    onClick={(e) => {
                      if (unavailable) e.preventDefault();
                    }}
                  >
                    <PerfumeCardMedia src={perfume.image} alt="" />
                  </Link>
                  <div className="favorites__info">
                    <h3 className="favorites__name">
                      {unavailable ? (
                        <span className="favorites__name-link">
                          {perfume.name || perfume.title}
                        </span>
                      ) : (
                        <Link to={productUrl} className="favorites__name-link">
                          {perfume.name || perfume.title}
                        </Link>
                      )}
                    </h3>
                    {perfume.brand && (
                      <p className="favorites__brand">{perfume.brand}</p>
                    )}
                    <div className="favorites__bottom">
                      <strong className="favorites__price">
                        {unavailable
                          ? txt.outOfStock
                          : <CouponPrice price={Number(perfume.price || 0)} />}
                      </strong>
                      {unavailable ? (
                        <button
                          type="button"
                          className="favorites__cart-btn favorites__cart-btn--oos"
                          disabled
                        >
                          {txt.outOfStock}
                        </button>
                      ) : (
                        <button
                          type="button"
                          className={`favorites__cart-btn ${alreadyInCart ? "is-in-cart" : ""}`}
                          onClick={(e) => handleAddToCart(perfume, e)}
                        >
                          {alreadyInCart ? txt.inCart : txt.addToCart}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </section>
  );
}
