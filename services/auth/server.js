const express = require("express"), mysql = require("mysql2/promise"), bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken"), crypto = require("crypto"), fs = require("fs"), path = require("path");
const { OAuth2Client } = require("google-auth-library");
const L = require("./lib");

const { JWT_SECRET, ADMIN_EMAIL, ADMIN_PASSWORD } = process.env;
const GOOGLE_CLIENT_ID = process.env.GOOGLE_CLIENT_ID;
const googleClient = GOOGLE_CLIENT_ID ? new OAuth2Client(GOOGLE_CLIENT_ID) : null;
if (!JWT_SECRET) throw new Error("JWT_SECRET is required");
const DATA_KEY = process.env.DATA_KEY || JWT_SECRET;               // encrypts payout details and 2FA secrets
const DEV = process.env.OTP_DEV_MODE === "true";                   // returns verification codes in responses. Never use in production.
const TTL = Number(process.env.TOKEN_TTL_SECONDS || 7200);
const DOCS = process.env.DOCS_DIR || "/data/docs";                 // private document storage (never served publicly)
const MAX_FAILS = 5, LOCK_MINUTES = 15;

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASSWORD,
  database: process.env.DB_NAME,
  connectionLimit: 10,
  charset: "utf8mb4",
  ssl: {
    ca: fs.readFileSync("/app/global-bundle.pem"),
    rejectUnauthorized: true
  }
});
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
class HttpError extends Error { constructor(s, m, extra) { super(m); this.status = s; this.extra = extra || {}; } }
const err = (s, m, extra) => new HttpError(s, m, extra);
const w = (f) => (req, res) => f(req, res).catch((e) => {
  if (e instanceof HttpError) return res.status(e.status).json({ error: e.message, ...e.extra });
  console.error(e); res.status(500).json({ error: "server error" });
});
const hash = (x) => crypto.createHash("sha256").update(x + JWT_SECRET).digest("hex");
const pub = (u) => ({ id: u.id, role: u.role, name: u.name, status: u.status });
const uid = (req) => req.headers["x-user-id"];
const isAdmin = (req, res, next) => req.headers["x-user-role"] === "admin" ? next() : res.status(403).json({ error: "forbidden" });
const DUMMY = bcrypt.hashSync("not-a-real-password-1", 10);

