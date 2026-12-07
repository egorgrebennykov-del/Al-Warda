import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "react-router";
import { useAuth } from "./AuthContext";
import { useLanguage } from "./languageContext";
import {
  addFavoriteToDb,
  fetchFavoritesFromDb,
  normalizeFavoritePerfumeId,
  readGuestFavorites,
  removeFavoriteFromDb,
  syncGuestFavoritesToDb,
} from "../../utils/favorites";

const TOAST_TEXTS = {
  ru: { added: "Товар добавлен в избранное", view: "Посмотреть" },
  bg: { added: "Добавено в любими", view: "Виж" },
  en: { added: "Added to favorites", view: "View" },
  ro: { added: "Adăugat la favorite", view: "Vezi" },
  el: { added: "Προστέθηκε στα αγαπημένα", view: "Προβολή" },
  hu: { added: "Hozzáadva a kedvencekhez", view: "Megtekintés" },
};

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
  const { language } = useLanguage();
  const userId = isLoggedIn && user?.id ? user.id : null;
  const [favorites, setFavorites] = useState(() => (userId ? [] : readGuestFavorites()));
  const [loading, setLoading] = useState(Boolean(userId));
  const [toastOpen, setToastOpen] = useState(false);
  const toastTimerRef = useRef(null);

  const showAddedToast = useCallback(() => {
    setToastOpen(true);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => {
      setToastOpen(false);
      toastTimerRef.current = null;
    }, 3800);
  }, []);

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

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
      showAddedToast();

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

  const langKey = String(language || "en").toLowerCase().slice(0, 2);
  const toastText = TOAST_TEXTS[langKey] || TOAST_TEXTS.en;

  return (
    <FavoritesContext.Provider value={value}>
      {children}
      {toastOpen && (
        <div className="warda-fav-toast" role="status" aria-live="polite">
          <svg
            width="16"
            height="16"
            viewBox="0 0 24 24"
            fill="#e05263"
            stroke="#e05263"
            strokeWidth="2"
            strokeLinecap="round"
            strokeLinejoin="round"
            aria-hidden="true"
            className="warda-fav-toast__icon"
          >
            <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
          </svg>
          <span className="warda-fav-toast__text">{toastText.added}</span>
          <Link
            to="/favorites"
            className="warda-fav-toast__link"
            onClick={() => setToastOpen(false)}
          >
            {toastText.view}
          </Link>
        </div>
      )}
    </FavoritesContext.Provider>
  );
}

export function useFavorites() {
  return useContext(FavoritesContext);
}
