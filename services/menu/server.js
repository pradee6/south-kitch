const express = require("express"), mysql = require("mysql2/promise"), crypto = require("crypto");
const fs = require("fs"), path = require("path");
const { S3Client, PutObjectCommand, GetObjectCommand } = require("@aws-sdk/client-s3");
const { getSignedUrl } = require("@aws-sdk/s3-request-presigner");

const { BUCKET } = process.env;
const UP = process.env.UPLOAD_DIR || "/data/uploads";
const { EXT, UUID, dish, createOkImg, isValidDishInput } = require("./logic");
const s3 = new S3Client({ region: process.env.AWS_REGION || "ap-south-1" });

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
const w = (f) => (req, res) => f(req, res).catch((e) => { console.error(e); res.status(500).json({ error: "server error" }); });
const need = (r) => (req, res, next) => req.headers["x-user-role"] === r ? next() : res.status(403).json({ error: "forbidden" });
const uid = (req) => req.headers["x-user-id"];
const okImg = createOkImg();

async function init() {
  for (let i = 0; ; i++) {
    try { await pool.query("SELECT 1"); break; }
    catch (e) { if (i >= 60) throw e; console.log("waiting for database..."); await sleep(2000); }
  }
  await pool.query(`CREATE TABLE IF NOT EXISTS restaurants(
    id CHAR(36) PRIMARY KEY, owner_id VARCHAR(36) NOT NULL UNIQUE, name VARCHAR(100) NOT NULL,
    cuisine VARCHAR(100) NOT NULL, created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP) CHARACTER SET utf8mb4`);
  await pool.query(`CREATE TABLE IF NOT EXISTS dishes(
    id CHAR(36) PRIMARY KEY, restaurant_id CHAR(36) NOT NULL, name VARCHAR(80) NOT NULL,
    description VARCHAR(300) NOT NULL DEFAULT '', price_paise INT NOT NULL, category VARCHAR(40) NOT NULL,
    veg TINYINT(1) NOT NULL, image_url VARCHAR(500) NOT NULL DEFAULT '', available TINYINT(1) NOT NULL DEFAULT 1,
    created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP, INDEX(restaurant_id),
    FOREIGN KEY (restaurant_id) REFERENCES restaurants(id) ON DELETE CASCADE) CHARACTER SET utf8mb4`);
  for (const [col, ddl] of Object.entries({ address: "VARCHAR(200) NOT NULL DEFAULT ''", phone: "VARCHAR(15) NOT NULL DEFAULT ''", lat: "DECIMAL(9,6) NULL", lng: "DECIMAL(9,6) NULL", is_open: "TINYINT(1) NOT NULL DEFAULT 1" })) {
    const [[x]] = await pool.query("SELECT COUNT(*) n FROM information_schema.columns WHERE table_schema=DATABASE() AND table_name='restaurants' AND column_name=?", [col]);
    if (!x.n) await pool.query(`ALTER TABLE restaurants ADD COLUMN ${col} ${ddl}`);
  }
  if (process.env.SEED_DEMO === "true") {
    const [[c]] = await pool.query("SELECT COUNT(*) n FROM restaurants");
    if (!c.n) {
      const rid = crypto.randomUUID();
      await pool.query("INSERT INTO restaurants(id,owner_id,name,cuisine) VALUES(?,?,?,?)", [rid, "seed", "Saravana Tiffin", "South Indian"]);
      const D = [["Masala dosa", "Crisp rice crepe, potato masala", 120, "Tiffin", 1], ["Idli sambar", "Three idlis, sambar, chutneys", 80, "Tiffin", 1],
        ["Ghee pongal", "Peppery rice and lentils", 110, "Tiffin", 1], ["Veg meals", "Rice, sambar, rasam, poriyal, curd", 180, "Meals", 1],
        ["Chettinad chicken meals", "Spicy chicken curry with rice", 260, "Meals", 0], ["Filter coffee", "Strong decoction, frothy milk", 50, "Coffee", 1]];
      for (const d of D) await pool.query("INSERT INTO dishes(id,restaurant_id,name,description,price_paise,category,veg) VALUES(?,?,?,?,?,?,?)",
        [crypto.randomUUID(), rid, d[0], d[1], d[2] * 100, d[3], d[4]]);
    }
  }
}