async function col(table, name, ddl, after) {
  const [[x]] = await pool.query("SELECT COUNT(*) n FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name=? AND column_name=?", [table, name]);
  if (!x.n) { await pool.query(`ALTER TABLE ${table} ADD COLUMN ${name} ${ddl}`); if (after) await after(); }
}
async function init() {
  for (let i = 0; ; i++) {
    try { await pool.query("SELECT 1"); break; }
    catch (e) { if (i >= 60) throw e; console.log("waiting for database..."); await sleep(2000); }
  }
  await pool.query(`CREATE TABLE IF NOT EXISTS users(
    id CHAR(36) PRIMARY KEY, role ENUM('customer','restaurant','rider','admin') NOT NULL,
    name VARCHAR(100) NOT NULL, email VARCHAR(190) UNIQUE, phone VARCHAR(15) UNIQUE,
    password_hash VARCHAR(100), status ENUM('active','pending','blocked','rejected') NOT NULL,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP) CHARACTER SET utf8mb4`);
      // Google account identity mapping
  await pool.query(`CREATE TABLE IF NOT EXISTS google_identities(
    google_sub VARCHAR(255) NOT NULL PRIMARY KEY,
    user_id CHAR(36) NOT NULL UNIQUE,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT fk_google_identity_user
      FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  ) CHARACTER SET utf8mb4`);
  const [[et]] = await pool.query("SELECT COLUMN_TYPE t FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='users' AND column_name='status'");
  if (!/rejected/.test(et.t)) await pool.query("ALTER TABLE users MODIFY status ENUM('active','pending','blocked','rejected') NOT NULL");
  await col("users", "email_verified", "TINYINT(1) NOT NULL DEFAULT 0");
  await col("users", "phone_verified", "TINYINT(1) NOT NULL DEFAULT 0");
  await col("users", "totp_secret_enc", "VARCHAR(300) NULL");
  await col("users", "totp_enabled", "TINYINT(1) NOT NULL DEFAULT 0");
  await col("users", "failed_attempts", "INT NOT NULL DEFAULT 0");
  await col("users", "locked_until", "DATETIME NULL");
  await col("users", "consent_at", "DATETIME NULL");
  await col("users", "review_note", "VARCHAR(200) NULL");
  await col("users", "profile_json", "TEXT NULL");
  await col("users", "payout_enc", "TEXT NULL");
  await col("users", "payout_label", "VARCHAR(40) NULL");
  await col("users", "payout_last4", "VARCHAR(8) NULL");
  // Accounts created before this version are treated as already verified and submitted
  await col("users", "submitted_at", "DATETIME NULL", () => pool.query("UPDATE users SET submitted_at=created_at, email_verified=IF(email IS NOT NULL,1,0), phone_verified=IF(phone IS NOT NULL,1,0)"));
  await pool.query(`CREATE TABLE IF NOT EXISTS otps(phone VARCHAR(15) PRIMARY KEY, code_hash CHAR(64) NOT NULL, expires_at DATETIME NOT NULL, attempts INT NOT NULL DEFAULT 0)`);
  await pool.query(`CREATE TABLE IF NOT EXISTS sessions(
    id CHAR(36) PRIMARY KEY, user_id CHAR(36) NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, expires_at DATETIME NOT NULL,
    revoked_at DATETIME NULL, INDEX(user_id)) CHARACTER SET utf8mb4`);
  await pool.query(`CREATE TABLE IF NOT EXISTS verifications(
    user_id CHAR(36) NOT NULL, channel VARCHAR(8) NOT NULL, code_hash CHAR(64) NOT NULL, expires_at DATETIME NOT NULL,
    attempts INT NOT NULL DEFAULT 0, PRIMARY KEY(user_id, channel)) CHARACTER SET utf8mb4`);
  await pool.query(`CREATE TABLE IF NOT EXISTS reset_tokens(
    user_id CHAR(36) PRIMARY KEY, token_hash CHAR(64) NOT NULL, expires_at DATETIME NOT NULL, INDEX(token_hash)) CHARACTER SET utf8mb4`);
  await pool.query(`CREATE TABLE IF NOT EXISTS documents(
    id CHAR(36) PRIMARY KEY, user_id CHAR(36) NOT NULL, doc_type VARCHAR(24) NOT NULL, mime VARCHAR(30) NOT NULL, size INT NOT NULL,
    review_status VARCHAR(10) NOT NULL DEFAULT 'PENDING', review_note VARCHAR(200) NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
    UNIQUE KEY uq_doc (user_id, doc_type)) CHARACTER SET utf8mb4`);
  await pool.query(`CREATE TABLE IF NOT EXISTS audit_logs(
    id INT AUTO_INCREMENT PRIMARY KEY, actor_id VARCHAR(36) NOT NULL, action VARCHAR(40) NOT NULL, target_id VARCHAR(36) NOT NULL,
    before_status VARCHAR(10) NULL, after_status VARCHAR(10) NULL, reason VARCHAR(200) NOT NULL DEFAULT '',
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, INDEX(target_id)) CHARACTER SET utf8mb4`);
  fs.mkdirSync(DOCS, { recursive: true });
  if (ADMIN_EMAIL && ADMIN_PASSWORD) {
    const [r] = await pool.query("SELECT id FROM users WHERE email=?", [ADMIN_EMAIL]);
    if (!r.length) {
      await pool.query("INSERT INTO users(id,role,name,email,password_hash,status,email_verified,submitted_at) VALUES(?,?,?,?,?,?,1,NOW())",
        [crypto.randomUUID(), "admin", "Admin", ADMIN_EMAIL.toLowerCase(), await bcrypt.hash(ADMIN_PASSWORD, 10), "active"]);
      console.log("admin account created");
    }
  }
}

const audit = (actor, action, target, b, a, reason = "") =>
  pool.query("INSERT INTO audit_logs(actor_id,action,target_id,before_status,after_status,reason) VALUES(?,?,?,?,?,?)", [actor, action, target, b, a, String(reason).slice(0, 200)]);
