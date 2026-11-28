// Rider dispatch (per "Rider Dispatch System" spec): sequential offers, expiry, atomic accept,
// manual fallback. MySQL is the source of truth; clients poll the state endpoints.
const crypto = require("crypto");
const { pool, bad, conflict, notFound, w, need, who, tx, getSettings, audit, notify, history, post } = require("./core");
const { rankRiders, haversineKm, allocate, deliveryLines } = require("./finance");

const DISPATCHABLE = ["WAITING_FOR_RIDER", "DISPATCHING", "NEEDS_MANUAL_ASSIGNMENT"];
const event = (c, deliveryId, riderId, type, actor, details = "") =>
  c.query("INSERT INTO delivery_events(delivery_id,rider_id,event_type,actor_id,details) VALUES(?,?,?,?,?)", [deliveryId, riderId || null, type, actor || null, String(details).slice(0, 300)]);

let kickTimer = null;
const kick = () => { clearTimeout(kickTimer); kickTimer = setTimeout(() => tick().catch(() => {}), 250); };

async function createDelivery(c, orderId) {
  const id = crypto.randomUUID();
  await c.query("INSERT INTO deliveries(id,order_id,status) VALUES(?,?,'WAITING_FOR_RIDER')", [id, orderId]);
  await event(c, id, null, "CREATED", null, "Order accepted by restaurant");
  return id;
}

// Called inside the transaction that cancels/rejects an order.
async function cancelDelivery(c, orderId, reason = "order cancelled") {
  const [[d]] = await c.query("SELECT * FROM deliveries WHERE order_id=? FOR UPDATE", [orderId]);
  if (!d || ["DELIVERED", "CANCELLED"].includes(d.status)) return;
  const [pend] = await c.query("SELECT rider_id FROM delivery_requests WHERE delivery_id=? AND status='PENDING'", [d.id]);
  await c.query("UPDATE delivery_requests SET status='CANCELLED', responded_at=NOW(), reason=? WHERE delivery_id=? AND status='PENDING'", [reason, d.id]);
  const riders = pend.map((r) => r.rider_id); if (d.assigned_rider_id) riders.push(d.assigned_rider_id);
  if (riders.length) await c.query("UPDATE rider_availability SET status='AVAILABLE' WHERE rider_id IN (?) AND status IN ('OFFER_PENDING','ON_DELIVERY')", [riders]);
  await c.query("UPDATE deliveries SET status='CANCELLED' WHERE id=?", [d.id]);
  await event(c, d.id, d.assigned_rider_id, "CANCELLED", null, reason);
  if (d.assigned_rider_id) await notify(c, d.assigned_rider_id, "delivery", "Delivery " + orderId + " was cancelled.");
}

async function offerNext(deliveryId) {
  await tx(async (c) => {
    const [[d]] = await c.query(
      "SELECT d.*, o.status ostatus, o.restaurant_lat lat, o.restaurant_lng lng FROM deliveries d JOIN orders o ON o.id=d.order_id WHERE d.id=? FOR UPDATE OF d", [deliveryId]);
    if (!d || !DISPATCHABLE.includes(d.status)) return;
    if (["CANCELLED", "REJECTED", "DELIVERED"].includes(d.ostatus)) { await c.query("UPDATE deliveries SET status='CANCELLED' WHERE id=?", [d.id]); return; }
    const [[p]] = await c.query("SELECT id FROM delivery_requests WHERE delivery_id=? AND status='PENDING' LIMIT 1", [d.id]);
    if (p) return;
    const S = await getSettings(c);
    const [riders] = await c.query(
      `SELECT * FROM rider_availability WHERE status='AVAILABLE' AND location_at IS NOT NULL AND location_at >= NOW() - INTERVAL ? SECOND
       AND rider_id NOT IN (SELECT rider_id FROM delivery_requests WHERE delivery_id=? AND ((status IN ('REJECTED','EXPIRED') AND round_no=?) OR status='RELEASED'))`,
      [Number(S.location_fresh_sec), d.id, d.round_no]);
    const pickup = d.lat == null || d.lng == null ? null : { lat: Number(d.lat), lng: Number(d.lng) };
    const ranked = rankRiders(riders, pickup, Number(S.radius_km));
    if (!ranked.length) {
      const attempts = d.attempts + 1, wait = 5; // retry every 5s until a rider accepts (was backing off to 300s)
      await c.query("UPDATE deliveries SET status='NEEDS_MANUAL_ASSIGNMENT', attempts=?, round_no=round_no+1, next_attempt_at=NOW() + INTERVAL ? SECOND WHERE id=?", [attempts, wait, d.id]);
      if (attempts === 1 || attempts % 12 === 0) await event(c, d.id, null, "NO_RIDER", null, `No eligible rider (attempt ${attempts}); retry in ${wait}s`);
      return;
    }
    const top = ranked[0];
    const [[r]] = await c.query("SELECT status FROM rider_availability WHERE rider_id=? FOR UPDATE", [top.rider_id]);
    if (!r || r.status !== "AVAILABLE") return; // someone else grabbed the rider; next tick tries again
    await c.query("INSERT INTO delivery_requests(id,delivery_id,rider_id,round_no,status,expires_at) VALUES(?,?,?,?, 'PENDING', NOW() + INTERVAL ? SECOND)",
      [crypto.randomUUID(), d.id, top.rider_id, d.round_no, Number(S.offer_seconds)]);
    await c.query("UPDATE rider_availability SET status='OFFER_PENDING' WHERE rider_id=?", [top.rider_id]);
    await c.query("UPDATE deliveries SET status='DISPATCHING', next_attempt_at=NULL WHERE id=?", [d.id]);
    await event(c, d.id, top.rider_id, "OFFERED", null, top.km == null ? "no pickup coordinates" : top.km.toFixed(2) + " km from restaurant");
  });
}

