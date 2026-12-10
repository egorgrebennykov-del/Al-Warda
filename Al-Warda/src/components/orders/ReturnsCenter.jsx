import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import "./ReturnsCenter.css";

const TYPES = [
  ["withdrawal", "Right of withdrawal"],
  ["damaged", "Damaged product"],
  ["incorrect", "Incorrect product"],
  ["defective", "Defective product"],
  ["other", "Other issue"],
];
const MAX_PHOTO_COUNT = 5;
const MAX_PHOTO_SIZE = 5 * 1024 * 1024;
const PHOTO_TYPES = new Set(["image/jpeg", "image/png", "image/webp"]);
const STATUS_ORDER = [
  "submitted",
  "under_review",
  "approved",
  "return_instructions_sent",
  "in_transit",
  "received",
  "refund_processing",
  "refunded",
  "closed",
];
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

async function api(url, options = {}) {
  const result = await fetch(url, {
    credentials: "same-origin",
    ...options,
    headers: {
      ...(options.body instanceof FormData ? {} : { "Content-Type": "application/json" }),
      ...(options.headers || {}),
    },
  });
  const data = await result.json().catch(() => ({}));
  if (!result.ok) throw new Error(data.error || "Could not complete the request");
  return data;
}

function money(value, currency = "EUR") {
  return new Intl.NumberFormat("en-GB", { style: "currency", currency }).format(Number(value || 0));
}

function date(value) {
  if (!value) return "Not available";
  return new Date(value).toLocaleString("en-GB", { dateStyle: "medium", timeStyle: "short" });
}

function RequestTimeline({ request }) {
  const events = request.return_request_events || [];
  const currentIndex = STATUS_ORDER.indexOf(request.status);
  return (
    <ol className="returns-center__timeline">
      {STATUS_ORDER.filter((status) => status !== "rejected").map((status, index) => {
        const event = events.find((item) => item.new_status === status || item.event_type === status);
        const complete = currentIndex >= index && request.status !== "rejected";
        return (
          <li className={complete ? "is-complete" : ""} key={status}>
            <span className="returns-center__timeline-dot" />
            <span>{STATUS_LABELS[status]}</span>
            {event && <time>{date(event.created_at)}</time>}
          </li>
        );
      })}
      {request.status === "rejected" && (
        <li className="is-rejected">
          <span className="returns-center__timeline-dot" />
          <span>Rejected</span>
          {request.rejection_reason && <p>{request.rejection_reason}</p>}
        </li>
      )}
    </ol>
  );
}

