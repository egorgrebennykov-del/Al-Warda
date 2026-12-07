const RU_NAMES = {
  AF: "Афганистан", AL: "Албания", DZ: "Алжир", AD: "Андорра", AO: "Ангола",
  AG: "Антигуа и Барбуда", AR: "Аргентина", AM: "Армения", AU: "Австралия", AT: "Австрия",
  AZ: "Азербайджан", BS: "Багамы", BH: "Бахрейн", BD: "Бангладеш", BB: "Барбадос",
  BY: "Беларусь", BE: "Бельгия", BZ: "Белиз", BJ: "Бенин", BT: "Бутан",
  BO: "Боливия", BA: "Босния и Герцеговина", BW: "Ботсвана", BR: "Бразилия", BN: "Бруней",
  BG: "Болгария", BF: "Буркина-Фасо", BI: "Бурунди", CV: "Кабо-Верде", KH: "Камбоджа",
  CM: "Камерун", CA: "Канада", CF: "ЦАР", TD: "Чад", CL: "Чили", CN: "Китай",
  CO: "Колумбия", KM: "Коморы", CG: "Конго", CR: "Коста-Рика", CI: "Кот-д’Ивуар",
  HR: "Хорватия", CU: "Куба", CY: "Кипр", CZ: "Чехия", CD: "ДР Конго",
  DK: "Дания", DJ: "Джибути", DM: "Доминика", DO: "Доминикана", EC: "Эквадор",
  EG: "Египет", SV: "Сальвадор", GQ: "Экваториальная Гвинея", ER: "Эритрея", EE: "Эстония",
  SZ: "Эсватини", ET: "Эфиопия", FJ: "Фиджи", FI: "Финляндия", FR: "Франция",
  GA: "Габон", GM: "Гамбия", GE: "Грузия", DE: "Германия", GH: "Гана",
  GR: "Греция", GD: "Гренада", GT: "Гватемала", GN: "Гвинея", GW: "Гвинея-Бисау",
  GY: "Гайана", HT: "Гаити", HN: "Гондурас", HU: "Венгрия", IS: "Исландия",
  IN: "Индия", ID: "Индонезия", IR: "Иран", IQ: "Ирак", IE: "Ирландия",
  IT: "Италия", JM: "Ямайка", JP: "Япония", JO: "Иордания", KZ: "Казахстан",
  KE: "Кения", KI: "Кирибати", KW: "Кувейт", KG: "Кыргызстан", LA: "Лаос",
  LV: "Латвия", LB: "Ливан", LS: "Лесото", LR: "Либерия", LY: "Ливия",
  LI: "Лихтенштейн", LT: "Литва", LU: "Люксембург", MG: "Мадагаскар", MW: "Малави",
  MY: "Малайзия", MV: "Мальдивы", ML: "Мали", MT: "Мальта", MH: "Маршалловы Острова",
  MR: "Мавритания", MU: "Маврикий", MX: "Мексика", FM: "Микронезия", MD: "Молдова",
  MC: "Монако", MN: "Монголия", ME: "Черногория", MA: "Марокко", MZ: "Мозамбик",
  MM: "Мьянма", NA: "Намибия", NR: "Науру", NP: "Непал", NL: "Нидерланды",
  NZ: "Новая Зеландия", NI: "Никарагуа", NE: "Нигер", NG: "Нигерия", MK: "Северная Македония",
  NO: "Норвегия", OM: "Оман", PK: "Пакистан", PW: "Палау", PS: "Палестина",
  PA: "Панама", PG: "Папуа — Новая Гвинея", PY: "Парагвай", PE: "Перу", PH: "Филиппины",
  PL: "Польша", PT: "Португалия", QA: "Катар", RO: "Румыния", RU: "Россия",
  RW: "Руанда", KN: "Сент-Китс и Невис", LC: "Сент-Люсия", VC: "Сент-Винсент и Гренадины", WS: "Самоа",
  SM: "Сан-Марино", ST: "Сан-Томе и Принсипи", SA: "Саудовская Аравия", SN: "Сенегал", RS: "Сербия",
  SC: "Сейшелы", SL: "Сьерра-Леоне", SG: "Сингапур", SK: "Словакия", SI: "Словения",
  SB: "Соломоновы Острова", SO: "Сомали", ZA: "ЮАР", KR: "Южная Корея", SS: "Южный Судан",
  ES: "Испания", LK: "Шри-Ланка", SD: "Судан", SR: "Суринам", SE: "Швеция",
  CH: "Швейцария", SY: "Сирия", TJ: "Таджикистан", TZ: "Танзания", TH: "Таиланд",
  TL: "Тимор-Лесте", TG: "Того", TO: "Тонга", TT: "Тринидад и Тобаго", TN: "Тунис",
  TR: "Турция", TM: "Туркменистан", TV: "Тувалу", UG: "Уганда", UA: "Украина",
  AE: "ОАЭ", GB: "Великобритания", US: "США", UY: "Уругвай", UZ: "Узбекистан",
  VU: "Вануату", VA: "Ватикан", VE: "Венесуэла", VN: "Вьетнам", YE: "Йемен",
  ZM: "Замбия", ZW: "Зимбабве"
};

