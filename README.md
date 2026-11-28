# South Kitch – local setup from scratch

Four separate web apps on one backend:

| Who | URL | Login |
|---|---|---|
| Customer | http://localhost:8080 | email or mobile + password |
| Restaurant | http://localhost:8080/restaurant | email or mobile + password (admin must approve) |
| Rider | http://localhost:8080/rider | mobile or email + password, or OTP (admin must approve) |
| Admin | http://localhost:8080/admin | `admin@southkitch.local` / `Admin@12345` |

Verification, OTP and reset codes are shown on screen because `OTP_DEV_MODE` is true. Payments are demo only.

## 1. Install
- Docker Desktop (running) and VS Code.

## 2. Create the folders (exact names)
```
south-kitch/
  docker-compose.yml
  .gitignore
  db/init.sql
  services/
    auth/     Dockerfile  package.json  server.js  lib.js
    menu/     Dockerfile  package.json  server.js
    gateway/  Dockerfile  package.json  server.js
    order/    Dockerfile  package.json  server.js core.js dispatch.js admin.js finance.js
  frontend/
    Dockerfile  .dockerignore  nginx.conf
    index.html  restaurant.html  rider.html  admin.html  sk.css  sk.js
    img/  hero.jpg coffee.jpg dish-sambar.jpg dish-chicken.jpg dish-biryani.jpg dish-prawns.jpg dish-dosa.jpg dish-idli.jpg
```
Paste each file's code into the file with the same name and path. Copy the 8 images into `frontend/img/`.

## 3. Start (fresh database)
Open a terminal in the `south-kitch` folder:
```
docker compose down -v
docker compose up --build
```
First build takes a few minutes. Wait until you see `order-service on :3000` and `gateway on :3000`.

## 4. Check it is running
```
curl -I http://localhost:8080/sk.js          # 200
curl -I http://localhost:8080/restaurant     # 200
docker compose ps                            # all services Up
```

## 5. Sign-up and login rules (as per the requirements document)
- **Everyone logs in with email or mobile number + password.** Passwords need 8+ characters with a letter and a number. Customers and riders may also use "Log in with OTP".
- **Creating an account needs consent** (Terms and Privacy checkbox). The time of consent is stored.
- **Customer** registers with name + email and/or mobile + password. They must **verify** their phone or email (Account page) before placing orders.
- **Rider** registers with name + mobile (+ optional email) + password, then completes an **application**: verify phone, vehicle, licence, ID type and last 4 characters, service area, payout details (UPI or bank, stored encrypted), and uploads **ID proof and driving licence** (optional: vehicle RC, photo). Then submits. The admin reviews and approves.
- **Restaurant** registers with owner name, email, mobile, password, then completes an **application**: restaurant name, cuisine, outlet address, FSSAI number (14 digits), GST (optional), payout details, and uploads the **FSSAI licence** (optional: owner ID, GST certificate). The admin reviews and approves. On approval the restaurant record is created for them automatically.
- **Admin** has no sign-up; the first admin comes from `docker-compose.yml`.
- **Security:** 5 wrong passwords lock the account for 15 minutes; "Forgot password" gives a reset code (shown on screen in demo mode); "Log out" ends the session on the server; "Log out on all devices" and suspending a user take effect within about 10 seconds; every portal has an **Account / Security** page for password change and **two-factor sign-in** (authenticator app, recommended for admin and restaurants).
- Uploaded documents are stored privately (not publicly reachable) and can be opened only by the owner and admins. Files are checked by content, not just name: JPEG, PNG, WebP or PDF up to 5 MB.
- Verification codes, OTPs and reset codes appear on screen only because `OTP_DEV_MODE` is `true`. For real use, connect an SMS and email provider and set it to `false`.

## 6. Try the full order flow (use 4 browser profiles or incognito windows)
1. **Admin** `/admin` – log in. (Optional: Security → turn on two-factor.)
2. **Restaurant** `/restaurant` – Create account, then follow the application steps (verify with the demo code, details, payout, upload a licence photo, Submit). In **Admin → Approvals** review the details and the document (View) and press Approve. The restaurant logs in again and sees the dashboard. In **Profile** check the location, then add dishes under **Menu**.
3. **Rider** `/rider` – Create account, complete the application the same way (upload ID proof and licence), Submit. Approve it in **Admin → Approvals**, then the rider logs in, shares a location (GPS or typed coordinates) and goes **online**.
4. **Customer** `/` – Create account, then **Account → Verification** to verify the phone or email with the demo code. Open Menu, add dishes, open the cart, enter an address, Place order.
5. **Restaurant** – new order appears with a beep: **Accept** (choose prep time), Start preparing, **Mark ready**.
6. **Rider** – an offer with a 20 s countdown appears: **Accept**. After the restaurant marks ready, press "I picked up the order". Ask the customer for the 4-digit **delivery code** (shown on the customer's My orders page) and press **Complete delivery**.
7. **Admin → Finance** – the ledger check should say **Balanced**. Create a payout for the restaurant or rider, then "Mark paid" with a reference.

## Useful commands
```
docker compose logs order --tail 50     # backend errors
docker compose logs gateway --tail 50
docker compose up --build -d frontend   # rebuild only the website after editing HTML
docker compose down -v                  # stop and delete ALL data (fresh start)
cd services/order && node tests/logic.test.js   # money / dispatch unit tests (needs Node)
cd services/auth  && node tests/lib.test.js     # password, 2FA, encryption, upload-check tests
```

## Troubleshooting
- **Portal page blank or shows customer page** – the frontend image is old. Run `docker compose up --build -d frontend`, hard-refresh (Ctrl+Shift+R). Always open through port 8080, never by double-clicking a file or Live Server.
- **"Please log in again"** – tokens last 2 hours; log in again.
- **Rider never gets an offer** – rider must be approved, switched online, and have shared a location in the last 90 s (the app re-sends every 20 s). If the restaurant has coordinates, the rider must be within 5 km (Admin → Finance → rules).
- **Order has no rider** – Admin → Dispatch → Inspect / assign.
