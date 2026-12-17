import { useCurrency } from "../../context/currencyContext";
import { useLanguage } from "../../context/languageContext";
import { useUserCoupons } from "../../context/UserCouponsContext";
import "./CouponPrice.css";

const BADGE_LABEL = {
  ru: "Купоны применены",
  en: "Coupons applied",
  bg: "Приложени купони",
  ro: "Cupoane aplicate",
  el: "Εφαρμόστηκαν κουπόνια",
  hu: "Kuponok alkalmazva",
};

export default function CouponPrice({ price, showBadge = true, className = "" }) {
  const { formatPrice } = useCurrency();
  const { language } = useLanguage();
  const { getDiscountedPrice } = useUserCoupons();

  const { originalPrice, finalPrice, hasDiscount } = getDiscountedPrice(price);
  if (!hasDiscount) {
    return <span className={className}>{formatPrice(originalPrice)}</span>;
  }

  const badgeText = BADGE_LABEL[language] || BADGE_LABEL.ru;

  return (
    <span className={`warda-coupon-price ${className}`.trim()}>
      <span className="warda-coupon-price__row">
        <span className="warda-coupon-price__old">{formatPrice(originalPrice)}</span>
        <span className="warda-coupon-price__new">{formatPrice(finalPrice)}</span>
      </span>
      {showBadge && <span className="warda-coupon-price__badge">{badgeText}</span>}
    </span>
  );
}