async function expireRequest(r) {
  await tx(async (c) => {
    const [u] = await c.query("UPDATE delivery_requests SET status='EXPIRED', responded_at=NOW() WHERE id=? AND status='PENDING' AND expires_at < NOW()", [r.id]);
    if (!u.affectedRows) return;
    await c.query("UPDATE rider_availability SET status='AVAILABLE' WHERE rider_id=? AND status='OFFER_PENDING'", [r.rider_id]);
    await event(c, r.delivery_id, r.rider_id, "EXPIRED", null, "No response in time");
  });
}

let ticking = false;
async function tick() {
  if (ticking) return; ticking = true;
  try {
    const [exp] = await pool.query("SELECT id, delivery_id, rider_id FROM delivery_requests WHERE status='PENDING' AND expires_at < NOW() LIMIT 50");
    for (const r of exp) await expireRequest(r);
    await pool.query("UPDATE rider_availability a SET a.status='AVAILABLE' WHERE a.status='OFFER_PENDING' AND NOT EXISTS (SELECT 1 FROM delivery_requests r WHERE r.rider_id=a.rider_id AND r.status='PENDING')");
    const [ds] = await pool.query(
      `SELECT d.id FROM deliveries d WHERE d.status IN ('WAITING_FOR_RIDER','DISPATCHING','NEEDS_MANUAL_ASSIGNMENT')
       AND (d.next_attempt_at IS NULL OR d.next_attempt_at <= NOW())
       AND NOT EXISTS (SELECT 1 FROM delivery_requests r WHERE r.delivery_id=d.id AND r.status='PENDING') LIMIT 20`);
    for (const d of ds) await offerNext(d.id).catch((e) => console.error("offerNext", e.message));
  } catch (e) { console.error("dispatch tick", e.message); } finally { ticking = false; }
}
const startDispatcher = () => setInterval(() => tick(), 2000);

// Finance posting when a delivery completes (called inside the delivery transaction)
async function postDeliveryFinance(c, o, riderId) {
  if (!o.food_paise) return; // legacy order created before the finance model existed
  if (o.payment_method === "COD")
    await post(c, "COD_COLLECTED", o.id, [{ account: "CASH_WITH_RIDER", owner: riderId, debit: o.total_paise, credit: 0 }, { account: "CUSTOMER_FUNDS", owner: null, debit: 0, credit: o.total_paise }], "cash collected by rider");
  const a = allocate(o);
  await post(c, "DELIVERY_ALLOCATION", o.id, deliveryLines(o, a, riderId), "commission " + o.commission_rate + "%");
  await c.query("INSERT INTO earnings(order_id,beneficiary_type,beneficiary_id,gross_paise,commission_paise,net_paise) VALUES(?,?,?,?,?,?)",
    [o.id, "restaurant", o.restaurant_owner_id, o.food_paise + o.packaging_paise, o.commission_paise + (o.coupon_funding === "restaurant" ? o.discount_paise : 0), a.restaurantNet]);
  await c.query("INSERT INTO earnings(order_id,beneficiary_type,beneficiary_id,gross_paise,commission_paise,net_paise) VALUES(?,?,?,?,?,?)",
    [o.id, "rider", riderId, a.riderPay, 0, a.riderPay]);
}