async function startSession(u) {
  const sid = crypto.randomUUID();
  await pool.query("INSERT INTO sessions(id,user_id,expires_at) VALUES(?,?, NOW() + INTERVAL ? SECOND)", [sid, u.id, TTL]);
  return jwt.sign({ sub: u.id, role: u.role, name: u.name, sid }, JWT_SECRET, { expiresIn: TTL });
}
const revokeAll = (userId, exceptSid) => pool.query("UPDATE sessions SET revoked_at=NOW() WHERE user_id=? AND revoked_at IS NULL AND id<>?", [userId, exceptSid || ""]);
async function issueCode(userId, channel) {
  const code = String(crypto.randomInt(100000, 1000000));
  await pool.query("REPLACE INTO verifications(user_id,channel,code_hash,expires_at,attempts) VALUES(?,?,?,NOW() + INTERVAL 10 MINUTE,0)", [userId, channel, hash(code)]);
  if (!DEV) console.log(`[verification] ${channel} code for ${userId} must be sent by your SMS/email provider`);
  return DEV ? code : null;
}
async function getUser(id) { const [[u]] = await pool.query("SELECT * FROM users WHERE id=?", [id]); return u; }
async function findByIdentifier(idv) {
  const v = String(idv || "").trim().toLowerCase();
  const [[u]] = L.validPhone(v) ? await pool.query("SELECT * FROM users WHERE phone=?", [v]) : await pool.query("SELECT * FROM users WHERE email=?", [v]);
  return u;
}
async function failLogin(u) {
  await pool.query("UPDATE users SET failed_attempts=failed_attempts+1 WHERE id=?", [u.id]);
  await pool.query("UPDATE users SET locked_until=NOW() + INTERVAL ? MINUTE, failed_attempts=0 WHERE id=? AND failed_attempts>=?", [LOCK_MINUTES, u.id, MAX_FAILS]);
}
async function lockInfo(u) {
  const [[x]] = await pool.query("SELECT (locked_until > NOW()) locked, GREATEST(TIMESTAMPDIFF(MINUTE, NOW(), locked_until),0)+1 mins FROM users WHERE id=?", [u.id]);
  return x;
}
const needApplicant = (u) => { if (!["rider", "restaurant"].includes(u.role)) throw err(400, "No application is needed for this account."); };
const editable = (u) => {
  needApplicant(u);
  if (u.status === "active") throw err(409, "Your account is already approved.");
  if (u.status === "pending" && u.submitted_at) throw err(409, "Your application is under review and cannot be changed now.");
};

const app = express();
app.disable("x-powered-by");
app.use(express.json({ limit: "20kb" }));
app.get("/healthz", (_q, res) => res.send("ok"));

// Used only by the gateway (not reachable from the internet): is this session still valid?
app.get("/auth/internal/session/:sid", w(async (req, res) => {
  const [[r]] = await pool.query(
    `SELECT s.revoked_at, (s.expires_at > NOW()) live, u.id, u.role, u.name, u.status, (u.email_verified OR u.phone_verified) verified
     FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.id=?`, [req.params.sid]);
  const ok = !!r && !r.revoked_at && !!r.live && r.status !== "blocked";
  res.json({ ok, status: r ? r.status : null, verified: !!(r && r.verified), role: r ? r.role : null, id: r ? r.id : null, name: r ? r.name : null });
}));

// ---------- registration ----------
app.post("/auth/register", w(async (req, res) => {
  const b = req.body || {}, role = b.role, name = String(b.name || "").trim();
  const email = b.email ? String(b.email).trim().toLowerCase() : null, phone = b.phone ? String(b.phone).trim() : null;
  if (!["customer", "rider", "restaurant"].includes(role)) throw err(400, "Choose an account type.");
  if (name.length < 2 || name.length > 100) throw err(400, "Enter your full name.");
  if (email && !L.validEmail(email)) throw err(400, "Enter a valid email address.");
  if (phone && !L.validPhone(phone)) throw err(400, "Enter a valid 10-digit mobile number.");
  if (role === "customer" && !email && !phone) throw err(400, "Enter an email or a mobile number.");
  if (role === "rider" && !phone) throw err(400, "A mobile number is required for riders.");
  if (role === "restaurant" && (!email || !phone)) throw err(400, "Email and mobile number are required for restaurants.");
  if (!L.strongPassword(b.password)) throw err(400, "Password must be 8+ characters with at least one letter and one number.");
  if (b.consent !== true) throw err(400, "You must accept the Terms and Privacy Policy to continue.");
  const u = { id: crypto.randomUUID(), role, name, status: role === "customer" ? "active" : "pending" };
  try {
    await pool.query("INSERT INTO users(id,role,name,email,phone,password_hash,status,consent_at) VALUES(?,?,?,?,?,?,?,NOW())",
      [u.id, role, name, email, phone, await bcrypt.hash(b.password, 10), u.status]);
  } catch (e) {
    if (e.code === "ER_DUP_ENTRY") throw err(409, /phone/.test(e.sqlMessage) ? "This mobile number is already registered." : "This email is already registered.");
    throw e;
  }
  const devCodes = {};
  if (phone) devCodes.phone = await issueCode(u.id, "phone");
  if (email) devCodes.email = await issueCode(u.id, "email");
  res.status(201).json({ token: await startSession(u), user: pub(u), verify: { phone: !!phone, email: !!email }, devCodes: DEV ? devCodes : undefined });
}));

