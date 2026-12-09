/**
 * Centralized EmailJS service for Al-Warda Parfumes.
 *
 * Uses the EmailJS REST API from server routes and Workers, validates
 * recipients and templates, enforces rate limits, and logs delivery metadata
 * (never secrets or sensitive bodies) to Nhost `email_logs` when available.
 */

export const EMAILJS_API_URL = "https://api.emailjs.com/api/v1.0/email/send";
export const DEFAULT_EMAIL_REPLY_TO = "alwardaperf@gmail.com";

export const ALLOWED_TEMPLATES = Object.freeze([
  "registration_verification",
  "password_recovery",
  "order_confirmation",
  "order_status_update",
  "admin_notification",
  "inquiry_reply",
  "return_notification",
  "return_shipping_instructions",
]);

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

// In-memory sliding-window rate limiter (safe per-isolate protection)
const rateBuckets = new Map();

export function checkRateLimit(key, { maxRequests = 5, windowMs = 60_000 } = {}) {
  const now = Date.now();
  const bucketKey = String(key || "global");
  const hits = (rateBuckets.get(bucketKey) || []).filter(
    (ts) => now - ts < windowMs,
  );
  if (hits.length >= maxRequests) {
    const oldest = hits[0];
    const retryAfterSec = Math.max(1, Math.ceil((windowMs - (now - oldest)) / 1000));
    return { allowed: false, remaining: 0, retryAfterSec };
  }
  hits.push(now);
  rateBuckets.set(bucketKey, hits);
  return { allowed: true, remaining: maxRequests - hits.length, retryAfterSec: 0 };
}

export function resetRateLimitsForTests() {
  rateBuckets.clear();
}

export function validateEmailAddress(email) {
  const normalized = String(email || "").trim().toLowerCase();
  if (!normalized || normalized.length > 254 || !EMAIL_RE.test(normalized)) {
    return null;
  }
  return normalized;
}

function getEmailJsSetting(env, ...keys) {
  for (const key of keys) {
    const value = String(env?.[key] || globalThis.process?.env?.[key] || "").trim();
    if (value) return value;
  }
  return "";
}

export function getEmailJsConfig(env) {
  return {
    serviceId: getEmailJsSetting(
      env,
      "EMAILJS_SERVICE_ID",
      "VITE_EMAILJS_SERVICE_ID",
    ),
    templateId: getEmailJsSetting(
      env,
      "EMAILJS_TEMPLATE_ID",
      "VITE_EMAILJS_TEMPLATE_ID",
    ),
    publicKey: getEmailJsSetting(
      env,
      "EMAILJS_PUBLIC_KEY",
      "VITE_EMAILJS_PUBLIC_KEY",
    ),
    privateKey: getEmailJsSetting(env, "EMAILJS_PRIVATE_KEY"),
  };
}

export function isEmailJsConfigured(env) {
  const config = getEmailJsConfig(env);
  return Boolean(config.serviceId && config.templateId && config.publicKey);
}