const num = (v) => (v === undefined || v === null || v === "" ? NaN : Number(v));
function register(app) {
  const R = need("rider");

  app.post("/rider/availability", R, w(async (req, res) => {
    const u = who(req), online = req.body && req.body.online === true;
    if (online && req.headers["x-user-verified"] !== "1") throw conflict("Verify your phone number before going online.");
    const vehicle = ["BIKE", "SCOOTER", "BICYCLE", "CAR"].includes(req.body && req.body.vehicle) ? req.body.vehicle : null;
    await tx(async (c) => {
      await c.query("INSERT IGNORE INTO rider_availability(rider_id,name) VALUES(?,?)", [u.id, u.name.slice(0, 100)]);
      const [[a]] = await c.query("SELECT * FROM rider_availability WHERE rider_id=? FOR UPDATE", [u.id]);
      if (vehicle) await c.query("UPDATE rider_availability SET vehicle=? WHERE rider_id=?", [vehicle, u.id]);
      await c.query("UPDATE rider_availability SET name=? WHERE rider_id=?", [u.name.slice(0, 100), u.id]);
      if (online) {
        if (["OFFLINE", "PAUSED"].includes(a.status)) await c.query("UPDATE rider_availability SET status='AVAILABLE' WHERE rider_id=?", [u.id]);
      } else {
        if (a.status === "ON_DELIVERY") throw conflict("Finish your active delivery before going offline.");
        await c.query("UPDATE delivery_requests SET status='CANCELLED', responded_at=NOW(), reason='rider went offline' WHERE rider_id=? AND status='PENDING'", [u.id]);
        await c.query("UPDATE rider_availability SET status='OFFLINE' WHERE rider_id=?", [u.id]);
      }
    });
    if (online) kick();
    res.json({ ok: true });
  }));

  app.post("/rider/location", R, w(async (req, res) => {
    const u = who(req), lat = num(req.body && req.body.lat), lng = num(req.body && req.body.lng);
    if (!(lat >= -90 && lat <= 90 && lng >= -180 && lng <= 180)) throw bad("Invalid coordinates.");
    await pool.query(
      "INSERT INTO rider_availability(rider_id,name,lat,lng,location_at) VALUES(?,?,?,?,NOW()) ON DUPLICATE KEY UPDATE lat=VALUES(lat), lng=VALUES(lng), location_at=NOW()",
      [u.id, u.name.slice(0, 100), lat, lng]);
    res.json({ ok: true });
  }));

  async function currentOffer(riderId) {
    const [[o]] = await pool.query(
      `SELECT r.id, r.delivery_id, GREATEST(TIMESTAMPDIFF(SECOND, NOW(), r.expires_at),0) secs, o.id order_id, o.restaurant_name, o.restaurant_address,
              o.restaurant_lat lat, o.restaurant_lng lng, o.rider_pay_paise, a.lat rlat, a.lng rlng
       FROM delivery_requests r JOIN deliveries d ON d.id=r.delivery_id JOIN orders o ON o.id=d.order_id
       JOIN rider_availability a ON a.rider_id=r.rider_id
       WHERE r.rider_id=? AND r.status='PENDING' AND r.expires_at > NOW() LIMIT 1`, [riderId]);
    if (!o) return null;
    const km = o.lat != null && o.rlat != null ? haversineKm({ lat: Number(o.lat), lng: Number(o.lng) }, { lat: Number(o.rlat), lng: Number(o.rlng) }) : null;
    // customer address is intentionally NOT included before the rider accepts
    return { requestId: o.id, deliveryId: o.delivery_id, orderId: o.order_id, restaurantName: o.restaurant_name, pickupAddress: o.restaurant_address,
      pickupKm: km == null ? null : Math.round(km * 10) / 10, expectedPay: o.rider_pay_paise / 100, secondsLeft: o.secs };
  }
  async function activeJob(riderId) {
    const [[j]] = await pool.query(
      `SELECT d.id delivery_id, d.status dstatus, o.* FROM deliveries d JOIN orders o ON o.id=d.order_id
       WHERE d.assigned_rider_id=? AND d.status IN ('ASSIGNED','PICKED_UP') LIMIT 1`, [riderId]);
    if (!j) return null;
    const [items] = await pool.query("SELECT name, qty FROM order_items WHERE order_id=?", [j.id]);
    return { deliveryId: j.delivery_id, deliveryStatus: j.dstatus, orderId: j.id, orderStatus: j.status, restaurantName: j.restaurant_name, pickupAddress: j.restaurant_address,
      pickupLat: j.restaurant_lat == null ? null : Number(j.restaurant_lat), pickupLng: j.restaurant_lng == null ? null : Number(j.restaurant_lng),
      customerAddress: j.address, dropLat: j.address_lat == null ? null : Number(j.address_lat), dropLng: j.address_lng == null ? null : Number(j.address_lng),
      note: j.note, paymentMethod: j.payment_method, collect: j.payment_method === "COD" ? j.total_paise / 100 : 0, pay: j.rider_pay_paise / 100,
      items: items.map((i) => ({ name: i.name, qty: i.qty })) };
  }

  app.get("/rider/delivery-requests/current", R, w(async (req, res) => res.json(await currentOffer(who(req).id))));
  app.get("/rider/state", R, w(async (req, res) => {
    const u = who(req);
    const [[a]] = await pool.query("SELECT status, vehicle, lat, lng, TIMESTAMPDIFF(SECOND, location_at, NOW()) loc_age FROM rider_availability WHERE rider_id=?", [u.id]);
    const [[t]] = await pool.query("SELECT COUNT(*) n, COALESCE(SUM(net_paise),0) s FROM earnings WHERE beneficiary_type='rider' AND beneficiary_id=? AND DATE(created_at)=CURDATE()", [u.id]);
    res.json({ availability: a ? { status: a.status, vehicle: a.vehicle, lat: a.lat == null ? null : Number(a.lat), lng: a.lng == null ? null : Number(a.lng), locationAgeSec: a.loc_age } : { status: "OFFLINE", vehicle: "BIKE", lat: null, lng: null, locationAgeSec: null },
      offer: await currentOffer(u.id), job: await activeJob(u.id), today: { deliveries: t.n, earnings: t.s / 100 } });
  }));
  app.get("/rider/history", R, w(async (req, res) => {
    const [r] = await pool.query(
      `SELECT o.id, o.restaurant_name, o.total_paise, d.delivered_at, e.net_paise FROM deliveries d JOIN orders o ON o.id=d.order_id
       LEFT JOIN earnings e ON e.order_id=o.id AND e.beneficiary_type='rider'
       WHERE d.assigned_rider_id=? AND d.status='DELIVERED' ORDER BY d.delivered_at DESC LIMIT 50`, [who(req).id]);
    res.json(r.map((x) => ({ orderId: x.id, restaurantName: x.restaurant_name, total: x.total_paise / 100, deliveredAt: x.delivered_at, earned: (x.net_paise || 0) / 100 })));
  }));

  // Accept: transaction + row lock + conditional update => exactly one rider wins
  app.post("/delivery-requests/:id/accept", R, w(async (req, res) => {
    const u = who(req);
    await tx(async (c) => {
      const [[q0]] = await c.query("SELECT delivery_id, rider_id FROM delivery_requests WHERE id=?", [req.params.id]);
      if (!q0 || q0.rider_id !== u.id) throw notFound();
      const [[d0]] = await c.query("SELECT order_id FROM deliveries WHERE id=?", [q0.delivery_id]);
      const [[o]] = await c.query("SELECT status, customer_id, restaurant_owner_id, id FROM orders WHERE id=? FOR UPDATE", [d0.order_id]);
      const [[d]] = await c.query("SELECT * FROM deliveries WHERE id=? FOR UPDATE", [q0.delivery_id]);
      const [[q]] = await c.query("SELECT *, (expires_at > NOW()) live FROM delivery_requests WHERE id=? FOR UPDATE", [req.params.id]);
      if (q.status !== "PENDING") throw conflict("This offer is no longer available.");
      if (!q.live) throw conflict("This offer has expired.");
      if (!DISPATCHABLE.includes(d.status) || d.assigned_rider_id || ["CANCELLED", "REJECTED"].includes(o.status)) {
        await c.query("UPDATE delivery_requests SET status='CANCELLED', responded_at=NOW() WHERE id=? AND status='PENDING'", [q.id]);
        await c.query("UPDATE rider_availability SET status='AVAILABLE' WHERE rider_id=? AND status='OFFER_PENDING'", [u.id]);
        throw conflict("This delivery is no longer available.");
      }
      const [upd] = await c.query("UPDATE deliveries SET assigned_rider_id=?, status='ASSIGNED', next_attempt_at=NULL WHERE id=? AND assigned_rider_id IS NULL", [u.id, d.id]);
      if (upd.affectedRows !== 1) throw conflict("Another rider already took this delivery.");
      await c.query("UPDATE delivery_requests SET status='ACCEPTED', responded_at=NOW() WHERE id=?", [q.id]);
      await c.query("UPDATE rider_availability SET status='ON_DELIVERY' WHERE rider_id=?", [u.id]);
      await c.query("UPDATE orders SET rider_id=? WHERE id=?", [u.id, o.id]);
      await event(c, d.id, u.id, "ACCEPTED", u.id, "");
      await notify(c, o.customer_id, "order", `A rider (${u.name || "rider"}) has been assigned to order ${o.id}.`);
      await notify(c, o.restaurant_owner_id, "order", `Rider ${u.name || ""} will collect order ${o.id}.`);
    });
    res.json({ ok: true });
  }));
  app.post("/delivery-requests/:id/reject", R, w(async (req, res) => {
    const u = who(req), reason = String((req.body && req.body.reason) || "").slice(0, 100);
    await tx(async (c) => {
      const [[q]] = await c.query("SELECT * FROM delivery_requests WHERE id=? FOR UPDATE", [req.params.id]);
      if (!q || q.rider_id !== u.id) throw notFound();
      if (q.status !== "PENDING") throw conflict("This offer is no longer available.");
      await c.query("UPDATE delivery_requests SET status='REJECTED', responded_at=NOW(), reason=? WHERE id=?", [reason, q.id]);
      await c.query("UPDATE rider_availability SET status='AVAILABLE' WHERE rider_id=? AND status='OFFER_PENDING'", [u.id]);
      await event(c, q.delivery_id, u.id, "REJECTED", u.id, reason);
    });
    kick(); res.json({ ok: true });
  }));

  async function mineDelivery(c, id, riderId) {
    const [[d0]] = await c.query("SELECT order_id FROM deliveries WHERE id=?", [id]);
    if (!d0) throw notFound();
    const [[o]] = await c.query("SELECT * FROM orders WHERE id=? FOR UPDATE", [d0.order_id]);
    const [[d]] = await c.query("SELECT * FROM deliveries WHERE id=? FOR UPDATE", [id]);
    if (!d || d.assigned_rider_id !== riderId) throw notFound();
    return [d, o];
  }
  app.post("/deliveries/:id/picked-up", R, w(async (req, res) => {
    const u = who(req);
    await tx(async (c) => {
      const [d, o] = await mineDelivery(c, req.params.id, u.id);
      if (d.status !== "ASSIGNED") throw conflict("Pickup is not possible in the current state.");
      if (o.status !== "READY") throw conflict("The restaurant has not marked this order ready yet.");
      await c.query("UPDATE deliveries SET status='PICKED_UP', picked_up_at=NOW() WHERE id=?", [d.id]);
      await c.query("UPDATE orders SET status='PICKED_UP' WHERE id=?", [o.id]);
      await history(c, o.id, o.status, "PICKED_UP", u);
      await event(c, d.id, u.id, "PICKED_UP", u.id, "");
      await notify(c, o.customer_id, "order", `Order ${o.id} is on the way.`);
    });
    res.json({ ok: true });
  }));
  app.post("/deliveries/:id/delivered", R, w(async (req, res) => {
    const u = who(req), otp = String((req.body && req.body.otp) || "");
    await tx(async (c) => {
      const [d, o] = await mineDelivery(c, req.params.id, u.id);
      if (d.status !== "PICKED_UP" || o.status !== "PICKED_UP") throw conflict("Delivery is not in progress.");
      if (!/^[0-9]{4}$/.test(otp) || otp !== o.delivery_otp) throw bad("Wrong delivery code. Ask the customer for the 4-digit code.");
      await c.query("UPDATE orders SET status='DELIVERED', payment_status='PAID' WHERE id=?", [o.id]);
      await c.query("UPDATE deliveries SET status='DELIVERED', delivered_at=NOW() WHERE id=?", [d.id]);
      await c.query("UPDATE rider_availability SET status='AVAILABLE', last_completed_at=NOW() WHERE rider_id=?", [u.id]);
      await history(c, o.id, "PICKED_UP", "DELIVERED", u);
      await event(c, d.id, u.id, "DELIVERED", u.id, "");
      await postDeliveryFinance(c, { ...o, status: "DELIVERED" }, u.id);
      await notify(c, o.customer_id, "order", `Order ${o.id} was delivered. Enjoy your meal!`);
      await notify(c, o.restaurant_owner_id, "order", `Order ${o.id} was delivered.`);
    });
    kick(); res.json({ ok: true });
  }));
  app.post("/deliveries/:id/release", R, w(async (req, res) => {
    const u = who(req), reason = String((req.body && req.body.reason) || "").trim().slice(0, 100);
    if (reason.length < 3) throw bad("Please give a reason.");
    await tx(async (c) => {
      const [d, o] = await mineDelivery(c, req.params.id, u.id);
      if (d.status !== "ASSIGNED") throw conflict("You can only release a job before pickup.");
      await c.query("UPDATE deliveries SET assigned_rider_id=NULL, status='WAITING_FOR_RIDER', next_attempt_at=NULL WHERE id=?", [d.id]);
      await c.query("UPDATE delivery_requests SET status='RELEASED', reason=? WHERE delivery_id=? AND rider_id=? AND status='ACCEPTED'", [reason, d.id, u.id]);
      await c.query("UPDATE rider_availability SET status='AVAILABLE' WHERE rider_id=?", [u.id]);
      await c.query("UPDATE orders SET rider_id=NULL WHERE id=?", [o.id]);
      await event(c, d.id, u.id, "RELEASED", u.id, reason);
    });
    kick(); res.json({ ok: true });
  }));
}