// ---------- verification of phone / email ----------
app.post("/auth/verify/request", w(async (req, res) => {
  const ch = req.body && req.body.channel; if (!["phone", "email"].includes(ch)) throw err(400, "Invalid request.");
  const u = await getUser(uid(req));
  if (!u || !u[ch]) throw err(400, "You have no " + ch + " on this account.");
  if (u[ch + "_verified"]) throw err(409, "Already verified.");
  const code = await issueCode(u.id, ch);
  res.json({ sent: true, devCode: code || undefined });
}));
app.post("/auth/verify/confirm", w(async (req, res) => {
  const { channel, code } = req.body || {}; if (!["phone", "email"].includes(channel) || !/^[0-9]{6}$/.test(code || "")) throw err(400, "Enter the 6-digit code.");
  const [[v]] = await pool.query("SELECT * FROM verifications WHERE user_id=? AND channel=? AND expires_at > NOW()", [uid(req), channel]);
  if (!v || v.attempts >= 5) throw err(400, "Code expired. Request a new one.");
  if (!crypto.timingSafeEqual(Buffer.from(hash(code)), Buffer.from(v.code_hash))) {
    await pool.query("UPDATE verifications SET attempts=attempts+1 WHERE user_id=? AND channel=?", [uid(req), channel]);
    throw err(400, "Wrong code.");
  }
  await pool.query(`UPDATE users SET ${channel}_verified=1 WHERE id=?`, [uid(req)]);
  await pool.query("DELETE FROM verifications WHERE user_id=? AND channel=?", [uid(req), channel]);
  res.json({ ok: true });
}));

