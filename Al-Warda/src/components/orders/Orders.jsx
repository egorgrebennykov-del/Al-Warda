import { useEffect, useState } from "react";
import { Link, useLocation, useNavigate, useParams } from "react-router";
import { useAuth } from "../../context/AuthContext";
import {
  getCurrentOrders,
  getCompletedOrders,
  cancelOrder,
  updateOrderDelivery,
  normalizeOrderStatus,
} from "../../../utils/orders";
import BookImage from "../common/BookImage";
import decodeHtmlEntities from "../../../utils/decodeHtmlEntities";
import { useLanguage } from "../../context/languageContext";
import { useCurrency } from "../../context/currencyContext";
import { useConfirm } from "../../context/ConfirmContext";
import "./Orders.css";

const LOCALE_MAP = { ru: "ru-RU", en: "en-GB", hu: "hu-HU", bg: "bg-BG", el: "el-GR", ro: "ro-RO" };

const STATUS_LABELS = {
  ru: {
    pending: "Ожидает обработки",
    ordered: "Оформлен у поставщика",
    shipped: "Отправлен",
    delivered: "Доставлен",
    cancelled: "Отменён",
    processedNote:
      "Заказ уже передан в обработку у поставщика, поэтому стандартная отмена недоступна. Ваше законное право на возврат и отказ от дистанционной покупки сохраняется — ",
    returnsLink: "подробнее о возврате и возмещении",
  },
  bg: {
    pending: "Очаква обработка",
    ordered: "Поръчан при доставчик",
    shipped: "Изпратен",
    delivered: "Доставен",
    cancelled: "Отменен",
    processedNote:
      "Поръчката вече е подадена към доставчика и стандартното анулиране не е налично. Вашето законово право на отказ и връщане остава в сила — ",
    returnsLink: "условия за връщане и възстановяване",
  },
  en: {
    pending: "Pending",
    ordered: "Ordered",
    shipped: "Shipped",
    delivered: "Delivered",
    cancelled: "Cancelled",
    processedNote:
      "This order has already been placed with our supplier, so instant cancellation is no longer available. Your statutory right of withdrawal, return, and refund remains unaffected — ",
    returnsLink: "see Returns & Refunds",
  },
  ro: {
    pending: "În așteptare",
    ordered: "Comandat la furnizor",
    shipped: "Expediat",
    delivered: "Livrat",
    cancelled: "Anulat",
    processedNote:
      "Comanda a fost deja transmisă furnizorului, astfel încât anularea directă nu mai este disponibilă. Dreptul dvs. legal de retragere și retur rămâne neschimbat — ",
    returnsLink: "vezi Retururi și rambursări",
  },
  el: {
    pending: "Σε εκκρεμότητα",
    ordered: "Παραγγέλθηκε στον προμηθευτή",
    shipped: "Απεστάλη",
    delivered: "Παραδόθηκε",
    cancelled: "Ακυρώθηκε",
    processedNote:
      "Η παραγγελία έχει ήδη διαβιβαστεί στον προμηθευτή και η άμεση ακύρωση δεν είναι πλέον διαθέσιμη. Τα νόμιμα δικαιώματά σας υπαναχώρησης και επιστροφής παραμένουν ακέραια — ",
    returnsLink: "δείτε Επιστροφές & Χρηματικές Επιστροφές",
  },
  hu: {
    pending: "Feldolgozásra vár",
    ordered: "Megrendelve a beszállítónál",
    shipped: "Elküldve",
    delivered: "Kézbesítve",
    cancelled: "Törölve",
    processedNote:
      "A rendelést már továbbítottuk a beszállítónak, így az azonnali lemondás már nem érhető el. A törvényes elállási és visszaküldési joga változatlanul fennáll — ",
    returnsLink: "Visszaküldés és visszatérítés",
  },
};

