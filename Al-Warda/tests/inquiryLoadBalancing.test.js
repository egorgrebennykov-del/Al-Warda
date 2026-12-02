import test from "node:test";
import assert from "node:assert/strict";
import { selectBalancedAdmin } from "../utils/inquiries.js";
import { resolveUserRoles } from "../utils/auth.js";
import { renderEmailTemplate } from "../server/resendEmailService.js";
import { translateInquiryMessage } from "../server/wardaAssistantService.js";
import {
  MESSAGE_TTL_MS,
  isMessageExpired,
  pruneExpiredMessages,
} from "../utils/messageRetention.js";

test("selectBalancedAdmin distributes inquiries evenly across admins", () => {
  const admins = [
    { id: "admin-a", firstName: "Alice", email: "alice@al-warda.com" },
    { id: "admin-b", firstName: "Bob", email: "bob@al-warda.com" },
    { id: "admin-c", firstName: "Clara", email: "clara@al-warda.com" },
  ];

  const inquiries = [];
  const pickedSequence = [];

  for (let i = 0; i < 6; i += 1) {
    const chosen = selectBalancedAdmin(admins, inquiries);
    pickedSequence.push(chosen.id);
    inquiries.push({
      id: `inq-${i}`,
      created_at: `2026-12-01T10:0${i}:00.000Z`,
      interlocutors_info: {
        adminId: chosen.id,
        assignedAt: `2026-12-01T10:0${i}:00.000Z`,
      },
    });
  }

  assert.deepEqual(pickedSequence, [
    "admin-a",
    "admin-b",
    "admin-c",
    "admin-a",
    "admin-b",
    "admin-c",
  ]);
});

test("selectBalancedAdmin breaks ties by least-recently-assigned timestamp", () => {
  const admins = [
    { id: "admin-a", firstName: "Alice" },
    { id: "admin-b", firstName: "Bob" },
  ];

  // Both have 1 inquiry, but admin-a was assigned more recently than admin-b
  const inquiries = [
    {
      id: "inq-1",
      created_at: "2026-12-01T09:00:00.000Z",
      interlocutors_info: { adminId: "admin-b" },
    },
    {
      id: "inq-2",
      created_at: "2026-12-01T11:00:00.000Z",
      interlocutors_info: { adminId: "admin-a" },
    },
  ];

  const chosen = selectBalancedAdmin(admins, inquiries);
  assert.equal(chosen.id, "admin-b");
});

test("selectBalancedAdmin avoids assigning an admin to their own inquiry when others exist", () => {
  const admins = [
    { id: "admin-a", firstName: "Alice" },
    { id: "admin-b", firstName: "Bob" },
  ];

  const chosen = selectBalancedAdmin(admins, [], { excludeUserId: "admin-a" });
  assert.equal(chosen.id, "admin-b");

  // Single-admin edge case still falls back to that admin
  const singleChosen = selectBalancedAdmin([admins[0]], [], {
    excludeUserId: "admin-a",
  });
  assert.equal(singleChosen.id, "admin-a");
});

test("selectBalancedAdmin returns default fallback when admin list is empty", () => {
  const chosen = selectBalancedAdmin([], []);
  assert.equal(chosen.id, "warda_admin_default");
});

test("resolveUserRoles grants admin only to privileged users with admin role", () => {
  const adminUser = {
    id: "u1",
    status: "privileged",
    role: '["admin","developer","vip"]',
  };
  const vipOnlyUser = {
    id: "u2",
    status: "privileged",
    role: '["vip","developer"]',
  };
  const regularUser = {
    id: "u3",
    status: "user",
    role: '["admin"]',
  };

  assert.equal(resolveUserRoles(adminUser).includes("admin"), true);
  assert.equal(resolveUserRoles(vipOnlyUser).includes("admin"), false);
  assert.equal(resolveUserRoles(regularUser).includes("admin"), false);
});

test("renderEmailTemplate inquiry_reply includes brand logo and localized translated note", () => {
  const rendered = renderEmailTemplate("inquiry_reply", {
    userName: "Ion",
    adminName: "Yegor",
    text: "Bună ziua, parfumul este în stoc.",
    language: "ro",
    translated: true,
  });

  assert.match(rendered.html, /al-warda-header-logo\.png/);
  assert.match(rendered.html, /Bună ziua, Ion/);
  assert.match(rendered.html, /Tradus automat/);
  assert.match(rendered.text, /Tradus automat/);
});

test("translateInquiryMessage detects Romanian and translates Russian admin reply to Romanian", async () => {
  const detected = await translateInquiryMessage({
    text: "Bună ziua, aveți acest parfum în stoc?",
    targetLang: "auto",
    uiLanguage: "ru",
  });
  assert.equal(detected.sourceLang, "ro");
  assert.equal(detected.translated, false);

  const translated = await translateInquiryMessage({
    text: "Здравствуйте, да, аромат есть в наличии.",
    targetLang: "ro",
    uiLanguage: "ro",
  });
  assert.equal(translated.sourceLang, "ru");
  assert.equal(translated.targetLang, "ro");
  assert.equal(translated.translated, true);
  assert.ok(translated.text.length > 0);
});

test("30-day message retention expires messages after exact 30 days to the minute", () => {
  const sentAt = Date.parse("2026-09-01T12:34:00.000Z");
  const msgOld = { id: "m1", timestamp: new Date(sentAt).toISOString(), text: "old" };
  const msgFresh = {
    id: "m2",
    timestamp: new Date(sentAt + 60_000).toISOString(),
    text: "fresh",
  };

  // 1 second before 30 days: still kept
  assert.equal(isMessageExpired(msgOld, sentAt + MESSAGE_TTL_MS - 1000), false);
  // Exactly 30 days later (12:34): expired and pruned
  const at30Days = sentAt + MESSAGE_TTL_MS;
  assert.equal(isMessageExpired(msgOld, at30Days), true);
  assert.equal(isMessageExpired(msgFresh, at30Days), false);

  const { messages, removedCount } = pruneExpiredMessages([msgOld, msgFresh], {
    nowMs: at30Days,
  });
  assert.equal(removedCount, 1);
  assert.deepEqual(messages.map((m) => m.id), ["m2"]);
});
