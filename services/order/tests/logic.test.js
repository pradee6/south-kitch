const assert = require("assert"), f = require("../finance");
const S = { delivery_fee: 30, packaging_fee: 10, tax_pct: 0, rider_pay: 25 };
// Spec example: food 500, delivery 30, packaging 10 => total 540; restaurant 460, admin 55, rider 25
let b = f.calcBill({ foodPaise: 50000, settings: S, commissionRate: 10 });
assert.strictEqual(b.total, 54000);
let o = { food_paise: b.food, delivery_fee_paise: b.delivery, packaging_paise: b.packaging, tax_paise: b.tax, discount_paise: 0, total_paise: b.total,
  commission_paise: b.commission, rider_pay_paise: b.riderPay, restaurant_owner_id: "r", coupon_funding: null };
let a = f.allocate(o);
assert.deepStrictEqual(a, { restaurantNet: 46000, riderPay: 2500, platform: 5500, tax: 0 });
assert(f.balanced(f.deliveryLines(o, a, "rid")));
// tax + platform-funded coupon
b = f.calcBill({ foodPaise: 50000, settings: { ...S, tax_pct: 5 }, discountPaise: 5000, commissionRate: 10 });
o = { food_paise: b.food, delivery_fee_paise: b.delivery, packaging_paise: b.packaging, tax_paise: b.tax, discount_paise: b.discount, total_paise: b.total,
  commission_paise: b.commission, rider_pay_paise: b.riderPay, restaurant_owner_id: "r", coupon_funding: "platform" };
a = f.allocate(o); assert(f.balanced(f.deliveryLines(o, a, "rid"))); assert.strictEqual(b.total, 50000 + 3000 + 1000 + 2500 - 5000);
// restaurant-funded coupon lowers restaurant net, not platform
o.coupon_funding = "restaurant"; a = f.allocate(o); assert.strictEqual(a.restaurantNet, 50000 - 5000 + 1000 - 5000); assert(f.balanced(f.deliveryLines(o, a, "rid")));
// discount larger than platform margin => platform line becomes a debit but still balances
b = f.calcBill({ foodPaise: 10000, settings: S, discountPaise: 10000, commissionRate: 5 });
o = { food_paise: b.food, delivery_fee_paise: b.delivery, packaging_paise: b.packaging, tax_paise: b.tax, discount_paise: b.discount, total_paise: b.total,
  commission_paise: b.commission, rider_pay_paise: b.riderPay, restaurant_owner_id: "r", coupon_funding: "platform" };
a = f.allocate(o); assert(a.platform < 0); assert(f.balanced(f.deliveryLines(o, a, "rid")));
// coupons
assert.strictEqual(f.couponDiscount({ active: 1, type: "PCT", value: 10, min_order_paise: 10000 }, 20000), 2000);
assert.strictEqual(f.couponDiscount({ active: 1, type: "FLAT", value: 50, min_order_paise: 0 }, 3000), 3000);
assert.strictEqual(f.couponDiscount({ active: 1, type: "PCT", value: 10, min_order_paise: 50000 }, 20000), 0);
// ranking: nearest first; stale/far excluded; fairness tiebreak
const pick = { lat: 13.0827, lng: 80.2707 };
const r = f.rankRiders([
  { rider_id: "far", lat: 13.2, lng: 80.4, last_completed_at: null },
  { rider_id: "near", lat: 13.0830, lng: 80.2710, last_completed_at: "2026-11-12T10:00:00Z" },
  { rider_id: "near2", lat: 13.0831, lng: 80.2711, last_completed_at: "2026-11-12T08:00:00Z" },
], pick, 5);
assert.deepStrictEqual(r.map((x) => x.rider_id), ["near2", "near"]); // both ~0.05km: idle longest first; "far" > 5km dropped
assert.strictEqual(f.rankRiders([{ rider_id: "x", lat: 1, lng: 1 }], null, 5).length, 1); // no pickup coords => radius skipped
console.log("all logic tests passed");
