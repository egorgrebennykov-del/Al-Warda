import { useEffect, useState, useRef, useCallback, useMemo } from "react";
import { Link, useNavigate, useSearchParams } from "react-router";
import CouponPrice from "../common/CouponPrice";
import {
  getPerfumes,
  getPerfumeUrl,
  isPerfumeSet,
  getDefaultPerfumeVolumeOption,
  getDefaultCatalogPrice,
  loadPublicMarketPrices,
  hasCompletedGeneratedImage,
  getPerfumeDetailsById,
} from "../../../utils/perfumes";
import { addToCart } from "../../../utils/cart";
import {
  matchesPerfumeSearch,
  sortPerfumesBySearchAndTrends,
} from "../../../utils/searchNormalize";
import { useCartState } from "../../hooks/useCartState";
import { useLanguage } from "../../context/languageContext";
import { useCurrency } from "../../context/currencyContext";
import { formatVolume } from "../../utils/localization";
import { OrnateCard } from "../common/OrnateCard";
import PerfumeCardMedia from "../common/PerfumeCardMedia";
import FavoriteButton from "../common/FavoriteButton";
import QogitaPriceBadge from "../common/QogitaPriceBadge";
import "../featured/Featured.css";
import "./SearchResults.css";
import "../common/ProductCardImages.css";

const POPULAR_ARABIAN_BRANDS = [
  "All",
  "Lattafa",
  "Armaf",
  "Afnan",
  "Ajmal",
  "Al Fares",
  "Al Haramain",
  "Al Majed for Oud",
  "Al Rehab",
  "Al Wataniah",
  "Amouage",
  "Anfas",
  "Arabian Oud",
  "Ard Al Zaafaran",
  "Asdaaf",
  "Atyab Al Marshoud",
  "Ayat Perfumes",
  "Azha",
  "Azhaara",
  "Clive Dorris",
  "Emper",
  "Flavia",
  "Fragrance World",
  "French Avenue",
  "Grandeur",
  "Gulf Orchid",
  "Hamidi",
  "Hayaati",
  "Hekayat Attar",
  "Jenny Glow",
  "Just Jack",
  "Khadlaj",
  "Khalis",
  "La Fede",
  "Le Falcone",
  "Maison Alhambra",
  "Mamlakt Al Oud",
  "Ministry of Oud",
  "Myperfumes",
  "Nabeel",
  "Ojar",
  "Orientica",
  "Paris Corner",
  "Prime Collection",
  "Privezarah",
  "Rasasi",
  "Rayhaan",
  "Riiffs",
  "Risala",
  "Shaikh Mohd Saeed",
  "Sterling Parfums",
  "Swiss Arabian",
  "Tayyib",
  "Vurv",
  "Zimaya",
];

const PAGE_SIZE = 21;

