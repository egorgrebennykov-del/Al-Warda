import { useEffect, useState } from "react";
import { Link } from "react-router";
import {
  getCart,
  removeFromCart,
  updateQuantity,
  resolveLiveCartItems,
} from "../../../utils/cart";
import {
  getPerfumes,
  getCachedPerfumes,
  loadPublicMarketPrices,
} from "../../../utils/perfumes";
import { useLanguage } from "../../context/languageContext";
import { useCurrency } from "../../context/currencyContext";
import { useAuth } from "../../context/AuthContext";
import CouponPrice from "../common/CouponPrice";
import "./Cart.css";

function formatPerfumeCount(count, language = "ru") {
  const n = Math.abs(Number(count) || 0);
  if (language === "ru") {
    const mod100 = n % 100;
    const mod10 = n % 10;
    if (mod100 >= 11 && mod100 <= 19) return `${n} парфюмов`;
    if (mod10 === 1) return `${n} парфюм`;
    if (mod10 >= 2 && mod10 <= 4) return `${n} парфюма`;
    return `${n} парфюмов`;
  }
  if (language === "bg") {
    return `${n} ${n === 1 ? "парфюм" : "парфюма"}`;
  }
  if (language === "hu") {
    return `${n} parfüm`;
  }
  if (language === "el") {
    return `${n} ${n === 1 ? "άρωμα" : "αρώματα"}`;
  }
  if (language === "ro") {
    return `${n} ${n === 1 ? "parfum" : "parfumuri"}`;
  }
  return `${n} ${n === 1 ? "perfume" : "perfumes"}`;
}

const OUT_OF_STOCK_LABEL = {
  ru: "Нет в наличии",
  bg: "Няма в наличност",
  en: "Out of stock",
  ro: "Stoc epuizat",
  el: "Εξαντλημένο",
  hu: "Elfogyott",
};

function getOutOfStockLabel(language = "en") {
  const key = String(language || "en").toLowerCase().slice(0, 2);
  return OUT_OF_STOCK_LABEL[key] || OUT_OF_STOCK_LABEL.en;
}

