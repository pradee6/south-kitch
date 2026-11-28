const express = require("express"), crypto = require("crypto");
const { pool, UUID, HttpError, bad, conflict, notFound, w, need, who, tx, getSettings, audit, notify, history, post, initSchema } = require("./core");
const { calcBill, couponDiscount, restaurantSees, RESTAURANT_VISIBLE_SQL } = require("./finance");
const dispatch = require("./dispatch");
const MENU = process.env.MENU_URL;
const Razorpay = require("razorpay");
const RZP_KEY_ID = process.env.RZP_KEY_ID, RZP_KEY_SECRET = process.env.RZP_KEY_SECRET;
const rzp = RZP_KEY_ID && RZP_KEY_SECRET ? new Razorpay({ key_id: RZP_KEY_ID, key_secret: RZP_KEY_SECRET }) : null;

const app = express();
app.use(express.json({ limit: "20kb" }));
app.get("/healthz", (_q, res) => res.send("ok"));

// ---------- pricing (server is the source of truth) ----------
async function loadCoupon(c, code, food) {
  if (!code) return { coupon: null, discount: 0 };
  const [[cp]] = await c.query(
    "SELECT * FROM coupons WHERE code=? AND active=1 AND (expires_at IS NULL OR expires_at >= CURDATE()) AND (max_uses IS NULL OR used < max_uses)", [String(code).trim().toUpperCase()]);
  if (!cp) throw bad("This coupon is invalid or expired.");
  if (food < cp.min_order_paise) throw bad("Minimum order for this coupon is ₹" + cp.min_order_paise / 100 + ".");
  return { coupon: cp, discount: couponDiscount(cp, food) };
}
async function priceOrder(c, b) {
  const { restaurantId, items } = b || {};
  if (!UUID.test(restaurantId || "") || !Array.isArray(items) || !items.length || items.length > 30 ||
      !items.every((i) => UUID.test(i.dishId || "") && Number.isInteger(i.qty) && i.qty >= 1 && i.qty <= 20)) throw bad("Invalid order.");
  const ids = [...new Set(items.map((i) => i.dishId))];
  const mr = await fetch(`${MENU}/internal/dishes?ids=${ids.join(",")}`);
  if (!mr.ok) throw new HttpError(502, "Menu unavailable.");
  const by = Object.fromEntries((await mr.json()).map((d) => [d.id, d]));
  if (ids.some((i) => !by[i] || !by[i].available || by[i].restaurantId !== restaurantId)) throw bad("Some dishes are unavailable.");
  const rows = items.map((i) => [by[i.dishId], i.qty]), first = rows[0][0];
  if (!first.restaurantOpen) throw bad(first.restaurantName + " is closed right now.");
  const food = rows.reduce((a, [d, q]) => a + Math.round(d.price * 100) * q, 0);
  const { coupon, discount } = await loadCoupon(c, b.couponCode, food);
  const S = await getSettings(c);
  const [[ov]] = await c.query("SELECT rate FROM commission_overrides WHERE restaurant_id=? AND effective_from <= NOW() ORDER BY effective_from DESC, id DESC LIMIT 1", [restaurantId]);
  const bill = calcBill({ foodPaise: food, settings: S, discountPaise: discount, commissionRate: ov ? ov.rate : S.commission_pct });
  return { rows, first, bill, coupon };
}
const money = (b) => ({ food: b.food / 100, deliveryFee: b.delivery / 100, packaging: b.packaging / 100, tax: b.tax / 100, discount: b.discount / 100, total: b.total / 100 });

app.post("/orders/quote", need("customer"), w(async (req, res) => {
  const p = await priceOrder(pool, req.body);
  res.json({ bill: money(p.bill), restaurantName: p.first.restaurantName, coupon: p.coupon ? p.coupon.code : null });
}));

