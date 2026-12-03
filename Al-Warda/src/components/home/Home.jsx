import { lazy, Suspense, useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router";
import {
  getCategories,
  getPerfumeUrl,
  getDefaultPerfumeVolumeOption,
  INITIAL_BEST_SELLERS,
  getDefaultCatalogPrice,
  loadPublicMarketPrices,
} from "../../../utils/perfumesLite";
import { addToCart } from "../../../utils/cart";
import { useCartState } from "../../hooks/useCartState";
import { useLanguage } from "../../context/languageContext";
import { useCurrency } from "../../context/currencyContext";
import { getLocalizedCategory, formatVolume } from "../../utils/localization";
import { OrnateCard, SectionDivider } from "../common/OrnateCard";
import LargeAnnouncementRoulette from "../announcements/LargeAnnouncementRoulette";
import { fetchActiveAnnouncements } from "../../../utils/announcements";
import PerfumeCardMedia from "../common/PerfumeCardMedia";
import QogitaPriceBadge from "../common/QogitaPriceBadge";
import CriticalIcon from "../common/CriticalIcon";
import PreLaunchNotify from "../legal/PreLaunchNotify";
import "./Home.css";
import "../common/ProductCardImages.css";

const CategoryCinematicMotion = lazy(() => import("./CategoryCinematicMotion"));

export default function Home() {
  const navigate = useNavigate();
  const { language, t } = useLanguage();
  const { formatPrice } = useCurrency();
  const { isInCart, toggleCart } = useCartState();
  const [bestSellers, setBestSellers] = useState(INITIAL_BEST_SELLERS);
  const [homeSets, setHomeSets] = useState([]);
  const [categories] = useState(() => getCategories());
  const [largeAnnouncements, setLargeAnnouncements] = useState(() => {
    if (
      typeof window !== "undefined" &&
      Array.isArray(window.__WARDA_INITIAL_ANNOUNCEMENTS__)
    ) {
      return window.__WARDA_INITIAL_ANNOUNCEMENTS__.filter(
        (item) => item && item.type === "large",
      );
    }
    return [];
  });
  const [addedIds, setAddedIds] = useState({});
  const [enableCinematicMotion, setEnableCinematicMotion] = useState(false);

  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      window.innerWidth > 768 &&
      window.matchMedia("(hover: hover) and (pointer: fine)").matches &&
      !window.matchMedia("(prefers-reduced-motion: reduce)").matches
    ) {
      setEnableCinematicMotion(true);
    }
  }, []);

  const carouselRef = useRef(null);
  const [canScrollLeft, setCanScrollLeft] = useState(false);
  const [canScrollRight, setCanScrollRight] = useState(true);

  const [, setMarketPricesTick] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let idleId = null;
    let timerId = null;
    const run = () => {
      if (cancelled) return;
      loadPublicMarketPrices().then(() => {
        if (!cancelled) setMarketPricesTick((v) => v + 1);
      });
    };
    if (typeof window !== "undefined" && typeof window.requestIdleCallback === "function") {
      idleId = window.requestIdleCallback(run, { timeout: 3000 });
    } else {
      timerId = setTimeout(run, 1500);
    }
    return () => {
      cancelled = true;
      if (idleId !== null && typeof window !== "undefined" && typeof window.cancelIdleCallback === "function") {
        window.cancelIdleCallback(idleId);
      }
      if (timerId !== null) clearTimeout(timerId);
    };
  }, []);

  useEffect(() => {
    if (
      typeof window !== "undefined" &&
      Array.isArray(window.__WARDA_INITIAL_ANNOUNCEMENTS__)
    ) {
      return;
    }
    let cancelled = false;
    fetchActiveAnnouncements()
      .then((items) => {
        if (!cancelled && Array.isArray(items)) {
          const largeOnly = items.filter((item) => item && item.type === "large");
          setLargeAnnouncements(largeOnly);
        }
      })
      .catch((err) => console.warn("Could not load large announcements:", err));

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    let idleId = null;
    let timeoutId = null;

    const fetchBestSellers = async () => {
      if (cancelled) return;
      try {
        const mod = await import("../../../utils/perfumes");
        if (cancelled) return;
        const [items, allItems] = await Promise.all([
          mod?.getBestSellerPerfumes ? mod.getBestSellerPerfumes() : Promise.resolve([]),
          mod?.getPerfumes ? mod.getPerfumes() : Promise.resolve([]),
        ]);
        if (!cancelled && Array.isArray(items) && items.length > 0) {
          const isThreeCol =
            typeof window !== "undefined" &&
            window.innerWidth > 768 &&
            window.innerWidth <= 1100;
          setBestSellers(items.slice(0, isThreeCol ? 3 : 5));
        }
        if (!cancelled && Array.isArray(allItems) && allItems.length > 0 && mod?.isPerfumeSet) {
          const filteredSets = allItems.filter(
            (item) =>
              item &&
              item.inStock !== false &&
              mod.isPerfumeSet(item) &&
              (!mod.hasCompletedGeneratedImage || mod.hasCompletedGeneratedImage(item))
          );
          if (filteredSets.length > 0) {
            setHomeSets(filteredSets.slice(0, 5));
          }
        }
      } catch (err) {
        console.warn("Could not load bestsellers and sets:", err);
      }
    };

    let triggered = false;
    const startIdleFetch = () => {
      if (cancelled || triggered) return;
      triggered = true;
      if (typeof window !== "undefined") {
        window.removeEventListener("pointerdown", startIdleFetch);
        window.removeEventListener("keydown", startIdleFetch);
        window.removeEventListener("scroll", startIdleFetch);
      }
      if (typeof window !== "undefined" && typeof window.requestIdleCallback === "function") {
        idleId = window.requestIdleCallback(() => {
          fetchBestSellers();
        }, { timeout: 2500 });
      } else {
        timeoutId = setTimeout(fetchBestSellers, 400);
      }
    };

    if (typeof window !== "undefined") {
      window.addEventListener("pointerdown", startIdleFetch, { once: true, passive: true });
      window.addEventListener("keydown", startIdleFetch, { once: true, passive: true });
      window.addEventListener("scroll", startIdleFetch, { once: true, passive: true });
    }
    timeoutId = setTimeout(startIdleFetch, 8000);

  return () => {
      cancelled = true;
      if (typeof window !== "undefined") {
        window.removeEventListener("pointerdown", startIdleFetch);
        window.removeEventListener("keydown", startIdleFetch);
        window.removeEventListener("scroll", startIdleFetch);
      }
      if (idleId !== null && typeof window !== "undefined" && typeof window.cancelIdleCallback === "function") {
        window.cancelIdleCallback(idleId);
      }
      if (timeoutId !== null) {
        clearTimeout(timeoutId);
      }
    };
  }, []);

  useEffect(() => {
    const el = carouselRef.current;
    if (!el) return;
    let frame = 0;
    const checkScroll = () => {
      frame = 0;
      setCanScrollLeft(el.scrollLeft > 10);
      setCanScrollRight(el.scrollLeft + el.clientWidth < el.scrollWidth - 10);
    };
    const scheduleCheck = () => {
      if (!frame) frame = window.requestAnimationFrame(checkScroll);
    };
    checkScroll();
    el.addEventListener("scroll", scheduleCheck, { passive: true });
    window.addEventListener("resize", scheduleCheck);

    const handleWindowScroll = () => {
      const slides = el.querySelectorAll(".warda-cat-slide");
      slides.forEach((slide) => {
        slide.style.setProperty("--tilt-x", "0deg");
        slide.style.setProperty("--tilt-y", "0deg");
      });
    };
    window.addEventListener("scroll", handleWindowScroll, { passive: true });

  return () => {
      el.removeEventListener("scroll", scheduleCheck);
      window.removeEventListener("resize", scheduleCheck);
      window.removeEventListener("scroll", handleWindowScroll);
      if (frame) window.cancelAnimationFrame(frame);
    };
  }, [categories]);

  const scrollCarousel = (direction) => {
    const el = carouselRef.current;
    if (!el) return;
    // Scroll exactly 3 slides at a time
    const scrollAmount = el.clientWidth;
    el.scrollBy({
      left: direction === "left" ? -scrollAmount : scrollAmount,
      behavior: window.matchMedia("(prefers-reduced-motion: reduce)").matches ? "instant" : "smooth",
    });
  };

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

  const handleCategoryClick = (categoryId) => {
    navigate(`/featured?category=${encodeURIComponent(categoryId)}`);
  };

  const tiltRafRef = useRef(0);

  const handleCardMouseMove = (e) => {
    if (typeof window !== "undefined" && (window.innerWidth <= 768 || window.matchMedia("(hover: none)").matches)) return;
    const target = e.currentTarget;
    const clientX = e.clientX;
    const clientY = e.clientY;
    if (tiltRafRef.current) cancelAnimationFrame(tiltRafRef.current);
    tiltRafRef.current = requestAnimationFrame(() => {
      tiltRafRef.current = 0;
      if (!target || !target.isConnected) return;
      const rect = target.getBoundingClientRect();
      const x = clientX - rect.left - rect.width / 2;
      const y = clientY - rect.top - rect.height / 2;
      const rotateX = -(y / (rect.height / 2)) * 6.5;
      const rotateY = (x / (rect.width / 2)) * 6.5;
      target.style.setProperty("--tilt-x", `${rotateX.toFixed(2)}deg`);
      target.style.setProperty("--tilt-y", `${rotateY.toFixed(2)}deg`);
    });
  };

  const handleCardMouseLeave = (e) => {
    if (tiltRafRef.current) {
      cancelAnimationFrame(tiltRafRef.current);
      tiltRafRef.current = 0;
    }
    e.currentTarget.style.setProperty("--tilt-x", "0deg");
    e.currentTarget.style.setProperty("--tilt-y", "0deg");
  };

  const handleProductClick = (perfume) => {
    const scrollKey = `warda_scroll_${window.location.pathname}${window.location.search}`;
    sessionStorage.setItem(scrollKey, String(window.scrollY));
    const defaultOpt = getDefaultPerfumeVolumeOption(perfume);
    const isSample = defaultOpt.isSecondLargest && defaultOpt.isSample;
    const productUrl = defaultOpt.isSecondLargest
      ? (isSample ? `${getPerfumeUrl(perfume)}?sample=${defaultOpt.key}` : `${getPerfumeUrl(perfume)}?size=${defaultOpt.key}`)
      : getPerfumeUrl(perfume);
    navigate(productUrl);
  };

  const renderPerfumeCard = (perfume) => {
    const isAdded = Boolean(addedIds[perfume.id]);
    const defaultOpt = getDefaultPerfumeVolumeOption(perfume);
    const isSample = defaultOpt.isSecondLargest && defaultOpt.isSample;
    const displayPrice = getDefaultCatalogPrice(perfume, language);
    const displayVolume = defaultOpt.isSecondLargest
      ? formatVolume(defaultOpt.ml || defaultOpt.labelEn, language)
      : formatVolume(perfume.volume ? perfume.volume.split("/")[0].trim() : "", language);
    const inCart = isInCart(perfume, isSample ? defaultOpt.key : "full");
    const productUrl = defaultOpt.isSecondLargest
      ? (isSample ? `${getPerfumeUrl(perfume)}?sample=${defaultOpt.key}` : `${getPerfumeUrl(perfume)}?size=${defaultOpt.key}`)
      : getPerfumeUrl(perfume);
    const cartBtnLabel = inCart
      ? `${t("featured.inBag")} (${t("featured.remove")}) — ${perfume.name}`
      : isAdded
        ? `${t("featured.added")} — ${perfume.name}`
        : `${t("featured.addToCart")} — ${perfume.name}`;

    return (
      <OrnateCard
        key={perfume.id}
        className="warda-perfume-card"
        onClick={(e) => {
          if (e.target.closest("a, button")) return;
          handleProductClick(perfume);
        }}
      >
        <Link
          to={productUrl}
          className="warda-perfume-card__media-link"
          tabIndex={-1}
          aria-hidden="true"
        >
          <PerfumeCardMedia src={perfume.image} alt="" />
        </Link>

        <div className="warda-perfume-card__info">
          <h3 className="warda-perfume-card__title">
            <Link
              to={productUrl}
              className="warda-perfume-card__title-link"
              onClick={() => {
                const scrollKey = `warda_scroll_${window.location.pathname}${window.location.search}`;
                sessionStorage.setItem(scrollKey, String(window.scrollY));
              }}
            >
              {perfume.name}
            </Link>
          </h3>
          <p className="warda-perfume-card__notes">
            {perfume.brand}
            {displayVolume && (
              <span style={{ marginLeft: "0.4rem", opacity: 0.75, fontSize: "0.8rem" }}>
                · {displayVolume}
              </span>
            )}
          </p>
          <div className="warda-perfume-card__price">
            <span>{formatPrice(displayPrice)}</span>
            <QogitaPriceBadge perfume={perfume} variant="card" />
          </div>
        </div>

        <div className="warda-perfume-card__action">
          <button
            type="button"
            className={`warda-btn warda-btn--card ${inCart ? "warda-btn--in-cart" : isAdded ? "warda-btn--added" : ""}`}
            onClick={(e) => handleAddToCart(perfume, e)}
            aria-label={cartBtnLabel}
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
        </div>
      </OrnateCard>
    );
  };

  return (
    <div className="warda-home">
      {/* 1. HERO SECTION */}
      <section className="warda-hero">
        <div className="warda-hero__content">
          <h1 className="warda-hero__title">
            Al-Warda
          </h1>
          <p className="warda-hero__subtitle">
            {t("home.heroSubtitle")}
          </p>
          <div className="warda-hero__action">
            <Link to="/featured" className="warda-btn warda-btn--hero">
              <span>{t("home.explore")}</span>
              <span className="warda-btn__arrow">→</span>
            </Link>
          </div>
        </div>

        <div className="warda-hero__visual">
          <div className="warda-hero__img-frame">
            <picture>
              <source
                media="(max-width: 768px)"
                srcSet="/assets/img/perfumes/al-warda-hero-mobile-20261129.webp"
                type="image/webp"
                width="472"
                height="1024"
              />
              <source
                media="(max-width: 768px)"
                srcSet="/assets/img/perfumes/al-warda-hero-mobile-20261129.jpg"
                type="image/jpeg"
                width="472"
                height="1024"
              />
              <source
                srcSet="/assets/img/perfumes/al-warda-hero-20261129.webp"
                type="image/webp"
              />
              <img
                src="/assets/img/perfumes/al-warda-hero-20261129.jpg"
                alt="Al-Warda Royal Fragrance"
                className="warda-hero__img"
                loading="eager"
                fetchPriority="high"
                decoding="async"
                width="1024"
                height="429"
              />
            </picture>
          </div>
        </div>
      </section>

      {/* 1.5. LARGE PROMOTIONAL ANNOUNCEMENT POSTERS ROULETTE */}
      {largeAnnouncements.length > 0 && (
        <section className="container" style={{ margin: "1.5rem auto 1rem auto" }}>
          <LargeAnnouncementRoulette items={largeAnnouncements} />
        </section>
      )}

      {/* 2. SECTION DIVIDER: SHOP BY CATEGORY */}
      <div className="container">
        <SectionDivider
          title={t("home.shopByCategory")}
          showMotif={true}
        />
      </div>

      {/* 3. CATEGORIES CAROUSEL - BRIGHT, FRAMELSS PHOTOS */}
      <section className="warda-categories-section container">
        <div className="warda-carousel-wrapper">
          {/* Carousel navigation buttons */}
          <button
            type="button"
            className={`warda-carousel-btn warda-carousel-btn--prev ${!canScrollLeft ? "warda-carousel-btn--disabled" : ""}`}
            onClick={() => scrollCarousel("left")}
            aria-label="Previous categories"
            disabled={!canScrollLeft}
          >
            <CriticalIcon name="arrow-left-s-line" />
          </button>

          <div className="warda-categories-carousel" ref={carouselRef}>
            {categories.map((cat) => {
              const catName = getLocalizedCategory(cat, language);
  return (
                <button
                  type="button"
                  key={cat.id}
                  className="warda-cat-slide"
                  onClick={() => handleCategoryClick(cat.id)}
                  onMouseMove={handleCardMouseMove}
                  onMouseLeave={handleCardMouseLeave}
                  aria-label={catName}
                >
                  <div className="warda-cat-slide__media">
                    {enableCinematicMotion && (
                      <Suspense fallback={null}>
                        <CategoryCinematicMotion categoryId={cat.id || cat.slug} layer="back" />
                      </Suspense>
                    )}
                    <img
                      src={cat.image}
                      alt=""
                      className="warda-cat-slide__img"
                      width="340"
                      height="284"
                      loading="lazy"
                      decoding="async"
                    />
                    {enableCinematicMotion && (
                      <Suspense fallback={null}>
                        <CategoryCinematicMotion categoryId={cat.id || cat.slug} layer="front" />
                      </Suspense>
                    )}
                  </div>
                  <div className="warda-cat-slide__info">
                    <span className="warda-cat-slide__title">{catName}</span>
                    <span className="warda-cat-slide__arrow" aria-hidden="true">→</span>
                  </div>
                </button>
              );
            })}
          </div>

          <button
            type="button"
            className={`warda-carousel-btn warda-carousel-btn--next ${!canScrollRight ? "warda-carousel-btn--disabled" : ""}`}
            onClick={() => scrollCarousel("right")}
            aria-label="Next categories"
            disabled={!canScrollRight}
          >
            <CriticalIcon name="arrow-right-s-line" />
          </button>
        </div>
      </section>

      {/* 4. SECTION DIVIDER: BEST SELLERS */}
      <div className="container">
        <SectionDivider
          title={t("home.bestSellers")}
          showMotif={true}
        />
      </div>

      {/* 5. BEST SELLERS GRID */}
      <section className="warda-bestsellers container">
        <div className="warda-bestsellers__grid">
          {bestSellers.map(renderPerfumeCard)}
        </div>
      </section>

      {/* 6. GIFT & DISCOVERY SETS */}
      {homeSets.length > 0 && (
        <>
          <div className="container">
            <SectionDivider
              title={t("home.sets")}
              showMotif={true}
            />
          </div>

          <section className="warda-bestsellers container">
            <div className="warda-bestsellers__grid">
              {homeSets.map(renderPerfumeCard)}
            </div>
            <div style={{ display: "flex", justifyContent: "center", marginTop: "2rem" }}>
              <Link to="/sets" className="warda-btn">
                <span>{t("home.viewAllSets")}</span>
                <span className="warda-btn__arrow">→</span>
              </Link>
            </div>
          </section>
        </>
      )}

      {/* 6.5. PRE-LAUNCH NOTIFICATION FORM */}
      <PreLaunchNotify />

      {/* 7. ANSWER-READY FAQ SECTION */}
      <div className="container">
        <SectionDivider
          title="Frequently Asked Questions"
          showMotif={true}
        />
      </div>
      <section className="warda-home-faq container" aria-labelledby="home-faq-heading">
        <h2 id="home-faq-heading" className="sr-only">
          Frequently Asked Questions about Al-Warda Parfumes
        </h2>
        <div className="warda-home-faq__grid">
          <details className="warda-home-faq__item" open>
            <summary className="warda-home-faq__question">
              Are all perfumes at Al-Warda 100% original?
            </summary>
            <p className="warda-home-faq__answer">
              Yes. Al-Warda Parfumes offers only original, factory-sealed full-size bottles, official brand discovery/gift sets, and official manufacturer samples. We never decant or rebottle fragrances.
            </p>
          </details>
          <details className="warda-home-faq__item">
            <summary className="warda-home-faq__question">
              Which Arabian perfume houses are available?
            </summary>
            <p className="warda-home-faq__answer">
              Our curated catalog features renowned Middle Eastern and niche houses including Lattafa, Armaf, Afnan, Rasasi, Al Haramain, Swiss Arabian, Ajmal, Amouage, and Maison Alhambra across oud, gourmand, floral, amber, and fresh scent families.
            </p>
          </details>
          <details className="warda-home-faq__item">
            <summary className="warda-home-faq__question">
              Where do you deliver and how do returns work?
            </summary>
            <p className="warda-home-faq__answer">
              We prepare deliveries in Bulgaria and across the European Union. Under EU consumer law, you have a 14-day right of withdrawal for unopened, factory-sealed fragrances. See our{" "}
              <Link to="/shipping" className="warda-home-faq__link">Shipping Policy</Link> and{" "}
              <Link to="/returns-refunds" className="warda-home-faq__link">Returns &amp; Refunds Policy</Link> for full details.
            </p>
          </details>
          <details className="warda-home-faq__item">
            <summary className="warda-home-faq__question">
              How can I choose the right fragrance notes?
            </summary>
            <p className="warda-home-faq__answer">
              Every product page lists verified top, heart, and base notes. You can filter the{" "}
              <Link to="/featured" className="warda-home-faq__link">full catalog</Link> by scent family, brand, or gender, or ask our perfume assistant Yasmin for tailored recommendations.
            </p>
          </details>
        </div>
      </section>
    </div>
  );
}
