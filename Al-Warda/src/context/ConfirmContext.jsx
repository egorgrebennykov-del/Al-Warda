import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useRef,
  useEffect,
} from "react";
import { useLanguage } from "./languageContext";
import "../components/common/ConfirmModal.css";

const ConfirmContext = createContext(null);

function renderConfirmSvg(iconName, type, size = 30) {
  const key = String(iconName || "").toLowerCase();
  const commonProps = {
    width: size,
    height: size,
    viewBox: "0 0 24 24",
    fill: "none",
    stroke: "currentColor",
    strokeWidth: "2",
    strokeLinecap: "round",
    strokeLinejoin: "round",
    "aria-hidden": "true",
    className: "warda-confirm-svg",
  };

  if (key.includes("logout")) {
    return (
      <svg {...commonProps}>
        <path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4" />
        <polyline points="16 17 21 12 16 7" />
        <line x1="21" y1="12" x2="9" y2="12" />
      </svg>
    );
  }
  if (key.includes("delete") || type === "danger") {
    return (
      <svg {...commonProps}>
        <polyline points="3 6 5 6 21 6" />
        <path d="M19 6l-1 14a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2L5 6" />
        <path d="M10 11v6" />
        <path d="M14 11v6" />
        <path d="M9 6V4a1 1 0 0 1 1-1h4a1 1 0 0 1 1 1v2" />
      </svg>
    );
  }
  if (key.includes("check") || type === "success") {
    return (
      <svg {...commonProps}>
        <circle cx="12" cy="12" r="10" />
        <polyline points="9 12 11.5 14.5 16 9.5" />
      </svg>
    );
  }
  if (key.includes("info") || type === "info") {
    return (
      <svg {...commonProps}>
        <circle cx="12" cy="12" r="10" />
        <line x1="12" y1="16" x2="12" y2="12" />
        <line x1="12" y1="8" x2="12.01" y2="8" />
      </svg>
    );
  }
  if (key.includes("alert") || type === "warning") {
    return (
      <svg {...commonProps}>
        <path d="M10.29 3.86 1.82 18a2 2 0 0 0 1.71 3h16.94a2 2 0 0 0 1.71-3L13.71 3.86a2 2 0 0 0-3.42 0z" />
        <line x1="12" y1="9" x2="12" y2="13" />
        <line x1="12" y1="17" x2="12.01" y2="17" />
      </svg>
    );
  }
  return (
    <svg {...commonProps}>
      <circle cx="12" cy="12" r="10" />
      <path d="M9.09 9a3 3 0 0 1 5.83 1c0 2-3 3-3 3" />
      <line x1="12" y1="17" x2="12.01" y2="17" />
    </svg>
  );
}

