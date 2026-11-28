const assert = require("assert"), L = require("../lib"), crypto = require("crypto");
// passwords
assert(L.strongPassword("Admin@12345")); assert(!L.strongPassword("short1")); assert(!L.strongPassword("alllettersonly")); assert(!L.strongPassword("12345678"));
assert(L.validEmail("a@b.co")); assert(!L.validEmail("a@b")); assert(L.validPhone("9876543210")); assert(!L.validPhone("12345"));
// encryption round trip + tamper detection
const c = L.encrypt('{"acc":"1234567890"}', "k"); assert.strictEqual(L.decrypt(c, "k"), '{"acc":"1234567890"}');
assert.throws(() => L.decrypt(c, "other-key")); const t = Buffer.from(c, "base64"); t[t.length - 1] ^= 1; assert.throws(() => L.decrypt(t.toString("base64"), "k"));
// RFC 6238 vector: ASCII secret "12345678901234567890", T=59s -> 94287082 => 6 digits 287082
const sec = L.b32encode(Buffer.from("12345678901234567890"));
assert.strictEqual(L.hotp(L.b32decode(sec), 1), "287082");
assert(L.verifyTotp(sec, "287082", 59000)); assert(!L.verifyTotp(sec, "000000", 59000)); assert(!L.verifyTotp(sec, "28708", 59000));
assert(L.verifyTotp(sec, "287082", 59000 + 30000)); // one step of clock drift allowed
assert(!L.verifyTotp(sec, "287082", 59000 + 5 * 30000)); // but not five
assert.strictEqual(L.b32decode(L.newTotpSecret()).length, 20);
// upload sniffing
assert.strictEqual(L.sniff(Buffer.concat([Buffer.from([0xff, 0xd8, 0xff, 0xe0]), crypto.randomBytes(20)])), "image/jpeg");
assert.strictEqual(L.sniff(Buffer.from("%PDF-1.7 stuff here")), "application/pdf");
assert.strictEqual(L.sniff(Buffer.from("<html><script>alert(1)</script>")), null);
assert.strictEqual(L.sniff(Buffer.from("MZ\x90\x00 fake exe content ......")), null);
// profiles
assert(!L.cleanProfile("rider", {}).ok);
const rp = L.cleanProfile("rider", { vehicleType: "BIKE", vehicleNumber: "tn 09 ab 1234", licenceNumber: "tn0920200012345", idType: "AADHAAR", idLast4: "4321", serviceArea: "Chennai" });
assert(rp.ok && rp.profile.vehicleNumber === "TN 09 AB 1234" && rp.profile.idLast4 === "4321");
assert(L.cleanProfile("restaurant", { businessName: "Saravana", cuisine: "South Indian", address: "12 Anna Salai, Chennai", fssai: "12345678901234" }).ok);
assert(!L.cleanProfile("restaurant", { businessName: "Saravana", cuisine: "South Indian", address: "12 Anna Salai, Chennai", fssai: "123" }).ok);
// payout
assert(L.cleanPayout({ method: "UPI", holder: "Ravi K", upiId: "ravi@okbank" }).ok);
assert(!L.cleanPayout({ method: "UPI", holder: "Ravi K", upiId: "ravi" }).ok);
const bp = L.cleanPayout({ method: "BANK", holder: "Ravi K", accountNumber: "123456789012", ifsc: "sbin0001234" }); assert(bp.ok && bp.last4 === "9012" && bp.payout.ifsc === "SBIN0001234");
assert(!L.cleanPayout({ method: "BANK", holder: "Ravi K", accountNumber: "12", ifsc: "SBIN0001234" }).ok);
console.log("auth lib tests passed");