export default function SearchResults() {
  const { language, t } = useLanguage();
  const { formatPrice } = useCurrency();
  const [params, setSearchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isInCart, toggleCart } = useCartState();
  const query = (params.get("q") || "").trim();
  const [inputQuery, setInputQuery] = useState(query);

  useEffect(() => {
    setInputQuery(query);
  }, [query]);

  const handleSearchInputChange = (e) => {
    const val = e.target.value;
    setInputQuery(val);
    const trimmed = val.trim();
    if (trimmed) {
      setSearchParams({ q: trimmed }, { replace: true });
    } else {
      setSearchParams({}, { replace: true });
    }
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const trimmed = inputQuery.trim();
    if (trimmed) {
      setSearchParams({ q: trimmed });
    } else {
      setSearchParams({});
    }
  };

  const [loading, setLoading] = useState(true);
  const [allPerfumes, setAllPerfumes] = useState([]);
  const [results, setResults] = useState([]);
  const [addedIds, setAddedIds] = useState({});
  const [filterType, setFilterType] = useState("all"); // "all" | "dropship" | "stock"
  const [selectedBrand, setSelectedBrand] = useState("All");
  const [visibleLimit, setVisibleLimit] = useState(PAGE_SIZE);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const sentinelRef = useRef(null);

  const availableBrands = useMemo(() => {
    if (!allPerfumes || allPerfumes.length === 0) return ["All"];
    const matched = ["All"];
    const seenLower = new Set(["all"]);
    for (const brand of POPULAR_ARABIAN_BRANDS) {
      if (brand === "All") continue;
      const bLower = brand.toLowerCase();
      const exists = allPerfumes.some((p) => {
        const pb = (p.brand || "").toLowerCase();
        const pn = (p.name || "").toLowerCase();
        return pb.includes(bLower) || pn.includes(bLower);
      });
      if (exists && !seenLower.has(bLower)) {
        seenLower.add(bLower);
        matched.push(brand);
      }
    }
    const extras = [];
    for (const p of allPerfumes) {
      const rawBrand = String(p.brand || "").trim();
      if (!rawBrand) continue;
      const bLower = rawBrand.toLowerCase();
      const alreadyCovered = [...seenLower].some(
        (known) => known !== "all" && (bLower.includes(known) || known.includes(bLower)),
      );
      if (!alreadyCovered) {
        seenLower.add(bLower);
        extras.push(rawBrand);
      }
    }
    extras.sort((a, b) => a.localeCompare(b));
    return [...matched, ...extras];
  }, [allPerfumes]);

  const [, setMarketPricesTick] = useState(0);
  useEffect(() => {
    loadPublicMarketPrices().then(() => setMarketPricesTick((v) => v + 1));
  }, []);

  useEffect(() => {
    setVisibleLimit(PAGE_SIZE);
    setIsLoadingMore(false);
  }, [query, filterType, selectedBrand]);

  const loadMoreItems = useCallback(() => {
    if (isLoadingMore) return;
    setIsLoadingMore(true);
    setTimeout(() => {
      setVisibleLimit((prev) => Math.min(prev + PAGE_SIZE, results.length));
      setIsLoadingMore(false);
    }, 550);
  }, [isLoadingMore, results.length]);

  useEffect(() => {
    if (!sentinelRef.current) return;
    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0].isIntersecting && !isLoadingMore && visibleLimit < results.length) {
          loadMoreItems();
        }
      },
      { rootMargin: "250px" }
    );
    observer.observe(sentinelRef.current);
    return () => observer.disconnect();
  }, [loadMoreItems, isLoadingMore, visibleLimit, results.length]);

  useEffect(() => {
    let cancelled = false;
    setLoading(true);

    // Кэш-first: при повторных заходах данные показываются мгновенно из памяти,
    // запрос к Supabase делается только если кэша ещё нет (первый визит).
    // Убран рефетч каждые 30 с с refresh: true — он был причиной повторных ~12-с ожиданий.
    getPerfumes()
      .then((all) => {
        if (cancelled) return;
        setAllPerfumes((all || []).filter(hasCompletedGeneratedImage));
        setLoading(false);
      })
      .catch(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let filtered = [...allPerfumes];

    // Filter by search query (case-, space-, and punctuation-insensitive)
    if (query) {
      filtered = filtered.filter((p) => matchesPerfumeSearch(p, query));
    }

    // Filter by Dropship / Stock
    if (filterType === "dropship") {
      filtered = filtered.filter((p) => p.isDropship);
    } else if (filterType === "stock") {
      filtered = filtered.filter((p) => !p.isDropship);
    }

    // Filter by Brand
    if (selectedBrand !== "All") {
      const b = selectedBrand.toLowerCase().replace(/[^a-z0-9]/g, "");
      filtered = filtered.filter((p) => {
        const brandClean = (p.brand || "").toLowerCase().replace(/[^a-z0-9]/g, "");
        const nameClean = (p.name || "").toLowerCase().replace(/[^a-z0-9]/g, "");
        return brandClean.includes(b) || nameClean.includes(b);
      });
    }

    setResults(sortPerfumesBySearchAndTrends(filtered, query));
  }, [query, allPerfumes, filterType, selectedBrand]);

  const handleAddToCart = async (perfume, e) => {
    e.preventDefault();
    e.stopPropagation();

    const defaultOpt = getDefaultPerfumeVolumeOption(perfume);
    const isSample = defaultOpt.isSecondLargest && defaultOpt.isSample;
    const volKey = isSample ? defaultOpt.key : null;
    const currentlyInCart = isInCart(perfume, isSample ? defaultOpt.key : "full");
    try {
      await toggleCart(perfume, {
        volKey,
        isSample,
        quantity: 1,
        language,
      });
      if (!currentlyInCart) {
        setAddedIds((prev) => ({ ...prev, [perfume.id]: true }));
        setTimeout(() => {
          setAddedIds((prev) => ({ ...prev, [perfume.id]: false }));
        }, 2000);
      }
    } catch (err) {
      console.warn("Cart error:", err);
    }
  };

  const handleCardMouseMove = (e) => {
    if (typeof window !== "undefined" && (window.innerWidth <= 768 || window.matchMedia("(hover: none)").matches)) return;
    const rect = e.currentTarget.getBoundingClientRect();
    const x = e.clientX - rect.left - rect.width / 2;
    const y = e.clientY - rect.top - rect.height / 2;
    const rotateX = -(y / (rect.height / 2)) * 6.5;
    const rotateY = (x / (rect.width / 2)) * 6.5;
    e.currentTarget.style.setProperty("--tilt-x", `${rotateX.toFixed(2)}deg`);
    e.currentTarget.style.setProperty("--tilt-y", `${rotateY.toFixed(2)}deg`);
  };

  const handleCardMouseLeave = (e) => {
    e.currentTarget.style.setProperty("--tilt-x", "0deg");
    e.currentTarget.style.setProperty("--tilt-y", "0deg");
  };

  return (
    <section className="results section container warda-results-page">
      <div className="results__heading">
        <h1 className="results__title">
          {query
            ? `${t("search.resultsFor")} "${query}"`
            : t("search.allPerfumes")}
        </h1>
        <form className="warda-search-page__form" onSubmit={handleSearchSubmit}>
          <div className="warda-search-page__input-wrap">
            <i className="ri-search-line" aria-hidden="true" />
            <input
              type="search"
              value={inputQuery}
              onChange={handleSearchInputChange}
              placeholder={t("search.inputPlaceholder") || t("search.placeholder")}
              aria-label={t("search.inputPlaceholder") || t("search.placeholder")}
              className="warda-search-page__input"
              autoFocus={!query}
            />
            {inputQuery && (
              <button
                type="button"
                className="warda-search-page__clear"
                onClick={() => {
                  setInputQuery("");
                  setSearchParams({}, { replace: true });
                }}
                aria-label="Clear search"
              >
                <i className="ri-close-line" />
              </button>
            )}
          </div>
        </form>
        <p className="results__count">
          {loading
            ? ""
            : `${t("search.foundFragrances") || t("search.foundCount")} ${results.length}`}
        </p>
      </div>

      {/* Filter Bar */}
      {!loading && (
        <div className="warda-filter-bar">
          {/* Dropship vs In Stock filter */}
          <div className="warda-filter-group">
            <button
              type="button"
              className={`warda-filter-pill ${filterType === "all" ? "active" : ""}`}
              onClick={() => setFilterType("all")}
            >
              {t("search.allPerfumes")}
            </button>
          </div>

          {/* Brand chips */}
          <div className="warda-filter-group">
            {availableBrands.map((brand) => (
              <button
                key={brand}
                type="button"
                className={`warda-filter-pill ${selectedBrand === brand ? "active" : ""}`}
                onClick={() => setSelectedBrand(brand)}
              >
                {brand === "All" ? t("search.allBrands") : brand}
              </button>
            ))}
          </div>
        </div>
      )}

      {loading ? (
        <div className="results__loading-state" style={{ textAlign: "center", padding: "4rem 0" }}>
          <div className="results__spinner results__spinner--gold" style={{ margin: "0 auto 1rem" }} />
        </div>
      ) : results.length === 0 ? (
        <div className="results__empty" style={{ textAlign: "center", padding: "4rem 0" }}>
          <i
            className="ri-search-line"
            style={{ fontSize: "3rem", color: "#c5a059", display: "block", marginBottom: "1rem" }}
          />
          <p style={{ fontSize: "1.1rem", color: "#c2b59b" }}>
            {t("search.notFoundQuery")}
          </p>
          <button
            type="button"
            className="warda-btn"
            style={{ marginTop: "1.5rem" }}
            onClick={() => {
              setFilterType("all");
              setSelectedBrand("All");
            }}
          >
            {t("search.resetFilters")}
          </button>
        </div>
      ) : (
        <>
          <div className="warda-shop-grid">
            {results.slice(0, visibleLimit).map((perfume) => {
              const isAdded = Boolean(addedIds[perfume.id]);
              const defaultOpt = getDefaultPerfumeVolumeOption(perfume);
              const isSample = defaultOpt.isSecondLargest && defaultOpt.isSample;
              const productUrl = defaultOpt.isSecondLargest
                ? (isSample ? `${getPerfumeUrl(perfume)}?sample=${defaultOpt.key}` : `${getPerfumeUrl(perfume)}?size=${defaultOpt.key}`)
                : getPerfumeUrl(perfume);
              const displayPrice = getDefaultCatalogPrice(perfume, language);
              const displayVolume = defaultOpt.isSecondLargest
                ? formatVolume(defaultOpt.ml || defaultOpt.labelEn, language)
                : formatVolume(perfume.volume ? perfume.volume.split("/")[0].trim() : "", language);
              return (
                <OrnateCard
                  key={perfume.id}
                  className="warda-perfume-card"
                  onMouseEnter={() => {
                    if (perfume?.isLight) getPerfumeDetailsById(perfume.id).catch(() => {});
                  }}
                  onPointerDown={() => {
                    if (perfume?.isLight) getPerfumeDetailsById(perfume.id).catch(() => {});
                  }}
                  onClick={() => {
                    const scrollKey = `warda_scroll_${window.location.pathname}${window.location.search}`;
                    sessionStorage.setItem(scrollKey, String(window.scrollY));
                    navigate(productUrl);
                  }}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === "Enter") {
                      const scrollKey = `warda_scroll_${window.location.pathname}${window.location.search}`;
                      sessionStorage.setItem(scrollKey, String(window.scrollY));
                      navigate(productUrl);
                    }
                  }}
                >
                  <FavoriteButton
                    perfume={{ ...perfume, price: displayPrice, link: productUrl }}
                    className="warda-fav-btn--card"
                  />
                  <PerfumeCardMedia
                    src={perfume.image}
                    alt={perfume.name}
                    onMissingImage={() =>
                      setAllPerfumes((prev) =>
                        prev.filter((item) => String(item.id) !== String(perfume.id)),
                      )
                    }
                  >
                    <span className="warda-perfume-card__aura" />
                    <span className="warda-perfume-card__sheen" />
                  </PerfumeCardMedia>

                  <div className="warda-perfume-card__info">
                    <h3
                      className="warda-perfume-card__title"
                      title={perfume.name}
                    >
                      {perfume.name}
                    </h3>
                    <p className="warda-perfume-card__notes">
                      {perfume.brand || "Al-Warda"}
                      {displayVolume && (
                        <span style={{ marginLeft: "0.4rem", opacity: 0.75, fontSize: "0.8rem" }}>
                          · {displayVolume}
                        </span>
                      )}
                    </p>
                    <div className="warda-perfume-card__price">
                      <CouponPrice price={displayPrice} />
                      <QogitaPriceBadge perfume={perfume} variant="card" />
                    </div>
                  </div>

                  <div className="warda-perfume-card__action">
                    {(() => {
                      const inCart = isInCart(perfume, isSample ? defaultOpt.key : "full");
                      return (
                        <button
                          type="button"
                          className={`warda-btn warda-btn--card ${inCart ? "warda-btn--in-cart" : isAdded ? "warda-btn--added" : ""}`}
                          onClick={(e) => handleAddToCart(perfume, e)}
                          aria-label={inCart ? t("featured.remove") : `Add ${perfume.name} to cart`}
                          title={inCart ? t("featured.remove") : undefined}
                        >
                          {inCart ? (
                            <>
                              <span className="warda-btn__text-normal">{t("featured.inBag")}</span>
                              <span className="warda-btn__text-hover">{t("featured.remove")}</span>
                            </>
                          ) : isAdded ? (
                            t("featured.added")
                          ) : (
                            t("featured.addToCart")
                          )}
                        </button>
                      );
                    })()}
                  </div>
                </OrnateCard>
              );
            })}
          </div>

          {/* Sentinel & Animated Loader for 21-item infinite pagination */}
          {visibleLimit < results.length && (
            <div
              ref={sentinelRef}
              className="warda-load-more-section"
            >
              {isLoadingMore ? (
                <div className="warda-load-more-loader" aria-live="polite">
                  <div className="warda-gold-spinner">
                    <div className="warda-spinner-ring" />
                    <div className="warda-spinner-gem" />
                  </div>
                  <span className="warda-loader-text">
                    {t("search.loadingMore")}
                  </span>
                </div>
              ) : (
                <button
                  type="button"
                  className="warda-btn warda-btn--more"
                  onClick={loadMoreItems}
                >
                  {`✦ ${t("featured.loadMore")} (${visibleLimit} / ${results.length}) ✦`}
                </button>
              )}
            </div>
          )}
        </>
      )}
    </section>
  );
}
