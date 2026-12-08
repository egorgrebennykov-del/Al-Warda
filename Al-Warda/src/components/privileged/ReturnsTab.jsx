import { useMemo, useState } from "react";
import BookImage from "../common/BookImage";
import decodeHtmlEntities from "../../../utils/decodeHtmlEntities";

const LANGUAGE_OPTIONS = [
  { code: "ru", label: "Русский (RU)" },
  { code: "bg", label: "Български (BG)" },
  { code: "en", label: "English (EN)" },
  { code: "ro", label: "Română (RO)" },
  { code: "el", label: "Ελληνικά (EL)" },
  { code: "hu", label: "Magyar (HU)" },
];

export function isReturnEligibleOrder(order) {
  if (!order) return false;
  const status = String(order.status || "").toLowerCase();
  const content = order.content && typeof order.content === "object" ? order.content : {};
  const payStatus = String(content.paymentStatus || "").toLowerCase();
  const retStatus = String(content.returnStatus || "").toLowerCase();

  const isPaid =
    payStatus === "payment_received" ||
    payStatus === "refund" ||
    Boolean(content.paypal?.captureId) ||
    Boolean(content.paidAt);

  const isCancelledPaid =
    (status === "cancelled" || status === "canceled" || payStatus === "cancellation") &&
    isPaid;

  const isReturnStatus =
    [
      "returned",
      "return_requested",
      "refunded",
      "partially_refunded",
      "return_rejected",
    ].includes(status) ||
    Boolean(retStatus) ||
    Boolean(content.returnReason) ||
    payStatus === "refund";

  return isCancelledPaid || isReturnStatus;
}

export function isReturnPendingOrder(order) {
  if (!isReturnEligibleOrder(order)) return false;
  const status = String(order.status || "").toLowerCase();
  const retStatus = String(order.content?.returnStatus || "").toLowerCase();
  return (
    !["refunded", "partially_refunded", "return_rejected"].includes(status) &&
    !["approved_full", "approved_partial", "rejected"].includes(retStatus)
  );
}

function getOrderTotalEur(content = {}) {
  return Number(
    content.priceSnapshot?.finalTotal ??
      content.finalTotal ??
      content.priceSnapshot?.itemsSubtotal ??
      content.itemsSubtotal ??
      0,
  );
}

function formatEur(val) {
  return `€${Number(val || 0).toFixed(2)}`;
}

function formatDateShort(dateStr, language = "ru") {
  if (!dateStr) return "";
  try {
    return new Date(dateStr).toLocaleString(language === "ru" ? "ru-RU" : "en-GB", {
      year: "numeric",
      month: "short",
      day: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    });
  } catch {
    return dateStr;
  }
}