const app = express();
app.use(express.json({ limit: "20kb" }));
app.get("/healthz", (_q, res) => res.send("ok"));

// Public
app.get("/restaurants", w(async (_q, res) => {
  const [r] = await pool.query("SELECT id,name,cuisine,address,is_open FROM restaurants ORDER BY is_open DESC, name");
  res.json(r.map((x) => ({ id: x.id, name: x.name, cuisine: x.cuisine, address: x.address, isOpen: !!x.is_open })));
}));
app.get("/dishes", w(async (_q, res) => {
  const [r] = await pool.query("SELECT d.*, r.name rname FROM dishes d JOIN restaurants r ON r.id=d.restaurant_id WHERE d.available=1 AND r.is_open=1 ORDER BY r.name, d.category, d.name LIMIT 500");
  res.json(r.map((d) => ({ ...dish(d), restaurantName: d.rname })));
}));
app.get("/restaurants/:id/dishes", w(async (req, res) => {
  if (!UUID.test(req.params.id)) return res.json([]);
  const [r] = await pool.query("SELECT * FROM dishes WHERE restaurant_id=? AND available=1 AND (SELECT is_open FROM restaurants WHERE id=?)=1 ORDER BY category,name", [req.params.id, req.params.id]);
  res.json(r.map(dish));
}));

// Retrieve dish images from private S3
app.get("/dishes/image/:key", w(async (req, res) => {
  if (!BUCKET || !/^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(req.params.key)) {
    return res.sendStatus(404);
  }

  const ext = req.params.key.split(".").pop();
  const contentType = {
    jpg: "image/jpeg",
    png: "image/png",
    webp: "image/webp"
  }[ext];

  try {
    const result = await s3.send(new GetObjectCommand({
      Bucket: BUCKET,
      Key: "dishes/" + req.params.key
    }));

    res.setHeader("Content-Type", contentType);
    res.setHeader("Cache-Control", "private, max-age=3600");
    result.Body.pipe(res);
  } catch (e) {
    if (e.name === "NoSuchKey" || e.name === "NotFound") {
      return res.sendStatus(404);
    }
    throw e;
  }
}));

// Local-disk image serving for Docker Compose development
app.use("/uploads", express.static(UP, { maxAge: "1h" }));