function escapeHtml(value) {
  return String(value ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

function renderVerificationMessage(text, code) {
  const [beforeCode, ...afterCodeParts] = String(text).split(String(code));
  return [
    escapeHtml(beforeCode).replace(/\n/g, "<br>"),
    `<div style="margin:22px 0;padding:16px;text-align:center;background:#1a140f;border:1px solid #d4af37;border-radius:8px;color:#f3d78a;font-size:30px;font-weight:700;letter-spacing:8px;-webkit-user-select:all;user-select:all;">${escapeHtml(code)}</div>`,
    escapeHtml(afterCodeParts.join(String(code))).replace(/\n/g, "<br>"),
  ].join("");
}

const SITE_BASE_URL = "https://al-warda.egor-grebennykov.workers.dev";
const EMAIL_LOGO_URL = `${SITE_BASE_URL}/assets/img/al-warda-header-logo.png`;

const INQUIRY_EMAIL_COPY = {
  ru: {
    subject: "Al-Warda Parfumes — Ответ консультанта",
    preheader: "Новый ответ от бутика Al-Warda Parfumes",
    greeting: (name) => `Здравствуйте, ${name}`,
    intro: (admin) =>
      `Вы получили ответ от консультанта <strong style="color:#f3d78a;">${admin}</strong>:`,
    translatedNote: "Переведено автоматически",
    cta: "Перейти в Al-Warda Parfumes",
  },
  ro: {
    subject: "Al-Warda Parfumes — Răspuns de la consultant",
    preheader: "Aveți un răspuns nou de la Al-Warda Parfumes",
    greeting: (name) => `Bună ziua, ${name}`,
    intro: (admin) =>
      `Ați primit un răspuns de la <strong style="color:#f3d78a;">${admin}</strong>:`,
    translatedNote: "Tradus automat",
    cta: "Vizitați Al-Warda Parfumes",
  },
  bg: {
    subject: "Al-Warda Parfumes — Отговор от консултант",
    preheader: "Нов отговор от бутика Al-Warda Parfumes",
    greeting: (name) => `Здравейте, ${name}`,
    intro: (admin) =>
      `Получихте отговор от <strong style="color:#f3d78a;">${admin}</strong>:`,
    translatedNote: "Преведено автоматично",
    cta: "Посетете Al-Warda Parfumes",
  },
  hu: {
    subject: "Al-Warda Parfumes — Tanácsadói válasz",
    preheader: "Új válasz érkezett az Al-Warda Parfumes csapatától",
    greeting: (name) => `Üdvözöljük, ${name}`,
    intro: (admin) =>
      `Választ kapott <strong style="color:#f3d78a;">${admin}</strong> részéről:`,
    translatedNote: "Automatikusan lefordítva",
    cta: "Ugrás az Al-Warda Parfumes oldalra",
  },
  el: {
    subject: "Al-Warda Parfumes — Απάντηση συμβούλου",
    preheader: "Νέα απάντηση από την Al-Warda Parfumes",
    greeting: (name) => `Γεια σας, ${name}`,
    intro: (admin) =>
      `Λάβατε μια απάντηση από <strong style="color:#f3d78a;">${admin}</strong>:`,
    translatedNote: "Μεταφράστηκε αυτόματα",
    cta: "Επισκεφθείτε το Al-Warda Parfumes",
  },
  en: {
    subject: "Al-Warda Parfumes — Concierge Reply",
    preheader: "Reply from Al-Warda Parfumes Concierge",
    greeting: (name) => `Hello, ${name}`,
    intro: (admin) =>
      `You have received a reply from <strong style="color:#f3d78a;">${admin}</strong>:`,
    translatedNote: "Translated automatically",
    cta: "Visit Al-Warda Parfumes",
  },
};

function getInquiryEmailCopy(lang) {
  const norm = String(lang || "en").toLowerCase().trim().slice(0, 2);
  return INQUIRY_EMAIL_COPY[norm] || INQUIRY_EMAIL_COPY.en;
}

function wrapLuxuryLayout({ title, preheader, bodyHtml, lang = "en" }) {
  const safeLang = escapeHtml(String(lang || "en").slice(0, 5));
  return `<!DOCTYPE html>
<html lang="${safeLang}">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${escapeHtml(title)}</title>
</head>
<body style="margin:0;padding:0;background-color:#080605;color:#f5efe6;font-family:Georgia,'Times New Roman',serif;">
  <span style="display:none!important;opacity:0;color:transparent;height:0;width:0;overflow:hidden;">${escapeHtml(preheader || title)}</span>
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="background-color:#080605;padding:18px 12px;">
    <tr>
      <td align="center">
        <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="max-width:600px;background-color:#120e0b;border:1px solid #4a3a22;border-radius:14px;overflow:hidden;box-shadow:0 18px 48px rgba(0,0,0,0.65);">
          <tr>
            <td style="height:3px;background:linear-gradient(90deg,#7a5c1d 0%,#d4af37 35%,#f5dc8c 50%,#d4af37 65%,#7a5c1d 100%);font-size:0;line-height:0;">&nbsp;</td>
          </tr>
          <tr>
            <td align="center" style="padding:14px 24px 12px;background:linear-gradient(180deg,#1c150f 0%,#120e0b 100%);border-bottom:1px solid #2e2416;">
              <a href="${SITE_BASE_URL}" style="text-decoration:none;display:inline-block;">
                <table role="presentation" cellpadding="0" cellspacing="0" style="margin:0 auto;">
                  <tr>
                    <td style="vertical-align:middle;padding-right:12px;">
                      <img src="${EMAIL_LOGO_URL}" alt="AL-WARDA" width="46" style="display:block;width:46px;max-width:46px;height:auto;border:0;" />
                    </td>
                    <td style="vertical-align:middle;text-align:left;">
                      <div style="font-size:18px;font-weight:700;letter-spacing:0.16em;color:#d4af37;text-transform:uppercase;line-height:1.15;">AL-WARDA</div>
                      <div style="margin-top:3px;font-size:9px;letter-spacing:0.24em;color:#b5a68e;text-transform:uppercase;font-family:Arial,sans-serif;">PARFUMES · ARABIAN LUXURY</div>
                    </td>
                  </tr>
                </table>
              </a>
            </td>
          </tr>
          <tr>
            <td style="padding:22px 26px 20px;font-family:Arial,Helvetica,sans-serif;font-size:15px;line-height:1.65;color:#e9dfd2;">
              ${bodyHtml}
            </td>
          </tr>
          <tr>
            <td align="center" style="padding:20px 24px;background-color:#0d0a08;border-top:1px solid #2a2115;font-family:Arial,sans-serif;font-size:12px;color:#8e806f;">
              <div>© ${new Date().getFullYear()} <a href="${SITE_BASE_URL}" style="color:#d4af37;text-decoration:none;">Al-Warda Parfumes</a>. All rights reserved.</div>
              <div style="margin-top:5px;color:#b5995b;letter-spacing:0.06em;">Authentic Arabian &amp; Niche Fragrances</div>
            </td>
          </tr>
        </table>
      </td>
    </tr>
  </table>
</body>
</html>`;
}

export function renderReturnDecisionEmail({
  subject = "Al-Warda Parfumes — Return Update",
  heading = "Return Update",
  bodyParagraphs = [],
  orderNumber = "",
  decision = "full_refund",
  refundAmountEur = 0,
  totalEur = 0,
}) {
  const safeHeading = escapeHtml(heading);
  const safeOrderNum = escapeHtml(orderNumber || "N/A");
  const paragraphsHtml = (Array.isArray(bodyParagraphs) ? bodyParagraphs : [])
    .map((p) => `<p style="margin:0 0 14px;color:#e9dfd2;line-height:1.65;">${escapeHtml(p)}</p>`)
    .join("");

  const showAmountBox = decision === "full_refund" || decision === "partial_refund";
  const amountBoxHtml = showAmountBox
    ? `<div style="margin:18px 0;padding:14px 18px;background-color:#1a140f;border:1px solid #d4af37;border-radius:8px;">
         <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="font-size:14px;">
           <tr>
             <td style="color:#b8aa96;padding:3px 0;">Order</td>
             <td align="right" style="color:#f3d78a;font-weight:700;padding:3px 0;">#${safeOrderNum}</td>
           </tr>
           <tr>
             <td style="color:#b8aa96;padding:3px 0;">Refunded Amount</td>
             <td align="right" style="color:#8fd19e;font-weight:700;font-size:16px;padding:3px 0;">€${Number(refundAmountEur || 0).toFixed(2)}</td>
           </tr>
           ${
             decision === "partial_refund" && Number(totalEur) > 0
               ? `<tr><td style="color:#b8aa96;padding:3px 0;">Order Total</td><td align="right" style="color:#e9dfd2;padding:3px 0;">€${Number(totalEur).toFixed(2)}</td></tr>`
               : ""
           }
         </table>
       </div>`
    : `<div style="margin:16px 0;padding:10px 16px;background-color:#1a140f;border:1px solid #3a2d1b;border-radius:8px;font-size:13px;color:#d6cbbd;">Order: <strong style="color:#f3d78a;">#${safeOrderNum}</strong></div>`;

  const html = wrapLuxuryLayout({
    title: subject,
    preheader: subject,
    bodyHtml: `
      <h2 style="margin:0 0 14px;font-family:Georgia,serif;font-size:22px;color:#f3d78a;font-weight:600;">${safeHeading}</h2>
      ${paragraphsHtml}
      ${amountBoxHtml}
    `,
  });

  const text = `${heading}\n\n${(Array.isArray(bodyParagraphs) ? bodyParagraphs : []).join("\n\n")}\n\nOrder: #${orderNumber || "N/A"}${showAmountBox ? `\nRefunded: €${Number(refundAmountEur || 0).toFixed(2)}` : ""}`;
  return { subject, html, text };
}

const RETURN_SHIPPING_COPY = {
  en: {
    subject: "Your Al-Warda Return Shipping Instructions",
    heading: "Return shipping instructions",
    greeting: (name) => name ? `Dear ${name},` : "Hello,",
    intro: "The return shipping arrangements for your Al-Warda request are ready.",
    reference: "Return reference",
    order: "Original order",
    items: "Items to return",
    shipTo: "Ship your return to",
    method: "Approved carrier and service",
    costCustomer: "Return shipping costs are your responsibility.",
    costStore: "Al-Warda is responsible for the return shipping costs for this request.",
    packaging: "Packaging",
    packagingText: "Pack each perfume securely to prevent leaks or breakage. Follow the selected carrier's packaging and labeling requirements.",
    perfumeWarning: "Perfume shipping restriction",
    perfumeText: "Send perfume only with the carrier and specific service listed above after confirming that it explicitly accepts perfume. Follow its dangerous-goods and packaging rules. Never hide, misdeclare, or incorrectly describe the contents. If the service will not accept perfume, do not send the parcel and contact us.",
    tracking: "After dispatch, submit your tracking number using the return tracking page below. Keep your shipping receipt until the request is complete.",
    trackingCta: "View return and submit tracking",
    extra: "Additional instructions",
    contact: "Return address contact",
    support: "Questions? Contact Al-Warda Customer Care at",
    returnAddress: "Return address",
  },
  bg: {
    subject: "Инструкции за връщане на продукт от Al-Warda",
    heading: "Инструкции за изпращане на връщането",
    greeting: (name) => name ? `Здравейте, ${name},` : "Здравейте,",
    intro: "Подготвихме указанията за изпращане на връщането по вашата заявка към Al-Warda.",
    reference: "Номер на заявката",
    order: "Оригинална поръчка",
    items: "Продукти за връщане",
    shipTo: "Адрес за връщане",
    method: "Одобрен куриер и услуга",
    costCustomer: "Разходите за обратната доставка са за ваша сметка.",
    costStore: "За тази заявка Al-Warda поема разходите за обратната доставка.",
    packaging: "Опаковане",
    packagingText: "Опаковайте всеки парфюм надеждно, за да предотвратите теч или счупване. Спазвайте изискванията на избрания куриер за опаковка и етикетиране.",
    perfumeWarning: "Важно за изпращането на парфюм",
    perfumeText: "Изпращайте парфюм само с посочения по-горе куриер и конкретна услуга, след като потвърдите, че услугата изрично приема парфюми. Спазвайте правилата му за опасни товари и опаковане. Никога не укривайте и не декларирайте невярно съдържанието. Ако услугата не приема парфюми, не изпращайте пратката и се свържете с нас.",
    tracking: "След изпращане въведете номера за проследяване в страницата за връщане по-долу. Запазете разписката до приключване на заявката.",
    trackingCta: "Отворете заявката и добавете проследяване",
    extra: "Допълнителни указания",
    contact: "Лице за контакт на адреса за връщане",
    support: "Въпроси? Свържете се с екипа на Al-Warda:",
    returnAddress: "Адрес за връщане",
  },
  ru: {
    subject: "Инструкции по отправке возврата Al-Warda",
    heading: "Инструкции по отправке возврата",
    greeting: (name) => name ? `Здравствуйте, ${name}!` : "Здравствуйте!",
    intro: "Мы подготовили инструкции по отправке возврата по вашему обращению в Al-Warda.",
    reference: "Номер возврата",
    order: "Исходный заказ",
    items: "Товары для возврата",
    shipTo: "Адрес для возврата",
    method: "Согласованные перевозчик и услуга",
    costCustomer: "Расходы на обратную отправку оплачиваете вы.",
    costStore: "Расходы на обратную отправку по этому обращению оплачивает Al-Warda.",
    packaging: "Упаковка",
    packagingText: "Надёжно упакуйте каждый флакон, чтобы избежать протечки или повреждения. Соблюдайте требования выбранного перевозчика к упаковке и маркировке.",
    perfumeWarning: "Важно при отправке парфюмерии",
    perfumeText: "Отправляйте парфюм только указанным выше перевозчиком и выбранной услугой, предварительно убедившись, что эта услуга прямо разрешает перевозку парфюмерии. Соблюдайте правила перевозчика для опасных грузов и упаковки. Не скрывайте содержимое и не указывайте ложные сведения. Если услуга не принимает парфюм, не отправляйте посылку и свяжитесь с нами.",
    tracking: "После отправки укажите номер отслеживания на странице возврата ниже. Сохраните квитанцию до завершения рассмотрения.",
    trackingCta: "Открыть возврат и добавить номер",
    extra: "Дополнительные инструкции",
    contact: "Контактное лицо по адресу возврата",
    support: "Есть вопросы? Напишите в службу поддержки Al-Warda:",
    returnAddress: "Адрес для возврата",
  },
  ro: {
    subject: "Instrucțiuni de expediere a returului Al-Warda",
    heading: "Instrucțiuni pentru expedierea returului",
    greeting: (name) => name ? `Bună ziua, ${name},` : "Bună ziua,",
    intro: "Am pregătit instrucțiunile de expediere pentru solicitarea dvs. de retur Al-Warda.",
    reference: "Referința returului",
    order: "Comanda inițială",
    items: "Produse de returnat",
    shipTo: "Adresa de retur",
    method: "Transportatorul și serviciul aprobate",
    costCustomer: "Costurile de expediere a returului vă revin.",
    costStore: "Pentru această solicitare, Al-Warda suportă costurile de expediere a returului.",
    packaging: "Ambalare",
    packagingText: "Ambalați fiecare parfum în siguranță pentru a preveni scurgerile sau deteriorarea. Respectați cerințele transportatorului ales privind ambalarea și etichetarea.",
    perfumeWarning: "Important pentru expedierea parfumurilor",
    perfumeText: "Expediați parfumul numai prin transportatorul și serviciul specificate mai sus, după ce confirmați explicit că serviciul acceptă parfumuri. Respectați regulile transportatorului privind mărfurile periculoase și ambalarea. Nu ascundeți și nu declarați incorect conținutul. Dacă serviciul nu acceptă parfumuri, nu expediați coletul și contactați-ne.",
    tracking: "După expediere, introduceți numărul de urmărire pe pagina de retur de mai jos. Păstrați dovada expedierii până la soluționarea solicitării.",
    trackingCta: "Vezi returul și adaugă numărul de urmărire",
    extra: "Instrucțiuni suplimentare",
    contact: "Persoană de contact la adresa de retur",
    support: "Întrebări? Contactați echipa Al-Warda:",
    returnAddress: "Adresa de retur",
  },
  el: {
    subject: "Οδηγίες αποστολής επιστροφής Al-Warda",
    heading: "Οδηγίες αποστολής της επιστροφής",
    greeting: (name) => name ? `Αγαπητέ/ή ${name},` : "Καλησπέρα σας,",
    intro: "Οι οδηγίες αποστολής για το αίτημα επιστροφής σας στην Al-Warda είναι έτοιμες.",
    reference: "Κωδικός επιστροφής",
    order: "Αρχική παραγγελία",
    items: "Προϊόντα προς επιστροφή",
    shipTo: "Διεύθυνση επιστροφής",
    method: "Εγκεκριμένος μεταφορέας και υπηρεσία",
    costCustomer: "Τα έξοδα αποστολής της επιστροφής επιβαρύνουν εσάς.",
    costStore: "Για αυτό το αίτημα, τα έξοδα αποστολής της επιστροφής καλύπτονται από την Al-Warda.",
    packaging: "Συσκευασία",
    packagingText: "Συσκευάστε προσεκτικά κάθε άρωμα ώστε να αποφευχθεί διαρροή ή θραύση. Ακολουθήστε τις απαιτήσεις του επιλεγμένου μεταφορέα για συσκευασία και σήμανση.",
    perfumeWarning: "Σημαντικό για την αποστολή αρωμάτων",
    perfumeText: "Στείλτε άρωμα μόνο με τον παραπάνω μεταφορέα και τη συγκεκριμένη υπηρεσία, αφού επιβεβαιώσετε ρητά ότι δέχεται αρώματα. Τηρείτε τους κανόνες του για επικίνδυνα εμπορεύματα και συσκευασία. Μην αποκρύψετε και μην δηλώσετε ανακριβώς το περιεχόμενο. Αν η υπηρεσία δεν δέχεται άρωμα, μην στείλετε το δέμα και επικοινωνήστε μαζί μας.",
    tracking: "Μετά την αποστολή, καταχωρίστε τον αριθμό παρακολούθησης στη σελίδα επιστροφής παρακάτω. Κρατήστε την απόδειξη αποστολής μέχρι να ολοκληρωθεί το αίτημα.",
    trackingCta: "Προβολή επιστροφής και καταχώριση tracking",
    extra: "Πρόσθετες οδηγίες",
    contact: "Υπεύθυνος επικοινωνίας στη διεύθυνση επιστροφής",
    support: "Για απορίες, επικοινωνήστε με την ομάδα της Al-Warda:",
    returnAddress: "Διεύθυνση επιστροφής",
  },
  hu: {
    subject: "Útmutató az Al-Warda visszaküldéséhez",
    heading: "Visszaküldési szállítási útmutató",
    greeting: (name) => name ? `Kedves ${name}!` : "Kedves Vásárlónk!",
    intro: "Elkészítettük az Al-Warda visszaküldési kérelméhez tartozó szállítási útmutatót.",
    reference: "Visszaküldési azonosító",
    order: "Eredeti rendelés",
    items: "Visszaküldendő termékek",
    shipTo: "Visszaküldési cím",
    method: "Jóváhagyott fuvarozó és szolgáltatás",
    costCustomer: "A visszaküldés szállítási költsége Önt terheli.",
    costStore: "Ennél a kérelemnél az Al-Warda viseli a visszaküldés szállítási költségét.",
    packaging: "Csomagolás",
    packagingText: "Minden parfümöt gondosan csomagoljon be, hogy elkerülje a szivárgást és a sérülést. Tartsa be a választott fuvarozó csomagolási és címkézési előírásait.",
    perfumeWarning: "Fontos a parfüm szállításával kapcsolatban",
    perfumeText: "Parfümöt kizárólag a fent megnevezett fuvarozóval és szolgáltatással küldjön, miután kifejezetten megerősítette, hogy az adott szolgáltatás parfümöt is elfogad. Tartsa be a veszélyes árukra és csomagolásra vonatkozó szabályait. A tartalmat ne rejtse el és ne tüntesse fel valótlanul. Ha a szolgáltatás nem fogad parfümöt, ne adja fel a csomagot, hanem lépjen kapcsolatba velünk.",
    tracking: "Feladás után adja meg a nyomkövetési számot az alábbi visszaküldési oldalon. Őrizze meg a feladóvevényt az ügy lezárásáig.",
    trackingCta: "Visszaküldés megtekintése és nyomkövetés megadása",
    extra: "További tudnivalók",
    contact: "Kapcsolattartó a visszaküldési címen",
    support: "Kérdés esetén írjon az Al-Warda ügyfélszolgálatának:",
    returnAddress: "Visszaküldési cím",
  },
};

function renderReturnShippingInstructions(data = {}) {
  const language = String(data.language || "en").toLowerCase().split(/[-_]/)[0];
  const copy = RETURN_SHIPPING_COPY[language] || RETURN_SHIPPING_COPY.en;
  const safe = (value) => escapeHtml(value || "");
  const multiline = (value) => safe(value).replace(/\r?\n/g, "<br>");
  const name = safe(data.customerName);
  const recipient = safe(data.recipientName);
  const address = multiline(data.returnAddress);
  const phone = safe(data.returnPhone);
  const method = safe(data.shippingMethod);
  const costCopy = data.shippingCostResponsibility === "store"
    ? copy.costStore
    : copy.costCustomer;
  const supportEmail = safe(data.supportEmail || DEFAULT_EMAIL_REPLY_TO);
  const items = (Array.isArray(data.items) ? data.items : [])
    .slice(0, 50)
    .map((item) => `<li style="margin:0 0 7px;">${safe(item.name)} × ${Math.max(1, Number(item.quantity) || 1)}</li>`)
    .join("");
  let trackingUrl = `${SITE_BASE_URL}/orders/returns`;
  try {
    const candidate = new URL(String(data.trackingUrl || ""));
    if (candidate.protocol === "https:" && candidate.origin === SITE_BASE_URL) trackingUrl = candidate.href;
  } catch {
    // Keep the trusted store tracking URL.
  }
  const extraInstructions = cleanEmailText(data.extraInstructions);
  const extraHtml = extraInstructions
    ? `<h3 style="margin:20px 0 6px;color:#f3d78a;font-size:15px;">${copy.extra}</h3><p>${multiline(extraInstructions)}</p>`
    : "";
  const phoneHtml = phone
    ? `<div style="margin-top:5px;color:#e9dfd2;">${copy.contact}: ${phone}</div>`
    : "";
  const html = wrapLuxuryLayout({
    title: copy.subject,
    preheader: `${copy.subject} — ${safe(data.returnReference)}`,
    lang: language,
    bodyHtml: `
      <h1 style="margin:0 0 12px;color:#f3d78a;font-family:Georgia,serif;font-size:23px;">${copy.heading}</h1>
      <p style="margin:0 0 14px;">${copy.greeting(name)}</p>
      <p>${copy.intro}</p>
      <div style="margin:18px 0;padding:14px 16px;background:#1a140f;border:1px solid #3a2d1b;border-radius:8px;">
        <p style="margin:0 0 6px;"><strong style="color:#f3d78a;">${copy.reference}:</strong> ${safe(data.returnReference)}</p>
        <p style="margin:0;"><strong style="color:#f3d78a;">${copy.order}:</strong> #${safe(data.orderNumber)}</p>
      </div>
      <h2 style="margin:20px 0 8px;color:#f3d78a;font-size:17px;">${copy.items}</h2>
      <ul style="padding-left:22px;">${items}</ul>
      <h2 style="margin:20px 0 8px;color:#f3d78a;font-size:17px;">${copy.shipTo}</h2>
      <div style="padding:14px 16px;background:#1a140f;border:1px solid #3a2d1b;border-radius:8px;">
        <strong style="color:#f3d78a;">${recipient}</strong><br />${address}${phoneHtml}
      </div>
      <p style="margin:16px 0 6px;"><strong style="color:#f3d78a;">${copy.method}:</strong> ${method}</p>
      <p>${costCopy}</p>
      <h2 style="margin:20px 0 8px;color:#f3d78a;font-size:17px;">${copy.packaging}</h2>
      <p>${copy.packagingText}</p>
      ${extraHtml}
      <div style="margin:18px 0;padding:14px 16px;background:#24170d;border:1px solid #9a6d27;border-radius:8px;">
        <strong style="color:#f3d78a;">${copy.perfumeWarning}</strong>
        <p style="margin:8px 0 0;">${copy.perfumeText}</p>
      </div>
      <p>${copy.tracking}</p>
      <div style="margin:22px 0;text-align:center;">
        <a href="${safe(trackingUrl)}" style="display:inline-block;padding:13px 22px;background:#d4af37;color:#120e0b;text-decoration:none;font-weight:bold;border-radius:5px;">${copy.trackingCta}</a>
      </div>
      <p>${copy.support} <a href="mailto:${supportEmail}" style="color:#f3d78a;">${supportEmail}</a></p>`,
  });
  const textItems = (Array.isArray(data.items) ? data.items : [])
    .slice(0, 50)
    .map((item) => `- ${item.name} × ${Math.max(1, Number(item.quantity) || 1)}`)
    .join("\n");
  const text = [
    copy.heading,
    copy.greeting(data.customerName || ""),
    copy.intro,
    `${copy.reference}: ${data.returnReference || ""}`,
    `${copy.order}: #${data.orderNumber || ""}`,
    copy.items,
    textItems,
    `${copy.shipTo}:\n${data.recipientName || ""}\n${data.returnAddress || ""}${data.returnPhone ? `\n${copy.contact}: ${data.returnPhone}` : ""}`,
    `${copy.method}: ${data.shippingMethod || ""}`,
    costCopy,
    `${copy.packaging}: ${copy.packagingText}`,
    extraInstructions ? `${copy.extra}: ${extraInstructions}` : "",
    `${copy.perfumeWarning}: ${copy.perfumeText}`,
    copy.tracking,
    `${copy.trackingCta}: ${trackingUrl}`,
    `${copy.support} ${data.supportEmail || DEFAULT_EMAIL_REPLY_TO}`,
  ].filter(Boolean).join("\n\n");
  return { subject: copy.subject, html, text };
}

function cleanEmailText(value) {
  return String(value || "").trim().slice(0, 2000);
}

export function renderEmailTemplate(template, data = {}) {
  if (!ALLOWED_TEMPLATES.includes(template)) {
    throw new Error(`Unsupported email template: ${template}`);
  }

  switch (template) {
    case "return_shipping_instructions":
      return renderReturnShippingInstructions(data);

    case "return_notification": {
      const event = String(data.eventTemplate || "return_status");
      const copy = {
        return_received: ["We received your return request", "Your request has been recorded. Our team will review it and update you here."],
        return_under_review: ["Your return request is under review", "Our team is reviewing the details of your request."],
        return_approved: ["Your return request is approved", "Please follow the return instructions shown in your request details."],
        return_rejected: ["An update about your return request", "Please review the explanation and contact our support team if you have questions."],
        return_instructions: ["Return instructions for your request", "Please use the return address shown in your request details and keep your shipping receipt."],
        return_received_item: ["We received your returned item", "Your return has been received. We will update you when the refund has been processed."],
        refund_processing: ["Your refund is being processed", "We will notify you when the payment provider confirms the refund."],
        refund_completed: ["Your refund is complete", "The refund has been confirmed by the payment provider. Your bank or PayPal may need additional time to display it."],
        refund_manual: ["Your refund requires manual processing", "Your original payment method cannot be refunded automatically. Our team will contact you with the next steps; no PayPal refund was attempted."],
        refund_manual_completed: ["Your manual refund has been recorded", "Our team recorded completion of the manual payout for your return. Please contact Customer Care if it is not visible as expected."],
        return_status: ["Your return request has been updated", "Sign in to view the latest status and any next steps."],
      }[event] || ["Your return request has been updated", "Sign in to view the latest status and any next steps."];
      const reference = escapeHtml(data.returnReference || "N/A");
      const orderNumber = escapeHtml(data.orderNumber || "N/A");
      const status = escapeHtml(data.status || "updated");
      const amount = Number(data.refundAmount);
      const amountLine = Number.isFinite(amount) && amount > 0
        ? `<p><strong>Refund amount:</strong> ${escapeHtml(data.currency || "EUR")} ${amount.toFixed(2)}</p>`
        : "";
      const tracking = data.trackingNumber
        ? `<p><strong>Tracking number:</strong> ${escapeHtml(data.trackingNumber)}</p>`
        : "";
      const message = data.message
        ? `<p>${escapeHtml(data.message).replace(/\n/g, "<br>")}</p>`
        : "";
      let href = `${SITE_BASE_URL}/orders/returns`;
      try {
        const candidate = new URL(String(data.trackingUrl || ""));
        if (candidate.protocol === "https:" && candidate.origin === SITE_BASE_URL) href = candidate.href;
      } catch {
        // Keep the trusted account tracking URL.
      }
      const html = wrapLuxuryLayout({
        title: copy[0],
        preheader: `${copy[0]} — ${reference}`,
        lang: "en",
        bodyHtml: `
          <h1 style="color:#f3d78a;font-size:23px;margin:0 0 16px;">${escapeHtml(copy[0])}</h1>
          <p>Hello,</p>
          <p>${escapeHtml(copy[1])}</p>
          <p><strong>Return reference:</strong> ${reference}<br />
             <strong>Order:</strong> #${orderNumber}<br />
             <strong>Status:</strong> ${status}</p>
          ${amountLine}${tracking}${message}
          <p style="margin:24px 0;">
            <a href="${escapeHtml(href)}" style="display:inline-block;padding:12px 20px;background:#d4af37;color:#120e0b;text-decoration:none;font-weight:bold;border-radius:4px;">View return status</a>
          </p>
          <p>Al-Warda Customer Care</p>`,
      });
      return {
        subject: `Al-Warda — ${copy[0]} (${String(data.returnReference || "return").replace(/[\r\n<>]/g, "").slice(0, 40)})`,
        html,
        text: `${copy[0]}\n\n${copy[1]}\n\nReturn reference: ${data.returnReference || "N/A"}\nOrder: ${data.orderNumber || "N/A"}\nStatus: ${data.status || "updated"}\n${data.message || ""}\n\nTrack your request: ${href}`,
      };
    }

    case "registration_verification": {
      const code = String(data.code || "");
      if (!/^\d{6}$/.test(code)) throw new Error("Missing or invalid verification code");
      const subject = String(
        data.subject || "Al-Warda Parfumes — Email Verification Code",
      )
        .replace(/[\r\n]/g, " ")
        .slice(0, 200);
      const text = String(
        data.text ||
          `Welcome, ${data.firstName || "Valued Guest"}.\n\nYour Al-Warda verification code is: ${code}\n\nEnter it on the website to complete your registration. If you do not see this message in your inbox, check your Spam or Junk folder.`,
      ).slice(0, 5000);
      const html = wrapLuxuryLayout({
        title: subject,
        preheader: subject,
        bodyHtml: renderVerificationMessage(text, code),
        lang: data.language,
      });
      return { subject, html, text };
    }

    case "password_recovery": {
      const code = String(data.code || "");
      if (!/^\d{6}$/.test(code)) throw new Error("Missing or invalid password recovery code");
      const subject = String(
        data.subject || "Al-Warda Parfumes — Password Recovery Code",
      )
        .replace(/[\r\n]/g, " ")
        .slice(0, 200);
      const text = String(
        data.text ||
          `Hello ${data.firstName || "Valued Guest"}.\n\nYour Al-Warda password recovery code is: ${code}\n\nIf you did not request a password reset, please ignore this email.`,
      ).slice(0, 5000);
      const html = wrapLuxuryLayout({
        title: subject,
        preheader: subject,
        bodyHtml: renderVerificationMessage(text, code),
        lang: data.language,
      });
      return { subject, html, text };
    }

    case "order_confirmation": {
      const rawOrderId = String(data.orderId || data.orderNumber || "N/A").trim();
      const orderId = escapeHtml(rawOrderId);
      const langKey = String(data.language || data.locale || "ru").toLowerCase().slice(0, 2);
      const COPY = {
        ru: {
          subject: `Al-Warda Parfumes — Спасибо за заказ #${rawOrderId}`,
          preheader: `Спасибо за ваш заказ #${rawOrderId} в Al-Warda Parfumes`,
          heading: "Спасибо за ваш заказ!",
          greeting: (name) =>
            `Здравствуйте, ${name}! Благодарим вас за выбор Al-Warda Parfumes. Мы получили ваш заказ <strong style="color:#f3d78a;">#${orderId}</strong> и уже готовим ваши ароматы.`,
          itemsTitle: "Состав заказа",
          subtotalLabel: "Товары",
          shippingLabel: "Доставка",
          discountLabel: "Скидка",
          totalLabel: "Итого",
          cta: "Перейти к заказу",
          fallbackName: "Уважаемый клиент",
        },
        bg: {
          subject: `Al-Warda Parfumes — Благодарим за поръчка #${rawOrderId}`,
          preheader: `Благодарим ви за поръчка #${rawOrderId} в Al-Warda Parfumes`,
          heading: "Благодарим ви за поръчката!",
          greeting: (name) =>
            `Здравейте, ${name}! Благодарим ви, че избрахте Al-Warda Parfumes. Получихме вашата поръчка <strong style="color:#f3d78a;">#${orderId}</strong> и вече подготвяме вашите аромати.`,
          itemsTitle: "Съдържание на поръчката",
          subtotalLabel: "Продукти",
          shippingLabel: "Доставка",
          discountLabel: "Отстъпка",
          totalLabel: "Общо",
          cta: "Виж поръчката",
          fallbackName: "Уважаеми клиенти",
        },
        ro: {
          subject: `Al-Warda Parfumes — Mulțumim pentru comanda #${rawOrderId}`,
          preheader: `Mulțumim pentru comanda dvs. #${rawOrderId} la Al-Warda Parfumes`,
          heading: "Vă mulțumim pentru comandă!",
          greeting: (name) =>
            `Bună, ${name}! Vă mulțumim că ați ales Al-Warda Parfumes. Am primit comanda <strong style="color:#f3d78a;">#${orderId}</strong> și pregătim parfumurile dvs.`,
          itemsTitle: "Produsele comandate",
          subtotalLabel: "Subtotal",
          shippingLabel: "Livrare",
          discountLabel: "Reducere",
          totalLabel: "Total",
          cta: "Vezi comanda",
          fallbackName: "Stimate client",
        },
        el: {
          subject: `Al-Warda Parfumes — Ευχαριστούμε για την παραγγελία #${rawOrderId}`,
          preheader: `Ευχαριστούμε για την παραγγελία σας #${rawOrderId} στο Al-Warda Parfumes`,
          heading: "Ευχαριστούμε για την παραγγελία σας!",
          greeting: (name) =>
            `Γεια σας, ${name}! Ευχαριστούμε που επιλέξατε το Al-Warda Parfumes. Λάβαμε την παραγγελία σας <strong style="color:#f3d78a;">#${orderId}</strong> και ετοιμάζουμε τα αρώματά σας.`,
          itemsTitle: "Περιεχόμενο παραγγελίας",
          subtotalLabel: "Υποσύνολο",
          shippingLabel: "Αποστολή",
          discountLabel: "Έκπτωση",
          totalLabel: "Σύνολο",
          cta: "Προβολή παραγγελίας",
          fallbackName: "Αγαπητέ πελάτη",
        },
        hu: {
          subject: `Al-Warda Parfumes — Köszönjük a #${rawOrderId} rendelést`,
          preheader: `Köszönjük a #${rawOrderId} rendelését az Al-Warda Parfumes webáruházban`,
          heading: "Köszönjük a rendelését!",
          greeting: (name) =>
            `Kedves ${name}! Köszönjük, hogy az Al-Warda Parfumes-t választotta. Megkaptuk a <strong style="color:#f3d78a;">#${orderId}</strong> számú rendelését, és már készítjük az illatait.`,
          itemsTitle: "Rendelés tartalma",
          subtotalLabel: "Részösszeg",
          shippingLabel: "Szállítás",
          discountLabel: "Kedvezmény",
          totalLabel: "Összesen",
          cta: "Rendelés megtekintése",
          fallbackName: "Kedves Vásárlónk",
        },
        en: {
          subject: `Al-Warda Parfumes — Thank You for Your Order #${rawOrderId}`,
          preheader: `Thank you for your Al-Warda order #${rawOrderId}`,
          heading: "Thank You for Your Order!",
          greeting: (name) =>
            `Dear ${name}, thank you for choosing Al-Warda Parfumes. We have received your order <strong style="color:#f3d78a;">#${orderId}</strong> and our boutique team is preparing your fragrances.`,
          itemsTitle: "Order Summary",
          subtotalLabel: "Subtotal",
          shippingLabel: "Shipping",
          discountLabel: "Discount",
          totalLabel: "Total",
          cta: "View Your Order",
          fallbackName: "Valued Customer",
        },
      };
      const copy = COPY[langKey] || COPY.en;
      const customerName = escapeHtml(data.customerName || copy.fallbackName);
      const subtotal = escapeHtml(data.subtotal || "");
      const shipping = escapeHtml(data.shipping || "");
      const discount = escapeHtml(data.discount || "");
      const total = escapeHtml(data.total || "");
      const orderUrl =
        typeof data.orderUrl === "string" && /^https?:\/\//i.test(data.orderUrl)
          ? data.orderUrl
          : `${SITE_BASE_URL}/orders/current?order=${encodeURIComponent(rawOrderId)}`;
      const safeOrderUrl = escapeHtml(orderUrl);

      const items = Array.isArray(data.items) ? data.items : [];
      const itemsRows = items
        .slice(0, 25)
        .map(
          (item) => `
          <tr>
            <td style="padding:10px 0;border-bottom:1px solid #2a2115;color:#f5efe6;">${escapeHtml(item.title || item.name || "Fragrance")} × ${Number(item.quantity || 1)}</td>
            <td align="right" style="padding:10px 0;border-bottom:1px solid #2a2115;color:#d4af37;white-space:nowrap;font-weight:600;">${escapeHtml(item.price || "")}</td>
          </tr>`,
        )
        .join("");

      const summaryRows = [
        subtotal
          ? `<tr><td style="padding:5px 0;color:#b8aa96;font-size:13px;">${copy.subtotalLabel}</td><td align="right" style="padding:5px 0;color:#e9dfd2;font-size:13px;">${subtotal}</td></tr>`
          : "",
        shipping
          ? `<tr><td style="padding:5px 0;color:#b8aa96;font-size:13px;">${copy.shippingLabel}</td><td align="right" style="padding:5px 0;color:#e9dfd2;font-size:13px;">${shipping}</td></tr>`
          : "",
        discount
          ? `<tr><td style="padding:5px 0;color:#8fd19e;font-size:13px;">${copy.discountLabel}</td><td align="right" style="padding:5px 0;color:#8fd19e;font-size:13px;">-${discount}</td></tr>`
          : "",
        total
          ? `<tr><td style="padding:10px 0 0;border-top:1px solid #3a2d1b;color:#f3d78a;font-size:16px;font-weight:700;">${copy.totalLabel}</td><td align="right" style="padding:10px 0 0;border-top:1px solid #3a2d1b;color:#f3d78a;font-size:17px;font-weight:700;">${total}</td></tr>`
          : "",
      ]
        .filter(Boolean)
        .join("");

      const subject = copy.subject.trim();
      const html = wrapLuxuryLayout({
        title: subject,
        preheader: copy.preheader,
        bodyHtml: `
          <h2 style="margin:0 0 12px;font-family:Georgia,serif;font-size:22px;color:#f3d78a;font-weight:600;">${copy.heading}</h2>
          <p style="margin:0 0 18px;">${copy.greeting(customerName)}</p>
          ${
            itemsRows
              ? `<div style="margin:18px 0 6px;font-size:12px;letter-spacing:0.12em;text-transform:uppercase;color:#b5995b;font-weight:700;">${copy.itemsTitle}</div>
                 <table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:0 0 14px;font-size:14px;">${itemsRows}</table>`
              : ""
          }
          ${
            summaryRows
              ? `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" style="margin:8px 0 22px;background-color:#1a140f;border:1px solid #2e2416;border-radius:8px;padding:12px 16px;">${summaryRows}</table>`
              : ""
          }
          <div style="text-align:center;margin:24px 0 8px;">
            <a href="${safeOrderUrl}" style="display:inline-block;padding:13px 28px;background-color:#d4af37;color:#120d08;text-decoration:none;font-weight:700;font-size:14px;letter-spacing:0.06em;text-transform:uppercase;border-radius:6px;">${copy.cta}</a>
          </div>
        `,
      });
      const itemsText = items
        .slice(0, 25)
        .map((it) => `- ${it.title || it.name || "Fragrance"} x ${Number(it.quantity || 1)}${it.price ? ` (${it.price})` : ""}`)
        .join("\n");
      const text = `${copy.heading}\n\n#${rawOrderId}\n${itemsText ? `\n${itemsText}\n` : ""}${data.total ? `\n${copy.totalLabel}: ${data.total}` : ""}\n\n${copy.cta}: ${orderUrl}`;
      return { subject, html, text };
    }

    case "order_status_update": {
      const orderId = escapeHtml(data.orderId || "N/A");
      const status = escapeHtml(data.status || "Updated");
      const note = data.note ? `<p style="margin:12px 0 0;color:#d6cbbd;">${escapeHtml(data.note)}</p>` : "";
      const subject = `Al-Warda Parfumes — Order #${data.orderId || ""} Status: ${data.status || "Updated"}`.trim();
      const html = wrapLuxuryLayout({
        title: subject,
        preheader: `Order #${data.orderId || ""} status updated to ${data.status || "Updated"}`,
        bodyHtml: `
          <h2 style="margin:0 0 12px;font-family:Georgia,serif;font-size:22px;color:#f3d78a;font-weight:600;">Order Status Update</h2>
          <p style="margin:0 0 14px;">Your order <strong style="color:#f3d78a;">#${orderId}</strong> has been updated:</p>
          <div style="display:inline-block;padding:8px 16px;background-color:#1a140f;border:1px solid #d4af37;border-radius:6px;color:#f7e2a4;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;font-size:13px;">${status}</div>
          ${note}
        `,
      });
      const text = `Your Al-Warda order #${data.orderId || "N/A"} status is now: ${data.status || "Updated"}.${data.note ? `\n\n${data.note}` : ""}`;
      return { subject, html, text };
    }

    case "admin_notification": {
      const eventTitle = escapeHtml(data.eventTitle || "Boutique Notification");
      const summary = escapeHtml(data.summary || "");
      const subject = `Al-Warda Admin — ${data.eventTitle || "Notification"}`;
      const html = wrapLuxuryLayout({
        title: subject,
        preheader: data.eventTitle || "Al-Warda Admin Notification",
        bodyHtml: `
          <h2 style="margin:0 0 12px;font-family:Georgia,serif;font-size:20px;color:#f3d78a;font-weight:600;">${eventTitle}</h2>
          <p style="margin:0;white-space:pre-line;color:#e9dfd2;">${summary || "An administrative event occurred in Al-Warda Parfumes."}</p>
        `,
      });
      const text = `${data.eventTitle || "Al-Warda Admin Notification"}\n\n${data.summary || ""}`.trim();
      return { subject, html, text };
    }

    case "inquiry_reply": {
      const userName = escapeHtml(data.userName || "Valued Guest");
      const adminName = escapeHtml(data.adminName || "Al-Warda Concierge");
      const message = escapeHtml(data.text || "");
      if (!message) throw new Error("Missing inquiry reply text");
      const lang = String(data.language || "en").toLowerCase().trim();
      const copy = getInquiryEmailCopy(lang);
      const isTranslated = Boolean(data.translated);
      const subject = copy.subject;
      const translatedFooterHtml = isTranslated
        ? `<div style="margin-top:10px;padding-top:8px;border-top:1px solid #2c2317;font-size:11px;line-height:1.4;color:#9e8f7a;font-style:italic;">${escapeHtml(copy.translatedNote)}</div>`
        : "";
      const html = wrapLuxuryLayout({
        title: subject,
        preheader: copy.preheader,
        lang,
        bodyHtml: `
          <h2 style="margin:0 0 12px;font-family:Georgia,serif;font-size:21px;color:#f3d78a;font-weight:600;">${copy.greeting(userName)}</h2>
          <p style="margin:0 0 16px;color:#dfd4c5;">${copy.intro(adminName)}</p>
          <div style="padding:18px 20px;background-color:#1a140f;border:1px solid #352919;border-left:3px solid #d4af37;border-radius:6px;color:#f5efe6;">
            <div style="white-space:pre-line;">${message}</div>
            ${translatedFooterHtml}
          </div>
          <div style="margin-top:24px;text-align:center;">
            <a href="${SITE_BASE_URL}" style="display:inline-block;padding:11px 22px;background:linear-gradient(135deg,#c9a227 0%,#e5c158 100%);color:#120e0b;font-size:13px;font-weight:700;letter-spacing:0.06em;text-transform:uppercase;text-decoration:none;border-radius:6px;">${escapeHtml(copy.cta)}</a>
          </div>
        `,
      });
      const textParts = [
        `${copy.greeting(data.userName || "Valued Guest")},`,
        "",
        `${data.adminName || "Al-Warda Concierge"}:`,
        "",
        data.text,
      ];
      if (isTranslated) {
        textParts.push("", `(${copy.translatedNote})`);
      }
      return { subject, html, text: textParts.join("\n") };
    }
  }
}

/**
 * Best-effort audit log to Nhost `email_logs` table via Hasura GraphQL.
 * Never logs secrets, tokens, passwords, or email body contents.
 * Fails silently if the table or Hasura admin secret is not configured.
 */
export async function logEmailDelivery(
  { recipient, template, status, providerMessageId = null, errorMessage = null },
  env,
) {
  const graphqlUrl = String(
    env?.NHOST_GRAPHQL_URL || globalThis.process?.env?.NHOST_GRAPHQL_URL || "",
  ).trim();
  const adminSecret = String(
    env?.NHOST_ADMIN_SECRET || globalThis.process?.env?.NHOST_ADMIN_SECRET || "",
  ).trim();
  if (!graphqlUrl || !adminSecret) return { logged: false, reason: "no_nhost_config" };

  try {
    const res = await fetch(graphqlUrl, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        "x-hasura-admin-secret": adminSecret,
      },
      body: JSON.stringify({
        query: `mutation LogEmail($obj: email_logs_insert_input!) {
          insert_email_logs_one(object: $obj) { id }
        }`,
        variables: {
          obj: {
            recipient: String(recipient || "").slice(0, 254),
            template: String(template || "").slice(0, 80),
            status: String(status || "").slice(0, 40),
            provider_message_id: providerMessageId
              ? String(providerMessageId).slice(0, 120)
              : null,
            error_message: errorMessage
              ? String(errorMessage).slice(0, 400)
              : null,
          },
        },
      }),
    });
    if (!res.ok) return { logged: false, reason: `http_${res.status}` };
    const json = await res.json().catch(() => ({}));
    if (json?.errors) return { logged: false, reason: "graphql_error" };
    return { logged: true, id: json?.data?.insert_email_logs_one?.id || null };
  } catch {
    return { logged: false, reason: "network_error" };
  }
}

/**
 * Best-effort monthly EmailJS usage counter.
 *
 * Counters live in Cloudflare KV (`SESSION_REVOCATION_KV`) under
 * `email-usage:{YYYY-MM}:{provider}`. When KV is unavailable (local Node
 * server), the counter is a no-op so the privileged usage panel simply
 * reports what the production Worker has recorded.
 */
export async function bumpEmailUsage(env, provider) {
  const kv = env?.SESSION_REVOCATION_KV;
  if (!kv || typeof kv.get !== "function" || typeof kv.put !== "function") {
    return { tracked: false, reason: "no_kv" };
  }
  const now = new Date();
  const monthKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, "0")}`;
  const key = `email-usage:${monthKey}:${String(provider || "unknown")}`;
  try {
    const current = parseInt((await kv.get(key)) || "0", 10) || 0;
    await kv.put(key, String(current + 1), { expirationTtl: 60 * 24 * 3600 });
    return { tracked: true, key, used: current + 1 };
  } catch {
    return { tracked: false, reason: "kv_error" };
  }
}

function buildEmailJsTemplateParams({
  to,
  template,
  data,
  rendered,
  replyTo,
  env,
}) {
  const safeName = String(
    data.userName || data.customerName || data.firstName || "Al-Warda Guest",
  ).slice(0, 120);
  const safeAdminName = String(
    data.adminName || "Al-Warda Concierge",
  ).slice(0, 120);
  const emailText = String(rendered.text || rendered.html || "").slice(0, 20_000);
  const emailHtml = String(rendered.html || "").slice(0, 50_000);
  const cleanReplyTo = validateEmailAddress(
    replyTo ||
      env?.EMAILJS_REPLY_TO ||
      globalThis.process?.env?.EMAILJS_REPLY_TO ||
      DEFAULT_EMAIL_REPLY_TO,
  );

  return {
    ...data,
    to_email: to,
    email: to,
    user_email: to,
    recipient: to,
    to,
    to_name: safeName,
    user_name: safeName,
    name: "Al-Warda Parfumes",
    from_name: "Al-Warda Parfumes",
    admin_name: safeAdminName,
    sender_name: "Al-Warda Parfumes",
    subject: String(rendered.subject || "Al-Warda Parfumes").slice(0, 200),
    title: String(rendered.subject || "Al-Warda Parfumes").slice(0, 200),
    message: emailText,
    text: emailText,
    reply: emailText,
    content: emailText,
    html: emailHtml,
    email_html: emailHtml,
    code: String(data.code || ""),
    verification_code: String(data.code || ""),
    otp: String(data.code || ""),
    reply_to: cleanReplyTo || "",
    template_name: template || "custom",
  };
}

/**
 * Send a structured email through the configured EmailJS service and template.
 */
export async function sendEmailJsEmail({
  to,
  template,
  data = {},
  subject,
  html,
  text,
  replyTo,
  env,
  skipLogging = false,
} = {}) {
  const cleanTo = validateEmailAddress(to);
  if (!cleanTo) {
    return {
      success: false,
      provider: "emailjs",
      template: template || null,
      recipient: to || null,
      error: "Invalid recipient email address",
      statusCode: 400,
    };
  }

  if (template && !ALLOWED_TEMPLATES.includes(template)) {
    return {
      success: false,
      provider: "emailjs",
      template: template || null,
      recipient: cleanTo,
      error: "Unsupported or disallowed email template",
      statusCode: 400,
    };
  }

  const config = getEmailJsConfig(env);
  if (!config.serviceId || !config.templateId || !config.publicKey) {
    if (!skipLogging) {
      await logEmailDelivery(
        {
          recipient: cleanTo,
          template: template || "custom",
          status: "failed",
          errorMessage: "EMAILJS_CONFIGURATION_MISSING",
        },
        env,
      );
    }
    return {
      success: false,
      provider: "emailjs",
      template,
      recipient: cleanTo,
      error: "EMAILJS_CONFIGURATION_MISSING",
      statusCode: 503,
    };
  }

  let rendered = { subject, html, text };
  try {
    if (template) {
      rendered = renderEmailTemplate(template, data);
    } else if (!subject || (!html && !text)) {
      throw new Error("Custom email requires a subject and body");
    }
  } catch (err) {
    return {
      success: false,
      provider: "emailjs",
      template,
      recipient: cleanTo,
      error: err.message,
      statusCode: 400,
    };
  }

  const emailTemplate = template || "custom";
  const templateParams = buildEmailJsTemplateParams({
    to: cleanTo,
    template,
    data,
    rendered,
    replyTo,
    env,
  });
  const payload = {
    lib_version: "5.0.3",
    service_id: config.serviceId,
    template_id: config.templateId,
    user_id: config.publicKey,
    template_params: templateParams,
  };
  if (config.privateKey) {
    payload.accessToken = config.privateKey;
  }

  try {
    const res = await fetch(EMAILJS_API_URL, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(payload),
    });

    if (!res.ok) {
      const error = `EmailJS request failed (HTTP ${res.status})`;
      if (!skipLogging) {
        await logEmailDelivery(
          {
            recipient: cleanTo,
            template: emailTemplate,
            status: "failed",
            errorMessage: error,
          },
          env,
        );
      }
      return {
        success: false,
        provider: "emailjs",
        template: emailTemplate,
        recipient: cleanTo,
        error: "EMAILJS_SEND_FAILED",
        statusCode: res.status === 429 ? 429 : 502,
      };
    }

    if (!skipLogging) {
      await logEmailDelivery(
        {
          recipient: cleanTo,
          template: emailTemplate,
          status: "sent",
        },
        env,
      );
    }
    bumpEmailUsage(env, "emailjs").catch(() => {});
    return {
      success: true,
      provider: "emailjs",
      template: emailTemplate,
      recipient: cleanTo,
      statusCode: 200,
    };
  } catch (err) {
    const error = err?.message || "EmailJS network request failed";
    if (!skipLogging) {
      await logEmailDelivery(
        {
          recipient: cleanTo,
          template: emailTemplate,
          status: "failed",
          errorMessage: error,
        },
        env,
      );
    }
    return {
      success: false,
      provider: "emailjs",
      template: emailTemplate,
      recipient: cleanTo,
      error: "EMAILJS_NETWORK_ERROR",
      statusCode: 502,
    };
  }
}