export default function ReturnsTab({
  orders = [],
  language = "ru",
  onOrderUpdated,
  showNotice,
}) {
  const isRu = language === "ru";
  const [filter, setFilter] = useState("all"); // all | pending | processed
  const [activeModal, setActiveModal] = useState(null); // { order, action }
  const [partialAmount, setPartialAmount] = useState("");
  const [customerReturnReason, setCustomerReturnReason] = useState("");
  const [adminReason, setAdminReason] = useState("");
  const [customerLang, setCustomerLang] = useState("bg");
  const [aiPreview, setAiPreview] = useState(null); // { subject, bodyText, apologyIncluded, generatedByAi, recipient }
  const [previewLoading, setPreviewLoading] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [modalError, setModalError] = useState("");
  const [expandedEmailOrderId, setExpandedEmailOrderId] = useState(null);

  const returnOrders = useMemo(
    () => (Array.isArray(orders) ? orders.filter(isReturnEligibleOrder) : []),
    [orders],
  );

  const pendingCount = useMemo(
    () => returnOrders.filter(isReturnPendingOrder).length,
    [returnOrders],
  );

  const filteredReturnOrders = useMemo(() => {
    if (filter === "pending") return returnOrders.filter(isReturnPendingOrder);
    if (filter === "processed") return returnOrders.filter((o) => !isReturnPendingOrder(o));
    return returnOrders;
  }, [returnOrders, filter]);

  const openActionModal = (order, action) => {
    const content = order.content || {};
    const total = getOrderTotalEur(content);
    setActiveModal({ order, action });
    setPartialAmount(
      action === "partial_refund" && total > 0
        ? (total / 2).toFixed(2)
        : "",
    );
    setCustomerReturnReason(
      content.returnReason || content.cancellationReason || "",
    );
    setAdminReason("");
    setCustomerLang(
      String(content.locale || content.language || content.clientLanguage || "bg")
        .toLowerCase()
        .slice(0, 2),
    );
    setAiPreview(null);
    setModalError("");
  };

  const closeActionModal = () => {
    if (submitting || previewLoading) return;
    setActiveModal(null);
    setAiPreview(null);
    setModalError("");
  };

  const validateModalInputs = () => {
    if (!activeModal) return false;
    const { order, action } = activeModal;
    const total = getOrderTotalEur(order.content || {});

    if (action === "partial_refund") {
      const amt = Number(String(partialAmount).replace(",", "."));
      if (!Number.isFinite(amt) || amt <= 0 || (total > 0 && amt > total)) {
        setModalError(
          isRu
            ? `Укажите корректную сумму от €0.01 до ${formatEur(total)}`
            : `Enter a valid amount between €0.01 and ${formatEur(total)}`,
        );
        return false;
      }
    }
    if ((action === "partial_refund" || action === "reject") && !adminReason.trim()) {
      setModalError(
        isRu
          ? "Укажите причину решения — она нужна для подготовки письма клиенту"
          : "Please enter a reason so AI can draft the customer email",
      );
      return false;
    }
    setModalError("");
    return true;
  };

  const handleGenerateAiPreview = async () => {
    if (!validateModalInputs() || !activeModal) return;
    setPreviewLoading(true);
    setModalError("");
    try {
      const res = await fetch("/api/admin/returns/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          orderId: activeModal.order.id,
          action: activeModal.action,
          partialAmountEur:
            activeModal.action === "partial_refund"
              ? Number(String(partialAmount).replace(",", "."))
              : undefined,
          adminReason: adminReason.trim(),
          customerReturnReason: customerReturnReason.trim(),
          customerLanguage: customerLang,
          previewOnly: true,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.preview) {
        throw new Error(data?.error || "Failed to generate AI preview");
      }
      setAiPreview({
        subject: data.preview.subject || "",
        bodyText: Array.isArray(data.preview.bodyParagraphs)
          ? data.preview.bodyParagraphs.join("\n\n")
          : "",
        apologyIncluded: Boolean(data.preview.apologyIncluded),
        generatedByAi: Boolean(data.preview.generatedByAi),
        recipient: data.preview.recipient || "",
      });
    } catch (err) {
      setModalError(err?.message || "Failed to generate AI preview");
    } finally {
      setPreviewLoading(false);
    }
  };

  const handleConfirmAction = async (e) => {
    e.preventDefault();
    if (!validateModalInputs() || !activeModal || submitting) return;
    setSubmitting(true);
    setModalError("");
    try {
      const customParagraphs = aiPreview?.bodyText
        ? aiPreview.bodyText
            .split(/\n{2,}/)
            .map((p) => p.trim())
            .filter(Boolean)
        : undefined;

      const res = await fetch("/api/admin/returns/action", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        credentials: "same-origin",
        body: JSON.stringify({
          orderId: activeModal.order.id,
          action: activeModal.action,
          partialAmountEur:
            activeModal.action === "partial_refund"
              ? Number(String(partialAmount).replace(",", "."))
              : undefined,
          adminReason: adminReason.trim(),
          customerReturnReason: customerReturnReason.trim(),
          customerLanguage: customerLang,
          customSubject: aiPreview?.subject?.trim() || undefined,
          customParagraphs,
        }),
      });
      const data = await res.json().catch(() => null);
      if (!res.ok || !data?.ok) {
        throw new Error(data?.error || "Failed to process return action");
      }
      if (data.order && onOrderUpdated) {
        onOrderUpdated(data.order);
      }
      const actionLabel =
        activeModal.action === "full_refund"
          ? isRu
            ? "Полный возврат оформлен"
            : "Full refund processed"
          : activeModal.action === "partial_refund"
            ? isRu
              ? "Частичный возврат оформлен"
              : "Partial refund processed"
            : isRu
              ? "Возврат отклонён"
              : "Return rejected";
      const emailNote = data.emailSent
        ? isRu
          ? " · письмо отправлено клиенту"
          : " · email sent to customer"
        : data.emailError
          ? ` · email: ${data.emailError}`
          : "";
      showNotice?.(`${actionLabel}${emailNote}`, !data.emailSent && Boolean(data.emailError));
      setActiveModal(null);
      setAiPreview(null);
    } catch (err) {
      setModalError(err?.message || "Failed to process return");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="privileged__panel">
      <div className="privileged__panel-header">
        <div>
          <h2 className="privileged__panel-title">
            <i className="ri-refund-2-line" />
            {isRu ? "Возвраты и отмены" : "Returns & Refunds"}
          </h2>
          <span className="privileged__stats-text">
            {isRu
              ? `Всего: ${returnOrders.length} · Ожидают решения: ${pendingCount}`
              : `Total: ${returnOrders.length} · Pending: ${pendingCount}`}
          </span>
        </div>

        <div className="privileged__order-filters">
          <button
            type="button"
            className={`privileged__filter-pill ${filter === "all" ? "privileged__filter-pill--active" : ""}`}
            onClick={() => setFilter("all")}
          >
            {isRu ? "Все" : "All"} ({returnOrders.length})
          </button>
          <button
            type="button"
            className={`privileged__filter-pill ${filter === "pending" ? "privileged__filter-pill--active" : ""}`}
            onClick={() => setFilter("pending")}
          >
            {isRu ? "Ожидают решения" : "Pending"} ({pendingCount})
          </button>
          <button
            type="button"
            className={`privileged__filter-pill ${filter === "processed" ? "privileged__filter-pill--active" : ""}`}
            onClick={() => setFilter("processed")}
          >
            {isRu ? "Обработанные" : "Processed"} ({returnOrders.length - pendingCount})
          </button>
        </div>
      </div>

      {filteredReturnOrders.length === 0 ? (
        <div className="privileged__no-data" style={{ padding: "3rem 1rem", textAlign: "center" }}>
          <i className="ri-refund-2-line" style={{ fontSize: "2rem", opacity: 0.45, display: "block", marginBottom: "0.6rem" }} />
          <p style={{ margin: 0 }}>
            {isRu
              ? "Отменённых оплаченных заказов или заявок на возврат пока нет."
              : "No cancelled paid orders or return requests yet."}
          </p>
        </div>
      ) : (
        <div className="privileged__orders-list">
          {filteredReturnOrders.map((order) => {
            const content = order.content || {};
            const items = Array.isArray(content.items) ? content.items : [];
            const address = content.address || {};
            const orderNum = content.orderNumber || order.id?.slice(0, 8);
            const totalEur = getOrderTotalEur(content);
            const subtotalEur = Number(
              content.priceSnapshot?.itemsSubtotal ?? content.itemsSubtotal ?? 0,
            );
            const shippingEur = Number(
              content.priceSnapshot?.shippingCost ?? content.shippingCost ?? 0,
            );
            const pending = isReturnPendingOrder(order);
            const decision = content.returnDecision || null;
            const customerEmail =
              address.email || content.paypal?.payerEmail || content.customerEmail || "";
            const customerLocale = String(
              content.locale || content.language || content.clientLanguage || "bg",
            ).toUpperCase();
            const returnReason = content.returnReason || content.cancellationReason || "";

            const statusLabel =
              decision?.action === "full_refund" || order.status === "refunded"
                ? isRu
                  ? "Полный возврат"
                  : "Full Refund"
                : decision?.action === "partial_refund" || order.status === "partially_refunded"
                  ? isRu
                    ? `Частичный возврат (${formatEur(decision?.refundAmountEur)})`
                    : `Partial Refund (${formatEur(decision?.refundAmountEur)})`
                  : decision?.action === "reject" || order.status === "return_rejected"
                    ? isRu
                      ? "Отклонено"
                      : "Rejected"
                    : isRu
                      ? "Ожидает решения"
                      : "Pending Decision";

            const badgeClass = pending
              ? "privileged__return-badge--pending"
              : decision?.action === "reject" || order.status === "return_rejected"
                ? "privileged__return-badge--rejected"
                : "privileged__return-badge--approved";

            return (
              <div className="privileged__order-card privileged__return-card" key={order.id}>
                <div className="privileged__order-card-header">
                  <div className="privileged__order-meta">
                    <span className="privileged__order-num">
                      {isRu ? "Заказ" : "Order"} <strong>#{orderNum}</strong>
                    </span>
                    <span className="privileged__order-date">
                      {formatDateShort(order.created_at || content.createdAt, language)}
                    </span>
                    <span className="privileged__return-lang-pill">
                      <i className="ri-global-line" /> {customerLocale}
                    </span>
                  </div>

                  <span className={`privileged__return-badge ${badgeClass}`}>
                    {statusLabel}
                  </span>
                </div>

                {/* Full Order Info Grid */}
                <div className="privileged__order-details-grid">
                  <div className="privileged__order-section">
                    <span className="privileged__detail-label">
                      <i className="ri-user-line" /> {isRu ? "Клиент" : "Customer"}
                    </span>
                    <p className="privileged__detail-text">
                      <strong>{address.recipientName || content.customerName || "—"}</strong>
                      {customerEmail && (
                        <>
                          <br />
                          <a href={`mailto:${customerEmail}`} className="privileged__link">
                            {customerEmail}
                          </a>
                        </>
                      )}
                      {address.phone && (
                        <>
                          <br />
                          <span>{address.phone}</span>
                        </>
                      )}
                    </p>
                  </div>

                  <div className="privileged__order-section">
                    <span className="privileged__detail-label">
                      <i className="ri-map-pin-line" /> {isRu ? "Доставка и оплата" : "Delivery & Payment"}
                    </span>
                    <p className="privileged__detail-text">
                      {[
                        content.delivery_service_name || content.delivery_provider,
                        content.delivery_office_name,
                        content.delivery_full_address || address.street,
                        content.delivery_city || address.city,
                        address.country,
                      ]
                        .filter(Boolean)
                        .join(", ") || "—"}
                      <br />
                      <small style={{ opacity: 0.78 }}>
                        {isRu ? "Оплата:" : "Payment:"} {content.paymentMethod || "—"}
                        {content.paypal?.captureId ? ` (Capture: ${content.paypal.captureId})` : ""}
                      </small>
                    </p>
                  </div>

                  <div className="privileged__order-section privileged__order-section--price">
                    <span className="privileged__detail-label">
                      <i className="ri-money-euro-circle-line" /> {isRu ? "Сумма заказа" : "Order Total"}
                    </span>
                    <strong className="privileged__order-final-price">{formatEur(totalEur)}</strong>
                    <small className="privileged__detail-shipping">
                      ({isRu ? "Товары" : "Items"}: {formatEur(subtotalEur)},{" "}
                      {isRu ? "Доставка" : "Shipping"}: {formatEur(shippingEur)})
                    </small>
                  </div>
                </div>

                {/* Customer Return/Cancellation Reason */}
                {returnReason && (
                  <div className="privileged__return-reason-box">
                    <strong>
                      <i className="ri-feedback-line" />{" "}
                      {isRu ? "Причина возврата / отмены:" : "Return / Cancellation Reason:"}
                    </strong>{" "}
                    <span>{returnReason}</span>
                  </div>
                )}

                {/* Items */}
                {items.length > 0 && (
                  <div className="privileged__order-items">
                    {items.map((item, idx) => {
                      const title = item.title || item.name || "Fragrance";
                      const unitPrice = Number(item.price ?? item.unitPriceEur ?? 0);
                      const lineTotal = Number(
                        item.lineTotalEur ?? unitPrice * (Number(item.quantity) || 1),
                      );
                      return (
                        <div className="privileged__order-item" key={item.id || idx}>
                          <BookImage
                            className="privileged__item-thumb"
                            src={item.image}
                            alt={title}
                          />
                          <div className="privileged__item-info">
                            <span className="privileged__item-title">
                              {decodeHtmlEntities(title)}
                            </span>
                            <span className="privileged__item-qty">
                              {item.quantity} × {formatEur(unitPrice)}
                            </span>
                          </div>
                          <span className="privileged__item-total">
                            {formatEur(lineTotal)}
                          </span>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Previous Decision Summary */}
                {decision && (
                  <div className="privileged__return-decision-summary">
                    <div className="privileged__return-decision-row">
                      <span>
                        <strong>{isRu ? "Решение:" : "Decision:"}</strong> {statusLabel}
                        {decision.paypalRefundId ? ` · PayPal Refund: ${decision.paypalRefundId}` : ""}
                        {decision.processedAt ? ` · ${formatDateShort(decision.processedAt, language)}` : ""}
                      </span>
                      <span style={{ opacity: 0.85 }}>
                        {decision.emailSent
                          ? isRu
                            ? `✉ Письмо отправлено (${String(decision.emailLanguage || "").toUpperCase()})`
                            : `✉ Email sent (${String(decision.emailLanguage || "").toUpperCase()})`
                          : isRu
                            ? `⚠ Письмо не отправлено (${decision.emailError || "—"})`
                            : `⚠ Email not sent (${decision.emailError || "—"})`}
                      </span>
                    </div>
                    {decision.adminReason && (
                      <p style={{ margin: "0.4rem 0 0", fontSize: "0.84rem", opacity: 0.9 }}>
                        <strong>{isRu ? "Причина решения:" : "Decision reason:"}</strong>{" "}
                        {decision.adminReason}
                      </p>
                    )}
                    {Array.isArray(decision.emailParagraphs) && decision.emailParagraphs.length > 0 && (
                      <div style={{ marginTop: "0.5rem" }}>
                        <button
                          type="button"
                          className="privileged__return-email-toggle"
                          onClick={() =>
                            setExpandedEmailOrderId((prev) =>
                              prev === order.id ? null : order.id,
                            )
                          }
                        >
                          {expandedEmailOrderId === order.id
                            ? isRu
                              ? "Скрыть отправленное письмо"
                              : "Hide sent email"
                            : isRu
                              ? "Показать отправленное письмо ИИ"
                              : "Show sent AI email"}
                        </button>
                        {expandedEmailOrderId === order.id && (
                          <div className="privileged__return-email-log">
                            <div>
                              <strong>{decision.emailSubject}</strong>
                            </div>
                            {decision.emailParagraphs.map((p, i) => (
                              <p key={i}>{p}</p>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </div>
                )}

                {/* 3 Required Actions */}
                <div className="privileged__return-actions">
                  <button
                    type="button"
                    className="privileged__return-action-btn privileged__return-action-btn--full"
                    onClick={() => openActionModal(order, "full_refund")}
                  >
                    <i className="ri-refund-2-line" />
                    <span>{isRu ? "Вернуть полную сумму" : "Full Refund"}</span>
                  </button>
                  <button
                    type="button"
                    className="privileged__return-action-btn privileged__return-action-btn--partial"
                    onClick={() => openActionModal(order, "partial_refund")}
                  >
                    <i className="ri-percent-line" />
                    <span>{isRu ? "Вернуть сумму частично" : "Partial Refund"}</span>
                  </button>
                  <button
                    type="button"
                    className="privileged__return-action-btn privileged__return-action-btn--reject"
                    onClick={() => openActionModal(order, "reject")}
                  >
                    <i className="ri-close-circle-line" />
                    <span>{isRu ? "Отклонить" : "Reject"}</span>
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* Action & AI Email Preview Modal */}
      {activeModal && (
        <div className="privileged__modal-backdrop" onClick={closeActionModal}>
          <div
            className="privileged__modal privileged__modal--create-user"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="privileged__modal-header">
              <h3>
                <i className="ri-mail-send-line" />
                {activeModal.action === "full_refund"
                  ? isRu
                    ? "Вернуть полную сумму"
                    : "Full Refund"
                  : activeModal.action === "partial_refund"
                    ? isRu
                      ? "Вернуть сумму частично"
                      : "Partial Refund"
                    : isRu
                      ? "Отклонить возврат"
                      : "Reject Return"}
              </h3>
              <button
                type="button"
                className="privileged__modal-close"
                disabled={submitting || previewLoading}
                onClick={closeActionModal}
              >
                ×
              </button>
            </div>

            <form onSubmit={handleConfirmAction} className="privileged__create-user-form">
              <div className="privileged__create-user-body">
                <div className="privileged__form-row-2">
                  <div className="privileged__form-group">
                    <label className="privileged__form-label">
                      {isRu ? "Заказ / Сумма заказа" : "Order / Total"}
                    </label>
                    <input
                      type="text"
                      className="privileged__form-input"
                      value={`#${activeModal.order.content?.orderNumber || activeModal.order.id?.slice(0, 8)} — ${formatEur(getOrderTotalEur(activeModal.order.content || {}))}`}
                      readOnly
                      disabled
                    />
                  </div>

                  <div className="privileged__form-group">
                    <label className="privileged__form-label">
                      {isRu ? "Язык письма клиенту" : "Customer Email Language"}
                    </label>
                    <select
                      className="privileged__form-input"
                      value={customerLang}
                      onChange={(e) => setCustomerLang(e.target.value)}
                    >
                      {LANGUAGE_OPTIONS.map((opt) => (
                        <option key={opt.code} value={opt.code}>
                          {opt.label}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {activeModal.action === "partial_refund" && (
                  <div className="privileged__form-group">
                    <label className="privileged__form-label">
                      {isRu ? "Сумма частичного возврата (€)" : "Partial Refund Amount (€)"}{" "}
                      <span className="privileged__required">*</span>
                    </label>
                    <input
                      type="number"
                      step="0.01"
                      min="0.01"
                      max={getOrderTotalEur(activeModal.order.content || {}) || undefined}
                      className="privileged__form-input"
                      value={partialAmount}
                      onChange={(e) => setPartialAmount(e.target.value)}
                      required
                    />
                  </div>
                )}

                <div className="privileged__form-group">
                  <label className="privileged__form-label">
                    {isRu
                      ? "Причина возврата со стороны клиента (ИИ учтёт её и добавит извинения при необходимости)"
                      : "Customer's return reason (AI uses this to include apologies when appropriate)"}
                  </label>
                  <input
                    type="text"
                    className="privileged__form-input"
                    placeholder={
                      isRu
                        ? "Например: повреждён флакон при доставке, передумал, задержка..."
                        : "e.g. damaged bottle in transit, changed mind, shipping delay..."
                    }
                    value={customerReturnReason}
                    onChange={(e) => setCustomerReturnReason(e.target.value)}
                  />
                </div>

                {(activeModal.action === "partial_refund" || activeModal.action === "reject") && (
                  <div className="privileged__form-group">
                    <label className="privileged__form-label">
                      {activeModal.action === "partial_refund"
                        ? isRu
                          ? "Причина частичного возврата"
                          : "Reason for partial refund"
                        : isRu
                          ? "Причина отклонения"
                          : "Reason for rejection"}{" "}
                      <span className="privileged__required">*</span>
                    </label>
                    <textarea
                      className="privileged__form-input"
                      rows={3}
                      placeholder={
                        activeModal.action === "partial_refund"
                          ? isRu
                            ? "Например: возвращён 1 из 2 флаконов / вычет обратной доставки..."
                            : "e.g. 1 of 2 items returned / return shipping deduction..."
                          : isRu
                            ? "Например: заводская пломба вскрыта, парфюмерия после вскрытия не подлежит возврату..."
                            : "e.g. factory seal was opened, unsealed fragrance cannot be returned..."
                      }
                      value={adminReason}
                      onChange={(e) => setAdminReason(e.target.value)}
                      required
                    />
                  </div>
                )}

                {/* AI Draft Preview Button & Editable Preview */}
                <div style={{ marginTop: "0.4rem" }}>
                  <button
                    type="button"
                    className="button button--ghost"
                    style={{ width: "100%" }}
                    disabled={previewLoading || submitting}
                    onClick={handleGenerateAiPreview}
                  >
                    <i className={previewLoading ? "ri-loader-4-line ri-spin" : "ri-sparkling-2-line"} />{" "}
                    {previewLoading
                      ? isRu
                        ? "ИИ готовит письмо..."
                        : "AI is drafting email..."
                      : aiPreview
                        ? isRu
                          ? "Перегенерировать письмо ИИ"
                          : "Regenerate AI Email"
                        : isRu
                          ? "Предпросмотр письма ИИ (на языке клиента)"
                          : "Preview AI Email (in customer's language)"}
                  </button>
                </div>

                {aiPreview && (
                  <div className="privileged__return-ai-preview">
                    <div className="privileged__return-ai-preview-meta">
                      <span>
                        <i className="ri-sparkling-2-fill" />{" "}
                        {aiPreview.generatedByAi
                          ? isRu
                            ? "Подготовлено ИИ"
                            : "Drafted by AI"
                          : isRu
                            ? "Шаблон"
                            : "Template"}
                        {aiPreview.apologyIncluded
                          ? isRu
                            ? " · с извинениями"
                            : " · apology included"
                          : ""}
                      </span>
                      {aiPreview.recipient && <span>→ {aiPreview.recipient}</span>}
                    </div>
                    <input
                      type="text"
                      className="privileged__form-input"
                      value={aiPreview.subject}
                      onChange={(e) =>
                        setAiPreview((prev) => ({ ...prev, subject: e.target.value }))
                      }
                      placeholder="Subject"
                    />
                    <textarea
                      className="privileged__form-input"
                      rows={6}
                      value={aiPreview.bodyText}
                      onChange={(e) =>
                        setAiPreview((prev) => ({ ...prev, bodyText: e.target.value }))
                      }
                    />
                  </div>
                )}

                {modalError && (
                  <p role="alert" style={{ color: "#f08a8a", margin: "0.4rem 0 0", fontSize: "0.86rem" }}>
                    {modalError}
                  </p>
                )}
              </div>

              <div className="privileged__modal-footer">
                <button
                  type="button"
                  className="button button--ghost"
                  disabled={submitting}
                  onClick={closeActionModal}
                >
                  {isRu ? "Отмена" : "Cancel"}
                </button>
                <button type="submit" className="button" disabled={submitting}>
                  {submitting
                    ? isRu
                      ? "Обработка и отправка..."
                      : "Processing & sending..."
                    : isRu
                      ? "Выполнить и отправить письмо"
                      : "Confirm & Send Email"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