export function ConfirmProvider({ children }) {
  const { language, t } = useLanguage();
  const [modalState, setModalState] = useState({
    isOpen: false,
    title: "",
    message: "",
    confirmText: "",
    cancelText: "",
    type: "danger", // "danger" | "warning" | "info" | "primary"
    icon: null,
    avatarUrl: "",
    avatarText: "",
    isAlert: false,
    showInput: false,
    inputLabel: "",
    inputPlaceholder: "",
  });

  const [avatarImgFailed, setAvatarImgFailed] = useState(false);
  const [inputValue, setInputValue] = useState("");
  const inputValueRef = useRef("");
  const isPromptRef = useRef(false);
  const resolverRef = useRef(null);

  const confirm = useCallback(
    (opts) => {
      const options =
        typeof opts === "string" ? { message: opts } : opts || {};

      return new Promise((resolve) => {
        isPromptRef.current = false;
        inputValueRef.current = "";
        setInputValue("");
        setAvatarImgFailed(false);
        resolverRef.current = resolve;
        setModalState({
          isOpen: true,
          title: options.title || "",
          message: options.message || "",
          confirmText: options.confirmText || "",
          cancelText: options.cancelText || "",
          type: options.type || "danger",
          icon: options.icon || null,
          avatarUrl: options.avatarUrl || "",
          avatarText: options.avatarText || "",
          isAlert: false,
          showInput: false,
          inputLabel: "",
          inputPlaceholder: "",
          presets: [],
          checkboxLabel: "",
        });
      });
    },
    [],
  );

  const [checkboxValue, setCheckboxValue] = useState(false);
  const checkboxValueRef = useRef(false);

  const prompt = useCallback(
    (opts) => {
      const options =
        typeof opts === "string" ? { message: opts } : opts || {};
      const initialVal = typeof options.defaultValue === "string" ? options.defaultValue : "";
      const initialChecked = Boolean(options.defaultChecked);

      return new Promise((resolve) => {
        isPromptRef.current = true;
        inputValueRef.current = initialVal;
        setInputValue(initialVal);
        setAvatarImgFailed(false);
        checkboxValueRef.current = initialChecked;
        setCheckboxValue(initialChecked);
        resolverRef.current = resolve;
        setModalState({
          isOpen: true,
          title: options.title || "",
          message: options.message || "",
          confirmText: options.confirmText || "",
          cancelText: options.cancelText || "",
          type: options.type || "warning",
          icon: options.icon || null,
          avatarUrl: options.avatarUrl || "",
          avatarText: options.avatarText || "",
          isAlert: false,
          showInput: true,
          inputLabel: options.inputLabel || "",
          inputPlaceholder: options.inputPlaceholder || "",
          presets: Array.isArray(options.presets) ? options.presets : [],
          checkboxLabel: options.checkboxLabel || "",
        });
      });
    },
    [],
  );

  const alert = useCallback(
    (opts) => {
      const options =
        typeof opts === "string" ? { message: opts } : opts || {};

      return new Promise((resolve) => {
        isPromptRef.current = false;
        inputValueRef.current = "";
        setInputValue("");
        setAvatarImgFailed(false);
        resolverRef.current = resolve;
        setModalState({
          isOpen: true,
          title: options.title || "",
          message: options.message || "",
          confirmText: options.confirmText || "",
          cancelText: "",
          type: options.type || "info",
          icon: options.icon || null,
          avatarUrl: options.avatarUrl || "",
          avatarText: options.avatarText || "",
          isAlert: true,
          showInput: false,
          inputLabel: "",
          inputPlaceholder: "",
        });
      });
    },
    [],
  );

  const handleConfirm = useCallback(() => {
    if (resolverRef.current) {
      resolverRef.current(
        isPromptRef.current
          ? {
              confirmed: true,
              value: inputValueRef.current,
              checked: checkboxValueRef.current,
            }
          : true,
      );
      resolverRef.current = null;
    }
    setModalState((prev) => ({ ...prev, isOpen: false }));
  }, []);

  const handleCancel = useCallback(() => {
    if (resolverRef.current) {
      resolverRef.current(
        isPromptRef.current ? { confirmed: false, value: "", checked: false } : false,
      );
      resolverRef.current = null;
    }
    setModalState((prev) => ({ ...prev, isOpen: false }));
  }, []);

  // Keyboard accessibility: Escape cancels, Enter confirms (Shift+Enter adds newline in textarea)
  useEffect(() => {
    if (!modalState.isOpen) return;

    const handleKeyDown = (e) => {
      if (e.key === "Escape") {
        e.preventDefault();
        handleCancel();
      } else if (e.key === "Enter") {
        if (e.target?.tagName === "TEXTAREA" && e.shiftKey) return;
        e.preventDefault();
        handleConfirm();
      }
    };

    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [modalState.isOpen, handleCancel, handleConfirm]);

  // Derive defaults based on language & type
  const defaultTitle = modalState.isAlert
    ? t("confirm.notice")
    : t("confirm.action");

  const defaultConfirmText = modalState.isAlert
    ? t("confirm.ok")
    : modalState.type === "danger"
    ? t("confirm.delete")
    : t("confirm.confirm");

  const defaultCancelText = t("confirm.cancel");

  const title = modalState.title || defaultTitle;
  const confirmText = modalState.confirmText || defaultConfirmText;
  const cancelText = modalState.cancelText || defaultCancelText;

  // Icon derivation
  let iconClass = modalState.icon;
  if (!iconClass) {
    if (modalState.type === "danger") {
      iconClass = "ri-delete-bin-line";
    } else if (modalState.type === "warning") {
      iconClass = "ri-alert-line";
    } else if (modalState.type === "info") {
      iconClass = "ri-information-line";
    } else {
      iconClass = "ri-question-line";
    }
  }

  return (
    <ConfirmContext.Provider value={{ confirm, alert, prompt }}>
      {children}

      {modalState.isOpen && (
        <div
          className="warda-confirm-backdrop"
          onClick={handleCancel}
          role="dialog"
          aria-modal="true"
        >
          <div
            className="warda-confirm-modal"
            onClick={(e) => e.stopPropagation()}
          >
            {/* Close Cross */}
            <button
              type="button"
              className="warda-confirm-close"
              onClick={handleCancel}
              aria-label={defaultCancelText}
            >
              ×
            </button>

            {/* Icon / Avatar Wrap */}
            <div
              className={`warda-confirm-icon-wrap warda-confirm-icon-wrap--${modalState.type}`}
            >
              {modalState.avatarUrl && !avatarImgFailed ? (
                <img
                  src={modalState.avatarUrl}
                  alt=""
                  className="warda-confirm-avatar-img"
                  referrerPolicy="no-referrer"
                  onError={() => setAvatarImgFailed(true)}
                />
              ) : modalState.avatarText ? (
                <span className="warda-confirm-avatar-text">
                  {modalState.avatarText}
                </span>
              ) : (
                renderConfirmSvg(iconClass, modalState.type, 30)
              )}
            </div>

            {/* Title & Message */}
            <h3 className="warda-confirm-title">{title}</h3>
            <p className="warda-confirm-message">{modalState.message}</p>

            {/* Optional Input Field */}
            {modalState.showInput && (
              <div className="warda-confirm-input-wrap">
                {Array.isArray(modalState.presets) &&
                  modalState.presets.length > 0 && (
                    <div className="warda-confirm-presets">
                      {modalState.presets.map((preset) => {
                        const parts = inputValue
                          .split(",")
                          .map((s) => s.trim())
                          .filter(Boolean);
                        const isActive = parts.includes(preset);
                        return (
                          <button
                            key={preset}
                            type="button"
                            className={`warda-confirm-preset-btn ${isActive ? "warda-confirm-preset-btn--active" : ""}`}
                            onClick={() => {
                              const nextParts = isActive
                                ? parts.filter((p) => p !== preset)
                                : [...parts, preset];
                              const nextVal = nextParts.join(", ");
                              inputValueRef.current = nextVal;
                              setInputValue(nextVal);
                            }}
                          >
                            {preset}
                          </button>
                        );
                      })}
                    </div>
                  )}
                {modalState.inputLabel && (
                  <label
                    className="warda-confirm-input-label"
                    htmlFor="warda-confirm-prompt-input"
                  >
                    {modalState.inputLabel}
                  </label>
                )}
                <textarea
                  id="warda-confirm-prompt-input"
                  className="warda-confirm-input"
                  rows={2}
                  value={inputValue}
                  placeholder={modalState.inputPlaceholder}
                  autoFocus
                  onChange={(e) => {
                    inputValueRef.current = e.target.value;
                    setInputValue(e.target.value);
                  }}
                />
                {modalState.checkboxLabel && (
                  <label className="warda-confirm-checkbox-row">
                    <input
                      type="checkbox"
                      checked={checkboxValue}
                      onChange={(e) => {
                        checkboxValueRef.current = e.target.checked;
                        setCheckboxValue(e.target.checked);
                      }}
                    />
                    <span>{modalState.checkboxLabel}</span>
                  </label>
                )}
              </div>
            )}

            {/* Buttons */}
            <div className="warda-confirm-actions">
              {!modalState.isAlert && (
                <button
                  type="button"
                  className="warda-confirm-btn warda-confirm-btn--cancel"
                  onClick={handleCancel}
                >
                  {cancelText}
                </button>
              )}
              <button
                type="button"
                className={`warda-confirm-btn warda-confirm-btn--${modalState.type === "danger" ? "danger" : modalState.type === "warning" ? "warning" : "primary"}`}
                onClick={handleConfirm}
                autoFocus={!modalState.showInput}
              >
                {modalState.type === "danger" &&
                  renderConfirmSvg("delete", "danger", 16)}
                {confirmText}
              </button>
            </div>
          </div>
        </div>
      )}
    </ConfirmContext.Provider>
  );
}

export function useConfirm() {
  const ctx = useContext(ConfirmContext);
  if (!ctx) {
    throw new Error("useConfirm must be used within a ConfirmProvider");
  }
  return ctx.confirm;
}

export function useAlert() {
  const ctx = useContext(ConfirmContext);
  if (!ctx) {
    throw new Error("useAlert must be used within a ConfirmProvider");
  }
  return ctx.alert;
}

export function usePrompt() {
  const ctx = useContext(ConfirmContext);
  if (!ctx) {
    throw new Error("usePrompt must be used within a ConfirmProvider");
  }
  return ctx.prompt;
}
