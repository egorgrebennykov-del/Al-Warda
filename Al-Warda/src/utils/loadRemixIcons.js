let remixIconsLoaded = false;

export function ensureRemixIcons() {
  if (remixIconsLoaded || typeof document === "undefined") return;
  if (document.querySelector('link[data-warda-remixicon="1"]')) {
    remixIconsLoaded = true;
    return;
  }
  remixIconsLoaded = true;
  const link = document.createElement("link");
  link.rel = "stylesheet";
  link.href = "https://cdnjs.cloudflare.com/ajax/libs/remixicon/3.5.0/remixicon.css";
  link.crossOrigin = "anonymous";
  link.referrerPolicy = "no-referrer";
  link.dataset.wardaRemixicon = "1";
  document.head.appendChild(link);
}
