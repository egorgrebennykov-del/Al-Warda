import { getAllUsers, resolveUserRoles, isPrivileged } from "./auth.js";
import { restUrl } from "./restBase.js";
import { pruneExpiredMessages } from "./messageRetention.js";

async function dispatchGuestEmail({
  to,
  userName = "Valued Guest",
  adminName = "Al-Warda Concierge",
  subject = "Al-Warda Parfumes — Concierge Reply",
  text = "",
  language = "en",
  translated = false,
}) {
  const cleanTo = String(to || "")
    .trim()
    .toLowerCase();
  const mailRes = await fetch("/api/email/send", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    credentials: "same-origin",
    body: JSON.stringify({
      to: cleanTo,
      template: "inquiry_reply",
      data: {
        userName: String(userName || "Valued Guest").trim(),
        adminName: String(adminName || "Al-Warda Concierge").trim(),
        subject: String(subject || "Al-Warda Parfumes — Concierge Reply").trim(),
        text: String(text || "").trim(),
        language: String(language || "en").trim(),
        translated: Boolean(translated),
      },
    }),
  });
  const json = await mailRes.json().catch(() => ({}));
  if (mailRes.ok) {
    return json;
  }
  return {
    error: json.message || json.error || "Email delivery failed",
  };
}

async function translateInquiryViaApi({
  text,
  targetLang = "auto",
  uiLanguage = "ru",
}) {
  try {
    const res = await fetch("/api/translate-inquiry", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text, targetLang, uiLanguage }),
    });
    if (res.ok) {
      return await res.json();
    }
  } catch (err) {
    console.warn("Inquiry translation skipped:", err);
  }
  return null;
}

const TABLE_URL = restUrl("inquiries");
const headers = {
  apikey: "",
  Authorization: "",
  "Content-Type": "application/json",
};

/**
 * Fetch all available admins for load balancing.
 * Finds all users with the 'admin' role. If none have 'admin', falls back to any privileged user.
 */
export async function getCandidateAdmins() {
  const allUsers = await getAllUsers();
  const admins = allUsers.filter((u) => resolveUserRoles(u).includes("admin"));

  if (admins.length > 0) {
    return admins;
  }

  // Fallback to any privileged user if no explicit admin role exists yet
  const privileged = allUsers.filter((u) => isPrivileged(u));
  if (privileged.length > 0) {
    return privileged;
  }

  // Fallback placeholder if no users exist
  return [
    {
      id: "warda_admin_default",
      firstName: "Администратор",
      lastName: "Al-Warda",
      email: "alwardaperf@gmail.com",
    },
  ];
}

const DEFAULT_ADMIN_FALLBACK = {
  id: "warda_admin_default",
  firstName: "Администратор",
  lastName: "Al-Warda",
  email: "alwardaperf@gmail.com",
};

const inFlightInquiryCreations = new Map();

function formatAdminDisplayName(admin) {
  if (!admin) return "Администратор";
  return (
    `${admin.firstName || ""} ${admin.lastName || ""}`.trim() ||
    admin.email ||
    "Администратор"
  );
}

/**
 * Pure load-balancer: picks the admin with the fewest assigned inquiries.
 * Ties are broken by least-recently-assigned timestamp (round-robin fairness),
 * then deterministically by admin id.
 */