// ---------- login ----------
app.post("/auth/login", w(async (req, res) => {
  const { identifier, email, password, role, totp } = req.body || {};
  const u = await findByIdentifier(identifier || email);
  if (u && !u.password_hash && (!role || role === u.role)) throw err(401, "This account was created with Google and has no password. Use Continue with Google, or choose Forgot Password to create one.", { googleOnly: true });
  if (!u || !u.password_hash) { await bcrypt.compare(String(password || ""), DUMMY); throw err(401, "Invalid email/phone or password."); }
  if (role && role !== u.role) { await bcrypt.compare(String(password || ""), DUMMY); throw err(401, "Invalid email/phone or password."); }
  const lk = await lockInfo(u);
  if (lk.locked) throw err(429, `Too many failed attempts. Try again in about ${lk.mins} minutes, or reset your password.`);
  if (!(await bcrypt.compare(String(password || ""), u.password_hash))) { await failLogin(u); throw err(401, "Invalid email/phone or password."); }
  if (u.status === "blocked") throw err(403, "This account has been suspended. Contact support.");
  if (u.totp_enabled) {
    if (!totp) throw err(401, "Enter the 6-digit code from your authenticator app.", { needTotp: true });
    if (!L.verifyTotp(L.decrypt(u.totp_secret_enc, DATA_KEY), String(totp))) { await failLogin(u); throw err(401, "Wrong authentication code.", { needTotp: true }); }
  }
  await pool.query("UPDATE users SET failed_attempts=0, locked_until=NULL WHERE id=?", [u.id]);
  res.json({ token: await startSession(u), user: pub(u) });
}));
// ---------- Google login ----------
app.post("/auth/google", w(async (req, res) => {
  const { credential, role } = req.body || {};

  if (!["customer", "restaurant", "rider"].includes(role)) {
    throw err(400, "Google sign-in is not available for this account type.");
  }

  if (!googleClient) {
    throw err(503, "Google sign-in is not configured.");
  }

  if (!credential || typeof credential !== "string") {
    throw err(400, "Google credential is missing.");
  }

  let ticket;

  try {
    ticket = await googleClient.verifyIdToken({
      idToken: credential,
      audience: GOOGLE_CLIENT_ID
    });
  } catch {
    throw err(401, "Google sign-in verification failed.");
  }

  const payload = ticket.getPayload();

  if (!payload || !payload.sub || !payload.email || payload.email_verified !== true) {
    throw err(401, "Your Google account email must be verified.");
  }

  const googleSub = payload.sub;
  const email = payload.email.toLowerCase();
  const name = String(payload.name || "South Kitch User").slice(0, 100);

  let [[identity]] = await pool.query(
    "SELECT user_id FROM google_identities WHERE google_sub=?",
    [googleSub]
  );

  let u;

  if (identity) {
    u = await getUser(identity.user_id);

    if (!u) {
      throw err(401, "Linked account not found.");
    }

    if (u.role !== role) {
      throw err(403, "This Google account is registered with another account type.");
    }
  } else {
    const [[existing]] = await pool.query(
      "SELECT * FROM users WHERE email=?",
      [email]
    );

    if (existing) {
      throw err(409, "An account already exists with this email. Sign in using your existing method first.");
    }

    const id = crypto.randomUUID();

    const status = role === "customer" ? "active" : "pending";

    await pool.query(
      `INSERT INTO users
       (id, role, name, email, password_hash, status, email_verified, consent_at)
       VALUES (?, ?, ?, ?, NULL, ?, 1, NOW())`,
      [id, role, name, email, status]
    );

    await pool.query(
      "INSERT INTO google_identities(google_sub, user_id) VALUES(?, ?)",
      [googleSub, id]
    );

    u = await getUser(id);
  }

  if (u.status === "blocked") {
    throw err(403, "This account has been suspended. Contact support.");
  }

  if (u.status === "rejected") {
    throw err(403, "Your application was rejected. Contact support.");
  }

  if (u.totp_enabled) {
    throw err(401, "Two-factor authentication is enabled. Use your existing login method.");
  }

  res.json({
    token: await startSession(u),
    user: pub(u)
  });
}));
// ---------- Google sign-in configuration ----------
app.get("/auth/google-config", (_req, res) => {
  res.json({
    enabled: Boolean(GOOGLE_CLIENT_ID),
    clientId: GOOGLE_CLIENT_ID || null
  });
});
// Existing customers and riders can still sign in with a phone OTP (this also verifies the phone)
app.post("/auth/otp/request", w(async (req, res) => {
  const { phone, role } = req.body || {};
  if (!L.validPhone(phone) || !["customer", "rider"].includes(role)) throw err(400, "Enter a valid 10-digit number.");
  const [[u]] = await pool.query("SELECT id, role FROM users WHERE phone=?", [phone]);
  if (!u || u.role !== role) throw err(404, "No " + role + " account with this number. Create an account first.");
  const code = String(crypto.randomInt(100000, 1000000));
  await pool.query("REPLACE INTO otps(phone,code_hash,expires_at,attempts) VALUES(?,?,NOW() + INTERVAL 5 MINUTE,0)", [phone, hash(code)]);
  if (DEV) return res.json({ sent: true, devOtp: code });
  throw err(501, "SMS provider not configured (integrate Amazon SNS here).");
}));
app.post("/auth/otp/verify", w(async (req, res) => {
  const { phone, otp, role } = req.body || {};
  if (!L.validPhone(phone) || !/^[0-9]{6}$/.test(otp || "") || !["customer", "rider"].includes(role)) throw err(400, "Invalid request.");
  const [[row]] = await pool.query("SELECT * FROM otps WHERE phone=? AND expires_at > NOW()", [phone]);
  if (!row || row.attempts >= 5) throw err(400, "OTP expired. Request a new one.");
  if (!crypto.timingSafeEqual(Buffer.from(hash(otp)), Buffer.from(row.code_hash))) { await pool.query("UPDATE otps SET attempts=attempts+1 WHERE phone=?", [phone]); throw err(400, "Wrong OTP."); }
  await pool.query("DELETE FROM otps WHERE phone=?", [phone]);
  const [[u]] = await pool.query("SELECT * FROM users WHERE phone=? AND role=?", [phone, role]);
  if (!u) throw err(404, "Account not found.");
  if (u.status === "blocked") throw err(403, "This account has been suspended. Contact support.");
  await pool.query("UPDATE users SET phone_verified=1 WHERE id=?", [u.id]);
  res.json({ token: await startSession(u), user: pub(u) });
}));

// ---------- sessions ----------
app.post("/auth/logout", w(async (req, res) => { await pool.query("UPDATE sessions SET revoked_at=NOW() WHERE id=? AND revoked_at IS NULL", [req.headers["x-session-id"] || ""]); res.json({ ok: true }); }));
app.post("/auth/logout-all", w(async (req, res) => { await revokeAll(uid(req)); res.json({ ok: true }); }));

