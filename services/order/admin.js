// Admin operations: overview, dispatch queue + manual assignment, riders, settings, commissions,
// finance (ledger, settlements, refunds), coupons, support, audit log.
const crypto = require("crypto");
const { pool, UUID, bad, conflict, notFound, w, need, who, tx, getSettings, DEFAULTS, audit, notify, post } = require("./core");
const { haversineKm } = require("./finance");
const dispatch = require("./dispatch");

const LIMITS = { commission_pct: [0, 50], delivery_fee: [0, 500], rider_pay: [0, 500], packaging_fee: [0, 200], tax_pct: [0, 28], offer_seconds: [5, 120], radius_km: [0.5, 50], location_fresh_sec: [15, 600] };
const reasonOf = (b, min = 3) => { const r = String((b && b.reason) || "").trim().slice(0, 200); if (r.length < min) throw bad("A reason is required."); return r; };

module.exports = function register(app) {
  const A = need("admin");

  app.get("/admin/overview", A, w(async (_req, res) => {
    const [[o]] = await pool.query(`SELECT COUNT(*) orders, COALESCE(SUM(CASE WHEN status NOT IN ('CANCELLED','REJECTED') THEN total_paise END),0) gmv,
      SUM(status='DELIVERED') delivered, SUM(status IN ('CANCELLED','REJECTED')) cancelled FROM orders WHERE DATE(created_at)=CURDATE()`);
    const [[r]] = await pool.query("SELECT SUM(status<>'OFFLINE') online, SUM(status='ON_DELIVERY') busy FROM rider_availability");
    const [[d]] = await pool.query("SELECT SUM(status IN ('ASSIGNED','PICKED_UP')) active, SUM(status='NEEDS_MANUAL_ASSIGNMENT') manual, SUM(status IN ('WAITING_FOR_RIDER','DISPATCHING')) waiting FROM deliveries");
    const [[p]] = await pool.query("SELECT COALESCE(SUM(credit_paise-debit_paise),0) v FROM ledger_entries WHERE account='PLATFORM_REVENUE'");
    const [[t]] = await pool.query("SELECT COUNT(*) n FROM support_tickets WHERE status='OPEN'");
    res.json({ today: { orders: o.orders, gmv: o.gmv / 100, delivered: Number(o.delivered || 0), cancelled: Number(o.cancelled || 0) },
      riders: { online: Number(r.online || 0), busy: Number(r.busy || 0) }, deliveries: { active: Number(d.active || 0), waiting: Number(d.waiting || 0), needsManual: Number(d.manual || 0) },
      platformRevenue: p.v / 100, openTickets: t.n });
  }));

  // ----- dispatch -----
  app.get("/admin/deliveries", A, w(async (_req, res) => {
    const [r] = await pool.query(
      `SELECT d.id, d.order_id, d.status, d.attempts, d.assigned_rider_id, TIMESTAMPDIFF(MINUTE, d.created_at, NOW()) waiting, o.restaurant_name, o.status ostatus, o.prep_minutes, a.name rider_name,
        (SELECT COUNT(*) FROM delivery_requests q WHERE q.delivery_id=d.id) tried
       FROM deliveries d JOIN orders o ON o.id=d.order_id LEFT JOIN rider_availability a ON a.rider_id=d.assigned_rider_id
       WHERE d.status NOT IN ('DELIVERED','CANCELLED') ORDER BY FIELD(d.status,'NEEDS_MANUAL_ASSIGNMENT','WAITING_FOR_RIDER','DISPATCHING','ASSIGNED','PICKED_UP'), d.created_at LIMIT 100`);
    res.json(r.map((d) => ({ id: d.id, orderId: d.order_id, status: d.status, orderStatus: d.ostatus, restaurantName: d.restaurant_name, waitingMin: d.waiting, ridersTried: d.tried, attempts: d.attempts, riderId: d.assigned_rider_id, riderName: d.rider_name })));
  }));
  app.get("/admin/deliveries/:id/dispatch", A, w(async (req, res) => {
    if (!UUID.test(req.params.id)) throw notFound();
    const [[d]] = await pool.query("SELECT d.*, o.restaurant_lat lat, o.restaurant_lng lng, o.restaurant_name FROM deliveries d JOIN orders o ON o.id=d.order_id WHERE d.id=?", [req.params.id]);
    if (!d) throw notFound();
    const [riders] = await pool.query("SELECT *, TIMESTAMPDIFF(SECOND, location_at, NOW()) age FROM rider_availability WHERE status<>'OFFLINE' ORDER BY name");
    const S = await getSettings();
    const cands = riders.map((r) => ({ riderId: r.rider_id, name: r.name, vehicle: r.vehicle, status: r.status, locationAgeSec: r.age,
      fresh: r.age != null && r.age <= Number(S.location_fresh_sec),
      km: d.lat != null && r.lat != null ? Math.round(haversineKm({ lat: Number(d.lat), lng: Number(d.lng) }, { lat: Number(r.lat), lng: Number(r.lng) }) * 10) / 10 : null }));
    const [ev] = await pool.query("SELECT e.event_type, e.details, e.created_at, a.name rider_name FROM delivery_events e LEFT JOIN rider_availability a ON a.rider_id=e.rider_id WHERE e.delivery_id=? ORDER BY e.id DESC LIMIT 40", [d.id]);
    res.json({ delivery: { id: d.id, orderId: d.order_id, status: d.status, restaurantName: d.restaurant_name }, riders: cands,
      events: ev.map((e) => ({ type: e.event_type, details: e.details, rider: e.rider_name, at: e.created_at })) });
  }));
  app.post("/admin/deliveries/:id/assign", A, w(async (req, res) => {
    if (!UUID.test(req.params.id) || !UUID.test((req.body && req.body.riderId) || "")) throw bad("Choose a rider.");
    await dispatch.manualAssign(who(req), req.params.id, req.body.riderId, reasonOf(req.body));
    res.json({ ok: true });
  }));
  app.get("/admin/riders", A, w(async (_req, res) => {
    const [r] = await pool.query("SELECT *, TIMESTAMPDIFF(SECOND, location_at, NOW()) age FROM rider_availability ORDER BY FIELD(status,'ON_DELIVERY','OFFER_PENDING','AVAILABLE','PAUSED','OFFLINE'), name LIMIT 200");
    const [st] = await pool.query("SELECT assigned_rider_id id, COUNT(*) n FROM deliveries WHERE status='DELIVERED' GROUP BY assigned_rider_id");
    const [rq] = await pool.query("SELECT rider_id id, COUNT(*) offers, SUM(status='ACCEPTED') acc FROM delivery_requests GROUP BY rider_id");
    res.json(r.map((x) => ({ riderId: x.rider_id, name: x.name, vehicle: x.vehicle, status: x.status, locationAgeSec: x.age,
      delivered: (st.find((s) => s.id === x.rider_id) || {}).n || 0, offers: (rq.find((s) => s.id === x.rider_id) || {}).offers || 0, accepted: Number((rq.find((s) => s.id === x.rider_id) || {}).acc || 0) })));
  }));

  // ----- settings + commissions -----
  app.get("/admin/settings", A, w(async (_req, res) => res.json(await getSettings())));
  app.put("/admin/settings", A, w(async (req, res) => {
    const b = req.body || {}, changes = {};
    for (const k of Object.keys(DEFAULTS)) if (b[k] !== undefined) {
      const v = Number(b[k]); if (!Number.isFinite(v) || v < LIMITS[k][0] || v > LIMITS[k][1]) throw bad(`${k} must be between ${LIMITS[k][0]} and ${LIMITS[k][1]}.`);
      changes[k] = String(v);
    }
    if (!Object.keys(changes).length) throw bad("Nothing to update.");
    await tx(async (c) => {
      const before = await getSettings(c);
      for (const [k, v] of Object.entries(changes)) await c.query("REPLACE INTO settings(k,v) VALUES(?,?)", [k, v]);
      await audit(c, who(req), "settings.update", "settings", "global", before, { ...before, ...changes });
    });
    res.json(await getSettings());
  }));
  app.get("/admin/commissions", A, w(async (_req, res) => {
    const [r] = await pool.query("SELECT id, restaurant_id, rate, effective_from FROM commission_overrides ORDER BY id DESC LIMIT 100");
    res.json(r.map((x) => ({ id: x.id, restaurantId: x.restaurant_id, rate: Number(x.rate), from: x.effective_from })));
  }));
  app.post("/admin/commissions", A, w(async (req, res) => {
    const b = req.body || {}, rate = Number(b.rate);
    if (!UUID.test(b.restaurantId || "") || !Number.isFinite(rate) || rate < 0 || rate > 50) throw bad("Choose a restaurant and a rate between 0 and 50.");
    await tx(async (c) => {
      await c.query("INSERT INTO commission_overrides(restaurant_id,rate,created_by) VALUES(?,?,?)", [b.restaurantId, rate, who(req).id]);
      await audit(c, who(req), "commission.set", "restaurant", b.restaurantId, null, { rate }, String(b.reason || ""));
    });
    res.status(201).json({ ok: true });
  }));

  // ----- finance -----
  app.get("/admin/finance", A, w(async (_req, res) => {
    const [acc] = await pool.query("SELECT account, SUM(debit_paise) d, SUM(credit_paise) c FROM ledger_entries GROUP BY account ORDER BY account");
    const [[tot]] = await pool.query("SELECT COALESCE(SUM(debit_paise),0) d, COALESCE(SUM(credit_paise),0) c FROM ledger_entries");
    const [[g]] = await pool.query("SELECT COALESCE(SUM(total_paise),0) gmv, COALESCE(SUM(refunded_paise),0) refunds, COUNT(*) n FROM orders WHERE status='DELIVERED'");
    const bal = (a, side) => { const x = acc.find((r) => r.account === a); return x ? (side === "cr" ? x.c - x.d : x.d - x.c) / 100 : 0; };
    const [led] = await pool.query("SELECT id, txn_type, order_id, account, owner_id, debit_paise, credit_paise, created_at FROM ledger_entries ORDER BY id DESC LIMIT 60");
    res.json({ gmv: g.gmv / 100, deliveredOrders: g.n, refunds: g.refunds / 100, platformRevenue: bal("PLATFORM_REVENUE", "cr"), restaurantPayable: bal("RESTAURANT_PAYABLE", "cr"),
      riderPayable: bal("RIDER_PAYABLE", "cr"), taxPayable: bal("TAX_PAYABLE", "cr"), cashWithRiders: bal("CASH_WITH_RIDER", "dr"),
      accounts: acc.map((a) => ({ account: a.account, debit: a.d / 100, credit: a.c / 100 })),
      reconciled: tot.d === tot.c, totalDebit: tot.d / 100, totalCredit: tot.c / 100,
      recent: led.map((l) => ({ id: l.id, type: l.txn_type, orderId: l.order_id, account: l.account, debit: l.debit_paise / 100, credit: l.credit_paise / 100, at: l.created_at })) });
  }));
  app.get("/admin/earnings/unsettled", A, w(async (_req, res) => {
    const [r] = await pool.query("SELECT beneficiary_type t, beneficiary_id id, COUNT(*) n, SUM(net_paise) amt FROM earnings WHERE settlement_id IS NULL GROUP BY beneficiary_type, beneficiary_id HAVING amt > 0 ORDER BY amt DESC LIMIT 100");
    const [rn] = await pool.query("SELECT restaurant_owner_id id, MAX(restaurant_name) name FROM orders GROUP BY restaurant_owner_id");
    const [rd] = await pool.query("SELECT rider_id id, name FROM rider_availability");
    res.json(r.map((x) => ({ type: x.t, id: x.id, orders: x.n, amount: Number(x.amt) / 100, name: ((x.t === "restaurant" ? rn : rd).find((y) => y.id === x.id) || {}).name || x.id })));
  }));
  app.post("/admin/settlements", A, w(async (req, res) => {
    const b = req.body || {}, type = b.beneficiaryType, bid = String(b.beneficiaryId || "");
    if (!["restaurant", "rider"].includes(type) || !UUID.test(bid)) throw bad("Choose who to pay.");
    const id = crypto.randomUUID();
    const amount = await tx(async (c) => {
      const [rows] = await c.query("SELECT id, net_paise FROM earnings WHERE beneficiary_type=? AND beneficiary_id=? AND settlement_id IS NULL FOR UPDATE", [type, bid]);
      const sum = rows.reduce((a, r) => a + r.net_paise, 0);
      if (sum <= 0) throw conflict("Nothing to settle.");
      await c.query("INSERT INTO settlements(id,beneficiary_type,beneficiary_id,amount_paise,created_by) VALUES(?,?,?,?,?)", [id, type, bid, sum, who(req).id]);
      await c.query("UPDATE earnings SET settlement_id=? WHERE id IN (?)", [id, rows.map((r) => r.id)]);
      await audit(c, who(req), "settlement.create", "settlement", id, null, { type, bid, sum });
      return sum;
    });
    res.status(201).json({ id, amount: amount / 100 });
  }));
  app.get("/admin/settlements", A, w(async (_req, res) => {
    const [r] = await pool.query("SELECT * FROM settlements ORDER BY created_at DESC LIMIT 100");
    res.json(r.map((s) => ({ id: s.id, type: s.beneficiary_type, beneficiaryId: s.beneficiary_id, amount: s.amount_paise / 100, status: s.status, reference: s.provider_reference, at: s.created_at })));
  }));
  // A payout is complete only when the bank/provider reference is recorded. FAILED releases the earnings for retry.
  app.patch("/admin/settlements/:id", A, w(async (req, res) => {
    const b = req.body || {}, to = b.status, ref = String(b.providerReference || "").trim().slice(0, 80);
    if (!UUID.test(req.params.id) || !["PAID", "FAILED"].includes(to)) throw bad("Invalid request.");
    if (to === "PAID" && ref.length < 4) throw bad("Enter the bank/provider payout reference.");
    const reason = to === "FAILED" ? reasonOf(b) : "";
    await tx(async (c) => {
      const [[s]] = await c.query("SELECT * FROM settlements WHERE id=? FOR UPDATE", [req.params.id]);
      if (!s) throw notFound();
      if (s.status !== "PENDING") throw conflict("This settlement is already " + s.status + ".");
      if (to === "PAID") {
        try { await c.query("UPDATE settlements SET status='PAID', provider_reference=? WHERE id=?", [ref, s.id]); }
        catch (e) { if (e.code === "ER_DUP_ENTRY") throw conflict("That payout reference was already used."); throw e; }
        const acct = s.beneficiary_type === "restaurant" ? "RESTAURANT_PAYABLE" : "RIDER_PAYABLE";
        await post(c, "SETTLEMENT", null, [{ account: acct, owner: s.beneficiary_id, debit: s.amount_paise, credit: 0 }, { account: "BANK_PAYOUT", owner: null, debit: 0, credit: s.amount_paise }], "ref " + ref);
        await notify(c, s.beneficiary_id, "payout", "Payout of ₹" + s.amount_paise / 100 + " was paid (ref " + ref + ").");
      } else {
        await c.query("UPDATE settlements SET status='FAILED' WHERE id=?", [s.id]);
        await c.query("UPDATE earnings SET settlement_id=NULL WHERE settlement_id=?", [s.id]);
      }
      await audit(c, who(req), "settlement." + to.toLowerCase(), "settlement", s.id, { status: "PENDING" }, { status: to, ref }, reason);
    });
    res.json({ ok: true });
  }));

  // Refunds after delivery. Cancellations before delivery are refunded automatically.
  app.post("/admin/refunds", A, w(async (req, res) => {
    const b = req.body || {}, amt = Math.round(Number(b.amount) * 100), reason = reasonOf(b);
    if (!(amt > 0)) throw bad("Enter a refund amount.");
    await tx(async (c) => {
      const [[o]] = await c.query("SELECT * FROM orders WHERE id=? FOR UPDATE", [String(b.orderId || "")]);
      if (!o) throw notFound("Order not found.");
      if (o.status !== "DELIVERED" || o.payment_status === "PENDING") throw conflict("Only delivered and paid orders can be refunded here.");
      if (amt > o.total_paise - o.refunded_paise) throw bad("Refund is more than the remaining paid amount (₹" + (o.total_paise - o.refunded_paise) / 100 + ").");
      await c.query("INSERT INTO refunds(id,order_id,amount_paise,reason,created_by) VALUES(?,?,?,?,?)", [crypto.randomUUID(), o.id, amt, reason, who(req).id]);
      await post(c, "REFUND", o.id, [{ account: "PLATFORM_REVENUE", owner: null, debit: amt, credit: 0 }, { account: "REFUND_PAYOUT", owner: null, debit: 0, credit: amt }], reason);
      const done = o.refunded_paise + amt;
      await c.query("UPDATE orders SET refunded_paise=?, payment_status=? WHERE id=?", [done, done >= o.total_paise ? "REFUNDED" : "PARTIAL", o.id]);
      await audit(c, who(req), "refund.create", "order", o.id, { refunded: o.refunded_paise / 100 }, { refunded: done / 100 }, reason);
      await notify(c, o.customer_id, "refund", `₹${amt / 100} was refunded for order ${o.id}.`);
    });
    res.status(201).json({ ok: true });
  }));
  app.get("/admin/refunds", A, w(async (_req, res) => {
    const [r] = await pool.query("SELECT * FROM refunds ORDER BY created_at DESC LIMIT 100");
    res.json(r.map((x) => ({ id: x.id, orderId: x.order_id, amount: x.amount_paise / 100, reason: x.reason, at: x.created_at })));
  }));

  // ----- coupons -----
  app.get("/admin/coupons", A, w(async (_req, res) => {
    const [r] = await pool.query("SELECT * FROM coupons ORDER BY created_at DESC LIMIT 100");
    res.json(r.map((c) => ({ code: c.code, type: c.type, value: c.value, minOrder: c.min_order_paise / 100, maxUses: c.max_uses, used: c.used, expires: c.expires_at, funding: c.funding, active: !!c.active })));
  }));
  app.post("/admin/coupons", A, w(async (req, res) => {
    const b = req.body || {}, code = String(b.code || "").trim().toUpperCase(), value = Number(b.value);
    if (!/^[A-Z0-9]{3,30}$/.test(code) || !["PCT", "FLAT"].includes(b.type) || !Number.isInteger(value) || value < 1 || (b.type === "PCT" && value > 90) || value > 5000) throw bad("Check the coupon code, type and value.");
    const funding = b.funding === "restaurant" ? "restaurant" : "platform";
    const max = b.maxUses ? Number(b.maxUses) : null, min = Math.round(Number(b.minOrder || 0) * 100), exp = b.expires ? String(b.expires).slice(0, 10) : null;
    if ((max !== null && !(max >= 1)) || !(min >= 0) || (exp && !/^\d{4}-\d{2}-\d{2}$/.test(exp))) throw bad("Check limits and expiry date.");
    try { await pool.query("INSERT INTO coupons(code,type,value,min_order_paise,max_uses,expires_at,funding) VALUES(?,?,?,?,?,?,?)", [code, b.type, value, min, max, exp, funding]); }
    catch (e) { if (e.code === "ER_DUP_ENTRY") throw conflict("Coupon code already exists."); throw e; }
    await audit(pool, who(req), "coupon.create", "coupon", code, null, { type: b.type, value, funding });
    res.status(201).json({ ok: true });
  }));
  app.patch("/admin/coupons/:code", A, w(async (req, res) => {
    await pool.query("UPDATE coupons SET active=? WHERE code=?", [req.body && req.body.active ? 1 : 0, String(req.params.code).toUpperCase()]);
    res.json({ ok: true });
  }));

  // ----- support + audit -----
  app.get("/admin/support", A, w(async (_req, res) => {
    const [r] = await pool.query("SELECT * FROM support_tickets ORDER BY status='OPEN' DESC, id DESC LIMIT 100");
    res.json(r.map((t) => ({ id: t.id, role: t.user_role, userId: t.user_id, orderId: t.order_id, category: t.category, message: t.message, status: t.status, reply: t.admin_reply, at: t.created_at })));
  }));
  app.patch("/admin/support/:id", A, w(async (req, res) => {
    const b = req.body || {}, reply = String(b.reply || "").trim().slice(0, 500);
    if (reply.length < 2) throw bad("Write a reply.");
    await tx(async (c) => {
      const [[t]] = await c.query("SELECT * FROM support_tickets WHERE id=? FOR UPDATE", [Number(req.params.id)]);
      if (!t) throw notFound();
      await c.query("UPDATE support_tickets SET admin_reply=?, status='RESOLVED' WHERE id=?", [reply, t.id]);
      await notify(c, t.user_id, "support", "Support replied to your ticket #" + t.id + ".");
      await audit(c, who(req), "support.resolve", "ticket", t.id, { status: t.status }, { status: "RESOLVED" }, reply);
    });
    res.json({ ok: true });
  }));
  app.get("/admin/audit", A, w(async (_req, res) => {
    const [r] = await pool.query("SELECT * FROM audit_logs ORDER BY id DESC LIMIT 100");
    res.json(r.map((a) => ({ id: a.id, actor: a.actor_id, action: a.action, entity: a.entity_type + ":" + a.entity_id, before: a.before_json, after: a.after_json, reason: a.reason, at: a.created_at })));
  }));
};