export const COUNTRY_NAME_OVERRIDES = {
  CF: {
    ru: "ЦАР",
    bg: "ЦАР",
    en: "CAR",
    ro: "RCA",
    el: "ΚΑΔ",
    hu: "Közép-Afrika",
  },
  PS: {
    ru: "Палестина",
    bg: "Палестина",
    en: "Palestine",
    ro: "Palestina",
    el: "Παλαιστίνη",
    hu: "Palesztina",
  },
  AE: {
    ru: "ОАЭ",
    bg: "ОАЕ",
    en: "UAE",
    ro: "EAU",
    el: "ΗΑΕ",
    hu: "EAE",
  },
  US: {
    ru: "США",
    bg: "САЩ",
    en: "USA",
    ro: "SUA",
    el: "ΗΠΑ",
    hu: "USA",
  },
};

const displayNamesCache = new Map();

export function getLocalizedCountryName(country, language = "ru") {
  if (!country) return "";
  const iso = String(country.iso2 || "").toUpperCase();
  const langKey = String(language || "ru").toLowerCase().slice(0, 2);

  const override = COUNTRY_NAME_OVERRIDES[iso]?.[langKey];
  if (override) return override;

  try {
    let dn = displayNamesCache.get(langKey);
    if (!dn) {
      dn = new Intl.DisplayNames([langKey], { type: "region" });
      displayNamesCache.set(langKey, dn);
    }
    const localized = dn.of(iso);
    if (localized) return localized;
  } catch {
    // fallback below
  }
  return langKey === "ru" ? country.ruName || country.name : country.name;
}

