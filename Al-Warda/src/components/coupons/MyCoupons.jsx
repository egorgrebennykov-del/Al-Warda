import { useEffect, useState } from "react";
import { Link } from "react-router";
import { useLanguage } from "../../context/languageContext";
import { useUserCoupons } from "../../context/UserCouponsContext";
import { isWheelCoupon } from "../../../utils/fortuneWheel";
import "./MyCoupons.css";

const COPY = {
  ru: {
    title: "Мои купоны",
    subtitle: "Персональные скидки вашего аккаунта. Активные купоны автоматически отображаются в ценах и включаются при оформлении заказа.",
    empty: "У вас пока нет персональных купонов.",
    goShop: "Перейти в каталог",
    active: "Активен",
    used: "Использован",
    expired: "Истёк",
    scheduled: "Скоро",
    timeLeft: "До окончания:",
    wheelNote: "Выдан по акции «Колесо фортуны» (срок действия — 24 часа с момента выдачи).",
    copy: "Копировать",
    copied: "Скопировано",
    useInCheckout: "Оформить заказ со скидкой",
  },
  en: {
    title: "My Coupons",
    subtitle: "Your personal account discounts. Active coupons automatically adjust store prices and apply at checkout.",
    empty: "You do not have any personal coupons yet.",
    goShop: "Browse Catalog",
    active: "Active",
    used: "Used",
    expired: "Expired",
    scheduled: "Scheduled",
    timeLeft: "Expires in:",
    wheelNote: "Issued via the Golden Fortune Wheel promotion (valid for 24 hours from issuance).",
    copy: "Copy",
    copied: "Copied",
    useInCheckout: "Go to Catalog",
  },
  bg: {
    title: "Моите купони",
    subtitle: "Лични отстъпки за вашия профил. Активните купони се прилагат автоматично към цените и при поръчка.",
    empty: "Все още нямате лични купони.",
    goShop: "Към каталога",
    active: "Активен",
    used: "Използван",
    expired: "Изтекъл",
    scheduled: "Скоро",
    timeLeft: "Оставащо време:",
    wheelNote: "Издаден от Колелото на Късмета (валиден 24 часа от издаването).",
    copy: "Копирай",
    copied: "Копирано",
    useInCheckout: "Към каталога",
  },
  ro: {
    title: "Cupoanele mele",
    subtitle: "Reduceri personale ale contului tău. Cupoanele active se aplică automat prețurilor și la finalizarea comenzii.",
    empty: "Nu ai încă cupoane personale.",
    goShop: "Vezi catalogul",
    active: "Activ",
    used: "Utilizat",
    expired: "Expirat",
    scheduled: "Programat",
    timeLeft: "Expiră în:",
    wheelNote: "Emis prin Roata Norocului (valabil 24 de ore de la emitere).",
    copy: "Copiază",
    copied: "Copiat",
    useInCheckout: "Cumpără acum",
  },
  el: {
    title: "Τα κουπόνια μου",
    subtitle: "Προσωπικές εκπτώσεις του λογαριασμού σας. Τα ενεργά κουπόνια εφαρμόζονται αυτόματα στις τιμές και στο ταμείο.",
    empty: "Δεν έχετε ακόμα προσωπικά κουπόνια.",
    goShop: "Περιήγηση στον κατάλογο",
    active: "Ενεργό",
    used: "Χρησιμοποιημένο",
    expired: "Ληγμένο",
    scheduled: "Προσεχώς",
    timeLeft: "Λήγει σε:",
    wheelNote: "Εκδόθηκε από τον Τροχό της Τύχης (ισχύει για 24 ώρες από την έκδοση).",
    copy: "Αντιγραφή",
    copied: "Αντιγράφηκε",
    useInCheckout: "Μετάβαση στον κατάλογο",
  },
  hu: {
    title: "Kuponjaim",
    subtitle: "Személyes fiókkedvezményei. Az aktív kuponok automatikusan megjelennek az árakban és a pénztárnál.",
    empty: "Még nincsenek személyes kuponjai.",
    goShop: "Katalógus megtekintése",
    active: "Aktív",
    used: "Felhasználva",
    expired: "Lejárt",
    scheduled: "Hamarosan",
    timeLeft: "Hátralévő idő:",
    wheelNote: "A Szerencsekerék promócióval kiállítva (a kiállítástól számított 24 óráig érvényes).",
    copy: "Másolás",
    copied: "Másolva",
    useInCheckout: "Vásárlás most",
  },
};

