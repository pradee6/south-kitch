// Pure money + dispatch maths (no I/O) so it can be unit-tested.
const paise = (rupees) => Math.round(Number(rupees) * 100);

// Server-side bill. Never trust totals sent by the browser.
function calcBill({ foodPaise, settings, discountPaise = 0, commissionRate }) {
  const delivery = paise(settings.delivery_fee), packaging = paise(settings.packaging_fee);
  const tax = Math.round(foodPaise * Number(settings.tax_pct) / 100);
  const discount = Math.min(discountPaise, foodPaise);
  const total = foodPaise + delivery + packaging + tax - discount;
  const commission = Math.round(foodPaise * Number(commissionRate) / 100);
  return { food: foodPaise, delivery, packaging, tax, discount, total, commissionRate: Number(commissionRate), commission, riderPay: paise(settings.rider_pay) };
}

function couponDiscount(c, foodPaise) {
  if (!c || !c.active) return 0;
  if (foodPaise < c.min_order_paise) return 0;
  const d = c.type === "PCT" ? Math.round(foodPaise * c.value / 100) : c.value * 100;
  return Math.max(0, Math.min(d, foodPaise));
}

// Split a delivered order. restaurantNet + riderPay + platform + tax === total (always).
function allocate(o) {
  const dr = o.coupon_funding === "restaurant" ? o.discount_paise : 0;
  const dp = o.coupon_funding === "restaurant" ? 0 : o.discount_paise;
  const restaurantNet = o.food_paise - o.commission_paise + o.packaging_paise - dr;
  const riderPay = o.rider_pay_paise;
  const platform = o.commission_paise + o.delivery_fee_paise - riderPay - dp;
  const tax = o.tax_paise;
  if (restaurantNet + riderPay + platform + tax !== o.total_paise) throw new Error("allocation does not balance");
  return { restaurantNet, riderPay, platform, tax };
}

// Ledger lines for an allocation. Positive amount = credit, negative = debit.
function deliveryLines(o, a, riderId) {
  const lines = [{ account: "CUSTOMER_FUNDS", owner: null, debit: o.total_paise, credit: 0 }];
  const add = (account, owner, amt) => { if (amt > 0) lines.push({ account, owner, debit: 0, credit: amt }); else if (amt < 0) lines.push({ account, owner, debit: -amt, credit: 0 }); };
  add("RESTAURANT_PAYABLE", o.restaurant_owner_id, a.restaurantNet);
  add("RIDER_PAYABLE", riderId, a.riderPay);
  add("PLATFORM_REVENUE", null, a.platform);
  add("TAX_PAYABLE", null, a.tax);
  return lines;
}
const balanced = (lines) => lines.reduce((s, l) => s + l.debit, 0) === lines.reduce((s, l) => s + l.credit, 0);

// Distance helpers and rider ranking
function haversineKm(a, b) {
  const R = 6371, r = (x) => (x * Math.PI) / 180;
  const dLat = r(b.lat - a.lat), dLng = r(b.lng - a.lng);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(r(a.lat)) * Math.cos(r(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(h));
}
// riders: [{rider_id, lat, lng, last_completed_at}], pickup: {lat,lng}|null
// Without pickup coordinates (local testing) the radius filter is skipped and idle time decides.
function rankRiders(riders, pickup, radiusKm) {
  const hasPickup = pickup && Number.isFinite(pickup.lat) && Number.isFinite(pickup.lng);
  return riders
    .map((r) => ({ ...r, km: hasPickup ? haversineKm(pickup, { lat: Number(r.lat), lng: Number(r.lng) }) : null }))
    .filter((r) => !hasPickup || r.km <= radiusKm)
    .sort((a, b) => {
      if (hasPickup && Math.abs(a.km - b.km) > 0.3) return a.km - b.km;       // nearest first
      const ta = a.last_completed_at ? new Date(a.last_completed_at).getTime() : 0;
      const tb = b.last_completed_at ? new Date(b.last_completed_at).getTime() : 0;
      return ta - tb;                                                          // fairness: idle longest first
    });
}
// Order visibility rules for the restaurant portal.
// An online (UPI/CARD) order is only a real order once Razorpay has confirmed payment.
// Until then it stays PLACED/PENDING for the customer ("Pay now") and must not reach the restaurant.
const awaitingPayment = (o) => o.payment_method !== "COD" && o.payment_status === "PENDING";
const restaurantSees = (o) => o.payment_method === "COD" || ["PAID", "REFUNDED", "PARTIAL"].includes(o.payment_status);
// SQL twin of restaurantSees(), used by GET /orders so the restaurant never receives unpaid orders.
const RESTAURANT_VISIBLE_SQL = "(payment_method='COD' OR payment_status IN ('PAID','REFUNDED','PARTIAL'))";

module.exports = { paise, calcBill, couponDiscount, allocate, deliveryLines, balanced, haversineKm, rankRiders,
  awaitingPayment, restaurantSees, RESTAURANT_VISIBLE_SQL };