export default function Cart() {
  const { language, t } = useLanguage();
  const { formatPrice } = useCurrency();
  const { user } = useAuth();
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const loadItems = async () => {
    try {
      setLoading(true);
      const [rows, catalog] = await Promise.all([
        getCart(user?.id),
        (async () => {
          await loadPublicMarketPrices().catch(() => {});
          const cached = getCachedPerfumes();
          if (Array.isArray(cached) && cached.length > 0) return cached;
          return getPerfumes().catch(() => []);
        })(),
      ]);
      setItems(resolveLiveCartItems(rows, catalog, language));
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadItems();
    const onUpdated = () => loadItems();
    window.addEventListener("alwarda-cart-updated", onUpdated);
    return () => window.removeEventListener("alwarda-cart-updated", onUpdated);
  }, [user?.id]);

  const handleRemove = async (id) => {
    setError("");
    try {
      await removeFromCart(id, user?.id);
      setItems((current) => current.filter((item) => item.id !== id));
    } catch (err) {
      setError(err.message);
    }
  };

  const handleQty = async (itemId, newQty) => {
    if (newQty < 1) return;
    try {
      await updateQuantity(itemId, newQty, user?.id);
      setItems((current) =>
        current.map((item) =>
          item.id === itemId ? { ...item, quantity: newQty } : item,
        ),
      );
    } catch (err) {
      setError(err.message);
    }
  };

  const availableItems = items.filter((item) => !item.isUnavailable);

  const totalItems = items.reduce(
    (total, item) => total + Math.max(1, Number(item.quantity) || 1),
    0,
  );

  const totalPrice = availableItems.reduce((total, item) => {
    const qty = Math.max(1, Number(item.quantity) || 1);
    const p = Number(item.price) || 0;
    return total + p * qty;
  }, 0);

  const outOfStockLabel = getOutOfStockLabel(language);

  return (
    <section className="cart section container warda-cart-page">
      <div className="cart__inner">
        <header className="cart__heading">
          <h1 className="cart__title">{t("cart.yourBag")}</h1>
          <p className="cart__count">
            {loading
              ? t("cart.loading")
              : formatPerfumeCount(totalItems, language)}
          </p>
        </header>

        {error && (
          <p className="cart__error" role="alert">
            {error}
          </p>
        )}

        {loading ? (
          <div className="cart__loading" />
        ) : items.length === 0 ? (
          <div className="cart__empty">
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
              <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
              <line x1="3" y1="6" x2="21" y2="6" />
              <path d="M16 10a4 4 0 0 1-8 0" />
            </svg>
            <p className="cart__empty-text">{t("cart.bagEmpty")}</p>
            <Link to="/featured" className="cart__checkout-btn cart__checkout-btn--compact">
              {t("cart.explore")}
            </Link>
          </div>
        ) : (
          <div className="cart__list">
            {items.map((item) => {
              const quantity = Math.max(1, Number(item.quantity) || 1);
              const unitPrice = Number(item.price) || 0;
              const unavailable = Boolean(item.isUnavailable);
              return (
                <article
                  className={`cart__item ${unavailable ? "cart__item--unavailable" : ""}`}
                  key={item.id}
                >
                  <Link
                    className="cart__book-link"
                    to={item.link || `/book/${item.perfume_id || "raghba"}`}
                  >
                    <div className="cart__image-wrap">
                      {item.image && (
                        <img
                          className="cart__image"
                          src={item.image}
                          alt={item.title || ""}
                          onError={(e) => {
                            e.currentTarget.hidden = true;
                          }}
                        />
                      )}
                    </div>
                    <span className="cart__book-info">
                      <strong className="cart__item-title">{item.title}</strong>
                      {unavailable && (
                        <span className="cart__out-of-stock-badge">
                          {outOfStockLabel}
                        </span>
                      )}
                    </span>
                  </Link>

                  <button
                    className="cart__remove"
                    type="button"
                    aria-label="Remove item"
                    onClick={() => handleRemove(item.id)}
                  >
                    <svg
                      width="18"
                      height="18"
                      viewBox="0 0 24 24"
                      fill="none"
                      stroke="currentColor"
                      strokeWidth="1.8"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                      aria-hidden="true"
                    >
                      <polyline points="3 6 5 6 21 6" />
                      <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
                      <path d="M10 11v6" />
                      <path d="M14 11v6" />
                      <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
                    </svg>
                  </button>

                  <div className="cart__quantity" aria-label="Quantity">
                    <button
                      type="button"
                      aria-label="Decrease quantity"
                      disabled={unavailable || quantity <= 1}
                      onClick={() => handleQty(item.id, quantity - 1)}
                    >
                      −
                    </button>
                    <span className="cart__qty-val">{quantity}</span>
                    <button
                      type="button"
                      aria-label="Increase quantity"
                      disabled={unavailable}
                      onClick={() => handleQty(item.id, quantity + 1)}
                    >
                      +
                    </button>
                  </div>

                  <div className="cart__price-block">
                    <strong className="cart__price">
                      {unavailable ? outOfStockLabel : <CouponPrice price={unitPrice * quantity} />}
                    </strong>
                    {!unavailable && quantity > 1 && (
                      <small className="cart__unit-price">
                        <CouponPrice price={unitPrice} showBadge={false} /> {t("cart.eachItem")}
                      </small>
                    )}
                  </div>
                </article>
              );
            })}

            <div className="cart__summary">
              <div className="cart__summary-total-row">
                <span className="cart__summary-label">
                  {t("cart.totalAmount")}
                </span>
                <strong className="cart__summary-amount">
                  <CouponPrice price={totalPrice} />
                </strong>
              </div>
              {availableItems.length > 0 ? (
                <Link to="/checkout" className="cart__checkout-btn">
                  <svg
                    width="18"
                    height="18"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    aria-hidden="true"
                  >
                    <path d="M6 2 3 6v14a2 2 0 0 0 2 2h14a2 2 0 0 0 2-2V6l-3-4z" />
                    <line x1="3" y1="6" x2="21" y2="6" />
                    <path d="M16 10a4 4 0 0 1-8 0" />
                  </svg>
                  <span>{t("cart.checkoutBtn")}</span>
                </Link>
              ) : (
                <button
                  type="button"
                  className="cart__checkout-btn cart__checkout-btn--disabled"
                  disabled
                >
                  <span>{outOfStockLabel}</span>
                </button>
              )}
            </div>
          </div>
        )}
      </div>
    </section>
  );
}
