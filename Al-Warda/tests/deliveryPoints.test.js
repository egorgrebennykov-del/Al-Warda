import test from "node:test";
import assert from "node:assert/strict";
import {
  clearDeliveryPointsCache,
  listDeliveryPoints,
  verifyDeliveryPoint,
  validateCourierAddress,
  resolveAndValidateOrderDelivery,
} from "../server/deliveryPointsService.js";
import { calculateBlazoShippingQuote } from "../utils/blazoDelivery.js";

const MOCK_ECONT_OFFICES = [
  {
    id: 1053,
    code: "7538",
    name: "Айдемир",
    nameEn: "Aydemir",
    isAPS: false,
    isMPS: false,
    address: {
      city: {
        name: "Айдемир",
        nameEn: "Aydemir",
        postCode: "7538",
        country: { code2: "BG", code3: "BGR" },
      },
      fullAddress: "Айдемир кв. Деленките ул. София №7",
      location: { latitude: 44.1009, longitude: 27.195 },
    },
    normalBusinessHoursFrom: 1796540400000,
    normalBusinessHoursTo: 1796572800000,
  },
  {
    id: 34024,
    code: "8015",
    name: "Бургас 24/7 Еконтомат- Автогара Запад",
    nameEn: "Burgas 24/7 Econtomat",
    isAPS: true,
    isMPS: false,
    address: {
      city: {
        name: "Бургас",
        nameEn: "Burgas",
        postCode: "8000",
        country: { code2: "BG", code3: "BGR" },
      },
      fullAddress: "Бургас ул. Марица №2",
      location: { latitude: 42.495, longitude: 27.465 },
    },
  },
];

const MOCK_SPEEDY_OFFICES = {
  1: {
    id: 1,
    name: "ПЛОВДИВ – СКЛАД ЮГ",
    nameEn: "PLOVDIV - WAREHOUSE SOUTH",
    siteId: 56784,
    type: "OFFICE",
    pickUpAllowed: true,
    dropOffAllowed: true,
    workingTimeFrom: "08:30",
    workingTimeTo: "19:30",
    address: {
      countryId: 100,
      siteId: 56784,
      siteName: "Пловдив",
      postCode: "4000",
      x: 24.761268,
      y: 42.120139,
      fullAddressString: "гр. Пловдив ул. Кукленско шосе No 15",
    },
  },
  502: {
    id: 502,
    name: "СОФИЯ – АВТОМАТ МОЛ ПАРАДАЙС",
    nameEn: "SOFIA - APT PARADISE MALL",
    siteId: 68134,
    type: "APT",
    pickUpAllowed: true,
    dropOffAllowed: true,
    workingTimeFrom: "00:00",
    workingTimeTo: "23:59",
    address: {
      countryId: 100,
      siteId: 68134,
      siteName: "София",
      postCode: "1407",
      x: 23.315,
      y: 42.658,
      fullAddressString: "гр. София бул. Черни връх 100",
    },
  },
};