export const countries = [
  ["Afghanistan","AF","+93"], ["Albania","AL","+355"],
  ["Algeria","DZ","+213"], ["Andorra","AD","+376"],
  ["Angola","AO","+244"], ["Antigua and Barbuda","AG","+1"],
  ["Argentina","AR","+54"], ["Armenia","AM","+374"],
  ["Australia","AU","+61"], ["Austria","AT","+43"],
  ["Azerbaijan","AZ","+994"], ["Bahamas","BS","+1"],
  ["Bahrain","BH","+973"], ["Bangladesh","BD","+880"],
  ["Barbados","BB","+1"], ["Belarus","BY","+375"],
  ["Belgium","BE","+32"], ["Belize","BZ","+501"],
  ["Benin","BJ","+229"], ["Bhutan","BT","+975"],
  ["Bolivia","BO","+591"], ["Bosnia and Herzegovina","BA","+387"],
  ["Botswana","BW","+267"], ["Brazil","BR","+55"],
  ["Brunei","BN","+673"], ["Bulgaria","BG","+359"],
  ["Burkina Faso","BF","+226"], ["Burundi","BI","+257"],
  ["Cabo Verde","CV","+238"], ["Cambodia","KH","+855"],
  ["Cameroon","CM","+237"], ["Canada","CA","+1"],
  ["Central African Republic","CF","+236"], ["Chad","TD","+235"],
  ["Chile","CL","+56"], ["China","CN","+86"],
  ["Colombia","CO","+57"], ["Comoros","KM","+269"],
  ["Republic of the Congo","CG","+242"], ["Costa Rica","CR","+506"],
  ["Côte d’Ivoire","CI","+225"], ["Croatia","HR","+385"],
  ["Cuba","CU","+53"], ["Cyprus","CY","+357"],
  ["Czechia","CZ","+420"], ["Democratic Republic of the Congo","CD","+243"],
  ["Denmark","DK","+45"], ["Djibouti","DJ","+253"],
  ["Dominica","DM","+1"], ["Dominican Republic","DO","+1"],
  ["Ecuador","EC","+593"], ["Egypt","EG","+20"],
  ["El Salvador","SV","+503"], ["Equatorial Guinea","GQ","+240"],
  ["Eritrea","ER","+291"], ["Estonia","EE","+372"],
  ["Eswatini","SZ","+268"], ["Ethiopia","ET","+251"],
  ["Fiji","FJ","+679"], ["Finland","FI","+358"],
  ["France","FR","+33"], ["Gabon","GA","+241"],
  ["Gambia","GM","+220"], ["Georgia","GE","+995"],
  ["Germany","DE","+49"], ["Ghana","GH","+233"],
  ["Greece","GR","+30"], ["Grenada","GD","+1"],
  ["Guatemala","GT","+502"], ["Guinea","GN","+224"],
  ["Guinea-Bissau","GW","+245"], ["Guyana","GY","+592"],
  ["Haiti","HT","+509"], ["Honduras","HN","+504"],
  ["Hungary","HU","+36"], ["Iceland","IS","+354"],
  ["India","IN","+91"], ["Indonesia","ID","+62"],
  ["Iran","IR","+98"], ["Iraq","IQ","+964"],
  ["Ireland","IE","+353"], ["Italy","IT","+39"],
  ["Jamaica","JM","+1"], ["Japan","JP","+81"],
  ["Jordan","JO","+962"], ["Kazakhstan","KZ","+7"],
  ["Kenya","KE","+254"], ["Kiribati","KI","+686"],
  ["Kuwait","KW","+965"], ["Kyrgyzstan","KG","+996"],
  ["Laos","LA","+856"], ["Latvia","LV","+371"],
  ["Lebanon","LB","+961"], ["Lesotho","LS","+266"],
  ["Liberia","LR","+231"], ["Libya","LY","+218"],
  ["Liechtenstein","LI","+423"], ["Lithuania","LT","+370"],
  ["Luxembourg","LU","+352"], ["Madagascar","MG","+261"],
  ["Malawi","MW","+265"], ["Malaysia","MY","+60"],
  ["Maldives","MV","+960"], ["Mali","ML","+223"],
  ["Malta","MT","+356"], ["Marshall Islands","MH","+692"],
  ["Mauritania","MR","+222"], ["Mauritius","MU","+230"],
  ["Mexico","MX","+52"], ["Micronesia","FM","+691"],
  ["Moldova","MD","+373"], ["Monaco","MC","+377"],
  ["Mongolia","MN","+976"], ["Montenegro","ME","+382"],
  ["Morocco","MA","+212"], ["Mozambique","MZ","+258"],
  ["Myanmar","MM","+95"], ["Namibia","NA","+264"],
  ["Nauru","NR","+674"], ["Nepal","NP","+977"],
  ["Netherlands","NL","+31"], ["New Zealand","NZ","+64"],
  ["Nicaragua","NI","+505"], ["Niger","NE","+227"],
  ["Nigeria","NG","+234"], ["North Macedonia","MK","+389"],
  ["Norway","NO","+47"], ["Oman","OM","+968"],
  ["Pakistan","PK","+92"], ["Palau","PW","+680"],
  ["Palestine","PS","+970"], ["Panama","PA","+507"],
  ["Papua New Guinea","PG","+675"], ["Paraguay","PY","+595"],
  ["Peru","PE","+51"], ["Philippines","PH","+63"],
  ["Poland","PL","+48"], ["Portugal","PT","+351"],
  ["Qatar","QA","+974"], ["Romania","RO","+40"],
  ["Russia","RU","+7"], ["Rwanda","RW","+250"],
  ["Saint Kitts and Nevis","KN","+1"], ["Saint Lucia","LC","+1"],
  ["Saint Vincent and the Grenadines","VC","+1"], ["Samoa","WS","+685"],
  ["San Marino","SM","+378"], ["Sao Tome and Principe","ST","+239"],
  ["Saudi Arabia","SA","+966"], ["Senegal","SN","+221"],
  ["Serbia","RS","+381"], ["Seychelles","SC","+248"],
  ["Sierra Leone","SL","+232"], ["Singapore","SG","+65"],
  ["Slovakia","SK","+421"], ["Slovenia","SI","+386"],
  ["Solomon Islands","SB","+677"], ["Somalia","SO","+252"],
  ["South Africa","ZA","+27"], ["South Korea","KR","+82"],
  ["South Sudan","SS","+211"], ["Spain","ES","+34"],
  ["Sri Lanka","LK","+94"], ["Sudan","SD","+249"],
  ["Suriname","SR","+597"], ["Sweden","SE","+46"],
  ["Switzerland","CH","+41"], ["Syria","SY","+963"],
  ["Tajikistan","TJ","+992"], ["Tanzania","TZ","+255"],
  ["Thailand","TH","+66"], ["Timor-Leste","TL","+670"],
  ["Togo","TG","+228"], ["Tonga","TO","+676"],
  ["Trinidad and Tobago","TT","+1"], ["Tunisia","TN","+216"],
  ["Türkiye","TR","+90"], ["Turkmenistan","TM","+993"],
  ["Tuvalu","TV","+688"], ["Uganda","UG","+256"],
  ["Ukraine","UA","+380"], ["United Arab Emirates","AE","+971"],
  ["United Kingdom","GB","+44"], ["United States","US","+1"],
  ["Uruguay","UY","+598"], ["Uzbekistan","UZ","+998"],
  ["Vanuatu","VU","+678"], ["Vatican City","VA","+39"],
  ["Venezuela","VE","+58"], ["Vietnam","VN","+84"],
  ["Yemen","YE","+967"], ["Zambia","ZM","+260"],
  ["Zimbabwe","ZW","+263"]
].map(([name, iso2, dialCode]) => ({
  name,
  ruName: RU_NAMES[iso2] || name,
  iso2,
  dialCode,
  flagUrl: `https://flagcdn.com/w40/${iso2.toLowerCase()}.png`,
  flag: [...iso2]
    .map(char => String.fromCodePoint(127397 + char.charCodeAt(0)))
    .join("")
}));