async function resolveAddress(c, uid, b) {
  if (b.addressId) {
    const [[a]] = await c.query("SELECT * FROM addresses WHERE id=? AND user_id=?", [String(b.addressId), uid]);
    if (!a) throw bad("Saved address not found.");
    return { line: a.line, lat: a.lat, lng: a.lng };
  }
  const line = typeof b.address === "string" ? b.address.trim() : "";
  if (line.length < 5 || line.length > 300) throw bad("Enter a delivery address.");
  const lat = Number(b.lat), lng = Number(b.lng), ok = Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180 && b.lat !== "" && b.lat != null;
  return { line, lat: ok ? lat : null, lng: ok ? lng : null };
}

app.post("/orders", need("customer"), w(async (req, res) => {
  if (req.headers["x-user-verified"] !== "1") throw new HttpError(403, "Verify your phone number or email before ordering (Account page).");
  const u = who(req), b = req.body || {}, key = (req.headers["idempotency-key"] || "").slice(0, 64) || null;
  if (!["COD", "UPI", "CARD"].includes(b.paymentMethod)) throw bad("Choose a payment method.");
  if (key) {
    const [[ex]] = await pool.query("SELECT id FROM orders WHERE customer_id=? AND idempotency_key=?", [u.id, key]);
    if (ex) return res.json({ id: ex.id, duplicate: true });
  }
  const note = String(b.note || "").slice(0, 200) || null;
  const id = "SK-" + crypto.randomBytes(4).toString("hex").toUpperCase(), otp = String(crypto.randomInt(1000, 10000));
  try {
    const total = await tx(async (c) => {
      const addr = await resolveAddress(c, u.id, b);
      const p = await priceOrder(c, b), { bill, first } = p;
      // DEMO payment: UPI/CARD are marked paid. Replace with Razorpay/Stripe + verified webhooks.
      const pay = "PENDING";
      if (p.coupon) {
        const [cu] = await c.query("UPDATE coupons SET used=used+1 WHERE code=? AND (max_uses IS NULL OR used < max_uses)", [p.coupon.code]);
        if (!cu.affectedRows) throw bad("This coupon has reached its limit.");
      }
      await c.query(
        `INSERT INTO orders(id,customer_id,restaurant_id,restaurant_owner_id,restaurant_name,total_paise,address,payment_method,payment_status,idempotency_key,
          food_paise,delivery_fee_paise,packaging_paise,tax_paise,discount_paise,coupon_code,coupon_funding,commission_rate,commission_paise,rider_pay_paise,
          delivery_otp,restaurant_address,restaurant_lat,restaurant_lng,address_lat,address_lng,note) VALUES(?)`,
        [[id, u.id, first.restaurantId, first.ownerId, first.restaurantName, bill.total, addr.line, b.paymentMethod, pay, key,
          bill.food, bill.delivery, bill.packaging, bill.tax, bill.discount, p.coupon ? p.coupon.code : null, p.coupon ? p.coupon.funding : null, bill.commissionRate, bill.commission, bill.riderPay,
          otp, first.restaurantAddress || "", first.restaurantLat, first.restaurantLng, addr.lat, addr.lng, note]]);
      await c.query("INSERT INTO order_items(order_id,dish_id,name,qty,price_paise) VALUES ?", [p.rows.map(([d, q]) => [id, d.id, d.name, q, Math.round(d.price * 100)])]);
      await history(c, id, null, "PLACED", u);
      if (pay === "PAID") await post(c, "PAYMENT_RECEIVED", id, [{ account: "GATEWAY_CLEARING", owner: null, debit: bill.total, credit: 0 }, { account: "CUSTOMER_FUNDS", owner: null, debit: 0, credit: bill.total }], "demo payment");
      if (b.paymentMethod === "COD") await notify(c, first.ownerId, "order", `New order ${id} (₹${bill.total / 100}).`);
      return bill.total;
    });
    res.status(201).json({ id, total: total / 100 });
  } catch (e) {
    if (e.code === "ER_DUP_ENTRY" && key) { const [[ex]] = await pool.query("SELECT id FROM orders WHERE customer_id=? AND idempotency_key=?", [u.id, key]); return res.json({ id: ex.id, duplicate: true }); }
    throw e;
  }
}));