function createMockFetch({ failAll = false } = {}) {
  return async (url, opts = {}) => {
    if (failAll) {
      throw new Error("ECONNREFUSED");
    }
    const body = opts.body ? JSON.parse(opts.body) : {};
    if (String(url).includes("getOffices.json")) {
      return new Response(JSON.stringify({ offices: MOCK_ECONT_OFFICES }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (String(url).includes("validateAddress.json")) {
      return new Response(
        JSON.stringify({
          validationStatus: "normal",
          address: {
            city: { id: 41, name: body?.address?.city?.name || "София", postCode: "1000" },
            fullAddress: `${body?.address?.city?.name || "София"}, ${body?.address?.street || ""}`.trim(),
            location: { latitude: 42.6977, longitude: 23.3219 },
          },
        }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    if (String(url).includes("getOfficeDetails.php")) {
      const office = MOCK_SPEEDY_OFFICES[Number(body.officeId)] || null;
      return new Response(JSON.stringify({ error: null, office }), {
        status: 200,
        headers: { "Content-Type": "application/json" },
      });
    }
    if (String(url).includes("api.speedy.bg/v1/location/office")) {
      return new Response(
        JSON.stringify({ offices: Object.values(MOCK_SPEEDY_OFFICES) }),
        { status: 200, headers: { "Content-Type": "application/json" } },
      );
    }
    return new Response("Not Found", { status: 404 });
  };
}

test("1. Speedy -> Office verification returns all 11 DB fields and consistent waybillPayload", async () => {
  clearDeliveryPointsCache();
  const res = await verifyDeliveryPoint({
    provider: "speedy",
    deliveryType: "office",
    officeId: "1",
    countryCode: "BG",
    fetchImpl: createMockFetch(),
  });
  assert.equal(res.ok, true);
  assert.equal(res.delivery.delivery_provider, "speedy");
  assert.equal(res.delivery.delivery_type, "office");
  assert.equal(res.delivery.delivery_office_id, "1");
  assert.equal(res.delivery.delivery_office_code, "1");
  assert.equal(res.delivery.delivery_office_name, "ПЛОВДИВ – СКЛАД ЮГ");
  assert.equal(res.delivery.delivery_city, "Пловдив");
  assert.equal(res.delivery.delivery_full_address, "гр. Пловдив ул. Кукленско шосе No 15");
  assert.equal(res.delivery.delivery_latitude, 42.120139);
  assert.equal(res.delivery.delivery_longitude, 24.761268);
  assert.ok(res.delivery.delivery_service_name.includes("Speedy"));
  assert.equal(res.delivery.delivery_validation_status, "verified");
  assert.equal(res.delivery.waybillPayload.pickupOfficeId, 1);
  assert.equal(res.delivery.waybillPayload.officeType, "OFFICE");
});

test("2. Speedy -> Locker (APT) verification succeeds for APT and rejects OFFICE", async () => {
  clearDeliveryPointsCache();
  const okRes = await verifyDeliveryPoint({
    provider: "speedy",
    deliveryType: "locker",
    officeId: "502",
    countryCode: "BG",
    fetchImpl: createMockFetch(),
  });
  assert.equal(okRes.ok, true);
  assert.equal(okRes.delivery.delivery_type, "locker");
  assert.equal(okRes.delivery.waybillPayload.officeType, "APT");

  const mismatchRes = await verifyDeliveryPoint({
    provider: "speedy",
    deliveryType: "locker",
    officeId: "1",
    countryCode: "BG",
    fetchImpl: createMockFetch(),
  });
  assert.equal(mismatchRes.ok, false);
  assert.equal(mismatchRes.code, "OFFICE_TYPE_MISMATCH");
});

test("3 & 4. Econt -> Office and Econt -> Econtomat (APS) verification & live list filtering", async () => {
  clearDeliveryPointsCache();
  const mockFetch = createMockFetch();

  const officeList = await listDeliveryPoints({
    provider: "econt",
    deliveryType: "office",
    countryCode: "BG",
    fetchImpl: mockFetch,
  });
  assert.equal(officeList.ok, true);
  assert.equal(officeList.points.length, 1);
  assert.equal(officeList.points[0].code, "7538");

  const officeVerify = await verifyDeliveryPoint({
    provider: "econt",
    deliveryType: "office",
    officeId: "1053",
    countryCode: "BG",
    fetchImpl: mockFetch,
  });
  assert.equal(officeVerify.ok, true);
  assert.equal(officeVerify.delivery.delivery_office_code, "7538");
  assert.equal(officeVerify.delivery.waybillPayload.officeCode, "7538");

  const lockerVerify = await verifyDeliveryPoint({
    provider: "econt",
    deliveryType: "locker",
    officeCode: "8015",
    countryCode: "BG",
    fetchImpl: mockFetch,
  });
  assert.equal(lockerVerify.ok, true);
  assert.equal(lockerVerify.delivery.delivery_type, "locker");
  assert.equal(lockerVerify.delivery.delivery_office_id, "34024");
  assert.equal(lockerVerify.delivery.waybillPayload.officeType, "APS");
});

test("5 & 6. Switching carrier rejects foreign office ID; changing office updates waybill consistently", async () => {
  clearDeliveryPointsCache();
  const mockFetch = createMockFetch();

  // Speedy office ID "1" cannot be submitted as Econt office
  const wrongCarrier = await resolveAndValidateOrderDelivery({
    deliveryMethodId: "econt_office",
    deliverySelection: { provider: "econt", deliveryType: "office", officeId: "1" },
    countryCode: "BG",
    fetchImpl: mockFetch,
  });
  assert.equal(wrongCarrier.ok, false);
  assert.equal(wrongCarrier.code, "OFFICE_NOT_FOUND");

  // Updating to valid Econt office returns matching order & waybill data
  const updated = await resolveAndValidateOrderDelivery({
    deliveryMethodId: "econt_office",
    deliverySelection: { provider: "econt", deliveryType: "office", officeId: "1053" },
    countryCode: "BG",
    fetchImpl: mockFetch,
  });
  assert.equal(updated.ok, true);
  assert.equal(updated.delivery.delivery_office_code, "7538");
  assert.equal(updated.delivery.waybillPayload.officeCode, "7538");
});

test("7. Courier to address runs separate home address validation (no office ID required)", async () => {
  clearDeliveryPointsCache();
  const res = await resolveAndValidateOrderDelivery({
    deliveryMethodId: "econt_courier",
    deliverySelection: { provider: "econt", deliveryType: "courier" },
    address: { city: "София", street: "бул. Витоша 15", postalCode: "1000" },
    countryCode: "BG",
    fetchImpl: createMockFetch(),
  });
  assert.equal(res.ok, true);
  assert.equal(res.delivery.delivery_provider, "econt");
  assert.equal(res.delivery.delivery_type, "courier");
  assert.equal(res.delivery.delivery_office_id, null);
  assert.equal(res.delivery.delivery_validation_status, "verified");

  const directAddr = await validateCourierAddress({
    provider: "econt",
    countryCode: "BG",
    city: "София",
    street: "бул. Витоша 15",
    fetchImpl: createMockFetch(),
  });
  assert.equal(directAddr.ok, true);
  assert.equal(directAddr.validationScope, "courier_address_only");
});

test("8 & 9. Missing office ID and fake office ID are strictly blocked server-side", async () => {
  clearDeliveryPointsCache();
  const mockFetch = createMockFetch();

  const missing = await resolveAndValidateOrderDelivery({
    deliveryMethodId: "speedy_office",
    deliverySelection: null,
    countryCode: "BG",
    fetchImpl: mockFetch,
  });
  assert.equal(missing.ok, false);
  assert.equal(missing.status, 400);
  assert.equal(missing.code, "MISSING_OFFICE_ID");

  const fake = await resolveAndValidateOrderDelivery({
    deliveryMethodId: "speedy_office",
    deliverySelection: { provider: "speedy", deliveryType: "office", officeId: "9999999" },
    countryCode: "BG",
    fetchImpl: mockFetch,
  });
  assert.equal(fake.ok, false);
  assert.equal(fake.status, 400);
  assert.equal(fake.code, "OFFICE_NOT_FOUND");
});

test("10. Carrier API outage returns 503 CARRIER_API_UNAVAILABLE without accepting unverified office", async () => {
  clearDeliveryPointsCache();
  const outage = await verifyDeliveryPoint({
    provider: "speedy",
    deliveryType: "office",
    officeId: "1",
    countryCode: "BG",
    fetchImpl: createMockFetch({ failAll: true }),
  });
  assert.equal(outage.ok, false);
  assert.equal(outage.status, 503);
  assert.equal(outage.code, "CARRIER_API_UNAVAILABLE");
});

test("11. Blazo shipping quote compatibility preserved across all Speedy/Econt/legacy methods", () => {
  const q1 = calculateBlazoShippingQuote({
    country: "Bulgaria",
    countryIso: "BG",
    methodId: "speedy_locker",
    hasPickupPoint: true,
    subtotalEur: 50,
  });
  assert.equal(q1.supported, true);
  assert.equal(q1.methodId, "speedy_locker");
  assert.equal(q1.shippingCostEur, 3.9);

  const q2 = calculateBlazoShippingQuote({
    country: "Bulgaria",
    countryIso: "BG",
    city: "Sofia",
    street: "Vitosha 1",
    methodId: "bg_door",
    subtotalEur: 50,
  });
  assert.equal(q2.methodId, "econt_courier");
  assert.equal(q2.shippingCostEur, 4.9);
});

test("12. Romania (RO) and Greece (GR): Speedy pickup & courier supported, Econt pickup rejected in RO/GR, Econt RO address validated", async () => {
  clearDeliveryPointsCache();

  const roQuote = calculateBlazoShippingQuote({
    country: "Romania",
    countryIso: "RO",
    methodId: "speedy_office",
    hasPickupPoint: true,
    subtotalEur: 60,
  });
  assert.equal(roQuote.supported, true);
  assert.equal(roQuote.countryCode, "RO");
  assert.equal(roQuote.shippingCostEur, 4.9);

  const grQuote = calculateBlazoShippingQuote({
    country: "Greece",
    countryIso: "GR",
    methodId: "speedy_courier",
    city: "Athens",
    street: "Ermou 1",
    subtotalEur: 60,
  });
  assert.equal(grQuote.supported, true);
  assert.equal(grQuote.countryCode, "GR");
  assert.equal(grQuote.shippingCostEur, 5.9);

  // Econt offices/lockers outside BG are explicitly rejected server-side
  const econtRoOffice = await verifyDeliveryPoint({
    provider: "econt",
    deliveryType: "office",
    officeId: "1053",
    countryCode: "RO",
    fetchImpl: createMockFetch(),
  });
  assert.equal(econtRoOffice.ok, false);
  assert.equal(econtRoOffice.code, "OFFICE_NOT_AVAILABLE_IN_COUNTRY");

  // Econt courier to Romania validates address cleanly
  const econtRoCourier = await resolveAndValidateOrderDelivery({
    deliveryMethodId: "econt_courier",
    deliverySelection: { provider: "econt", deliveryType: "courier" },
    address: { city: "Bucuresti", street: "Calea Victoriei 1", postalCode: "010061" },
    countryCode: "RO",
    fetchImpl: createMockFetch(),
  });
  assert.equal(econtRoCourier.ok, true);
  assert.equal(econtRoCourier.delivery.delivery_provider, "econt");
  assert.equal(econtRoCourier.delivery.delivery_type, "courier");
});