// Manual assignment / reassignment for operations staff
async function manualAssign(admin, deliveryId, riderId, reason) {
  await tx(async (c) => {
    const [[d0]] = await c.query("SELECT order_id FROM deliveries WHERE id=?", [deliveryId]);
    if (!d0) throw notFound();
    await c.query("SELECT id FROM orders WHERE id=? FOR UPDATE", [d0.order_id]);
    const [[d]] = await c.query("SELECT * FROM deliveries WHERE id=? FOR UPDATE", [deliveryId]);
    if (["DELIVERED", "CANCELLED", "PICKED_UP"].includes(d.status)) throw conflict("This delivery can no longer be reassigned.");
    const [[r]] = await c.query("SELECT * FROM rider_availability WHERE rider_id=? FOR UPDATE", [riderId]);
    if (!r || r.status === "OFFLINE") throw bad("Rider is offline or unknown.");
    if (r.status === "ON_DELIVERY" && d.assigned_rider_id !== riderId) throw conflict("Rider already has an active delivery.");
    const [pend] = await c.query("SELECT rider_id FROM delivery_requests WHERE delivery_id=? AND status='PENDING'", [d.id]);
    await c.query("UPDATE delivery_requests SET status='CANCELLED', responded_at=NOW(), reason='manual assignment' WHERE delivery_id=? AND status='PENDING'", [d.id]);
    const free = pend.map((p) => p.rider_id).filter((x) => x !== riderId);
    if (d.assigned_rider_id && d.assigned_rider_id !== riderId) free.push(d.assigned_rider_id);
    if (free.length) await c.query("UPDATE rider_availability SET status='AVAILABLE' WHERE rider_id IN (?) AND status IN ('OFFER_PENDING','ON_DELIVERY')", [free]);
    await c.query("UPDATE deliveries SET assigned_rider_id=?, status='ASSIGNED', next_attempt_at=NULL WHERE id=?", [riderId, d.id]);
    await c.query("UPDATE rider_availability SET status='ON_DELIVERY' WHERE rider_id=?", [riderId]);
    await c.query("UPDATE orders SET rider_id=? WHERE id=?", [riderId, d.order_id]);
    await event(c, d.id, riderId, "MANUAL_ASSIGN", admin.id, reason);
    await audit(c, admin, "delivery.assign", "delivery", d.id, { riderId: d.assigned_rider_id }, { riderId }, reason);
    await notify(c, riderId, "delivery", "Operations assigned you order " + d.order_id + ".");
  });
}

module.exports = { register, createDelivery, cancelDelivery, startDispatcher, kick, manualAssign, event, DISPATCHABLE };