export function selectBalancedAdmin(
  admins,
  inquiries = [],
  { excludeUserId = null } = {},
) {
  if (!Array.isArray(admins) || admins.length === 0) {
    return { ...DEFAULT_ADMIN_FALLBACK };
  }

  let pool = admins.filter((a) => a && a.id);
  if (pool.length === 0) {
    return { ...DEFAULT_ADMIN_FALLBACK };
  }

  if (excludeUserId && pool.length > 1) {
    const filtered = pool.filter((a) => a.id !== excludeUserId);
    if (filtered.length > 0) {
      pool = filtered;
    }
  }

  if (pool.length === 1) {
    return pool[0];
  }

  const stats = new Map();
  for (const admin of pool) {
    stats.set(admin.id, { count: 0, lastAssignedAt: "" });
  }

  if (Array.isArray(inquiries)) {
    for (const inq of inquiries) {
      const info = inq?.interlocutors_info;
      const aid = info?.adminId;
      if (!aid || !stats.has(aid)) continue;

      const entry = stats.get(aid);
      entry.count += 1;
      const ts = String(info?.assignedAt || inq?.created_at || "");
      if (ts && (!entry.lastAssignedAt || ts > entry.lastAssignedAt)) {
        entry.lastAssignedAt = ts;
      }
    }
  }

  const sorted = [...pool].sort((a, b) => {
    const sa = stats.get(a.id);
    const sb = stats.get(b.id);
    if (sa.count !== sb.count) {
      return sa.count - sb.count;
    }
    if (sa.lastAssignedAt !== sb.lastAssignedAt) {
      if (!sa.lastAssignedAt) return -1;
      if (!sb.lastAssignedAt) return 1;
      return sa.lastAssignedAt.localeCompare(sb.lastAssignedAt);
    }
    return String(a.id).localeCompare(String(b.id));
  });

  return sorted[0];
}

/**
 * Assigns an admin to an inquiry using load-balancing (least inquiries assigned,
 * with round-robin tie-breaking by least-recently-assigned).
 */
export async function assignAdminForNewInquiry({ excludeUserId = null } = {}) {
  try {
    const admins = await getCandidateAdmins();
    if (!admins || admins.length === 0) {
      return { ...DEFAULT_ADMIN_FALLBACK };
    }
    if (admins.length === 1) {
      return admins[0];
    }

    // Query all inquiries to count distribution and last assignment time
    const res = await fetch(`${TABLE_URL}?select=interlocutors_info,created_at`, {
      headers,
    });
    if (res.ok) {
      const list = await res.json();
      return selectBalancedAdmin(admins, Array.isArray(list) ? list : [], {
        excludeUserId,
      });
    }
    return selectBalancedAdmin(admins, [], { excludeUserId });
  } catch (err) {
    console.warn("Error calculating admin load balance:", err);
    return { ...DEFAULT_ADMIN_FALLBACK };
  }
}

/**
 * Prunes messages older than 30 days from an inquiry's chat array
 * and persists the cleanup to the database when expired messages are found.
 */