// ---------- Razorpay online payments ----------
app.post("/payments/razorpay/order", need("customer"), w(async (req, res) => {
  if (!rzp) throw new HttpError(503, "Online payments are not configured.");
  const u = who(req), id = String((req.body && req.body.orderId) || "");
  const [[o]] = await pool.query("SELECT * FROM orders WHERE id=? AND customer_id=?", [id, u.id]);
  if (!o) throw notFound();
  if (o.payment_method === "COD") throw bad("This order is cash on delivery.");
  if (o.payment_status !== "PENDING" || o.status !== "PLACED") throw conflict("This order cannot be paid now.");
  const rp = await rzp.orders.create({ amount: o.total_paise, currency: "INR", receipt: o.id });
  await pool.query("UPDATE orders SET razorpay_order_id=? WHERE id=?", [rp.id, o.id]);
  res.json({ keyId: RZP_KEY_ID, razorpayOrderId: rp.id, amount: rp.amount });
}));

app.post("/payments/razorpay/verify", need("customer"), w(async (req, res) => {
  if (!rzp) throw new HttpError(503, "Online payments are not configured.");
  const u = who(req), b = req.body || {};
  const expected = crypto.createHmac("sha256", RZP_KEY_SECRET).update(b.razorpay_order_id + "|" + b.razorpay_payment_id).digest("hex");
  const a1 = Buffer.from(expected), a2 = Buffer.from(String(b.razorpay_signature || ""));
  if (a1.length !== a2.length || !crypto.timingSafeEqual(a1, a2)) throw bad("Payment verification failed.");
  await tx(async (c) => {
    const [[o]] = await c.query("SELECT * FROM orders WHERE id=? AND customer_id=? FOR UPDATE", [String(b.orderId || ""), u.id]);
    if (!o) throw notFound();
    if (o.razorpay_order_id !== b.razorpay_order_id) throw bad("Payment does not match this order.");
    if (o.payment_status === "PAID") return;
    if (o.payment_status !== "PENDING") {
      // Paid after the order was cancelled or expired: give the money back instead of keeping it.
      try { await rzp.payments.refund(b.razorpay_payment_id, { amount: o.total_paise }); }
      catch (e) { console.error("REFUND FAILED - refund manually:", b.razorpay_payment_id, o.id, e.message); throw new HttpError(502, "Payment received but the refund could not be started. Our team has been notified."); }
      throw new HttpError(409, "This order was cancelled, so your payment has been refunded.");
    }
    await c.query("UPDATE orders SET payment_status='PAID', razorpay_payment_id=? WHERE id=?", [b.razorpay_payment_id, o.id]);
    await post(c, "PAYMENT_RECEIVED", o.id, [{ account: "GATEWAY_CLEARING", owner: null, debit: o.total_paise, credit: 0 }, { account: "CUSTOMER_FUNDS", owner: null, debit: 0, credit: o.total_paise }], "razorpay " + b.razorpay_payment_id);
    await notify(c, o.restaurant_owner_id, "order", `New order ${o.id} (₹${o.total_paise / 100}).`);
  });
  res.json({ ok: true });
}));