// Restaurant partner
app.get("/my/restaurant", need("restaurant"), w(async (req, res) => {
  const [[r0]] = await pool.query("SELECT id,name,cuisine,address,phone,lat,lng,is_open FROM restaurants WHERE owner_id=?", [uid(req)]);
  if (!r0) return res.status(404).json({ error: "no restaurant yet" });
  const r = { id: r0.id, name: r0.name, cuisine: r0.cuisine, address: r0.address, phone: r0.phone, lat: r0.lat == null ? null : Number(r0.lat), lng: r0.lng == null ? null : Number(r0.lng), isOpen: !!r0.is_open };
  const [d] = await pool.query("SELECT * FROM dishes WHERE restaurant_id=? ORDER BY category,name", [r.id]);
  res.json({ restaurant: r, dishes: d.map(dish) });
}));
app.put("/my/restaurant", need("restaurant"), w(async (req, res) => {
  const b = req.body || {}, set = [], val = [];
  if (b.name !== undefined) { const n = String(b.name).trim(); if (n.length < 2 || n.length > 100) return res.status(400).json({ error: "Restaurant name must be 2 to 100 characters." }); set.push("name=?"); val.push(n); }
  if (b.cuisine !== undefined) { const n = String(b.cuisine).trim(); if (!n || n.length > 100) return res.status(400).json({ error: "Enter the cuisine." }); set.push("cuisine=?"); val.push(n); }
  if (b.address !== undefined) { set.push("address=?"); val.push(String(b.address).trim().slice(0, 200)); }
  if (b.phone !== undefined) { const p = String(b.phone).replace(/\s/g, ""); if (p && !/^[0-9+]{8,15}$/.test(p)) return res.status(400).json({ error: "Enter a valid phone number." }); set.push("phone=?"); val.push(p); }
  if (b.lat !== undefined || b.lng !== undefined) {
    if (b.lat === null || b.lat === "") { set.push("lat=NULL", "lng=NULL"); }
    else { const la = Number(b.lat), lo = Number(b.lng); if (!(Math.abs(la) <= 90 && Math.abs(lo) <= 180)) return res.status(400).json({ error: "Invalid location." }); set.push("lat=?", "lng=?"); val.push(la, lo); }
  }
  if (typeof b.isOpen === "boolean") { set.push("is_open=?"); val.push(b.isOpen ? 1 : 0); }
  if (!set.length) return res.status(400).json({ error: "Nothing to update." });
  const [r] = await pool.query(`UPDATE restaurants SET ${set.join(",")} WHERE owner_id=?`, [...val, uid(req)]);
  r.affectedRows ? res.json({ ok: true }) : res.status(404).json({ error: "no restaurant yet" });
}));
app.post("/restaurants", need("restaurant"), w(async (req, res) => {
  const { name, cuisine } = req.body || {};
  if (!name || name.trim().length < 2 || !cuisine) return res.status(400).json({ error: "Name and cuisine are required." });
  try {
    await pool.query("INSERT INTO restaurants(id,owner_id,name,cuisine) VALUES(?,?,?,?)",
      [crypto.randomUUID(), uid(req), name.trim().slice(0, 100), String(cuisine).slice(0, 100)]);
  } catch (e) { if (e.code === "ER_DUP_ENTRY") return res.status(409).json({ error: "You already have a restaurant." }); throw e; }
  res.status(201).json({ ok: true });
}));
app.post("/dishes", need("restaurant"), w(async (req, res) => {
  const b = req.body || {};
  const price = Math.round(Number(b.price) * 100);
  if (!isValidDishInput(b, okImg))
    return res.status(400).json({ error: "Check the dish name, price and photo." });
  const [[r]] = await pool.query("SELECT id FROM restaurants WHERE owner_id=?", [uid(req)]);
  if (!r) return res.status(400).json({ error: "Create your restaurant first." });
  await pool.query("INSERT INTO dishes(id,restaurant_id,name,description,price_paise,category,veg,image_url) VALUES(?,?,?,?,?,?,?,?)",
    [crypto.randomUUID(), r.id, b.name.trim(), String(b.description || "").slice(0, 300), price, String(b.category || "Other").slice(0, 40), b.veg ? 1 : 0, b.imageUrl || ""]);
  res.status(201).json({ ok: true });
}));
app.put("/dishes/:id", need("restaurant"), w(async (req, res) => {
  if (!UUID.test(req.params.id)) return res.status(400).json({ error: "bad request" });
  const b = req.body || {}, set = [], val = [], err = (m) => res.status(400).json({ error: m });
  if (typeof b.available === "boolean") { set.push("d.available=?"); val.push(b.available ? 1 : 0); }
  if (b.price !== undefined) { const p = Math.round(Number(b.price) * 100); if (!(p >= 100 && p <= 1000000)) return err("Price must be between ₹1 and ₹10,000."); set.push("d.price_paise=?"); val.push(p); }
  if (b.name !== undefined) { const n = String(b.name).trim(); if (n.length < 2 || n.length > 80) return err("Dish name must be 2 to 80 characters."); set.push("d.name=?"); val.push(n); }
  if (b.description !== undefined) { set.push("d.description=?"); val.push(String(b.description).slice(0, 300)); }
  if (b.category !== undefined) { set.push("d.category=?"); val.push(String(b.category || "Other").trim().slice(0, 40) || "Other"); }
  if (typeof b.veg === "boolean") { set.push("d.veg=?"); val.push(b.veg ? 1 : 0); }
  if (b.imageUrl !== undefined) { if (typeof b.imageUrl !== "string" || !okImg(b.imageUrl)) return err("Invalid photo."); set.push("d.image_url=?"); val.push(b.imageUrl); }
  if (!set.length) return err("Nothing to update.");
  const [r] = await pool.query(`UPDATE dishes d JOIN restaurants r ON r.id=d.restaurant_id SET ${set.join(",")} WHERE d.id=? AND r.owner_id=?`, [...val, req.params.id, uid(req)]);
  r.affectedRows ? res.json({ ok: true }) : res.status(404).json({ error: "not found" });
}));
app.delete("/dishes/:id", need("restaurant"), w(async (req, res) => {
  if (!UUID.test(req.params.id)) return res.sendStatus(404);
  await pool.query("DELETE d FROM dishes d JOIN restaurants r ON r.id=d.restaurant_id WHERE d.id=? AND r.owner_id=?", [req.params.id, uid(req)]);
  res.sendStatus(204);
}));