// ---------- password reset + change ----------
app.post("/auth/forgot-password", w(async (req, res) => {
  const u = await findByIdentifier(req.body && req.body.identifier);
  let devToken;
  if (u) {
    const token = crypto.randomBytes(24).toString("hex");
    await pool.query("REPLACE INTO reset_tokens(user_id,token_hash,expires_at) VALUES(?,?,NOW() + INTERVAL 30 MINUTE)", [u.id, hash(token)]);
    if (DEV) devToken = token; else console.log("[password reset] send reset link to the user via email/SMS provider");
  }
  res.json({ sent: true, devToken }); // same answer whether or not the account exists
}));
app.post("/auth/reset-password", w(async (req, res) => {
  const { token, password } = req.body || {};
  if (!L.strongPassword(password)) throw err(400, "Password must be 8+ characters with at least one letter and one number.");
  const [[r]] = await pool.query("SELECT user_id FROM reset_tokens WHERE token_hash=? AND expires_at > NOW()", [hash(String(token || ""))]);
  if (!r) throw err(400, "This reset code is invalid or has expired.");
  await pool.query("UPDATE users SET password_hash=?, failed_attempts=0, locked_until=NULL WHERE id=?", [await bcrypt.hash(password, 10), r.user_id]);
  await pool.query("DELETE FROM reset_tokens WHERE user_id=?", [r.user_id]);
  await revokeAll(r.user_id);
  res.json({ ok: true });
}));
app.post("/auth/change-password", w(async (req, res) => {
  const { current, next } = req.body || {}, u = await getUser(uid(req));
  if (!u || !u.password_hash || !(await bcrypt.compare(String(current || ""), u.password_hash))) throw err(401, "Current password is wrong.");
  if (!L.strongPassword(next)) throw err(400, "New password must be 8+ characters with at least one letter and one number.");
  await pool.query("UPDATE users SET password_hash=? WHERE id=?", [await bcrypt.hash(next, 10), u.id]);
  await revokeAll(u.id, req.headers["x-session-id"]); // other devices are signed out
  res.json({ ok: true });
}));

// ---------- two-factor authentication (authenticator app) ----------
app.post("/auth/2fa/setup", w(async (req, res) => {
  const u = await getUser(uid(req));
  if (!u.password_hash) throw err(400, "Set a password first (Forgot password) to use two-factor sign-in.");
  if (u.totp_enabled) throw err(409, "Two-factor sign-in is already on.");
  const secret = L.newTotpSecret();
  await pool.query("UPDATE users SET totp_secret_enc=? WHERE id=?", [L.encrypt(secret, DATA_KEY), u.id]);
  res.json({ secret, uri: L.totpUri(secret, u.email || u.phone || u.name) });
}));
app.post("/auth/2fa/enable", w(async (req, res) => {
  const u = await getUser(uid(req));
  if (!u.totp_secret_enc) throw err(400, "Start setup first.");
  if (!L.verifyTotp(L.decrypt(u.totp_secret_enc, DATA_KEY), String(req.body && req.body.code))) throw err(400, "That code is not correct. Check the time on your phone.");
  await pool.query("UPDATE users SET totp_enabled=1 WHERE id=?", [u.id]);
  res.json({ ok: true });
}));
app.post("/auth/2fa/disable", w(async (req, res) => {
  const { password, code } = req.body || {}, u = await getUser(uid(req));
  if (!u.totp_enabled) throw err(409, "Two-factor sign-in is not on.");
  if (!(await bcrypt.compare(String(password || ""), u.password_hash || DUMMY))) throw err(401, "Password is wrong.");
  if (!L.verifyTotp(L.decrypt(u.totp_secret_enc, DATA_KEY), String(code))) throw err(400, "Wrong authentication code.");
  await pool.query("UPDATE users SET totp_enabled=0, totp_secret_enc=NULL WHERE id=?", [u.id]);
  res.json({ ok: true });
}));

