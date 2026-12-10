import { useCallback, useEffect, useMemo, useState } from "react";
import "./ReturnsTab.css";

const STATUSES = [
  "submitted",
  "under_review",
  "approved",
  "rejected",
  "return_instructions_sent",
  "in_transit",
  "received",
  "refund_processing",
  "refunded",
  "closed",
];
const TYPES = ["withdrawal", "damaged", "incorrect", "defective", "other"];
const STATUS_LABELS = {
  submitted: "Submitted",
  under_review: "Under review",
  approved: "Approved",
  rejected: "Rejected",
  return_instructions_sent: "Return instructions sent",
  in_transit: "In transit",
  received: "Received",
  refund_processing: "Refund processing",
  refunded: "Refunded",
  closed: "Closed",
};

async function requestJson(url, options = {}) {
  const response = await fetch(url, {
    credentials: "same-origin",
    ...options,
    headers: {
      ...(options.body ? { "Content-Type": "application/json" } : {}),
      ...(options.headers || {}),
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(data.error || "Return request action failed");
  return data;
}

function price(value, currency = "EUR") {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(Number(value || 0));
}

function date(value) {
  return value ? new Date(value).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" }) : "—";
}

function shippingFrom(request) {
  return {
    recipientName: request?.return_shipping_recipient || "",
    returnAddress: request?.return_shipping_address || "",
    returnPhone: request?.return_shipping_phone || "",
    shippingMethod: request?.return_shipping_method || "",
    shippingCostResponsibility: request?.return_shipping_cost_responsibility || "",
    packagingInstructions: request?.return_packaging_instructions || "",
    carrierAcceptsPerfume: request?.return_carrier_accepts_perfume === true,
  };
}

export function isReturnPendingOrder(order) {
  if (!order) return false;
  const status = String(order.content?.returnStatus || "").toLowerCase();
  return Boolean(status && !["approved_full", "approved_partial", "rejected"].includes(status));
}

export default function ReturnsTab({ showNotice, orders = [] }) {
  const [requests, setRequests] = useState([]);
  const [counts, setCounts] = useState({});
  const [active, setActive] = useState(null);
  const [filters, setFilters] = useState({ status: "", type: "", search: "", from: "", to: "" });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [shippingDetails, setShippingDetails] = useState({});
  const [shippingPreview, setShippingPreview] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const query = new URLSearchParams();
      if (filters.status) query.set("status", filters.status);
      if (filters.type) query.set("type", filters.type);
      if (filters.search) query.set("search", filters.search);
      if (filters.from) query.set("from", filters.from);
      if (filters.to) query.set("to", filters.to);
      const data = await requestJson(`/api/admin/returns/list?${query}`);
      setRequests(data.requests || []);
      setCounts(data.counts || {});
      if (active?.id) {
        const detail = await requestJson(`/api/admin/returns/${active.id}`);
        setActive(detail.request || null);
      }
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }, [filters, active?.id]);

  useEffect(() => {
    load();
  }, [load]);

  const openRequest = async (item) => {
    setActive(item);
    setError("");
    try {
      const detail = await requestJson(`/api/admin/returns/${item.id}`);
      setActive(detail.request || item);
      setShippingDetails(shippingFrom(detail.request || item));
      setShippingPreview(null);
    } catch (loadError) {
      setError(loadError.message);
    }
  };

  const perform = async (action, extras = {}) => {
    if (!active || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await requestJson(`/api/admin/returns/${active.id}/action`, {
        method: "POST",
        body: JSON.stringify({
          action,
          ...extras,
          ...(["approve", "instructions"].includes(action) ? { shippingDetails } : {}),
        }),
      });
      setActive(result.request || active);
      if (result.shippingEmailStatus && result.shippingEmailStatus !== "sent") {
        setError(result.shippingEmailError || `Request saved, but the shipping email status is ${result.shippingEmailStatus}.`);
        showNotice?.("Return request saved. Review the shipping email delivery status.");
      } else if (result.shippingEmailStatus === "sent") {
        showNotice?.(`Shipping instructions sent in ${result.shippingEmail?.language || "en"}.`);
      } else if (result.manualRequired) {
        showNotice?.("This payment requires a separately recorded manual payout; no PayPal refund was attempted.");
      } else {
        showNotice?.(result.refundStatus === "pending" ? "PayPal refund is pending confirmation." : "Return request updated.");
      }
      await load();
    } catch (actionError) {
      setError(actionError.message);
    } finally {
      setBusy(false);
    }
  };

  const previewShippingEmail = async () => {
    if (!active || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await requestJson(`/api/admin/returns/${active.id}/shipping-preview`, {
        method: "POST",
        body: JSON.stringify({ shippingDetails }),
      });
      setShippingPreview(result.preview);
    } catch (previewError) {
      setError(previewError.message);
    } finally {
      setBusy(false);
    }
  };

  const retryShippingEmail = async () => {
    if (!active || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await requestJson(`/api/admin/returns/${active.id}/shipping-email/retry`, {
        method: "POST",
        body: "{}",
      });
      if (result.shippingEmailStatus !== "sent") {
        setError(result.shippingEmailError || `Email retry status: ${result.shippingEmailStatus}`);
      } else {
        showNotice?.(`Shipping instructions sent in ${result.shippingEmail?.language || "en"}.`);
      }
      await load();
    } catch (retryError) {
      setError(retryError.message);
    } finally {
      setBusy(false);
    }
  };

  const startAction = async (action) => {
    if (action === "approve" || action === "instructions") {
      if (!window.confirm(
        action === "approve"
          ? "Approve this request and automatically send the shipping instructions in the customer's saved language?"
          : "Save the shipping arrangements and automatically send the customer the localized instructions?",
      )) return;
      return perform(action);
    }
    if (action === "refund") {
      const amount = Number(active?.approved_refund_amount ?? active?.requested_refund_amount ?? 0);
      const exactAmount = price(amount, active?.currency);
      if (!window.confirm(`Initiate a refund of ${exactAmount} from the original payment?`)) return;
      return perform(action, { message: "Refund initiated by administrator." });
    }
    if (action === "reject") {
      const reason = window.prompt("Enter the explanation for rejecting this request:");
      if (!reason?.trim()) return;
      if (active.request_type !== "withdrawal") return perform(action, { reason: reason.trim(), message: reason.trim() });
      const legalBasis = window.prompt(
        "Enter the verified statutory ground: outside_withdrawal_period, sealed_hygiene_exception, not_consumer_distance_contract, or other_legal_ground",
      );
      if (!legalBasis?.trim()) return;
      const legalBasisDetails = window.prompt("Record case-specific evidence supporting this ground:");
      if (!legalBasisDetails?.trim()) return;
      return perform(action, {
        reason: reason.trim(),
        legalBasis: legalBasis.trim(),
        legalBasisDetails: legalBasisDetails.trim(),
        message: reason.trim(),
      });
    }
    if (action === "instructions") {
      const returnAddress = window.prompt("Enter the return shipping address:");
      if (!returnAddress?.trim()) return;
      const message = window.prompt("Optional message for the customer:") || "";
      return perform(action, { returnAddress: returnAddress.trim(), message });
    }
    if (action === "tracking") {
      const trackingNumber = window.prompt("Enter the customer's return tracking number:");
      if (!trackingNumber?.trim()) return;
      const message = window.prompt("Optional message for the customer:") || "";
      return perform(action, { trackingNumber: trackingNumber.trim(), message });
    }
    if (action === "manual_refund_complete") {
      const reference = window.prompt("Enter the manual payout reference:");
      if (!reference?.trim()) return;
      return perform(action, { reference: reference.trim(), message: `Manual payout reference recorded: ${reference.trim()}` });
    }
    const message = window.prompt("Optional message for the customer:") || "";
    return perform(action, { message });
  };

  const visibleRequests = useMemo(() => requests, [requests]);
  const legacyOrders = useMemo(
    () => orders.filter((order) => order?.content?.returnStatus || order?.content?.returnDecision),
    [orders],
  );
  const actionButtons = (() => {
    if (!active) return [];
    switch (active.status) {
      case "submitted": return active.request_type === "withdrawal"
        ? ["under_review", "instructions", "reject"]
        : ["under_review", "approve", "reject"];
      case "under_review": return active.request_type === "withdrawal"
        ? ["instructions", "reject"]
        : ["approve", "reject"];
      case "approved": return ["instructions", "received", "close"];
      case "return_instructions_sent": return ["tracking", "received", "close"];
      case "in_transit": return ["received"];
      case "received": return ["refund", "close"];
      case "refund_processing":
        return active.refund_status === "manual_required"
          ? ["manual_refund_complete"]
          : ["refund"];
      case "refunded":
      case "rejected": return ["close"];
      default: return [];
    }
  })();

  return (
    <div className="privileged__panel">
      <div className="privileged__panel-header">
        <div>
          <h2 className="privileged__panel-title">Return &amp; refund requests</h2>
          <p>Request-based case management. Refunds use the original PayPal capture or are marked for manual processing.</p>
        </div>
        <button type="button" className="privileged__order-status-btn" onClick={load}>Refresh</button>
      </div>

      <div className="returns-admin__counts">
        {[
          ["Total", counts.total],
          ["New", counts.submitted],
          ["Under review", counts.under_review],
          ["Approved / awaiting return", counts.approved],
          ["Awaiting receipt", counts.awaiting_receipt],
          ["Pending refunds", counts.pending_refunds],
          ["Refunded", counts.refunded],
          ["Rejected", counts.rejected],
        ].map(([label, count]) => (
          <div className="returns-admin__count" key={label}>
            <strong>{count || 0}</strong><span>{label}</span>
          </div>
        ))}
      </div>

      <div className="returns-admin__filters">
        <input aria-label="Search return requests" placeholder="Reference, order or customer email" value={filters.search} onChange={(event) => setFilters({ ...filters, search: event.target.value })} />
        <select aria-label="Filter by status" value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}>
          <option value="">All statuses</option>
          {STATUSES.map((status) => <option key={status} value={status}>{STATUS_LABELS[status]}</option>)}
        </select>
        <select aria-label="Filter by type" value={filters.type} onChange={(event) => setFilters({ ...filters, type: event.target.value })}>
          <option value="">All request types</option>
          {TYPES.map((type) => <option key={type} value={type}>{type}</option>)}
        </select>
        <label>From <input type="date" value={filters.from} onChange={(event) => setFilters({ ...filters, from: event.target.value })} /></label>
        <label>To <input type="date" value={filters.to} onChange={(event) => setFilters({ ...filters, to: event.target.value })} /></label>
      </div>

      {error && <p className="returns-admin__error" role="alert">{error}</p>}
      <div className="returns-admin__columns">
        <div className="returns-admin__table-wrap">
          {loading ? <p>Loading requests…</p> : visibleRequests.length === 0 ? (!error && <p>No return requests match these filters.</p>) : (
            <table className="returns-admin__table">
              <thead><tr><th>Reference / order</th><th>Customer</th><th>Items</th><th>Type</th><th>Requested</th><th>Status</th></tr></thead>
              <tbody>
                {visibleRequests.map((item) => (
                  <tr className={active?.id === item.id ? "is-active" : ""} key={item.id} onClick={() => openRequest(item)}>
                    <td><strong>{item.return_reference}</strong><small>#{item.order_number}</small></td>
                    <td>{item.customer_name}<small>{item.customer_email}</small></td>
                    <td>{(item.return_request_items || []).map((product) => `${product.product_name} × ${product.quantity}`).join(", ")}</td>
                    <td>{item.request_type}</td>
                    <td>{price(item.requested_refund_amount, item.currency)}</td>
                    <td><span className="returns-admin__badge">{STATUS_LABELS[item.status] || item.status}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        {active && (
          <aside className="returns-admin__detail">
            <div className="returns-admin__detail-head">
              <div><small>{active.return_reference}</small><h3>Order #{active.order_number}</h3></div>
              <button type="button" aria-label="Close details" onClick={() => setActive(null)}>×</button>
            </div>
            <p><strong>Customer:</strong> {active.customer_name} · {active.customer_email}</p>
            <p><strong>Type:</strong> {active.request_type}</p>
            <p><strong>Submitted:</strong> {date(active.submitted_at)}</p>
            <p><strong>Delivery date:</strong> {date(active.delivered_at)} · Withdrawal deadline: {date(active.withdrawal_deadline)}</p>
            {!active.delivered_at && active.request_type === "withdrawal" && <p className="returns-admin__warning">No verified delivery timestamp is recorded; do not reject this request solely on deadline grounds.</p>}
            <p><strong>Customer description:</strong> {active.description || "No reason provided (permitted for withdrawal)."}</p>
            <p><strong>PayPal capture:</strong> {active.paypal_capture_id || "Not a PayPal capture"}</p>
            {active.originalOrder && (
              <>
                <p><strong>Original order status:</strong> {active.originalOrder.status} · <strong>Payment:</strong> {active.originalOrder.paymentMethod || "unknown"} / {active.originalOrder.paymentStatus || "unknown"}</p>
                <p><strong>Customer delivery details:</strong> {active.originalOrder.address?.recipientName || active.customer_name} · {active.originalOrder.address?.street || ""}, {active.originalOrder.address?.city || ""} · {active.originalOrder.address?.email || active.customer_email}</p>
                <p><strong>Original order value:</strong> {price(active.originalOrder.priceSnapshot?.finalTotal, active.originalOrder.priceSnapshot?.currency || active.currency)}</p>
                <strong>Purchased products</strong>
                <ul>{active.originalOrder.items.map((item, index) => (
                  <li key={item.id || index}>{item.title || item.name || "Product"} — {item.quantity} × {price(item.unitPriceEur ?? item.price, active.currency)}</li>
                ))}</ul>
              </>
            )}
            <p><strong>Refund status:</strong> {active.refund_status || "not started"} · <strong>Approved:</strong> {price(active.approved_refund_amount, active.currency)}</p>
            <ul>{(active.return_request_items || []).map((item) => <li key={item.id}>{item.product_name} — requested {item.quantity}, approved {item.approved_quantity ?? item.quantity} × {price(item.unit_price, active.currency)}</li>)}</ul>
            <section className="returns-admin__shipping">
              <h4>Return shipping email</h4>
              <p><strong>Language:</strong> {active.shippingEmail?.language || "Resolved from saved customer preference when sent"}</p>
              <p><strong>Recipient:</strong> {active.shippingEmail?.recipient_email || active.customer_email}</p>
              <p><strong>Email template:</strong> {active.shippingEmail?.email_template || "return_shipping_instructions"}</p>
              <p><strong>Delivery status:</strong> {active.shippingEmail?.delivery_status || "Not sent — shipping arrangements are not configured"}</p>
              <p><strong>Sent at:</strong> {date(active.shippingEmail?.sent_at)}</p>
              {active.shippingEmail?.last_error && <p className="returns-admin__error">{active.shippingEmail.last_error}</p>}
              {active.shippingEmail?.delivery_status === "failed" && (
                <button type="button" disabled={busy} onClick={retryShippingEmail}>Retry failed email</button>
              )}
              <h4>Shipping arrangements</h4>
              <p className="returns-admin__shipping-note">
                Preview uses the customer's saved interface language. Instructions cannot be sent until the destination, service, cost responsibility, and perfume acceptance are confirmed.
              </p>
              <label>
                Return recipient
                <input value={shippingDetails.recipientName || ""} onChange={(event) => setShippingDetails({ ...shippingDetails, recipientName: event.target.value })} />
              </label>
              <label>
                Full return postal address
                <textarea rows={3} value={shippingDetails.returnAddress || ""} onChange={(event) => setShippingDetails({ ...shippingDetails, returnAddress: event.target.value })} />
              </label>
              <label>
                Return contact phone (optional)
                <input value={shippingDetails.returnPhone || ""} onChange={(event) => setShippingDetails({ ...shippingDetails, returnPhone: event.target.value })} />
              </label>
              <label>
                Approved carrier and service
                <input value={shippingDetails.shippingMethod || ""} onChange={(event) => setShippingDetails({ ...shippingDetails, shippingMethod: event.target.value })} placeholder="Carrier and exact service" />
              </label>
              <label>
                Return shipping costs paid by
                <select value={shippingDetails.shippingCostResponsibility || ""} onChange={(event) => setShippingDetails({ ...shippingDetails, shippingCostResponsibility: event.target.value })}>
                  <option value="">Select responsibility</option>
                  <option value="customer">Customer</option>
                  <option value="store">Al-Warda</option>
                </select>
              </label>
              <label>
                Additional packaging instructions (write in the preview language)
                <textarea rows={3} value={shippingDetails.packagingInstructions || ""} onChange={(event) => setShippingDetails({ ...shippingDetails, packagingInstructions: event.target.value })} />
              </label>
              <label className="returns-admin__perfume-confirm">
                <input type="checkbox" checked={shippingDetails.carrierAcceptsPerfume === true} onChange={(event) => setShippingDetails({ ...shippingDetails, carrierAcceptsPerfume: event.target.checked })} />
                <span>I confirmed that this exact carrier service explicitly accepts perfume.</span>
              </label>
              <button type="button" disabled={busy} onClick={previewShippingEmail}>Preview localized email</button>
              {shippingPreview && (
                <div className="returns-admin__preview">
                  <p><strong>Preview language:</strong> {shippingPreview.language} · <strong>To:</strong> {shippingPreview.recipient}</p>
                  <p><strong>Subject:</strong> {shippingPreview.subject}</p>
                  <iframe
                    title="Localized return shipping email preview"
                    sandbox=""
                    srcDoc={shippingPreview.html}
                  />
                </div>
              )}
            </section>
            {active.rejection_reason && <p><strong>Rejection explanation:</strong> {active.rejection_reason}</p>}
            {active.return_shipping_address && <p><strong>Return address:</strong> {active.return_shipping_address}</p>}
            {active.return_tracking_number && <p><strong>Tracking:</strong> {active.return_tracking_number}</p>}
            <div className="returns-admin__evidence">
              <strong>Evidence</strong>
              {(active.return_attachments || []).map((file) => (
                <a href={`/api/admin/returns/${active.id}/attachments/${file.id}`} key={file.id} rel="noreferrer" target="_blank">{file.file_name} ({Math.ceil(file.file_size / 1024)} KB)</a>
              ))}
              {!active.return_attachments?.length && <span>No evidence uploaded.</span>}
            </div>
            <div className="returns-admin__history">
              <strong>Immutable status history</strong>
              {(active.return_request_events || []).map((event) => (
                <p key={event.id}><time>{date(event.created_at)}</time> · {event.event_type} ({event.actor_type}){event.message && <span>{event.message}</span>}</p>
              ))}
            </div>
            <div className="returns-admin__actions">
              {actionButtons.map((action) => (
                <button
                  className={action === "reject" ? "is-danger" : ""}
                  disabled={busy}
                  key={action}
                  onClick={() => startAction(action)}
                  type="button"
                >
                  {action === "under_review" ? "Mark under review" :
                      action === "approve" ? "Approve & email instructions" :
                      action === "reject" ? "Reject" :
                        action === "instructions" ? "Save & email instructions" :
                          action === "tracking" ? "Record tracking" :
                            action === "received" ? "Mark received" :
                              action === "refund" ? `Initiate refund · ${price(active.approved_refund_amount ?? active.requested_refund_amount, active.currency)}` :
                                action === "manual_refund_complete" ? "Record manual payout" : "Close request"}
                </button>
              ))}
            </div>
          </aside>
        )}
      </div>
      {legacyOrders.length > 0 && (
        <details className="returns-admin__legacy">
          <summary>Legacy order return history (read-only)</summary>
          <div className="returns-admin__table-wrap">
            <table className="returns-admin__table">
              <thead><tr><th>Order</th><th>Customer</th><th>Legacy return status</th><th>Decision</th><th>Processed</th></tr></thead>
              <tbody>
                {legacyOrders.map((order) => {
                  const content = order.content || {};
                  const decision = content.returnDecision || {};
                  return (
                    <tr key={order.id}>
                      <td>#{content.orderNumber || String(order.id).slice(0, 8)}</td>
                      <td>{content.address?.email || content.customerEmail || content.paypal?.payerEmail || "—"}</td>
                      <td>{content.returnStatus || "—"}<small>{content.returnReason || ""}</small></td>
                      <td>{decision.action || "—"}{decision.refundAmountEur ? <small>{price(decision.refundAmountEur, "EUR")}</small> : null}</td>
                      <td>{date(decision.processedAt || content.returnRequestedAt)}</td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </details>
      )}
    </div>
  );
}