// ---------- reading orders ----------
async function shapeAll(rows, role) {
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const [it] = await pool.query("SELECT * FROM order_items WHERE order_id IN (?)", [ids]);
  const [dl] = await pool.query("SELECT d.order_id, d.status, d.assigned_rider_id, a.name rider_name, a.vehicle FROM deliveries d LEFT JOIN rider_availability a ON a.rider_id=d.assigned_rider_id WHERE d.order_id IN (?)", [ids]);
  return rows.map((o) => {
    const d = dl.find((x) => x.order_id === o.id), active = !["DELIVERED", "CANCELLED", "REJECTED"].includes(o.status);
    return { id: o.id, status: o.status, total: o.total_paise / 100, address: o.address, note: o.note, paymentMethod: o.payment_method, paymentStatus: o.payment_status,
      restaurantName: o.restaurant_name, restaurantAddress: o.restaurant_address, createdAt: o.created_at, prepMinutes: o.prep_minutes, rejectReason: o.reject_reason,
      refunded: o.refunded_paise / 100, rated: undefined,
      bill: { food: o.food_paise / 100, deliveryFee: o.delivery_fee_paise / 100, packaging: o.packaging_paise / 100, tax: o.tax_paise / 100, discount: o.discount_paise / 100, couponCode: o.coupon_code, total: o.total_paise / 100 },
      deliveryOtp: role === "customer" && active ? o.delivery_otp : undefined,
      commission: role === "restaurant" || role === "admin" ? { rate: Number(o.commission_rate), amount: o.commission_paise / 100 } : undefined,
      riderId: role === "admin" ? o.rider_id : undefined,
      delivery: d ? { status: d.status, riderName: d.assigned_rider_id ? d.rider_name : null, vehicle: d.assigned_rider_id ? d.vehicle : null } : null,
      items: it.filter((i) => i.order_id === o.id).map((i) => ({ dishId: i.dish_id, name: i.name, qty: i.qty, price: i.price_paise / 100 })) };
  });
}
app.get("/orders", need("customer", "restaurant", "admin"), w(async (req, res) => {
  const u = who(req), st = String(req.query.status || "").toUpperCase();
  const Q = { customer: ["customer_id=?", [u.id]], restaurant: ["restaurant_owner_id=? AND (payment_method='COD' OR payment_status IN ('PAID','REFUNDED','PARTIAL'))", [u.id]], admin: ["1=1", []] }[u.role];
  const where = [Q[0]], args = [...Q[1]];
  // Restaurants only get orders whose payment is confirmed (or COD). Unpaid Razorpay attempts stay hidden.
  if (u.role === "restaurant") where.push(RESTAURANT_VISIBLE_SQL);
  if (/^[A-Z_]+$/.test(st)) { where.push("status=?"); args.push(st); }
  const [rows] = await pool.query(`SELECT * FROM orders WHERE ${where.join(" AND ")} ORDER BY created_at DESC LIMIT ${u.role === "admin" ? 150 : 60}`, args);
  const out = await shapeAll(rows, u.role);
  if (u.role === "customer" && out.length) {
    const [rt] = await pool.query("SELECT order_id FROM ratings WHERE order_id IN (?)", [out.map((o) => o.id)]);
    const done = new Set(rt.map((r) => r.order_id)); out.forEach((o) => { o.rated = done.has(o.id); });
  }
  res.json(out);
}));
const restaurantCanSee = (o) => o.payment_method === "COD" || ["PAID", "REFUNDED", "PARTIAL"].includes(o.payment_status);
const canSee = (o, u) => u.role === "admin" || (u.role === "customer" && o.customer_id === u.id) || (u.role === "restaurant" && o.restaurant_owner_id === u.id && restaurantCanSee(o));
app.get("/orders/:id", need("customer", "restaurant", "admin"), w(async (req, res) => {
  const u = who(req);
  const [[o]] = await pool.query("SELECT * FROM orders WHERE id=?", [req.params.id]);
  if (!o || !canSee(o, u)) throw notFound();
  const [one] = await shapeAll([o], u.role);
  const [tl] = await pool.query("SELECT old_status, new_status, actor_role, reason, created_at FROM order_status_history WHERE order_id=? ORDER BY id", [o.id]);
  one.timeline = tl.map((t) => ({ from: t.old_status, to: t.new_status, by: t.actor_role, reason: t.reason, at: t.created_at }));
  res.json(one);
}));

