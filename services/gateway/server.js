const express = require("express"), jwt = require("jsonwebtoken"), rateLimit = require("express-rate-limit");
const { createProxyMiddleware } = require("http-proxy-middleware");
const { findRule, isRoleAllowed, isAccountAllowed } = require("./access");

const { JWT_SECRET, AUTH_URL, MENU_URL, ORDER_URL } = process.env;
if (!JWT_SECRET) throw new Error("JWT_SECRET is required");

const ALL = ["customer", "restaurant", "rider", "admin"], U = "[0-9a-f-]{36}", ADM = ["admin"], CUS = ["customer"], RES = ["restaurant"], RID = ["rider"];
const P = (path) => new RegExp("^/api" + path + "$");
// [method, path pattern, allowed roles (null = public)]. Anything not listed is rejected with 404.
const RULES = [
  // auth. The 4th value `true` means a not-yet-approved (pending) applicant may use the route.
["POST", /^\/api\/auth\/(register|login|google|otp\/request|otp\/verify|forgot-password|reset-password)$/, null],
["GET", P("/auth/google-config"), null],
  ["GET", P("/auth/me"), ALL, true],
  ["POST", /^\/api\/auth\/(verify\/request|verify\/confirm|logout|logout-all|change-password|2fa\/setup|2fa\/enable|2fa\/disable)$/, ALL, true],
  ["PUT", P("/auth/application"), ["rider", "restaurant"], true],
  ["POST", P("/auth/application/submit"), ["rider", "restaurant"], true],
  ["PUT", /^\/api\/auth\/documents\/[A-Z_]{3,24}$/, ["rider", "restaurant"], true],
  ["GET", new RegExp(`^/api/auth/documents/${U}/file$`), ALL, true],
  ["GET", /^\/api\/auth\/admin\/(applications|users)$/, ADM],
  ["PATCH", new RegExp(`^/api/auth/admin/users/${U}/(approve|status)$`), ADM],
  ["PATCH", new RegExp(`^/api/auth/admin/documents/${U}$`), ADM],
 // public catalogue
  ["GET", new RegExp(`^/api/restaurants(/${U}/dishes)?$`), null],
  ["GET", P("/dishes"), null],
  ["GET", new RegExp(`^/api/dishes/image/${U}\\.(jpg|png|webp)$`), null],
  ["GET", /^\/api\/uploads\/[\w.-]+$/, null],
  // restaurant partner (menu service)
  ["GET", P("/my/restaurant"), RES],
  ["PUT", P("/my/restaurant"), RES],
  ["POST", P("/restaurants"), RES],
  ["POST", /^\/api\/dishes(\/upload-url)?$/, RES],
  ["PUT", /^\/api\/dishes\/upload-local\/[\w.-]+$/, RES],
  ["PUT", new RegExp(`^/api/dishes/${U}$`), RES],
  ["DELETE", new RegExp(`^/api/dishes/${U}$`), RES],
  ["GET", P("/menu-admin/restaurants"), ADM],
  // orders: customer / restaurant / admin
  ["POST", P("/orders/quote"), CUS],
  ["POST", /^\/api\/payments\/razorpay\/(order|verify)$/, CUS],
  ["POST", P("/orders"), CUS],
  ["GET", P("/orders"), ["customer", "restaurant", "admin"]],
  ["GET", /^\/api\/orders\/[\w-]+$/, ["customer", "restaurant", "admin"]],
  ["PATCH", /^\/api\/orders\/[\w-]+\/status$/, ["customer", "restaurant", "admin"]],
  ["POST", /^\/api\/orders\/[\w-]+\/rating$/, CUS],
  ["GET", P("/addresses"), CUS], ["POST", P("/addresses"), CUS], ["DELETE", new RegExp(`^/api/addresses/${U}$`), CUS],
  ["GET", P("/support"), ["customer", "restaurant", "rider"]], ["POST", P("/support"), ["customer", "restaurant", "rider"]],
  ["GET", P("/notifications"), ALL], ["POST", P("/notifications/read"), ALL],
  ["GET", P("/finance/restaurant/earnings"), RES], ["GET", P("/finance/rider/earnings"), RID],
  // rider dispatch
  ["POST", P("/rider/availability"), RID], ["POST", P("/rider/location"), RID],
  ["GET", P("/rider/state"), RID], ["GET", P("/rider/history"), RID], ["GET", P("/rider/delivery-requests/current"), RID],
  ["POST", new RegExp(`^/api/delivery-requests/${U}/(accept|reject)$`), RID],
  ["POST", new RegExp(`^/api/deliveries/${U}/(picked-up|delivered|release)$`), RID],
  // admin operations
  ["GET", /^\/api\/admin\/(overview|deliveries|riders|settings|commissions|finance|earnings\/unsettled|settlements|refunds|coupons|support|audit)$/, ADM],
  ["GET", new RegExp(`^/api/admin/deliveries/${U}/dispatch$`), ADM],
  ["POST", new RegExp(`^/api/admin/deliveries/${U}/assign$`), ADM],
  ["PUT", P("/admin/settings"), ADM],
  ["POST", /^\/api\/admin\/(commissions|settlements|refunds|coupons)$/, ADM],
  ["PATCH", new RegExp(`^/api/admin/settlements/${U}$`), ADM],
  ["PATCH", /^\/api\/admin\/(coupons\/[A-Za-z0-9]{3,30}|support\/\d+)$/, ADM],
];

