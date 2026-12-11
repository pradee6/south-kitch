// Shared helpers for the order service: DB pool, errors, settings, audit, notifications, ledger.
const mysql = require("mysql2/promise"), crypto = require("crypto"), fs = require("fs");
const { balanced } = require("./finance");

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  connectionLimit: 20,
  charset: "utf8mb4",
  ssl: {
    ca: fs.readFileSync("/app/global-bundle.pem"),
    rejectUnauthorized: true
  }
});
const UUID = /^[0-9a-f-]{36}$/;
class HttpError extends Error { constructor(status, message) { super(message); this.status = status; } }
const bad = (m) => new HttpError(400, m), conflict = (m) => new HttpError(409, m), notFound = (m = "not found") => new HttpError(404, m);
const w = (f) => (req, res) => f(req, res).catch((e) => {
  if (e instanceof HttpError) return res.status(e.status).json({ error: e.message });
  console.error(e); res.status(500).json({ error: "server error" });
});
const need = (...r) => (req, res, next) => r.includes(req.headers["x-user-role"]) ? next() : res.status(403).json({ error: "forbidden" });
const who = (req) => ({ id: req.headers["x-user-id"], role: req.headers["x-user-role"], name: decodeURIComponent(req.headers["x-user-name"] || "") });
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function tx(fn) {
  const c = await pool.getConnection();
  try { await c.beginTransaction(); const r = await fn(c); await c.commit(); return r; }
  catch (e) { await c.rollback(); throw e; } finally { c.release(); }
}

// Admin-editable business rules (rupees / percent / seconds / km)
const DEFAULTS = { commission_pct: "10", delivery_fee: "30", rider_pay: "25", packaging_fee: "10", tax_pct: "0",
  offer_seconds: "20", radius_km: "5", location_fresh_sec: "90" };
async function getSettings(c = pool) {
  const [rows] = await c.query("SELECT k,v FROM settings");
  const s = { ...DEFAULTS }; rows.forEach((r) => { s[r.k] = r.v; }); return s;
}
async function audit(c, actor, action, entityType, entityId, before, after, reason = "") {
  await c.query("INSERT INTO audit_logs(actor_id,actor_role,action,entity_type,entity_id,before_json,after_json,reason) VALUES(?,?,?,?,?,?,?,?)",
    [actor.id, actor.role, action, entityType, String(entityId), JSON.stringify(before ?? null), JSON.stringify(after ?? null), String(reason).slice(0, 200)]);
}
async function notify(c, userId, type, message) {
  if (userId && userId !== "seed") await c.query("INSERT INTO notifications(user_id,type,message) VALUES(?,?,?)", [userId, type, String(message).slice(0, 200)]);
}
async function history(c, orderId, oldS, newS, actor, reason = "") {
  await c.query("INSERT INTO order_status_history(order_id,old_status,new_status,actor_id,actor_role,reason) VALUES(?,?,?,?,?,?)",
    [orderId, oldS, newS, actor.id || null, actor.role || "system", String(reason).slice(0, 200)]);
}
// Append-only double-entry ledger. Lines: {account, owner, debit, credit} in paise. Never updated or deleted.
async function post(c, type, orderId, lines, memo = "") {
  if (!balanced(lines)) throw new Error("unbalanced ledger transaction: " + type);
  const txn = crypto.randomUUID();
  await c.query("INSERT INTO ledger_entries(txn_id,order_id,txn_type,account,owner_id,debit_paise,credit_paise,memo) VALUES ?",
    [lines.map((l) => [txn, orderId, type, l.account, l.owner || null, l.debit, l.credit, memo])]);
  return txn;
}

async function addCol(table, col, ddl) {
  const [[r]] = await pool.query("SELECT COUNT(*) n FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name=? AND column_name=?", [table, col]);
  if (!r.n) await pool.query(`ALTER TABLE ${table} ADD COLUMN ${col} ${ddl}`);
}