// ---------- my account + rider / restaurant application ----------
async function docsOf(userId) {
  const [d] = await pool.query("SELECT id, doc_type, size, review_status, review_note, created_at FROM documents WHERE user_id=? ORDER BY created_at", [userId]);
  return d.map((x) => ({ id: x.id, type: x.doc_type, size: x.size, status: x.review_status, note: x.review_note, at: x.created_at }));
}
app.get("/auth/me", w(async (req, res) => {
  const u = await getUser(uid(req)); if (!u) return res.sendStatus(404);
  const applicant = ["rider", "restaurant"].includes(u.role);
  res.json({ ...pub(u), email: u.email, phone: u.phone, emailVerified: !!u.email_verified, phoneVerified: !!u.phone_verified, totpEnabled: !!u.totp_enabled,
    consentAt: u.consent_at, hasPassword: !!u.password_hash, applicant, submitted: !!u.submitted_at, reviewNote: u.review_note,
    profile: u.profile_json ? JSON.parse(u.profile_json) : null, payout: u.payout_label ? { label: u.payout_label, last4: u.payout_last4 } : null,
    requiredDocs: applicant ? L.REQUIRED_DOCS[u.role] : [], optionalDocs: applicant ? L.OPTIONAL_DOCS[u.role] : [], documents: applicant ? await docsOf(u.id) : [] });
}));
app.put("/auth/application", w(async (req, res) => {
  const u = await getUser(uid(req)); editable(u);
  const b = req.body || {}, p = L.cleanProfile(u.role, b.profile); if (!p.ok) throw err(400, p.error);
  if (b.payout) {
    const po = L.cleanPayout(b.payout); if (!po.ok) throw err(400, po.error);
    await pool.query("UPDATE users SET profile_json=?, payout_enc=?, payout_label=?, payout_last4=? WHERE id=?",
      [JSON.stringify(p.profile), L.encrypt(JSON.stringify(po.payout), DATA_KEY), po.label, po.last4, u.id]);
  } else if (u.payout_enc) await pool.query("UPDATE users SET profile_json=? WHERE id=?", [JSON.stringify(p.profile), u.id]);
  else throw err(400, "Enter your payout details.");
  res.json({ ok: true });
}));
app.post("/auth/application/submit", w(async (req, res) => {
  const u = await getUser(uid(req)); editable(u);
  if (!u.profile_json || !u.payout_enc) throw err(400, "Fill in your details and payout information first.");
  if (!u.email_verified && !u.phone_verified) throw err(400, "Verify your phone or email first.");
  const have = new Set((await docsOf(u.id)).map((d) => d.type)), miss = L.REQUIRED_DOCS[u.role].filter((t) => !have.has(t));
  if (miss.length) throw err(400, "Upload the required documents: " + miss.join(", ").replace(/_/g, " ").toLowerCase() + ".");
  await pool.query("UPDATE users SET submitted_at=NOW(), status='pending', review_note=NULL WHERE id=?", [u.id]);
  await pool.query("UPDATE documents SET review_status='PENDING', review_note=NULL WHERE user_id=? AND review_status='REJECTED'", [u.id]);
  res.json({ ok: true });
}));

// Documents are stored privately on disk. Only the owner and admins can read them.
app.put("/auth/documents/:type", express.raw({ type: () => true, limit: "5mb" }), w(async (req, res) => {
  const u = await getUser(uid(req)); editable(u);
  const type = req.params.type;
  if (![...L.REQUIRED_DOCS[u.role], ...L.OPTIONAL_DOCS[u.role]].includes(type)) throw err(400, "Unknown document type.");
  if (!Buffer.isBuffer(req.body) || !req.body.length) throw err(400, "No file received.");
  const mime = L.sniff(req.body); if (!mime) throw err(400, "Only JPEG, PNG, WebP or PDF files are allowed.");
  const [old] = await pool.query("SELECT id FROM documents WHERE user_id=? AND doc_type=?", [u.id, type]);
  const id = crypto.randomUUID();
  fs.writeFileSync(path.join(DOCS, id), req.body, { mode: 0o600 });
  await pool.query("REPLACE INTO documents(id,user_id,doc_type,mime,size) VALUES(?,?,?,?,?)", [id, u.id, type, mime, req.body.length]);
  if (old.length) fs.rm(path.join(DOCS, old[0].id), { force: true }, () => {});
  res.json({ ok: true, id });
}));
app.get("/auth/documents/:id/file", w(async (req, res) => {
  if (!/^[0-9a-f-]{36}$/.test(req.params.id)) throw err(404, "not found");
  const [[d]] = await pool.query("SELECT * FROM documents WHERE id=?", [req.params.id]);
  if (!d || (d.user_id !== uid(req) && req.headers["x-user-role"] !== "admin")) throw err(404, "not found");
  res.set({ "Content-Type": d.mime, "X-Content-Type-Options": "nosniff", "Content-Disposition": "inline", "Cache-Control": "private, no-store" });
  fs.createReadStream(path.join(DOCS, d.id)).on("error", () => res.status(404).end()).pipe(res);
}));

