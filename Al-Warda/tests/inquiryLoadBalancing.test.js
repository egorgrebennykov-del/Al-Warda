import test from "node:test";
import assert from "node:assert/strict";
import { selectBalancedAdmin } from "../utils/inquiries.js";
import { resolveUserRoles } from "../utils/auth.js";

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