// ---------- order status changes (restaurant / customer / admin) ----------
const NEXT = {
  restaurant: { PLACED: ["ACCEPTED", "REJECTED"], ACCEPTED: ["PREPARING"], PREPARING: ["READY"] },
  customer: { PLACED: ["CANCELLED"] },
  admin: { PLACED: ["CANCELLED"], ACCEPTED: ["CANCELLED"], PREPARING: ["CANCELLED"], READY: ["CANCELLED"] },
};
async function voidPayment(c, o) {
  if (o.payment_method !== "COD" && o.payment_status === "PAID") {
    await post(c, "REFUND", o.id, [{ account: "CUSTOMER_FUNDS", owner: null, debit: o.total_paise, credit: 0 }, { account: "GATEWAY_CLEARING", owner: null, debit: 0, credit: o.total_paise }], "cancelled before delivery");
    await c.query("UPDATE orders SET payment_status='REFUNDED', refunded_paise=total_paise WHERE id=?", [o.id]);
  } else await c.query("UPDATE orders SET payment_status='VOID' WHERE id=? AND payment_status='PENDING'", [o.id]);
  if (o.coupon_code) await c.query("UPDATE coupons SET used=GREATEST(used-1,0) WHERE code=?", [o.coupon_code]);
}
app.patch("/orders/:id/status", need("customer", "restaurant", "admin"), w(async (req, res) => {
  const u = who(req), b = req.body || {}, to = b.status;
  await tx(async (c) => {
    const [[o]] = await c.query("SELECT * FROM orders WHERE id=? FOR UPDATE", [req.params.id]);
    if (!o || !canSee(o, u)) throw notFound();
    if (!((NEXT[u.role] || {})[o.status] || []).includes(to)) throw conflict(`Cannot move from ${o.status} to ${to}.`);
    let reason = String(b.reason || "").trim().slice(0, 200);
    if (u.role === "admin" && reason.length < 3) throw bad("A reason is required.");
    if (to === "ACCEPTED") {
      const m = b.prepMinutes === undefined ? 20 : Number(b.prepMinutes);
      if (!Number.isInteger(m) || m < 5 || m > 180) throw bad("Preparation time must be 5 to 180 minutes.");
      await c.query("UPDATE orders SET status='ACCEPTED', prep_minutes=? WHERE id=?", [m, o.id]);
      await dispatch.createDelivery(c, o.id);
      reason = "ready in about " + m + " min";
      await notify(c, o.customer_id, "order", `${o.restaurant_name} accepted order ${o.id}. Ready in about ${m} min.`);
    } else {
      if (to === "REJECTED") reason = reason || "Restaurant is unable to take this order";
      if (to === "CANCELLED") reason = reason || "Cancelled by " + u.role;
      await c.query("UPDATE orders SET status=?, reject_reason=? WHERE id=?", [to, ["REJECTED", "CANCELLED"].includes(to) ? reason : null, o.id]);
      if (["REJECTED", "CANCELLED"].includes(to)) {
        await dispatch.cancelDelivery(c, o.id, "order " + to.toLowerCase());
        await voidPayment(c, o);
        await notify(c, o.customer_id, "order", `Order ${o.id} was ${to.toLowerCase()}${to === "REJECTED" ? ": " + reason : ""}.`);
        if (u.role !== "restaurant" && restaurantCanSee(o)) await notify(c, o.restaurant_owner_id, "order", `Order ${o.id} was ${to.toLowerCase()}.`);
        if (u.role === "admin") await audit(c, u, "order.cancel", "order", o.id, { status: o.status }, { status: to }, reason);
      } else await notify(c, o.customer_id, "order", `Order ${o.id} is now ${to.toLowerCase()}.`);
    }
    await history(c, o.id, o.status, to, u, reason);
  });
  dispatch.kick();
  res.json({ ok: true });
}));

app.post("/orders/:id/rating", need("customer"), w(async (req, res) => {
  const u = who(req), b = req.body || {}, rs = Number(b.restaurantStars), ds = b.riderStars == null || b.riderStars === "" ? null : Number(b.riderStars);
  if (!Number.isInteger(rs) || rs < 1 || rs > 5 || (ds !== null && (!Number.isInteger(ds) || ds < 1 || ds > 5))) throw bad("Ratings must be 1 to 5 stars.");
  const [[o]] = await pool.query("SELECT * FROM orders WHERE id=? AND customer_id=?", [req.params.id, u.id]);
  if (!o) throw notFound();
  if (o.status !== "DELIVERED") throw conflict("You can rate an order after it is delivered.");
  try { await pool.query("INSERT INTO ratings(order_id,customer_id,restaurant_id,rider_id,restaurant_stars,rider_stars,review) VALUES(?,?,?,?,?,?,?)", [o.id, u.id, o.restaurant_id, o.rider_id, rs, ds, String(b.review || "").slice(0, 300)]); }
  catch (e) { if (e.code === "ER_DUP_ENTRY") throw conflict("You already rated this order."); throw e; }
  res.status(201).json({ ok: true });
}));