// Photo upload: S3 presigned URL in AWS, local disk in docker compose
app.post("/dishes/upload-url", need("restaurant"), w(async (req, res) => {
  const type = req.body && req.body.type, ext = EXT[type];
  if (!ext) return res.status(400).json({ error: "Use a JPEG, PNG or WebP photo." });
  const key = crypto.randomUUID() + "." + ext;
  if (BUCKET) {
    const url = await getSignedUrl(
      s3,
      new PutObjectCommand({
        Bucket: BUCKET,
        Key: "dishes/" + key,
        ContentType: type
      }),
      { expiresIn: 300 }
    );

    return res.json({
      uploadUrl: url,
      imageUrl: `/api/dishes/image/${key}`
    });
  }
  res.json({ uploadUrl: "/api/dishes/upload-local/" + key, imageUrl: "/api/uploads/" + key });
}));
app.put("/dishes/upload-local/:key", need("restaurant"), express.raw({ type: "image/*", limit: "5mb" }), w(async (req, res) => {
  if (!/^[0-9a-f-]{36}\.(jpg|png|webp)$/.test(req.params.key) || !Buffer.isBuffer(req.body) || !req.body.length) return res.status(400).json({ error: "bad upload" });
  await fs.promises.mkdir(UP, { recursive: true });
  await fs.promises.writeFile(path.join(UP, req.params.key), req.body);
  res.sendStatus(204);
}));

// Internal (cluster only, not exposed by the gateway): authoritative prices for the order service
app.get("/internal/dishes", w(async (req, res) => {
  const ids = String(req.query.ids || "").split(",").filter((i) => UUID.test(i)).slice(0, 30);
  if (!ids.length) return res.json([]);
  const [r] = await pool.query(
    "SELECT d.*, r.name rname, r.owner_id, r.address raddr, r.lat rlat, r.lng rlng, r.is_open ropen FROM dishes d JOIN restaurants r ON r.id=d.restaurant_id WHERE d.id IN (?)", [ids]);
  res.json(r.map((d) => ({ ...dish(d), restaurantName: d.rname, ownerId: d.owner_id, restaurantAddress: d.raddr, restaurantLat: d.rlat == null ? null : Number(d.rlat),
    restaurantLng: d.rlng == null ? null : Number(d.rlng), restaurantOpen: !!d.ropen })));
}));
// Admin (gateway only forwards this to admins)
app.get("/admin/restaurants", need("admin"), w(async (_q, res) => {
  const [r] = await pool.query("SELECT r.id, r.owner_id, r.name, r.cuisine, r.address, r.phone, r.is_open, r.lat, r.lng, (SELECT COUNT(*) FROM dishes d WHERE d.restaurant_id=r.id) dishes FROM restaurants r ORDER BY r.name");
  res.json(r.map((x) => ({ id: x.id, ownerId: x.owner_id, name: x.name, cuisine: x.cuisine, address: x.address, phone: x.phone, isOpen: !!x.is_open, hasLocation: x.lat != null, dishes: x.dishes })));
}));

init().then(() => app.listen(3000, () => console.log("menu-service on :3000"))).catch((e) => { console.error(e); process.exit(1); });