export default function ReturnsCenter({ guest = false }) {
  const location = useLocation();
  const navigate = useNavigate();
  const [requests, setRequests] = useState([]);
  const [orders, setOrders] = useState([]);
  const [selectedId, setSelectedId] = useState("");
  const [selectedOrderId, setSelectedOrderId] = useState("");
  const [requestType, setRequestType] = useState(
    new URLSearchParams(location.search).get("type") === "withdrawal" ? "withdrawal" : "other",
  );
  const [description, setDescription] = useState("");
  const [quantities, setQuantities] = useState({});
  const [files, setFiles] = useState([]);
  const [pendingUploads, setPendingUploads] = useState(null);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [guestForm, setGuestForm] = useState({ orderId: "", email: "", code: "" });
  const [codeSent, setCodeSent] = useState(false);
  const [guestVerified, setGuestVerified] = useState(false);

  const selectedOrder = useMemo(
    () => orders.find((order) => order.id === selectedOrderId) || null,
    [orders, selectedOrderId],
  );
  const selectedRequest = useMemo(
    () => requests.find((request) => request.id === selectedId) || null,
    [requests, selectedId],
  );

  const choosePhotos = (event) => {
    const chosen = Array.from(event.target.files || []);
    const valid = chosen.filter((file) => PHOTO_TYPES.has(file.type) && file.size > 0 && file.size <= MAX_PHOTO_SIZE);
    const invalidCount = chosen.length - valid.length;
    const availableSlots = Math.max(0, MAX_PHOTO_COUNT - files.length);
    const accepted = valid.slice(0, availableSlots);
    const duplicateCount = accepted.filter((file) =>
      files.some((existing) =>
        existing.name === file.name &&
        existing.size === file.size &&
        existing.lastModified === file.lastModified,
      ),
    ).length;
    const uniqueFiles = accepted.filter((file) =>
      !files.some((existing) =>
        existing.name === file.name &&
        existing.size === file.size &&
        existing.lastModified === file.lastModified,
      ),
    );
    setFiles((current) => [...current, ...uniqueFiles]);
    if (invalidCount > 0) {
      setError("Choose JPEG, PNG, or WebP photos smaller than 5 MB each.");
    } else if (valid.length > availableSlots || duplicateCount > 0) {
      setError(`A request can include up to ${MAX_PHOTO_COUNT} different photos.`);
    } else {
      setError("");
    }
    event.target.value = "";
  };

  const uploadPhotos = async (requestId, photos) => {
    const failed = [];
    for (const file of photos) {
      const formData = new FormData();
      formData.set("file", file);
      try {
        await api(`/api/returns/${requestId}/attachments`, {
          method: "POST",
          body: formData,
        });
      } catch (uploadError) {
        failed.push({ file, error: uploadError.message });
      }
    }
    return failed;
  };

  const retryPendingPhotos = async () => {
    if (!pendingUploads || saving) return;
    setSaving(true);
    setError("");
    try {
      const failed = await uploadPhotos(pendingUploads.requestId, pendingUploads.files);
      if (failed.length) {
        setPendingUploads({ ...pendingUploads, files: failed.map(({ file }) => file) });
        setError(`Could not upload ${failed.length} photo(s): ${failed[0].error}`);
      } else {
        setPendingUploads(null);
        setMessage("All selected photos were added to the return request.");
      }
      await reload();
      setSelectedId(pendingUploads.requestId);
    } finally {
      setSaving(false);
    }
  };

  const reload = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      if (guest) {
        if (!guestVerified) return;
        const [requestData, orderData] = await Promise.all([
          api("/api/returns"),
          api("/api/returns/guest-order"),
        ]);
        setRequests(requestData.requests || []);
        const requestId = new URLSearchParams(location.search).get("requestId");
        setSelectedId(requestId || "");
        setOrders(orderData.order ? [orderData.order] : []);
        setSelectedOrderId(orderData.order?.id || "");
      } else {
        const [requestData, orderData] = await Promise.all([
          api("/api/returns"),
          api("/api/returns/orders"),
        ]);
        setRequests(requestData.requests || []);
        const requestId = new URLSearchParams(location.search).get("requestId");
        setSelectedId(requestId || "");
        setOrders(orderData.orders || []);
        const queryOrderId = new URLSearchParams(location.search).get("orderId");
        setSelectedOrderId(queryOrderId || "");
      }
    } catch (loadError) {
      setError(loadError.message);
    } finally {
      setLoading(false);
    }
  }, [guest, guestVerified, location.search]);

  useEffect(() => {
    reload();
  }, [reload]);

  const sendGuestCode = async (event) => {
    event.preventDefault();
    setError("");
    try {
      await api("/api/returns/guest-link", {
        method: "POST",
        body: JSON.stringify(guestForm),
      });
      setCodeSent(true);
      setMessage("If the order details match, a verification code will be emailed.");
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const verifyGuestCode = async (event) => {
    event.preventDefault();
    setError("");
    try {
      await api("/api/returns/guest-verify", {
        method: "POST",
        body: JSON.stringify(guestForm),
      });
      setGuestVerified(true);
      setMessage("");
    } catch (requestError) {
      setError(requestError.message);
    }
  };

  const submit = async (event) => {
    event.preventDefault();
    if (!selectedOrder) return;
    setSaving(true);
    setError("");
    try {
      const selectedItems = Object.entries(quantities)
        .map(([orderItemId, quantity]) => ({ orderItemId: String(orderItemId), quantity: Number(quantity) }))
        .filter((item) => item.quantity > 0);
      const created = await api("/api/returns", {
        method: "POST",
        body: JSON.stringify({
          orderId: selectedOrder.id,
          requestType,
          description,
          items: selectedItems,
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      const requestId = created.request.id;
      const failed = await uploadPhotos(requestId, files);
      setPendingUploads(failed.length ? {
        requestId,
        files: failed.map(({ file }) => file),
      } : null);
      setDescription("");
      setQuantities({});
      setFiles([]);
      await reload();
      setSelectedId(requestId);
      setMessage(
        failed.length
          ? `Request ${created.request.return_reference} was submitted. ${failed.length} photo(s) could not be uploaded; they are kept here so you can retry.`
          : `Request ${created.request.return_reference} was submitted${files.length ? ` with ${files.length} photo(s)` : ""}.`,
      );
      if (failed.length) setError(`Photo upload failed: ${failed[0].error}`);
    } catch (requestError) {
      setError(requestError.message);
    } finally {
      setSaving(false);
    }
  };

  if (guest && !guestVerified) {
    return (
      <main className="returns-center section container">
        <header className="returns-center__header">
          <p className="returns-center__eyebrow">AL-WARDA · RETURNS</p>
          <h1>Access a guest order</h1>
          <p>Verify the email used at checkout to submit a request or track its status.</p>
        </header>
        <form className="returns-center__card returns-center__guest-form" onSubmit={codeSent ? verifyGuestCode : sendGuestCode}>
          <label>
            Order number (for example, AW-123456)
            <input required value={guestForm.orderId} onChange={(event) => setGuestForm({ ...guestForm, orderId: event.target.value })} />
          </label>
          <label>
            Checkout email
            <input required type="email" autoComplete="email" value={guestForm.email} onChange={(event) => setGuestForm({ ...guestForm, email: event.target.value })} />
          </label>
          {codeSent && (
            <label>
              Verification code
              <input required inputMode="numeric" pattern="[0-9]{6}" maxLength={6} value={guestForm.code} onChange={(event) => setGuestForm({ ...guestForm, code: event.target.value })} />
            </label>
          )}
          {error && <p className="returns-center__error" role="alert">{error}</p>}
          {message && <p className="returns-center__success" role="status">{message}</p>}
          <button className="returns-center__button" disabled={saving} type="submit">
            {codeSent ? "Verify email" : "Send verification code"}
          </button>
        </form>
      </main>
    );
  }

  return (
    <main className="returns-center section container">
      <header className="returns-center__header">
        <p className="returns-center__eyebrow">AL-WARDA · CUSTOMER CARE</p>
        <h1>Returns &amp; withdrawal requests</h1>
        <p>Submit a request or follow its progress. Exercising your right of withdrawal does not require a reason.</p>
      </header>
      {error && <p className="returns-center__error" role="alert">{error}</p>}
      {message && <p className="returns-center__success" role="status">{message}</p>}
      {loading ? (
        <div className="returns-center__loading">Loading your requests…</div>
      ) : (
        <div className="returns-center__layout">
          <section className="returns-center__card">
            <h2>Submit a request</h2>
            <form onSubmit={submit}>
              <label>
                Order
                <select required value={selectedOrderId} disabled={guest} onChange={(event) => setSelectedOrderId(event.target.value)}>
                  <option value="">Choose an order</option>
                  {orders.map((order) => <option key={order.id} value={order.id}>#{order.orderNumber} · {date(order.createdAt)}</option>)}
                </select>
              </label>
              <label>
                Request type
                <select value={requestType} onChange={(event) => setRequestType(event.target.value)}>
                  {TYPES.map(([value, label]) => <option key={value} value={value}>{label}</option>)}
                </select>
              </label>
              {selectedOrder && (
                <fieldset className="returns-center__items">
                  <legend>Select products and quantities</legend>
                  {selectedOrder.items.map((item) => (
                    <label className="returns-center__item" key={item.orderItemId}>
                      <span>{item.name}<small>Purchased: {item.quantity} · {money(item.unitPrice)}</small></span>
                      <input
                        aria-label={`Quantity of ${item.name}`}
                        type="number"
                        min="0"
                        max={item.quantity}
                        value={quantities[item.orderItemId] || ""}
                        onChange={(event) => setQuantities({ ...quantities, [item.orderItemId]: event.target.value })}
                      />
                    </label>
                  ))}
                </fieldset>
              )}
              <label>
                Description {requestType === "withdrawal" ? "(optional)" : ""}
                <textarea
                  maxLength={2000}
                  required={requestType !== "withdrawal"}
                  rows={4}
                  value={description}
                  onChange={(event) => setDescription(event.target.value)}
                  placeholder={requestType === "withdrawal" ? "No reason is required to exercise your right of withdrawal." : "Describe the issue."}
                />
              </label>
              <label>
                Photos (optional, up to {MAX_PHOTO_COUNT}, 5 MB each)
                <input type="file" accept="image/jpeg,image/png,image/webp" multiple onChange={choosePhotos} />
              </label>
              {files.length > 0 && (
                <ul className="returns-center__file-list" aria-label="Selected photos">
                  {files.map((file, index) => (
                    <li key={`${file.name}-${file.size}-${file.lastModified}`}>
                      <span>{file.name} · {(file.size / 1024 / 1024).toFixed(1)} MB</span>
                      <button type="button" aria-label={`Remove ${file.name}`} onClick={() => setFiles((current) => current.filter((_, fileIndex) => fileIndex !== index))}>Remove</button>
                    </li>
                  ))}
                </ul>
              )}
              <p className="returns-center__legal-note">
                Withdrawal and defective/incorrect product remedies are handled separately. Eligibility and deadlines are checked using order records.
              </p>
              <button className="returns-center__button" disabled={saving || !selectedOrder} type="submit">
                {saving ? "Submitting…" : "Submit request"}
              </button>
            </form>
          </section>

          <section className="returns-center__card">
            <h2>Your requests</h2>
            {!requests.length ? (
              <p>No return requests yet.</p>
            ) : (
              <div className="returns-center__request-list">
                {requests.map((request) => (
                  <button
                    className={`returns-center__request ${selectedId === request.id ? "is-active" : ""}`}
                    key={request.id}
                    onClick={() => setSelectedId(request.id)}
                    type="button"
                  >
                    <strong>{request.return_reference}</strong>
                    <span>Order #{request.order_number}</span>
                    <span className="returns-center__status">{STATUS_LABELS[request.status] || request.status}</span>
                  </button>
                ))}
              </div>
            )}
            {selectedRequest && (
              <article className="returns-center__detail">
                <div className="returns-center__detail-heading">
                  <div><small>Request reference</small><h3>{selectedRequest.return_reference}</h3></div>
                  <span className="returns-center__status">{STATUS_LABELS[selectedRequest.status] || selectedRequest.status}</span>
                </div>
                <p>Order #{selectedRequest.order_number} · Submitted {date(selectedRequest.submitted_at)}</p>
                <p><strong>Type:</strong> {TYPES.find(([type]) => type === selectedRequest.request_type)?.[1] || selectedRequest.request_type}</p>
                <ul>
                  {(selectedRequest.return_request_items || []).map((item) => (
                    <li key={item.id}>{item.product_name} × {item.quantity}</li>
                  ))}
                </ul>
                {selectedRequest.administrator_notes && <p>{selectedRequest.administrator_notes}</p>}
                {selectedRequest.return_shipping_address && <p><strong>Return address:</strong> {selectedRequest.return_shipping_address}</p>}
                {selectedRequest.return_tracking_number && <p><strong>Tracking:</strong> {selectedRequest.return_tracking_number}</p>}
                {(Number(selectedRequest.approved_refund_amount) > 0 || Number(selectedRequest.requested_refund_amount) > 0) && (
                  <p><strong>Refund amount:</strong> {money(selectedRequest.approved_refund_amount ?? selectedRequest.requested_refund_amount, selectedRequest.currency)}</p>
                )}
                {selectedRequest.refund_status && <p><strong>Refund status:</strong> {selectedRequest.refund_status.replace(/_/g, " ")}</p>}
                <RequestTimeline request={selectedRequest} />
                {(selectedRequest.return_request_events || []).filter((event) => event.message).map((event) => (
                  <p className="returns-center__event-message" key={event.id}>{event.message}</p>
                ))}
                {selectedRequest.return_attachments?.length > 0 && (
                  <div className="returns-center__attachments">
                    <strong>Evidence</strong>
                    {selectedRequest.return_attachments.map((file) => (
                      <a href={`/api/returns/${selectedRequest.id}/attachments/${file.id}`} key={file.id} rel="noreferrer" target="_blank">{file.file_name}</a>
                    ))}
                  </div>
                )}
                {pendingUploads?.requestId === selectedRequest.id && pendingUploads.files.length > 0 && (
                  <div className="returns-center__pending-uploads" role="status">
                    <p>{pendingUploads.files.length} photo(s) still need to be uploaded. They remain selected until you leave this page.</p>
                    <button className="returns-center__button" disabled={saving} onClick={retryPendingPhotos} type="button">
                      {saving ? "Uploading…" : "Retry photo upload"}
                    </button>
                  </div>
                )}
              </article>
            )}
          </section>
        </div>
      )}
      {!guest && <p className="returns-center__back"><Link to="/orders/current">Back to your orders</Link></p>}
      {guest && <button className="returns-center__text-button" onClick={async () => {
        await api("/api/returns/guest-logout", { method: "POST", body: "{}" }).catch(() => {});
        navigate("/returns/guest");
        setGuestVerified(false);
      }} type="button">Sign out of guest order access</button>}
    </main>
  );
}