// ---------- address book ----------
app.get("/addresses", need("customer"), w(async (req, res) => {
  const [r] = await pool.query("SELECT id,label,line,lat,lng FROM addresses WHERE user_id=? ORDER BY created_at DESC LIMIT 20", [who(req).id]);
  res.json(r.map((a) => ({ id: a.id, label: a.label, line: a.line, lat: a.lat == null ? null : Number(a.lat), lng: a.lng == null ? null : Number(a.lng) })));
}));
app.post("/addresses", need("customer"), w(async (req, res) => {
  const u = who(req), b = req.body || {}, line = String(b.line || "").trim(), label = String(b.label || "Home").trim().slice(0, 30) || "Home";
  if (line.length < 5 || line.length > 300) throw bad("Enter the full address.");
  const [[n]] = await pool.query("SELECT COUNT(*) n FROM addresses WHERE user_id=?", [u.id]);
  if (n.n >= 10) throw conflict("You can save up to 10 addresses.");
  const lat = Number(b.lat), lng = Number(b.lng), ok = b.lat !== "" && b.lat != null && Math.abs(lat) <= 90 && Math.abs(lng) <= 180;
  await pool.query("INSERT INTO addresses(id,user_id,label,line,lat,lng) VALUES(?,?,?,?,?,?)", [crypto.randomUUID(), u.id, label, line, ok ? lat : null, ok ? lng : null]);
  res.status(201).json({ ok: true });
}));
app.delete("/addresses/:id", need("customer"), w(async (req, res) => {
  if (!UUID.test(req.params.id)) throw notFound();
  await pool.query("DELETE FROM addresses WHERE id=? AND user_id=?", [req.params.id, who(req).id]); res.sendStatus(204);
}));

// ---------- support + notifications ----------
app.post("/support", need("customer", "restaurant", "rider"), w(async (req, res) => {
  const u = who(req), b = req.body || {}, msg = String(b.message || "").trim();
  if (msg.length < 5 || msg.length > 500) throw bad("Describe the problem (5 to 500 characters).");
  let orderId = null;
  if (b.orderId) { const [[o]] = await pool.query("SELECT id FROM orders WHERE id=? AND (customer_id=? OR restaurant_owner_id=? OR rider_id=?)", [String(b.orderId), u.id, u.id, u.id]); if (!o) throw bad("Order not found."); orderId = o.id; }
  await pool.query("INSERT INTO support_tickets(user_id,user_role,order_id,category,message) VALUES(?,?,?,?,?)", [u.id, u.role, orderId, String(b.category || "Other").slice(0, 30), msg]);
  res.status(201).json({ ok: true });
}));
app.get("/support", need("customer", "restaurant", "rider"), w(async (req, res) => {
  const [r] = await pool.query("SELECT id,order_id,category,message,status,admin_reply,created_at FROM support_tickets WHERE user_id=? ORDER BY id DESC LIMIT 30", [who(req).id]);
  res.json(r.map((t) => ({ id: t.id, orderId: t.order_id, category: t.category, message: t.message, status: t.status, reply: t.admin_reply, createdAt: t.created_at })));
}));
app.get("/notifications", w(async (req, res) => {
  const u = who(req);
  const [r] = await pool.query("SELECT id,type,message,read_at,created_at FROM notifications WHERE user_id=? ORDER BY id DESC LIMIT 30", [u.id]);
  res.json({ unread: r.filter((n) => !n.read_at).length, items: r.map((n) => ({ id: n.id, type: n.type, message: n.message, read: !!n.read_at, createdAt: n.created_at })) });
}));
app.post("/notifications/read", w(async (req, res) => {
  await pool.query("UPDATE notifications SET read_at=NOW() WHERE user_id=? AND read_at IS NULL", [who(req).id]); res.json({ ok: true });
}));

