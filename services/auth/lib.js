// Pure helpers for the auth service (no I/O) so they can be unit-tested.
const crypto = require("crypto");

const validEmail = (e) => typeof e === "string" && e.length <= 190 && /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(e);
const validPhone = (p) => typeof p === "string" && /^[0-9]{10}$/.test(p);
// 8-72 chars with at least one letter and one digit (bcrypt only uses the first 72 bytes)
const strongPassword = (p) => typeof p === "string" && p.length >= 8 && Buffer.byteLength(p) <= 72 && /[A-Za-z]/.test(p) && /[0-9]/.test(p);

// AES-256-GCM for payout details and 2FA secrets stored in the database
const keyOf = (secret) => crypto.createHash("sha256").update(String(secret)).digest();
function encrypt(text, secret) {
  const iv = crypto.randomBytes(12), c = crypto.createCipheriv("aes-256-gcm", keyOf(secret), iv);
  const ct = Buffer.concat([c.update(String(text), "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), ct]).toString("base64");
}
function decrypt(b64, secret) {
  const b = Buffer.from(b64, "base64"), d = crypto.createDecipheriv("aes-256-gcm", keyOf(secret), b.subarray(0, 12));
  d.setAuthTag(b.subarray(12, 28));
  return Buffer.concat([d.update(b.subarray(28)), d.final()]).toString("utf8");
}

// RFC 6238 TOTP (SHA-1, 30 s, 6 digits) - works with Google Authenticator, Authy, Microsoft Authenticator
const B32 = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";
function b32encode(buf) {
  let bits = "", out = "";
  for (const x of buf) bits += x.toString(2).padStart(8, "0");
  for (let i = 0; i < bits.length; i += 5) out += B32[parseInt(bits.slice(i, i + 5).padEnd(5, "0"), 2)];
  return out;
}
function b32decode(s) {
  let bits = "";
  for (const ch of s.replace(/=+$/, "").toUpperCase()) { const i = B32.indexOf(ch); if (i < 0) throw new Error("bad base32"); bits += i.toString(2).padStart(5, "0"); }
  const out = []; for (let i = 0; i + 8 <= bits.length; i += 8) out.push(parseInt(bits.slice(i, i + 8), 2));
  return Buffer.from(out);
}
const newTotpSecret = () => b32encode(crypto.randomBytes(20));
function hotp(secretBuf, counter) {
  const b = Buffer.alloc(8); b.writeBigUInt64BE(BigInt(counter));
  const h = crypto.createHmac("sha1", secretBuf).update(b).digest(), o = h[19] & 0xf;
  const n = (((h[o] & 0x7f) << 24) | (h[o + 1] << 16) | (h[o + 2] << 8) | h[o + 3]) % 1000000;
  return String(n).padStart(6, "0");
}
function verifyTotp(secretB32, code, nowMs = Date.now(), window = 1) {
  if (!/^[0-9]{6}$/.test(String(code || ""))) return false;
  const buf = b32decode(secretB32), step = Math.floor(nowMs / 30000);
  for (let i = -window; i <= window; i++) if (crypto.timingSafeEqual(Buffer.from(hotp(buf, step + i)), Buffer.from(String(code)))) return true;
  return false;
}
const totpUri = (secret, account, issuer = "South Kitch") => `otpauth://totp/${encodeURIComponent(issuer)}:${encodeURIComponent(account)}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&digits=6&period=30`;

// Identify an uploaded file from its first bytes (never trust the client's Content-Type)
function sniff(buf) {
  if (!buf || buf.length < 12) return null;
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "image/jpeg";
  if (buf.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (buf.subarray(0, 4).toString() === "RIFF" && buf.subarray(8, 12).toString() === "WEBP") return "image/webp";
  if (buf.subarray(0, 4).toString() === "%PDF") return "application/pdf";
  return null;
}

// Required documents and profile fields for each applicant role
const REQUIRED_DOCS = { rider: ["ID_PROOF", "DRIVING_LICENCE"], restaurant: ["BUSINESS_LICENCE"] };
const OPTIONAL_DOCS = { rider: ["VEHICLE_RC", "PHOTO"], restaurant: ["OWNER_ID", "GST_CERTIFICATE"] };
const VEHICLES = ["BIKE", "SCOOTER", "BICYCLE", "CAR"];
const str = (v, min, max) => typeof v === "string" && v.trim().length >= min && v.trim().length <= max;

// Returns {ok:true, profile} or {ok:false, error}. Sensitive digits are reduced to the last 4.
function cleanProfile(role, p) {
  p = p || {};
  if (role === "rider") {
    if (!VEHICLES.includes(p.vehicleType)) return { ok: false, error: "Choose a vehicle type." };
    if (p.vehicleType !== "BICYCLE" && !/^[A-Za-z0-9 -]{4,15}$/.test(p.vehicleNumber || "")) return { ok: false, error: "Enter a valid vehicle registration number." };
    if (!/^[A-Za-z0-9/ -]{5,25}$/.test(p.licenceNumber || "")) return { ok: false, error: "Enter your driving licence number." };
    if (!["AADHAAR", "PAN", "VOTER_ID", "PASSPORT"].includes(p.idType)) return { ok: false, error: "Choose an ID type." };
    if (!/^[A-Za-z0-9]{4}$/.test(p.idLast4 || "")) return { ok: false, error: "Enter the last 4 characters of your ID number." };
    if (!str(p.serviceArea, 2, 100)) return { ok: false, error: "Enter the area or city you will deliver in." };
    return { ok: true, profile: { vehicleType: p.vehicleType, vehicleNumber: String(p.vehicleNumber || "").trim().toUpperCase(), licenceNumber: p.licenceNumber.trim().toUpperCase(), idType: p.idType, idLast4: p.idLast4.toUpperCase(), serviceArea: p.serviceArea.trim() } };
  }
  if (role === "restaurant") {
    if (!str(p.businessName, 2, 100)) return { ok: false, error: "Enter the restaurant name." };
    if (!str(p.cuisine, 2, 100)) return { ok: false, error: "Enter the cuisine." };
    if (!str(p.address, 8, 200)) return { ok: false, error: "Enter the full outlet address." };
    if (!/^[0-9]{14}$/.test(p.fssai || "")) return { ok: false, error: "FSSAI licence number must be 14 digits." };
    if (p.gst && !/^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$/.test(String(p.gst).toUpperCase())) return { ok: false, error: "GST number looks invalid." };
    return { ok: true, profile: { businessName: p.businessName.trim(), cuisine: p.cuisine.trim(), address: p.address.trim(), fssai: p.fssai, gst: p.gst ? String(p.gst).toUpperCase() : "" } };
  }
  return { ok: false, error: "No application needed for this role." };
}
// Payout details (bank or UPI). Returns {ok, payout, last4, label}
function cleanPayout(p) {
  p = p || {};
  if (!str(p.holder, 2, 100)) return { ok: false, error: "Enter the account holder name." };
  if (p.method === "UPI") {
    if (!/^[A-Za-z0-9._-]{2,}@[A-Za-z0-9]{2,}$/.test(p.upiId || "")) return { ok: false, error: "Enter a valid UPI ID (name@bank)." };
    return { ok: true, payout: { method: "UPI", holder: p.holder.trim(), upiId: p.upiId.trim() }, last4: p.upiId.trim().slice(-4), label: "UPI" };
  }
  if (p.method === "BANK") {
    if (!/^[0-9]{9,18}$/.test(p.accountNumber || "")) return { ok: false, error: "Account number must be 9 to 18 digits." };
    if (!/^[A-Z]{4}0[A-Z0-9]{6}$/.test(String(p.ifsc || "").toUpperCase())) return { ok: false, error: "Enter a valid IFSC code." };
    return { ok: true, payout: { method: "BANK", holder: p.holder.trim(), accountNumber: p.accountNumber, ifsc: String(p.ifsc).toUpperCase() }, last4: p.accountNumber.slice(-4), label: "Bank account" };
  }
  return { ok: false, error: "Choose UPI or bank account." };
}
module.exports = { validEmail, validPhone, strongPassword, encrypt, decrypt, newTotpSecret, verifyTotp, totpUri, b32encode, b32decode, hotp, sniff, REQUIRED_DOCS, OPTIONAL_DOCS, cleanProfile, cleanPayout };