async function initSchema() {
  for (let i = 0; ; i++) {
    try { await pool.query("SELECT 1"); break; }
    catch (e) { if (i >= 60) throw e; console.log("waiting for database..."); await sleep(2000); }
  }
  const T = (sql) => pool.query(sql + " CHARACTER SET utf8mb4");
  await T(`CREATE TABLE IF NOT EXISTS orders(
    id VARCHAR(16) PRIMARY KEY, customer_id CHAR(36) NOT NULL, restaurant_id CHAR(36) NOT NULL,
    restaurant_owner_id VARCHAR(36) NOT NULL, restaurant_name VARCHAR(100) NOT NULL, rider_id CHAR(36) NULL,
    total_paise INT NOT NULL, address VARCHAR(300) NOT NULL, payment_method VARCHAR(10) NOT NULL,
    payment_status VARCHAR(10) NOT NULL, status VARCHAR(12) NOT NULL DEFAULT 'PLACED', idempotency_key VARCHAR(64) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
    INDEX(customer_id), INDEX(restaurant_owner_id), INDEX(rider_id), INDEX(status), INDEX(created_at),
    UNIQUE KEY uq_idem (customer_id, idempotency_key))`);
  await T(`CREATE TABLE IF NOT EXISTS order_items(
    id INT AUTO_INCREMENT PRIMARY KEY, order_id VARCHAR(16) NOT NULL, dish_id CHAR(36) NOT NULL,
    name VARCHAR(80) NOT NULL, qty INT NOT NULL, price_paise INT NOT NULL, INDEX(order_id),
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE)`);
  // Migrations for databases created by the first version
  const O = {
    food_paise: "INT NOT NULL DEFAULT 0", delivery_fee_paise: "INT NOT NULL DEFAULT 0", packaging_paise: "INT NOT NULL DEFAULT 0",
    tax_paise: "INT NOT NULL DEFAULT 0", discount_paise: "INT NOT NULL DEFAULT 0", coupon_code: "VARCHAR(30) NULL",
    coupon_funding: "VARCHAR(12) NULL", commission_rate: "DECIMAL(5,2) NOT NULL DEFAULT 0", commission_paise: "INT NOT NULL DEFAULT 0",
    rider_pay_paise: "INT NOT NULL DEFAULT 0", prep_minutes: "INT NULL", reject_reason: "VARCHAR(200) NULL", delivery_otp: "CHAR(4) NULL",
    restaurant_address: "VARCHAR(200) NOT NULL DEFAULT ''", restaurant_lat: "DECIMAL(9,6) NULL", restaurant_lng: "DECIMAL(9,6) NULL",
    address_lat: "DECIMAL(9,6) NULL", address_lng: "DECIMAL(9,6) NULL", note: "VARCHAR(200) NULL", refunded_paise: "INT NOT NULL DEFAULT 0",
  };
  for (const [c, d] of Object.entries(O)) await addCol("orders", c, d);
  await T(`CREATE TABLE IF NOT EXISTS order_status_history(
    id INT AUTO_INCREMENT PRIMARY KEY, order_id VARCHAR(16) NOT NULL, old_status VARCHAR(12) NULL, new_status VARCHAR(12) NOT NULL,
    actor_id VARCHAR(36) NULL, actor_role VARCHAR(12) NOT NULL, reason VARCHAR(200) NOT NULL DEFAULT '',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, INDEX(order_id))`);
  await T(`CREATE TABLE IF NOT EXISTS settings(k VARCHAR(40) PRIMARY KEY, v VARCHAR(100) NOT NULL)`);
  await T(`CREATE TABLE IF NOT EXISTS commission_overrides(
    id INT AUTO_INCREMENT PRIMARY KEY, restaurant_id CHAR(36) NOT NULL, rate DECIMAL(5,2) NOT NULL,
    effective_from DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP, created_by VARCHAR(36) NULL, INDEX(restaurant_id, effective_from))`);
  await T(`CREATE TABLE IF NOT EXISTS rider_availability(
    rider_id CHAR(36) PRIMARY KEY, name VARCHAR(100) NOT NULL DEFAULT '', vehicle VARCHAR(20) NOT NULL DEFAULT 'BIKE',
    status VARCHAR(16) NOT NULL DEFAULT 'OFFLINE', lat DECIMAL(9,6) NULL, lng DECIMAL(9,6) NULL, location_at DATETIME NULL,
    last_completed_at DATETIME NULL, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, INDEX(status))`);
  await T(`CREATE TABLE IF NOT EXISTS deliveries(
    id CHAR(36) PRIMARY KEY, order_id VARCHAR(16) NOT NULL UNIQUE, assigned_rider_id CHAR(36) NULL,
    status VARCHAR(24) NOT NULL DEFAULT 'WAITING_FOR_RIDER', attempts INT NOT NULL DEFAULT 0, round_no INT NOT NULL DEFAULT 0,
    next_attempt_at DATETIME NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, picked_up_at DATETIME NULL, delivered_at DATETIME NULL,
    INDEX(status), INDEX(assigned_rider_id),
    FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE)`);
  await T(`CREATE TABLE IF NOT EXISTS delivery_requests(
    id CHAR(36) PRIMARY KEY, delivery_id CHAR(36) NOT NULL, rider_id CHAR(36) NOT NULL, round_no INT NOT NULL DEFAULT 0,
    status VARCHAR(12) NOT NULL DEFAULT 'PENDING', offered_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
    expires_at DATETIME NOT NULL, responded_at DATETIME NULL, reason VARCHAR(100) NULL,
    INDEX(delivery_id, status), INDEX(rider_id, status), INDEX(status, expires_at),
    FOREIGN KEY (delivery_id) REFERENCES deliveries(id) ON DELETE CASCADE)`);
  await T(`CREATE TABLE IF NOT EXISTS delivery_events(
    id INT AUTO_INCREMENT PRIMARY KEY, delivery_id CHAR(36) NOT NULL, rider_id CHAR(36) NULL, event_type VARCHAR(24) NOT NULL,
    actor_id VARCHAR(36) NULL, details VARCHAR(300) NOT NULL DEFAULT '', created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, INDEX(delivery_id))`);
  await T(`CREATE TABLE IF NOT EXISTS ledger_entries(
    id BIGINT AUTO_INCREMENT PRIMARY KEY, txn_id CHAR(36) NOT NULL, order_id VARCHAR(16) NULL, txn_type VARCHAR(24) NOT NULL,
    account VARCHAR(24) NOT NULL, owner_id VARCHAR(36) NULL, debit_paise INT NOT NULL DEFAULT 0, credit_paise INT NOT NULL DEFAULT 0,
    memo VARCHAR(200) NOT NULL DEFAULT '', currency CHAR(3) NOT NULL DEFAULT 'INR', created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    INDEX(txn_id), INDEX(order_id), INDEX(account, owner_id))`);
  await T(`CREATE TABLE IF NOT EXISTS earnings(
    id INT AUTO_INCREMENT PRIMARY KEY, order_id VARCHAR(16) NOT NULL, beneficiary_type VARCHAR(12) NOT NULL, beneficiary_id VARCHAR(36) NOT NULL,
    gross_paise INT NOT NULL, commission_paise INT NOT NULL DEFAULT 0, adjustments_paise INT NOT NULL DEFAULT 0, net_paise INT NOT NULL,
    settlement_id CHAR(36) NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_earn (order_id, beneficiary_type), INDEX(beneficiary_type, beneficiary_id, settlement_id))`);
  await T(`CREATE TABLE IF NOT EXISTS settlements(
    id CHAR(36) PRIMARY KEY, beneficiary_type VARCHAR(12) NOT NULL, beneficiary_id VARCHAR(36) NOT NULL, amount_paise INT NOT NULL,
    status VARCHAR(10) NOT NULL DEFAULT 'PENDING', provider_reference VARCHAR(80) NULL UNIQUE, created_by VARCHAR(36) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP)`);
  await T(`CREATE TABLE IF NOT EXISTS refunds(
    id CHAR(36) PRIMARY KEY, order_id VARCHAR(16) NOT NULL, amount_paise INT NOT NULL, reason VARCHAR(200) NOT NULL,
    status VARCHAR(10) NOT NULL DEFAULT 'DONE', created_by VARCHAR(36) NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, INDEX(order_id))`);
  await T(`CREATE TABLE IF NOT EXISTS coupons(
    code VARCHAR(30) PRIMARY KEY, type VARCHAR(4) NOT NULL, value INT NOT NULL, min_order_paise INT NOT NULL DEFAULT 0,
    max_uses INT NULL, used INT NOT NULL DEFAULT 0, expires_at DATE NULL, funding VARCHAR(12) NOT NULL DEFAULT 'platform',
    active TINYINT(1) NOT NULL DEFAULT 1, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`);
  await T(`CREATE TABLE IF NOT EXISTS addresses(
    id CHAR(36) PRIMARY KEY, user_id CHAR(36) NOT NULL, label VARCHAR(30) NOT NULL, line VARCHAR(300) NOT NULL,
    lat DECIMAL(9,6) NULL, lng DECIMAL(9,6) NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, INDEX(user_id))`);
  await T(`CREATE TABLE IF NOT EXISTS ratings(
    id INT AUTO_INCREMENT PRIMARY KEY, order_id VARCHAR(16) NOT NULL UNIQUE, customer_id CHAR(36) NOT NULL, restaurant_id CHAR(36) NOT NULL,
    rider_id CHAR(36) NULL, restaurant_stars TINYINT NOT NULL, rider_stars TINYINT NULL, review VARCHAR(300) NOT NULL DEFAULT '',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP)`);
  await T(`CREATE TABLE IF NOT EXISTS support_tickets(
    id INT AUTO_INCREMENT PRIMARY KEY, user_id CHAR(36) NOT NULL, user_role VARCHAR(12) NOT NULL, order_id VARCHAR(16) NULL,
    category VARCHAR(30) NOT NULL, message VARCHAR(500) NOT NULL, status VARCHAR(10) NOT NULL DEFAULT 'OPEN', admin_reply VARCHAR(500) NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP, INDEX(user_id), INDEX(status))`);
  await T(`CREATE TABLE IF NOT EXISTS notifications(
    id INT AUTO_INCREMENT PRIMARY KEY, user_id CHAR(36) NOT NULL, type VARCHAR(24) NOT NULL, message VARCHAR(200) NOT NULL,
    read_at DATETIME NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, INDEX(user_id, read_at))`);
  await T(`CREATE TABLE IF NOT EXISTS audit_logs(
    id INT AUTO_INCREMENT PRIMARY KEY, actor_id VARCHAR(36) NOT NULL, actor_role VARCHAR(12) NOT NULL, action VARCHAR(40) NOT NULL,
    entity_type VARCHAR(24) NOT NULL, entity_id VARCHAR(64) NOT NULL, before_json TEXT NULL, after_json TEXT NULL,
    reason VARCHAR(200) NOT NULL DEFAULT '', created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, INDEX(entity_type, entity_id))`);
}

module.exports = { pool, UUID, HttpError, bad, conflict, notFound, w, need, who, sleep, tx, getSettings, DEFAULTS, audit, notify, history, post, initSchema };
