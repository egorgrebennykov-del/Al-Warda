import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useAuth } from "./AuthContext";
import {
  addFavoriteToDb,
  fetchFavoritesFromDb,
  normalizeFavoritePerfumeId,
  readGuestFavorites,
  removeFavoriteFromDb,
  syncGuestFavoritesToDb,
} from "../../utils/favorites";

const FavoritesContext = createContext({
  favorites: [],
  favoriteIds: new Set(),
  loading: false,
  count: 0,
  isFavorite: () => false,
  toggleFavorite: async () => false,
  removeFavorite: async () => {},
  refreshFavorites: async () => {},
});

export function FavoritesProvider({ children }) {
  const { user, isLoggedIn } = useAuth();
  const userId = isLoggedIn && user?.id ? user.id : null;
  const [favorites, setFavorites] = useState(() => (userId ? [] : readGuestFavorites()));
  const [loading, setLoading] = useState(Boolean(userId));

  const refreshFavorites = useCallback(async () => {
    setLoading(true);
    try {
      if (userId) {
        await syncGuestFavoritesToDb(userId);
        const rows = await fetchFavoritesFromDb(userId);
        setFavorites(rows);
      } else {
        setFavorites(readGuestFavorites());
      }
    } catch {
      // Keep current list on transient network error
    } finally {
      setLoading(false);
    }
  }, [userId]);

  useEffect(() => {
    refreshFavorites();
  }, [refreshFavorites]);

  const favoriteIds = useMemo(
    () => new Set(favorites.map((item) => normalizeFavoritePerfumeId(item)).filter(Boolean)),
    [favorites],
  );

  const isFavorite = useCallback(
    (perfumeOrId) => {
      const id = normalizeFavoritePerfumeId(perfumeOrId);
      return Boolean(id && favoriteIds.has(id));
    },
    [favoriteIds],
  );

  const toggleFavorite = useCallback(
    async (perfume) => {
      const pid = normalizeFavoritePerfumeId(perfume);
      if (!pid) return false;
      const already = favoriteIds.has(pid);

      if (already) {
        setFavorites((prev) =>
          prev.filter((item) => normalizeFavoritePerfumeId(item) !== pid),
        );
        try {
          await removeFavoriteFromDb(pid, userId);
        } catch {
          await refreshFavorites();
        }
        return false;
      }

      const optimistic = {
        id: `opt-fav-${pid}`,
        user_id: userId,
        perfume_id: pid,
        title: String(perfume?.title || perfume?.name || "").trim(),
        brand: String(perfume?.brand || "").trim(),
        image: String(perfume?.image || "").trim(),
        price: Number(perfume?.price) || 0,
        link: String(perfume?.link || "").trim(),
        created_at: new Date().toISOString(),
      };
      setFavorites((prev) => [optimistic, ...prev]);

      try {
        const saved = await addFavoriteToDb(perfume, userId);
        if (saved) {
          setFavorites((prev) =>
            prev.map((item) =>
              normalizeFavoritePerfumeId(item) === pid ? { ...optimistic, ...saved } : item,
            ),
          );
        }
      } catch {
        await refreshFavorites();
      }
      return true;
    },
    [favoriteIds, userId, refreshFavorites],
  );

  const removeFavorite = useCallback(
    async (perfumeOrId) => {
      const pid = normalizeFavoritePerfumeId(perfumeOrId);
      if (!pid) return;
      setFavorites((prev) =>
        prev.filter((item) => normalizeFavoritePerfumeId(item) !== pid),
      );
      try {
        await removeFavoriteFromDb(pid, userId);
      } catch {
        await refreshFavorites();
      }
    },
    [userId, refreshFavorites],
  );

  const value = useMemo(
    () => ({
      favorites,
      favoriteIds,
      loading,
      count: favorites.length,
      isFavorite,
      toggleFavorite,
      removeFavorite,
      refreshFavorites,
    }),
    [favorites, favoriteIds, loading, isFavorite, toggleFavorite, removeFavorite, refreshFavorites],
  );

  return (
    <FavoritesContext.Provider value={value}>
      {children}
    </FavoritesContext.Provider>
  );
}

export function useFavorites() {
  return useContext(FavoritesContext);
}