// ---------- admin ----------
app.get("/auth/admin/applications", isAdmin, w(async (req, res) => {
  const st = req.query.status === "rejected" ? "rejected" : "pending";
  const [rows] = await pool.query("SELECT * FROM users WHERE role IN ('rider','restaurant') AND status=? AND submitted_at IS NOT NULL ORDER BY submitted_at", [st]);
  res.json(await Promise.all(rows.map(async (u) => ({ id: u.id, role: u.role, name: u.name, email: u.email, phone: u.phone, emailVerified: !!u.email_verified, phoneVerified: !!u.phone_verified,
    submittedAt: u.submitted_at, legacy: !u.profile_json, profile: u.profile_json ? JSON.parse(u.profile_json) : null, payout: u.payout_label ? { label: u.payout_label, last4: u.payout_last4 } : null,
    requiredDocs: L.REQUIRED_DOCS[u.role], documents: await docsOf(u.id), reviewNote: u.review_note }))));
}));
app.get("/auth/admin/pending", isAdmin, w(async (_q, res) => {
  const [rows] = await pool.query("SELECT id,role,name,email,phone FROM users WHERE status='pending' AND submitted_at IS NOT NULL ORDER BY created_at");
  res.json(rows);
}));
app.patch("/auth/admin/documents/:id", isAdmin, w(async (req, res) => {
  const b = req.body || {}, st = b.status, note = String(b.note || "").trim().slice(0, 200);
  if (!/^[0-9a-f-]{36}$/.test(req.params.id) || !["APPROVED", "REJECTED"].includes(st)) throw err(400, "Invalid request.");
  if (st === "REJECTED" && note.length < 3) throw err(400, "Say why the document is rejected.");
  const [r] = await pool.query("UPDATE documents SET review_status=?, review_note=? WHERE id=?", [st, note || null, req.params.id]);
  if (!r.affectedRows) throw err(404, "not found");
  await audit(uid(req), "document." + st.toLowerCase(), req.params.id, null, st, note);
  res.json({ ok: true });
}));
app.patch("/auth/admin/users/:id/approve", isAdmin, w(async (req, res) => {
  const u = await getUser(req.params.id);
  if (!u || u.status !== "pending") throw err(404, "not found");
  if (!u.submitted_at) throw err(409, "This applicant has not submitted their application yet.");
  if (!u.email_verified && !u.phone_verified) throw err(409, "The applicant has not verified their phone or email.");
  if (u.profile_json) { // new-style application: documents must be present and not rejected
    const docs = await docsOf(u.id), have = new Map(docs.map((d) => [d.type, d.status]));
    const miss = L.REQUIRED_DOCS[u.role].filter((t) => !have.has(t) || have.get(t) === "REJECTED");
    if (miss.length) throw err(409, "Required documents missing or rejected: " + miss.join(", ").replace(/_/g, " ").toLowerCase() + ".");
    await pool.query("UPDATE documents SET review_status='APPROVED' WHERE user_id=? AND review_status='PENDING'", [u.id]);
  }
  await pool.query("UPDATE users SET status='active', review_note=NULL WHERE id=?", [u.id]);
  await audit(uid(req), "user.approve", u.id, "pending", "active");
  res.json({ ok: true });
}));
app.get("/auth/admin/users", isAdmin, w(async (req, res) => {
  const where = ["1=1"], args = [];
  if (["customer", "restaurant", "rider", "admin"].includes(req.query.role)) { where.push("role=?"); args.push(req.query.role); }
  if (["active", "pending", "blocked", "rejected"].includes(req.query.status)) { where.push("status=?"); args.push(req.query.status); }
  const q = String(req.query.q || "").trim().slice(0, 50);
  if (q) { where.push("(name LIKE ? OR email LIKE ? OR phone LIKE ?)"); args.push(`%${q}%`, `%${q}%`, `%${q}%`); }
  const [rows] = await pool.query(`SELECT id,role,name,email,phone,status,created_at,email_verified,phone_verified,totp_enabled,(locked_until > NOW()) locked FROM users WHERE ${where.join(" AND ")} ORDER BY created_at DESC LIMIT 200`, args);
  res.json(rows.map((r) => ({ ...r, email_verified: !!r.email_verified, phone_verified: !!r.phone_verified, totp_enabled: !!r.totp_enabled, locked: !!r.locked })));
}));
// Suspend / reactivate / reject an application. Needs a reason and is audited.
app.patch("/auth/admin/users/:id/status", isAdmin, w(async (req, res) => {
  const to = req.body && req.body.status, reason = String((req.body && req.body.reason) || "").trim();
  if (!["active", "blocked", "rejected"].includes(to) || reason.length < 3) throw err(400, "Choose a status and give a reason.");
  const u = await getUser(req.params.id); if (!u) throw err(404, "not found");
  if (u.role === "admin") throw err(403, "Admin accounts cannot be changed here.");
  if (to === "rejected" && u.status !== "pending") throw err(409, "Only pending applications can be rejected.");
  await pool.query("UPDATE users SET status=?, review_note=?, failed_attempts=0, locked_until=NULL WHERE id=?", [to, to === "rejected" ? reason : null, u.id]);
  if (to === "blocked") await revokeAll(u.id);
  await audit(uid(req), { active: "user.reactivate", blocked: "user.suspend", rejected: "user.reject" }[to], u.id, u.status, to, reason);
  res.json({ ok: true });
}));

init().then(() => app.listen(3000, () => console.log("auth-service on :3000"))).catch((e) => { console.error(e); process.exit(1); });
