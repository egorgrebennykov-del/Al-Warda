import { restUrl } from "./restBase.js";
import { getPerfumeUrl } from "./perfumes.js";

const TABLE_URL = restUrl("favorites");
const GUEST_FAVORITES_KEY = "warda_guest_favorites_v1";

export function normalizeFavoritePerfumeId(perfumeOrId) {
  if (perfumeOrId == null) return "";
  if (typeof perfumeOrId === "object") {
    const raw = perfumeOrId.perfume_id ?? perfumeOrId.id ?? "";
    return String(raw).replace(/^stock-/, "").trim();
  }
  return String(perfumeOrId).replace(/^stock-/, "").trim();
}

export function readGuestFavorites() {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(GUEST_FAVORITES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeGuestFavorites(items = []) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(GUEST_FAVORITES_KEY, JSON.stringify(items));
  } catch {
    // Ignore quota errors
  }
}

function buildFavoriteRecord(perfume, userId = null) {
  const perfumeId = normalizeFavoritePerfumeId(perfume);
  return {
    ...(userId ? { user_id: userId } : {}),
    perfume_id: perfumeId,
    title: String(perfume?.title || perfume?.name || "").trim(),
    brand: String(perfume?.brand || "").trim(),
    image: String(perfume?.image || "").trim(),
    price: Number(perfume?.price) || 0,
    link: String(perfume?.link || (perfume?.id ? getPerfumeUrl(perfume) : "")).trim(),
  };
}

export async function fetchFavoritesFromDb(userId) {
  if (!userId) return readGuestFavorites();
  const params = new URLSearchParams({
    select: "id,user_id,perfume_id,title,brand,image,price,link,created_at",
    user_id: `eq.${userId}`,
    order: "created_at.desc",
  });
  const res = await fetch(`${TABLE_URL}?${params.toString()}`, {
    credentials: "same-origin",
  });
  if (!res.ok) return [];
  const rows = await res.json().catch(() => []);
  return Array.isArray(rows) ? rows : [];
}

export async function addFavoriteToDb(perfume, userId) {
  const rec = buildFavoriteRecord(perfume, userId);
  if (!rec.perfume_id) return null;

  if (!userId) {
    const current = readGuestFavorites();
    if (current.some((f) => normalizeFavoritePerfumeId(f) === rec.perfume_id)) {
      return current.find((f) => normalizeFavoritePerfumeId(f) === rec.perfume_id);
    }
    const guestItem = {
      ...rec,
      id: `guest-fav-${rec.perfume_id}`,
      created_at: new Date().toISOString(),
    };
    writeGuestFavorites([guestItem, ...current]);
    return guestItem;
  }

  const res = await fetch(TABLE_URL, {
    method: "POST",
    credentials: "same-origin",
    headers: {
      "Content-Type": "application/json",
      Prefer: "return=representation",
    },
    body: JSON.stringify(rec),
  });
  if (!res.ok) {
    // Handle unique constraint duplicate gracefully
    if (res.status === 409 || res.status === 400) {
      return { ...rec, id: `fav-${rec.perfume_id}` };
    }
    throw new Error("Could not save favorite");
  }
  const data = await res.json().catch(() => null);
  return Array.isArray(data) ? data[0] : data;
}

export async function removeFavoriteFromDb(perfumeId, userId) {
  const cleanId = normalizeFavoritePerfumeId(perfumeId);
  if (!cleanId) return;

  if (!userId) {
    const next = readGuestFavorites().filter(
      (f) => normalizeFavoritePerfumeId(f) !== cleanId,
    );
    writeGuestFavorites(next);
    return;
  }

  const params = new URLSearchParams({
    user_id: `eq.${userId}`,
    perfume_id: `eq.${cleanId}`,
  });
  const res = await fetch(`${TABLE_URL}?${params.toString()}`, {
    method: "DELETE",
    credentials: "same-origin",
  });
  if (!res.ok) {
    throw new Error("Could not remove favorite");
  }
}

export async function syncGuestFavoritesToDb(userId) {
  if (!userId) return;
  const guestItems = readGuestFavorites();
  if (guestItems.length === 0) return;
  try {
    const existing = await fetchFavoritesFromDb(userId);
    const existingIds = new Set(existing.map((f) => normalizeFavoritePerfumeId(f)));
    for (const item of guestItems) {
      const pid = normalizeFavoritePerfumeId(item);
      if (pid && !existingIds.has(pid)) {
        await addFavoriteToDb(item, userId).catch(() => {});
      }
    }
    writeGuestFavorites([]);
  } catch {
    // Non-blocking sync
  }
}