function formatCountdown(endsAt, nowMs, language) {
  if (!endsAt) return null;
  const diff = Math.max(0, new Date(endsAt).getTime() - nowMs);
  const totalSec = Math.floor(diff / 1000);
  const hours = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  const pad = (n) => String(n).padStart(2, "0");
  if (language === "ru") {
    return `${hours}ч ${pad(mins)}м ${pad(secs)}с`;
  }
  return `${hours}h ${pad(mins)}m ${pad(secs)}s`;
}

function formatCouponDiscount(coupon) {
  const act = coupon?.action || {};
  if (act.type === "percent") return `−${Number(act.percent) || 0}%`;
  if (act.type === "fixed") return `−€${Number(act.amount || 0).toFixed(2)}`;
  if (act.type === "free_shipping") return "FREE SHIPPING";
  return coupon?.name || coupon?.code || "";
}

export default function MyCoupons() {
  const { language } = useLanguage();
  const { coupons, loading, refreshCoupons } = useUserCoupons();
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [copiedId, setCopiedId] = useState(null);

  const copy = COPY[language] || COPY.ru;

  useEffect(() => {
    refreshCoupons();
  }, [refreshCoupons]);

  useEffect(() => {
    const id = setInterval(() => setNowMs(Date.now()), 1000);
    return () => clearInterval(id);
  }, []);

  const handleCopy = async (coupon) => {
    try {
      await navigator.clipboard.writeText(coupon.code);
      setCopiedId(coupon.id);
      setTimeout(() => setCopiedId((prev) => (prev === coupon.id ? null : prev)), 1800);
    } catch {}
  };

  return (
    <section className="my-coupons container">
      <div className="my-coupons__header">
        <div>
          <h1 className="my-coupons__title">{copy.title}</h1>
          <p className="my-coupons__subtitle">{copy.subtitle}</p>
        </div>
        <Link to="/featured" className="my-coupons__cta">
          {copy.goShop}
        </Link>
      </div>

      {loading && coupons.length === 0 ? (
        <div className="my-coupons__empty">...</div>
      ) : coupons.length === 0 ? (
        <div className="my-coupons__empty">
          <p>{copy.empty}</p>
          <Link to="/featured" className="my-coupons__cta">
            {copy.goShop}
          </Link>
        </div>
      ) : (
        <div className="my-coupons__grid">
          {coupons.map((coupon) => {
            const isActive = coupon.status === "active";
            const statusLabel = copy[coupon.status] || copy.expired;
            const countdown = coupon.ends_at ? formatCountdown(coupon.ends_at, nowMs, language) : null;
            return (
              <article
                key={coupon.id}
                className={`my-coupons__card ${!isActive ? "my-coupons__card--inactive" : ""}`}
              >
                <div className="my-coupons__top">
                  <span className="my-coupons__discount">{formatCouponDiscount(coupon)}</span>
                  <span className={`my-coupons__status my-coupons__status--${coupon.status}`}>
                    {statusLabel}
                  </span>
                </div>

                {coupon.name && <h2 className="my-coupons__name">{coupon.name}</h2>}

                <div className="my-coupons__code-row">
                  <span className="my-coupons__code">{coupon.code}</span>
                  <button
                    type="button"
                    className="my-coupons__copy-btn"
                    onClick={() => handleCopy(coupon)}
                  >
                    {copiedId === coupon.id ? copy.copied : copy.copy}
                  </button>
                </div>

                {countdown && isActive && (
                  <div className="my-coupons__timer">
                    <span>{copy.timeLeft}</span>
                    <span className="my-coupons__timer-val">{countdown}</span>
                  </div>
                )}

                {isWheelCoupon(coupon) && (
                  <p className="my-coupons__note">{copy.wheelNote}</p>
                )}
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}