export function sanitizeInquiryRetention(inquiry, { persist = true } = {}) {
  if (!inquiry || !Array.isArray(inquiry.chat)) return inquiry;
  const { messages, removedCount } = pruneExpiredMessages(inquiry.chat);
  if (removedCount === 0) return inquiry;

  if (persist && inquiry.id) {
    fetch(`${TABLE_URL}?id=eq.${encodeURIComponent(inquiry.id)}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ chat: messages }),
    }).catch((err) => {
      console.warn("Could not persist 30-day inquiry cleanup:", err);
    });
  }

  return { ...inquiry, chat: messages };
}

/**
 * Fetch a single inquiry by its ID.
 */
export async function fetchInquiryById(inquiryId) {
  if (!inquiryId) return null;
  // Prefer owner-scoped server endpoint (works for guests & customers without exposing /api/rest/v1/inquiries)
  try {
    const supRes = await fetch(
      `/api/support/inquiry?id=${encodeURIComponent(inquiryId)}`,
      { credentials: "same-origin" },
    );
    if (supRes.ok) {
      const supJson = await supRes.json().catch(() => null);
      if (supJson?.inquiry) return sanitizeInquiryRetention(supJson.inquiry);
    }
  } catch {}
  const res = await fetch(
    `${TABLE_URL}?id=eq.${encodeURIComponent(inquiryId)}&limit=1`,
    { headers, credentials: "same-origin" },
  );
  if (!res.ok) return null;
  const data = await res.json();
  return data?.[0] ? sanitizeInquiryRetention(data[0]) : null;
}

/**
 * Fetch existing inquiry for a registered user or a guest email.
 */
export async function fetchUserInquiry({ userId = null, userEmail = null }) {
  try {
    if (userId) {
      const url = `${TABLE_URL}?select=*&interlocutors_info->>userId=eq.${encodeURIComponent(userId)}&order=created_at.desc&limit=1`;
      const res = await fetch(url, { headers });
      if (res.ok) {
        const list = await res.json();
        if (Array.isArray(list) && list.length > 0) {
          return sanitizeInquiryRetention(list[0]);
        }
      }
    }

    if (userEmail) {
      const cleanEmail = userEmail.trim().toLowerCase();
      const url = `${TABLE_URL}?select=*&interlocutors_info->>userEmail=eq.${encodeURIComponent(cleanEmail)}&order=created_at.desc&limit=1`;
      const res = await fetch(url, { headers });
      if (res.ok) {
        const list = await res.json();
        if (Array.isArray(list) && list.length > 0) {
          return sanitizeInquiryRetention(list[0]);
        }
      }
    }

    return null;
  } catch (err) {
    console.warn("Error fetching user inquiry:", err);
    return null;
  }
}

/**
 * Get or create an inquiry for the user / guest.
 */
export async function getOrCreateInquiry({
  user = null,
  guestEmail = null,
  guestName = "Гость",
  clientLanguage = "bg",
}) {
  // Primary secure server-side path (sets signed HttpOnly owner cookie & never hits admin-only REST table)
  try {
    const supRes = await fetch("/api/support/inquiry", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        guestEmail: (user?.email || guestEmail || "").trim().toLowerCase(),
        guestName: user
          ? `${user.firstName || ""} ${user.lastName || ""}`.trim() || user.email || guestName
          : guestName,
        clientLanguage,
      }),
    });
    if (supRes.ok) {
      const supJson = await supRes.json().catch(() => null);
      if (supJson?.inquiry) {
        return sanitizeInquiryRetention(supJson.inquiry);
      }
    }
  } catch {}

  const userId = user?.id || null;
  let userEmail = (user?.email || guestEmail || "").trim().toLowerCase();
  let userName = user
    ? `${user.firstName || ""} ${user.lastName || ""}`.trim() ||
      user.email ||
      "Пользователь"
    : guestName;

  // If user is registered but email was not provided in cookie, look up in database
  if (userId && (!userEmail || !userName || userName === "Пользователь")) {
    try {
      const uRes = await fetch(
        `${restUrl("user")}?id=eq.${encodeURIComponent(userId)}&limit=1`,
        { headers },
      );
      if (uRes.ok) {
        const uList = await uRes.json();
        const found = uList?.[0];
        if (found) {
          if (!userEmail && found.email) {
            userEmail = found.email.trim().toLowerCase();
          }
          if (!userName || userName === "Пользователь") {
            const fName = found.firstName ?? found.firstname ?? "";
            const lName = found.lastName ?? found.lastname ?? "";
            userName =
              `${fName} ${lName}`.trim() || found.email || "Пользователь";
          }
        }
      }
    } catch (dbErr) {
      console.warn("Could not query user table for inquiry details:", dbErr);
    }
  }

  // Fallback email for registered users so lack of email in cookie never blocks messaging
  if (userId && !userEmail) {
    userEmail = `user_${userId.slice(0, 8)}@al-warda.customer`;
  }

  const isGuest = !userId;

  if (isGuest && !userEmail) {
    throw new Error(
      "Пожалуйста, укажите ваш email для связи с администратором",
    );
  }

  const dedupeKey = userId ? `uid:${userId}` : `email:${userEmail}`;
  if (inFlightInquiryCreations.has(dedupeKey)) {
    return inFlightInquiryCreations.get(dedupeKey);
  }

  const work = (async () => {
    // Check if inquiry already exists
    const existing = await fetchUserInquiry({ userId, userEmail });
    if (existing) {
      const currentAdminId = existing.interlocutors_info?.adminId;
      const candidates = await getCandidateAdmins().catch(() => []);
      const hasValidAssignedAdmin =
        currentAdminId &&
        currentAdminId !== DEFAULT_ADMIN_FALLBACK.id &&
        candidates.some((a) => a.id === currentAdminId);

      // If the inquiry was orphaned (default placeholder or demoted admin), reassign evenly
      if (
        !hasValidAssignedAdmin &&
        candidates.length > 0 &&
        candidates[0].id !== DEFAULT_ADMIN_FALLBACK.id
      ) {
        try {
          const reassignedAdmin = await assignAdminForNewInquiry({
            excludeUserId: userId,
          });
          if (reassignedAdmin?.id && reassignedAdmin.id !== currentAdminId) {
            const updatedInfo = {
              ...(existing.interlocutors_info || {}),
              adminId: reassignedAdmin.id,
              adminName: formatAdminDisplayName(reassignedAdmin),
              adminEmail: reassignedAdmin.email || "",
              assignedAt: new Date().toISOString(),
            };
            const patchRes = await fetch(
              `${TABLE_URL}?id=eq.${encodeURIComponent(existing.id)}`,
              {
                method: "PATCH",
                headers: { ...headers, Prefer: "return=representation" },
                body: JSON.stringify({ interlocutors_info: updatedInfo }),
              },
            );
            if (patchRes.ok) {
              const patched = await patchRes.json().catch(() => null);
              if (patched?.[0]) return patched[0];
            }
          }
        } catch (reassignErr) {
          console.warn("Could not reassign orphaned inquiry:", reassignErr);
        }
      }
      return existing;
    }

    // Load-balance and pick an admin
    const assignedAdmin = await assignAdminForNewInquiry({
      excludeUserId: userId,
    });
    const adminName = formatAdminDisplayName(assignedAdmin);

    const newInquiryPayload = {
      interlocutors_info: {
        userId,
        userEmail,
        userName: userName || "Пользователь",
        isGuest,
        adminId: assignedAdmin.id,
        adminName,
        adminEmail: assignedAdmin.email || "",
        assignedAt: new Date().toISOString(),
      },
      chat: [],
      notifications_admin: 0,
      notifications_user: 0,
    };

    const createRes = await fetch(TABLE_URL, {
      method: "POST",
      headers: { ...headers, Prefer: "return=representation" },
      body: JSON.stringify(newInquiryPayload),
    });

    if (!createRes.ok) {
      const err = await createRes.json().catch(() => null);
      throw new Error(err?.message || "Failed to create inquiry");
    }

    const created = await createRes.json();
    return created?.[0] || null;
  })();

  inFlightInquiryCreations.set(dedupeKey, work);
  try {
    return await work;
  } finally {
    inFlightInquiryCreations.delete(dedupeKey);
  }
}

/**
 * Pre-filter user inquiry message with AI before delivering to administrator.
 */
export async function filterInquiryMessage({ text, language = "ru" }) {
  if (!text || !text.trim()) {
    return {
      allowed: false,
      reason:
        language === "ru"
          ? "Сообщение не может быть пустым."
          : "Message cannot be empty.",
    };
  }

  try {
    const res = await fetch("/api/filter-inquiry-message", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ text: text.trim(), language }),
    });

    if (res.ok) {
      return await res.json();
    }
  } catch (err) {
    console.warn("AI inquiry filter network error:", err);
  }

  return { allowed: true };
}

/**
 * Send a message within an inquiry.
 * If sender === 'admin' and the recipient is a guest, sends an email notification.
 */
export async function sendInquiryMessage({
  inquiryId,
  text,
  sender = "user", // "user" | "admin"
  senderUser = null,
  clientLanguage = null,
}) {
  if (!inquiryId || !text?.trim()) {
    throw new Error("Не указан ID диалога или текст сообщения");
  }

  const cleanText = text.trim();

  // If message is from user to admin, filter via AI & send via owner-scoped server endpoint
  if (sender === "user") {
    const check = await filterInquiryMessage({
      text: cleanText,
      language: clientLanguage || "bg",
    });
    if (!check.allowed) {
      throw new Error(
        check.reason ||
          "Сообщение отклонено: администратор принимает сообщения только по вопросам парфюмерии, заказов, работы магазина или сотрудничества.",
      );
    }

    const supRes = await fetch("/api/support/inquiry/message", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        inquiryId,
        text: cleanText,
        clientLanguage: clientLanguage || "bg",
      }),
    });
    const supJson = await supRes.json().catch(() => null);
    if (supRes.ok && supJson?.inquiry) {
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent("warda-inquiries-updated"));
      }
      return sanitizeInquiryRetention(supJson.inquiry);
    }
    if (supRes.status === 400 && supJson?.error) {
      throw new Error(supJson.error);
    }
  }
  let inquiry = await fetchInquiryById(inquiryId);
  if (!inquiry) {
    // Retry once in case of network latency
    await new Promise((r) => setTimeout(r, 400));
    inquiry = await fetchInquiryById(inquiryId);
  }

  if (!inquiry) {
    throw new Error("Диалог не найден. Попробуйте обновить страницу.");
  }

  const info = inquiry.interlocutors_info || {};
  if (
    sender === "admin" &&
    info.adminId &&
    senderUser?.id &&
    info.adminId !== senderUser.id
  ) {
    throw new Error(
      "Доступ запрещён: этот диалог закреплён за другим ответственным администратором.",
    );
  }
  const isGuest = Boolean(info.isGuest);
  const currentChat = pruneExpiredMessages(
    Array.isArray(inquiry.chat) ? inquiry.chat : [],
  ).messages;

  const messageId = `msg_${Date.now()}_${Math.random().toString(36).substring(2, 7)}`;
  const senderName =
    sender === "admin"
      ? senderUser
        ? `${senderUser.firstName || ""} ${senderUser.lastName || ""}`.trim() ||
          senderUser.email
        : info.adminName || "Администратор"
      : senderUser
        ? `${senderUser.firstName || ""} ${senderUser.lastName || ""}`.trim() ||
          senderUser.email
        : info.userName || "Пользователь";

  let detectedUserLang = null;
  let translatedPayload = null;
  let targetClientLang = info.clientLanguage || null;

  if (sender === "user") {
    const langRes = await translateInquiryViaApi({
      text: cleanText,
      targetLang: "auto",
      uiLanguage: clientLanguage || info.clientLanguage || "ru",
    });
    detectedUserLang =
      langRes?.sourceLang || clientLanguage || info.clientLanguage || "ru";
    targetClientLang = detectedUserLang;
  } else {
    if (!targetClientLang) {
      const lastUserMsg = [...currentChat]
        .reverse()
        .find((m) => m?.sender === "user" && (m?.language || m?.text));
      if (lastUserMsg?.language) {
        targetClientLang = lastUserMsg.language;
      } else if (lastUserMsg?.text) {
        const detectedFromHistory = await translateInquiryViaApi({
          text: lastUserMsg.text,
          targetLang: "auto",
          uiLanguage: "ru",
        });
        targetClientLang = detectedFromHistory?.sourceLang || null;
      }
    }
    if (!targetClientLang) {
      const detectedFromAdmin = await translateInquiryViaApi({
        text: cleanText,
        targetLang: "auto",
        uiLanguage: "ru",
      });
      targetClientLang = detectedFromAdmin?.sourceLang || "ru";
    }
    if (targetClientLang) {
      const trRes = await translateInquiryViaApi({
        text: cleanText,
        targetLang: targetClientLang,
        uiLanguage: targetClientLang,
      });
      if (trRes?.translated && trRes?.text) {
        translatedPayload = {
          translatedText: trRes.text,
          translatedTo: targetClientLang,
          sourceLanguage: trRes.sourceLang || "auto",
        };
      }
    }
  }

  const newMsg = {
    id: messageId,
    sender,
    senderId: senderUser?.id || null,
    senderName,
    text: cleanText,
    ...(detectedUserLang ? { language: detectedUserLang } : {}),
    ...(translatedPayload || {}),
    timestamp: new Date().toISOString(),
    deliveredViaEmail: sender === "admin" && isGuest,
  };

  const updatedChat = [...currentChat, newMsg];
  const updatePayload = {
    chat: updatedChat,
  };

  const resolvedLangToPersist =
    sender === "user" ? detectedUserLang : targetClientLang;
  if (
    resolvedLangToPersist &&
    resolvedLangToPersist !== info.clientLanguage
  ) {
    updatePayload.interlocutors_info = {
      ...info,
      clientLanguage: resolvedLangToPersist,
    };
  }

  if (sender === "user") {
    updatePayload.notifications_admin = (inquiry.notifications_admin || 0) + 1;
  } else {
    updatePayload.notifications_user = (inquiry.notifications_user || 0) + 1;
  }

  const patchRes = await fetch(
    `${TABLE_URL}?id=eq.${encodeURIComponent(inquiryId)}`,
    {
      method: "PATCH",
      headers: { ...headers, Prefer: "return=representation" },
      body: JSON.stringify(updatePayload),
    },
  );

  if (!patchRes.ok) {
    const errData = await patchRes.json().catch(() => null);
    throw new Error(
      errData?.message || "Не удалось отправить сообщение на сервер",
    );
  }

  // If the sender is an admin and the recipient is a guest, queue a throttled
  // email notification instead of emailing on every reply. The Worker cron
  // dispatches the first reminder after 1 hour (if still unread) and a second
  // one after 24 hours. Once the guest reads the chat, the queue is cleared.
  let emailDeliveryResult = null;
  if (sender === "admin" && isGuest && info.userEmail) {
    const existingNotify = info.emailNotify || {};
    const sentCount = Number(existingNotify.sentCount || 0);
    if (sentCount < 2) {
      updatePayload.interlocutors_info = {
        ...(updatePayload.interlocutors_info || info),
        emailNotify: {
          pendingSince:
            existingNotify.pendingSince || new Date().toISOString(),
          lastSentAt: existingNotify.lastSentAt || null,
          sentCount,
        },
      };
      emailDeliveryResult = { queued: true };
    }
  }

  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("warda-inquiries-updated"));
  }

  const updatedRow = await patchRes.json().catch(() => null);
  const resultObj = updatedRow?.[0] || { ...inquiry, ...updatePayload };
  return {
    ...resultObj,
    emailResult: emailDeliveryResult,
  };
}

/**
 * Transfer an inquiry/client to another administrator.
 * Records the transfer in interlocutors_info.transferHistory and adds a system message to the chat.
 */
export async function transferInquiryAdmin({
  inquiryId,
  toAdminId,
  toAdminName,
  toAdminEmail = "",
  reason = "",
  fromAdminUser = null,
}) {
  if (!inquiryId || !toAdminId) {
    throw new Error("Не указан ID диалога или администратора");
  }

  let inquiry = await fetchInquiryById(inquiryId);
  if (!inquiry) {
    throw new Error("Диалог не найден");
  }

  const info = inquiry.interlocutors_info || {};
  const fromAdminId = fromAdminUser?.id || info.adminId || "admin";
  const fromAdminName =
    (fromAdminUser
      ? `${fromAdminUser.firstName || ""} ${fromAdminUser.lastName || ""}`.trim() ||
        fromAdminUser.email
      : null) ||
    info.adminName ||
    "Администратор";

  const transferTimestamp = new Date().toISOString();
  const transferEntry = {
    id: `tr_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    fromAdminId,
    fromAdminName,
    toAdminId,
    toAdminName: toAdminName || "Администратор",
    toAdminEmail: toAdminEmail || "",
    reason: (reason || "").trim(),
    timestamp: transferTimestamp,
  };

  const currentHistory = Array.isArray(info.transferHistory)
    ? info.transferHistory
    : [];
  const updatedHistory = [...currentHistory, transferEntry];

  const updatedInfo = {
    ...info,
    adminId: toAdminId,
    adminName: toAdminName || "Администратор",
    adminEmail: toAdminEmail || info.adminEmail || "",
    transferHistory: updatedHistory,
  };

  const cleanReason = (reason || "").trim();
  const systemText = cleanReason
    ? `Диалог передан: ${fromAdminName} → ${toAdminName}. Причина: ${cleanReason}`
    : `Диалог передан: ${fromAdminName} → ${toAdminName}`;

  const currentChat = Array.isArray(inquiry.chat) ? inquiry.chat : [];
  const systemMsg = {
    id: `sys_tr_${Date.now()}`,
    sender: "system",
    text: systemText,
    timestamp: transferTimestamp,
  };

  const updatedChat = [...currentChat, systemMsg];

  const patchRes = await fetch(
    `${TABLE_URL}?id=eq.${encodeURIComponent(inquiryId)}`,
    {
      method: "PATCH",
      headers: { ...headers, Prefer: "return=representation" },
      body: JSON.stringify({
        interlocutors_info: updatedInfo,
        chat: updatedChat,
        notifications_admin: (inquiry.notifications_admin || 0) + 1,
        notifications_user: (inquiry.notifications_user || 0) + 1,
      }),
    },
  );

  if (!patchRes.ok) {
    const err = await patchRes.json().catch(() => null);
    throw new Error(err?.message || "Не удалось сохранить передачу диалога");
  }

  // Notify guest user via email if guest has provided email address
  if (info.isGuest && info.userEmail) {
    try {
      dispatchGuestEmail({
        to: info.userEmail,
        userName: info.userName || "Уважаемый гость",
        adminName: toAdminName || "Администратор",
        subject: "Ответ от службы поддержки Al-Warda",
        text: `Ваше обращение в службу поддержки передано специалисту: ${toAdminName}.${cleanReason ? ` Причина: ${cleanReason}` : ""}`,
      }).catch((mErr) =>
        console.warn("Failed to notify guest about transfer via email:", mErr),
      );
    } catch {
      // Non-blocking
    }
  }

  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent("warda-inquiries-updated"));
  }

  const updatedRow = await patchRes.json().catch(() => null);
  return (
    updatedRow?.[0] || {
      ...inquiry,
      interlocutors_info: updatedInfo,
      chat: updatedChat,
    }
  );
}