// ---------- earnings (restaurant + rider) ----------
const earningsFor = (type) => w(async (req, res) => {
  const u = who(req);
  const [rows] = await pool.query(
    `SELECT e.order_id, e.gross_paise, e.commission_paise, e.net_paise, e.settlement_id, e.created_at, s.status sstatus
     FROM earnings e LEFT JOIN settlements s ON s.id=e.settlement_id WHERE e.beneficiary_type=? AND e.beneficiary_id=? ORDER BY e.id DESC LIMIT 100`, [type, u.id]);
  const [[t]] = await pool.query(
    `SELECT COALESCE(SUM(e.net_paise),0) total, COALESCE(SUM(CASE WHEN s.status='PAID' THEN e.net_paise END),0) paid,
            COALESCE(SUM(CASE WHEN e.settlement_id IS NULL THEN e.net_paise END),0) unsettled, COALESCE(SUM(e.gross_paise),0) gross, COALESCE(SUM(e.commission_paise),0) commission
     FROM earnings e LEFT JOIN settlements s ON s.id=e.settlement_id WHERE e.beneficiary_type=? AND e.beneficiary_id=?`, [type, u.id]);
  const [st] = await pool.query("SELECT id, amount_paise, status, provider_reference, created_at FROM settlements WHERE beneficiary_type=? AND beneficiary_id=? ORDER BY created_at DESC LIMIT 30", [type, u.id]);
  res.json({ totals: { gross: t.gross / 100, commission: t.commission / 100, net: t.total / 100, paid: t.paid / 100, unsettled: t.unsettled / 100 },
    orders: rows.map((r) => ({ orderId: r.order_id, gross: r.gross_paise / 100, commission: r.commission_paise / 100, net: r.net_paise / 100, settlement: r.sstatus || "UNSETTLED", at: r.created_at })),
    settlements: st.map((s) => ({ id: s.id, amount: s.amount_paise / 100, status: s.status, reference: s.provider_reference, at: s.created_at })) });
});
app.get("/finance/restaurant/earnings", need("restaurant"), earningsFor("restaurant"));
app.get("/finance/rider/earnings", need("rider"), earningsFor("rider"));

dispatch.register(app);
require("./admin")(app);

// Unpaid online orders expire after 30 minutes: cancelled, coupon returned, customer told.
async function expireUnpaidOrders() {
  const [rows] = await pool.query(
    "SELECT id FROM orders WHERE payment_method <> 'COD' AND payment_status='PENDING' AND status='PLACED' AND created_at < NOW() - INTERVAL 30 MINUTE LIMIT 50");
  for (const r of rows) {
    await tx(async (c) => {
      const [[o]] = await c.query("SELECT * FROM orders WHERE id=? FOR UPDATE", [r.id]);
      if (!o || o.status !== "PLACED" || o.payment_status !== "PENDING") return;
      await c.query("UPDATE orders SET status='CANCELLED', reject_reason=? WHERE id=?", ["Payment not completed in time", o.id]);
      await voidPayment(c, o);
      await history(c, o.id, "PLACED", "CANCELLED", { id: null, role: "system" }, "payment not completed in time");
      await notify(c, o.customer_id, "order", `Order ${o.id} was cancelled because payment was not completed.`);
    });
  }
}
initSchema().then(async () => {
  for (const col of ["razorpay_order_id VARCHAR(40) NULL", "razorpay_payment_id VARCHAR(40) NULL"]) {
    try { await pool.query("ALTER TABLE orders ADD COLUMN " + col); } catch (e) { if (e.code !== "ER_DUP_FIELDNAME") throw e; }
  }
  for (const [k, v] of Object.entries(require("./core").DEFAULTS)) await pool.query("INSERT IGNORE INTO settings(k,v) VALUES(?,?)", [k, v]);
  dispatch.startDispatcher();
  setInterval(() => expireUnpaidOrders().catch((e) => console.error("expire unpaid", e.message)), 60 * 1000);
  app.listen(3000, () => console.log("order-service on :3000"));
}).catch((e) => { console.error(e); process.exit(1); });