const STATUS_META = {
  pending: { icon: "ri-time-line", mod: "in-progress" },
  ordered: { icon: "ri-shopping-bag-check-line", mod: "ordered" },
  shipped: { icon: "ri-truck-line", mod: "shipped" },
  delivered: { icon: "ri-checkbox-circle-fill", mod: "completed" },
  cancelled: { icon: "ri-close-circle-fill", mod: "cancelled" },
};

function formatPrice(price, currency, language) {
  const locale = LOCALE_MAP[language] || "en-GB";
  return new Intl.NumberFormat(locale, {
    style: "currency",
    currency: currency || "EUR",
    maximumFractionDigits: currency === "EUR" ? 2 : 0,
  }).format(price || 0);
}

function formatDate(dateString, language) {
  if (!dateString) return "";
  try {
    const locale = LOCALE_MAP[language] || "en-GB";
    return new Date(dateString).toLocaleDateString(locale, {
      year: "numeric",
      month: "long",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return dateString;
  }
}

export default function Orders({ defaultTab = "current" }) {
  const { language, t } = useLanguage();
  const { currency, formatPrice: currencyFormatPrice } = useCurrency();
  const formatPrice = (price) => currencyFormatPrice(price);
  const location = useLocation();
  const navigate = useNavigate();
  const { tab } = useParams();
  const { user, isLoggedIn: loggedIn } = useAuth();

  const isCompletedTab =
    tab === "completed" ||
    location.pathname.includes("/completed") ||
    defaultTab === "completed";
  const activeTab = isCompletedTab ? "completed" : "current";
  const highlightedOrderParam = new URLSearchParams(location.search).get("order") || "";

  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(loggedIn);
  const confirm = useConfirm();
  const [reloadKey, setReloadKey] = useState(0);
  const [actionMsg, setActionMsg] = useState(null);
  const [cancellingId, setCancellingId] = useState(null);
  const [editingOrder, setEditingOrder] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);
  const [editForm, setEditForm] = useState({
    recipientName: "",
    phone: "",
    street: "",
    city: "",
    postalCode: "",
    country: "",
  });

  useEffect(() => {
    if (!highlightedOrderParam || loading || orders.length === 0) return;
    const el = document.querySelector(`[data-order-number="${CSS.escape(highlightedOrderParam)}"]`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
  }, [highlightedOrderParam, loading, orders]);

  useEffect(() => {
    if (!loggedIn || !user?.id) return;
    let cancelled = false;

    const fetcher = isCompletedTab ? getCompletedOrders : getCurrentOrders;
    fetcher(user.id)
      .then((data) => {
        if (!cancelled) setOrders(data);
      })
      .catch(() => {
        if (!cancelled) setOrders([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [loggedIn, user?.id, isCompletedTab, reloadKey]);

  const showMsg = (type, text) => {
    setActionMsg({ type, text });
    window.setTimeout(() => setActionMsg(null), 5000);
  };

  const handleCancelOrder = async (order) => {
    if (cancellingId === order.id) return;
    const confirmMsg =
      language === "en"
        ? "Are you sure you want to cancel this order?"
        : t("orders.cancelConfirmMessage");
    const ok = await confirm({
      title: t("orders.cancelConfirmTitle"),
      message: confirmMsg,
      confirmText: t("orders.cancelOrder"),
      cancelText: t("confirm.cancel"),
      type: "danger",
    });
    if (!ok) return;
    setCancellingId(order.id);
    try {
      await cancelOrder(order.id);
      showMsg("success", t("orders.cancelSuccess"));
      setReloadKey((k) => k + 1);
    } catch (err) {
      showMsg("error", err?.message || t("orders.cancelError"));
    } finally {
      setCancellingId(null);
    }
  };

  const openEdit = (order) => {
    const address = order.content?.address || {};
    setEditForm({
      recipientName: address.recipientName || "",
      phone: address.phone || "",
      street: address.street || "",
      city: address.city || "",
      postalCode: address.postalCode || "",
      country: address.country || "",
    });
    setEditingOrder(order);
  };

  const handleSaveEdit = async (e) => {
    e.preventDefault();
    if (!editingOrder) return;
    setSavingEdit(true);
    try {
      await updateOrderDelivery(editingOrder.id, editForm);
      showMsg("success", t("orders.editSuccess"));
      setEditingOrder(null);
      setReloadKey((k) => k + 1);
    } catch (err) {
      showMsg("error", err?.message || t("orders.editError"));
    } finally {
      setSavingEdit(false);
    }
  };

  if (!loggedIn) {
    return (
      <section className="orders section container">
        <div className="orders__guest-card">
          <i className="ri-user-follow-line orders__guest-icon" />
          <h1 className="orders__title">{t("orders.title")}</h1>
          <p>{t("cart.guestDesc")}</p>
          <div className="orders__actions">
            <Link className="button" to={`/login?redirect=${encodeURIComponent(location.pathname + location.search)}`}>
              {t("auth.loginBtn")}
            </Link>
            <Link className="button button--ghost" to={`/sign-up?redirect=${encodeURIComponent(location.pathname + location.search)}`}>
              {t("auth.signUpBtn")}
            </Link>
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="orders section container">
      <div className="orders__header">
        <h1 className="orders__title">
          <i className="ri-shopping-bag-3-line" />
          {t("orders.title")}
        </h1>

        <div className="orders__tabs" role="tablist">
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "current"}
            className={`orders__tab ${activeTab === "current" ? "orders__tab--active" : ""}`}
            onClick={() => navigate("/orders/current")}
          >
            <i className="ri-time-line" />
            {t("orders.currentTab")}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={activeTab === "completed"}
            className={`orders__tab ${activeTab === "completed" ? "orders__tab--active" : ""}`}
            onClick={() => navigate("/orders/completed")}
          >
            <i className="ri-checkbox-circle-line" />
            {t("orders.completedTab")}
          </button>
        </div>
      </div>

      {loading ? (
        <div className="orders__loading-wrap">
          <div className="orders__spinner" />
          <p>{t("orders.loading")}</p>
        </div>
      ) : orders.length === 0 ? (
        <div className="orders__empty-card">
          <div className="orders__empty-icon-wrap">
            <i
              className={
                activeTab === "completed"
                  ? "ri-check-double-line"
                  : "ri-inbox-line"
              }
            />
          </div>
          <h2 className="orders__empty-title">
            {activeTab === "completed"
              ? t("orders.emptyCompleted")
              : t("orders.emptyCurrent")}
          </h2>
          <Link to="/featured" className="button">
            <i className="ri-book-open-line" />
            {t("orders.toCatalog")}
          </Link>
        </div>
      ) : (
        <div className="orders__list">
          {orders.map((order) => {
            const content = order.content || {};
            const items = Array.isArray(content.items) ? content.items : [];
            const address = content.address || {};
            const orderNum = content.orderNumber || order.id?.slice(0, 8);
            const orderStatus = normalizeOrderStatus(order.status);
            const isPending = orderStatus === "pending";
            const isOrderedOrLater =
              orderStatus === "ordered" ||
              orderStatus === "shipped" ||
              orderStatus === "delivered";
            const statusLabels = STATUS_LABELS[language] || STATUS_LABELS.en;
            const statusMeta = STATUS_META[orderStatus] || STATUS_META.pending;
            const deliveryType = String(
              content.delivery?.delivery_type || content.delivery_type || "",
            ).toLowerCase();
            const isPickupPoint =
              deliveryType === "office" || deliveryType === "locker";
            const isHighlighted =
              Boolean(highlightedOrderParam) &&
              (String(orderNum) === String(highlightedOrderParam) ||
                String(order.id) === String(highlightedOrderParam));

            return (
              <div
                className={`orders__card${isHighlighted ? " orders__card--highlighted" : ""}`}
                data-order-number={orderNum}
                key={order.id}
              >
                <div className="orders__card-header">
                  <div className="orders__meta-primary">
                    <span className="orders__number">
                      {t("orders.orderNumber")} <strong>#{orderNum}</strong>
                    </span>
                    <span className="orders__date">
                      {formatDate(order.created_at || content.createdAt, language)}
                    </span>
                  </div>

                  <div className="orders__status-wrap">
                    <span className={`orders__badge orders__badge--${statusMeta.mod}`}>
                      <i className={statusMeta.icon} />
                      {statusLabels[orderStatus] || orderStatus}
                    </span>
                  </div>
                </div>

                {items.length > 0 && (
                  <div className="orders__items-list">
                    {items.map((item, idx) => {
                      const itemTitle = item.title || item.name || "";
                      const unitPrice = Number(item.price ?? item.unitPriceEur ?? 0);
                      const lineTotal = Number(
                        item.lineTotalEur ?? unitPrice * (Number(item.quantity) || 1),
                      );
                      return (
                        <div className="orders__item" key={item.id || idx}>
                          <BookImage
                            className="orders__item-thumb"
                            src={item.image}
                            alt={itemTitle}
                          />
                          <div className="orders__item-info">
                            <span className="orders__item-title">
                              {decodeHtmlEntities(itemTitle)}
                            </span>
                            <span className="orders__item-qty">
                              {item.quantity} × {formatPrice(unitPrice, "EUR", language)}
                            </span>
                          </div>
                          <span className="orders__item-total">
                            {formatPrice(lineTotal, "EUR", language)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                <div className="orders__card-footer">
                  <div className="orders__address-block">
                    <span className="orders__address-label">
                      <i className="ri-map-pin-line" />
                      {t("orders.deliveryAddress")}:
                    </span>
                    <p className="orders__address-text">
                      {address.recipientName && (
                        <strong>{address.recipientName}, </strong>
                      )}
                      {address.street}, {address.city}
                      {address.country ? `, ${address.country}` : ""}
                      {address.postalCode ? ` (${address.postalCode})` : ""}
                      {address.phone && (
                        <span className="orders__address-phone">
                          {" · "}
                          <i className="ri-phone-line" /> {address.phone}
                        </span>
                      )}
                    </p>
                  </div>

                  <div className="orders__total-block">
                    <span className="orders__total-label">{t("orders.total")}:</span>
                    <strong className="orders__total-value">
                      {formatPrice(
                        content.priceSnapshot?.finalTotal ??
                          content.finalTotal ??
                          content.priceSnapshot?.itemsSubtotal ??
                          content.itemsSubtotal ??
                          0,
                        "EUR",
                        language,
                      )}
                    </strong>
                  </div>
                </div>

                {isPending && (
                  <div className="orders__card-actions">
                    <button
                      type="button"
                      className="orders__action-btn"
                      onClick={() => openEdit(order)}
                    >
                      <i className="ri-map-pin-2-line" />
                      {t("orders.editDelivery")}
                    </button>
                    <button
                      type="button"
                      className="orders__action-btn orders__action-btn--danger"
                      disabled={cancellingId === order.id}
                      onClick={() => handleCancelOrder(order)}
                    >
                      <i className="ri-close-circle-line" />
                      {cancellingId === order.id
                        ? t("orders.cancelling")
                        : t("orders.cancelOrder")}
                    </button>
                  </div>
                )}

                {isOrderedOrLater && (
                  <p className="orders__statutory-note">
                    <i className="ri-shield-check-line" />{" "}
                    {statusLabels.processedNote}
                    <Link to="/returns-refunds" className="orders__statutory-link">
                      {statusLabels.returnsLink}
                    </Link>
                    .
                  </p>
                )}

                <div className="orders__card-actions">
                  <Link
                    className="orders__action-btn"
                    to={`/orders/returns?orderId=${encodeURIComponent(order.id)}`}
                  >
                    <i className="ri-arrow-go-back-line" />
                    Request a return
                  </Link>
                  <Link
                    className="orders__action-btn"
                    to={`/orders/returns?orderId=${encodeURIComponent(order.id)}&type=withdrawal`}
                  >
                    <i className="ri-shield-check-line" />
                    Exercise my right of withdrawal
                  </Link>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {actionMsg && (
        <div
          className={`orders__toast orders__toast--${actionMsg.type || "info"}`}
          role="status"
        >
          <i
            className={
              actionMsg.type === "error"
                ? "ri-error-warning-line"
                : "ri-checkbox-circle-line"
            }
          />
          <span>{actionMsg.text}</span>
        </div>
      )}

      {editingOrder && (() => {
        const address = editingOrder.content?.address || {};
        const deliveryType = String(
          editingOrder.content?.delivery?.delivery_type ||
            editingOrder.content?.delivery_type ||
            "",
        ).toLowerCase();
        const isPickupPoint =
          deliveryType === "office" || deliveryType === "locker";
        return (
          <div
            className="orders__modal-backdrop"
            role="presentation"
            onClick={(e) => {
              if (e.target === e.currentTarget) setEditingOrder(null);
            }}
          >
            <div
              className="orders__modal"
              role="dialog"
              aria-modal="true"
              aria-labelledby="orders-edit-title"
            >
              <div className="orders__modal-header">
                <h3 id="orders-edit-title">
                  <i className="ri-map-pin-2-line" />
                  {t("orders.editTitle")}
                </h3>
                <button
                  type="button"
                  className="orders__modal-close"
                  onClick={() => setEditingOrder(null)}
                >
                  ×
                </button>
              </div>
              <p className="orders__modal-note">{t("orders.editNote")}</p>

              <form className="orders__edit-form" onSubmit={handleSaveEdit}>
                <label>
                  {t("orders.recipientName")}
                  <input
                    type="text"
                    value={editForm.recipientName}
                    onChange={(e) =>
                      setEditForm((f) => ({ ...f, recipientName: e.target.value }))
                    }
                  />
                </label>

                <label>
                  {t("orders.phone")}
                  <input
                    type="tel"
                    value={editForm.phone}
                    onChange={(e) =>
                      setEditForm((f) => ({ ...f, phone: e.target.value }))
                    }
                  />
                </label>

                {!isPickupPoint && (
                  <>
                    <label>
                      {t("orders.street")}
                      <input
                        type="text"
                        value={editForm.street}
                        onChange={(e) =>
                          setEditForm((f) => ({ ...f, street: e.target.value }))
                        }
                      />
                    </label>
                    <label>
                      {t("orders.city")}
                      <input
                        type="text"
                        value={editForm.city}
                        onChange={(e) =>
                          setEditForm((f) => ({ ...f, city: e.target.value }))
                        }
                      />
                    </label>
                    <label>
                      {t("orders.postalCode")}
                      <input
                        type="text"
                        value={editForm.postalCode}
                        onChange={(e) =>
                          setEditForm((f) => ({ ...f, postalCode: e.target.value }))
                        }
                      />
                    </label>
                    <label>
                      {t("orders.country")}
                      <input
                        type="text"
                        value={editForm.country}
                        onChange={(e) =>
                          setEditForm((f) => ({ ...f, country: e.target.value }))
                        }
                      />
                    </label>
                  </>
                )}

                <div className="orders__modal-actions">
                  <button
                    type="button"
                    className="button button--ghost"
                    onClick={() => setEditingOrder(null)}
                  >
                    {t("orders.editCancel")}
                  </button>
                  <button
                    type="submit"
                    className="button"
                    disabled={savingEdit}
                  >
                    {savingEdit
                      ? t("orders.editSaving")
                      : t("orders.editSave")}
                  </button>
                </div>
              </form>
            </div>
          </div>
        );
      })()}
    </section>
  );
}