/**
 * Mark messages as read by the user (clears notifications_user).
 */
export async function markInquiryReadByUser(inquiryId) {
  if (!inquiryId) return;
  try {
    await fetch("/api/support/inquiry/read", {
      method: "POST",
      credentials: "same-origin",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ inquiryId }),
    });
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("warda-inquiries-updated"));
    }
  } catch (err) {
    console.warn("Error marking inquiry read by user:", err);
  }
}

/**
 * Mark messages as read by the admin (clears notifications_admin).
 */
export async function markInquiryReadByAdmin(inquiryId) {
  if (!inquiryId) return;
  try {
    await fetch(`${TABLE_URL}?id=eq.${encodeURIComponent(inquiryId)}`, {
      method: "PATCH",
      headers,
      body: JSON.stringify({ notifications_admin: 0 }),
    });
    if (typeof window !== "undefined") {
      window.dispatchEvent(new CustomEvent("warda-inquiries-updated"));
    }
  } catch (err) {
    console.warn("Error marking inquiry read by admin:", err);
  }
}

/**
 * Fetch inquiries assigned strictly to the responsible administrator (adminId).
 */
export async function fetchAllInquiries(adminId = null) {
  if (!adminId) return [];
  try {
    const url = `${TABLE_URL}?select=*&interlocutors_info->>adminId=eq.${encodeURIComponent(adminId)}&order=created_at.desc`;
    const res = await fetch(url, { headers });
    if (!res.ok) return [];
    const data = (await res.json()) || [];
    return Array.isArray(data)
      ? data
          .filter((i) => i.interlocutors_info?.adminId === adminId)
          .map((i) => sanitizeInquiryRetention(i))
      : [];
  } catch (err) {
    console.warn("Error fetching admin inquiries:", err);
    return [];
  }
}

/**
 * Fetch total unread notifications count strictly for the responsible administrator (adminId).
 */
export async function fetchAdminUnreadCount(adminId = null) {
  if (!adminId) return 0;
  try {
    const res = await fetch(
      `${TABLE_URL}?select=notifications_admin,interlocutors_info&interlocutors_info->>adminId=eq.${encodeURIComponent(adminId)}`,
      { headers },
    );
    if (!res.ok) return 0;
    const list = await res.json();
    if (!Array.isArray(list)) return 0;

    return list
      .filter((i) => i.interlocutors_info?.adminId === adminId)
      .reduce((acc, inq) => acc + (Number(inq.notifications_admin) || 0), 0);
  } catch (err) {
    console.warn("Error fetching admin unread count:", err);
    return 0;
  }
}