const app = express();
app.disable("x-powered-by");
app.set("trust proxy", 1);
app.get("/healthz", (_q, res) => res.send("ok"));

app.use(rateLimit({ windowMs: 60_000, limit: 600 }));
app.use("/api/auth/otp/request", rateLimit({ windowMs: 60_000, limit: 5 }));
app.use("/api/auth/login", rateLimit({ windowMs: 60_000, limit: 10 }));
app.use("/api/auth/google", rateLimit({ windowMs: 60_000, limit: 10 }));
app.use("/api/auth/register", rateLimit({ windowMs: 60_000, limit: 10 }));
app.use("/api/auth/forgot-password", rateLimit({ windowMs: 60_000, limit: 5 }));
app.use("/api/auth/reset-password", rateLimit({ windowMs: 60_000, limit: 10 }));
app.use("/api/auth/verify", rateLimit({ windowMs: 60_000, limit: 10 }));
app.use("/api/orders", rateLimit({ windowMs: 60_000, limit: 120, skip: (r) => r.method === "GET" }));

// Every token is tied to a server-side session, so logout, suspension and password changes take effect within seconds.
const cache = new Map();
async function sessionOf(sid) {
  const c = cache.get(sid);
  if (c && Date.now() - c.at < 10_000) return c.v;
  const r = await fetch(`${AUTH_URL}/auth/internal/session/${encodeURIComponent(sid)}`);
  if (!r.ok) throw new Error("auth unavailable");
  const v = await r.json();
  if (cache.size > 5000) cache.clear();
  cache.set(sid, { at: Date.now(), v });
  return v;
}
app.use(async (req, res, next) => {
  try {
    for (const h of ["x-user-id", "x-user-role", "x-user-name", "x-session-id", "x-user-verified", "x-user-status"]) delete req.headers[h]; // never trust client-sent identity headers
    const rule = findRule(RULES, req.method, req.path);
    if (!rule) return res.status(404).json({ error: "not found" });
    if (rule[2]) {
      let p;
      try { p = jwt.verify((req.headers.authorization || "").replace(/^Bearer /, ""), JWT_SECRET, { algorithms: ["HS256"] }); }
      catch { return res.status(401).json({ error: "Please log in again." }); }
      if (!p.sid) return res.status(401).json({ error: "Please log in again." });
      const s = await sessionOf(p.sid);
      if (!s.ok) return res.status(401).json({ error: "Your session has ended. Please log in again." });
      if (!isRoleAllowed(rule, s.role)) return res.status(403).json({ error: "You are not allowed to do this." });
      if (!isAccountAllowed(rule, s.status)) return res.status(403).json({ error: "Your account is not approved yet.", code: "NOT_APPROVED" });
      if (/\/auth\/logout$/.test(req.path)) cache.delete(p.sid);
      req.headers["x-user-id"] = s.id; req.headers["x-user-role"] = s.role; req.headers["x-user-name"] = encodeURIComponent(s.name || "");
      req.headers["x-session-id"] = p.sid; req.headers["x-user-verified"] = s.verified ? "1" : "0"; req.headers["x-user-status"] = s.status;
    }
    next();
  } catch (e) { console.error("gateway:", e.message); res.status(503).json({ error: "Service temporarily unavailable." }); }
});

const px = (target, pathFilter, pathRewrite) => createProxyMiddleware({ target, changeOrigin: true, pathFilter, pathRewrite });
app.use(px(AUTH_URL, "/api/auth", { "^/api/auth": "/auth" }));
app.use(px(MENU_URL, ["/api/restaurants", "/api/dishes", "/api/uploads", "/api/my"], { "^/api": "" }));
app.use(px(MENU_URL, "/api/menu-admin", { "^/api/menu-admin": "/admin" }));
app.use(px(ORDER_URL, ["/api/orders", "/api/payments", "/api/addresses", "/api/support", "/api/notifications", "/api/finance", "/api/rider", "/api/delivery-requests", "/api/deliveries", "/api/admin"], { "^/api": "" }));

app.listen(3000, () => console.log("gateway on :3000"));
