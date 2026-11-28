/* Shared client for the restaurant, rider and admin portals. Each portal has its own login, token and UI. */
(function () {
  const SK = (window.SK = {});
  const $ = (id) => document.getElementById(id);
  SK.$ = $;
  SK.esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const esc = SK.esc;
  SK.rs = (p) => "₹" + Number(p || 0).toLocaleString("en-IN", { maximumFractionDigits: 2 });
  SK.when = (d) => (d ? new Date(d).toLocaleString([], { day: "2-digit", month: "short", hour: "2-digit", minute: "2-digit" }) : "");
  SK.ini = (s) => esc(String(s || "?").trim().charAt(0).toUpperCase());
  const P = { chef: '<path d="M6 13.9A4 4 0 0 1 7.4 6a5 5 0 0 1 9.2 0A4 4 0 0 1 18 13.9V21H6z"/><path d="M6 17h12"/>', home: '<path d="m3 9 9-7 9 7v11a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2z"/><path d="M9 22V12h6v10"/>', clip: '<rect width="8" height="4" x="8" y="2" rx="1"/><path d="M16 4h2a2 2 0 0 1 2 2v14a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V6a2 2 0 0 1 2-2h2"/>', utensils: '<path d="M3 2v7a2 2 0 0 0 2 2h4a2 2 0 0 0 2-2V2"/><path d="M7 2v20"/><path d="M21 15V2a5 5 0 0 0-5 5v6a2 2 0 0 0 2 2h3Zm0 0v7"/>', store: '<path d="M3 9h18l-1.5-5h-15z"/><path d="M5 9v11h14V9"/><path d="M10 20v-6h4v6"/>', wallet: '<path d="M19 7V5a2 2 0 0 0-2-2H5a2 2 0 0 0 0 4h14a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H5a2 2 0 0 1-2-2V5"/><path d="M16 13h2"/>', bike: '<circle cx="18.5" cy="17.5" r="3.5"/><circle cx="5.5" cy="17.5" r="3.5"/><circle cx="15" cy="5" r="1"/><path d="M12 17.5V14l-3-3 4-3 2 3h2"/>', user: '<path d="M19 21v-2a4 4 0 0 0-4-4H9a4 4 0 0 0-4 4v2"/><circle cx="12" cy="7" r="4"/>', users: '<path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75"/>', shield: '<path d="M20 13c0 5-3.5 7.5-7.7 9a1 1 0 0 1-.6 0C7.5 20.5 4 18 4 13V6a1 1 0 0 1 1-1c2 0 4.5-1.2 6.2-2.7a1.2 1.2 0 0 1 1.6 0C14.5 3.8 17 5 19 5a1 1 0 0 1 1 1z"/>', bell: '<path d="M6 8a6 6 0 0 1 12 0c0 7 3 9 3 9H3s3-2 3-9"/><path d="M10.3 21a1.94 1.94 0 0 0 3.4 0"/>', chart: '<path d="M3 3v18h18"/><path d="M7 14l4-4 4 4 5-6"/>', tag: '<path d="M12.6 2.6A2 2 0 0 0 11.2 2H4a2 2 0 0 0-2 2v7.2a2 2 0 0 0 .6 1.4l8.7 8.7a2.4 2.4 0 0 0 3.4 0l6.6-6.6a2.4 2.4 0 0 0 0-3.4z"/><circle cx="7.5" cy="7.5" r="1" fill="currentColor"/>', help: '<circle cx="12" cy="12" r="10"/><path d="M9.1 9a3 3 0 0 1 5.8 1c0 2-3 3-3 3M12 17h.01"/>', log: '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/><path d="M14 2v6h6M8 13h8M8 17h5"/>', map: '<path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z"/><circle cx="12" cy="10" r="3"/>', cog: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
    clock: '<circle cx="12" cy="12" r="10"/><path d="M12 6v6l4 2"/>', star: '<path d="M12 2l3.1 6.3 6.9 1-5 4.9 1.2 6.8L12 17.8 5.8 21l1.2-6.8-5-4.9 6.9-1z"/>', mail: '<rect width="20" height="16" x="2" y="4" rx="2"/><path d="m22 7-10 6L2 7"/>', lock: '<rect width="18" height="11" x="3" y="11" rx="2"/><path d="M7 11V7a5 5 0 0 1 10 0v4"/>', arrow: '<path d="M5 12h14M13 6l6 6-6 6"/>' };
  SK.ic = (n, s) => `<svg width="${s || 20}" height="${s || 20}" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" style="flex:none">${P[n] || P.clip}</svg>`;

  let tok = "", role = "", tmr = null, tt = null;
  SK.token = () => tok;
  SK.me = () => { try { return JSON.parse(atob(tok.split(".")[1].replace(/-/g, "+").replace(/_/g, "/"))); } catch (e) { return null; } };
  SK.toast = (m, bad) => {
    let t = $("toast"); if (!t) { t = document.createElement("div"); t.id = "toast"; t.className = "toast"; t.setAttribute("role", "status"); document.body.appendChild(t); }
    clearTimeout(tt); t.textContent = m; t.className = "toast show" + (bad ? " bad" : ""); tt = setTimeout(() => { t.className = "toast"; }, 4500);
  };
  SK.api = async (path, o) => {
    o = o || {};
    const h = { "Content-Type": "application/json" }; if (tok) h.Authorization = "Bearer " + tok;
    const r = await fetch("/api" + path, { method: o.method || "GET", headers: h, body: o.body ? JSON.stringify(o.body) : undefined });
    const j = await r.json().catch(() => ({}));
    if (r.status === 401 && tok && !(o.noAuthRedirect)) { SK.clear(); throw new Error("Please log in again."); }
    if (!r.ok) { const e = new Error(j.error || "Something went wrong (" + r.status + ")"); e.data = j; e.status = r.status; throw e; }
    return j;
  };
  const fail = (e) => SK.toast(e.message || "Something went wrong", 1);
  SK.act = async (fn) => { try { return await fn(); } catch (e) { fail(e); } };   // run an action and toast any error
  SK.clear = () => { try { if (window.google && google.accounts && google.accounts.id) google.accounts.id.disableAutoSelect(); } catch (e) { /* google not loaded */ } sessionStorage.removeItem("sk_" + role); tok = ""; clearInterval(tmr); location.reload(); };
  SK.logout = async () => { try { await SK.api("/auth/logout", { method: "POST", noAuthRedirect: true }); } catch (e) { /* session may already be gone */ } SK.clear(); };
  SK.attach = (r) => { role = r; tok = sessionStorage.getItem("sk_" + r) || ""; };   // use the API helpers without the portal shell (customer site)
  SK.modal = (html) => { let d = $("dlg"); if (!d) { d = document.createElement("dialog"); d.id = "dlg"; document.body.appendChild(d); } d.innerHTML = html; d.showModal(); return d; };
  SK.closeModal = () => { const d = $("dlg"); if (d && d.open) d.close(); };
  SK.badge = (s, label) => { const m = { DELIVERED: "g", PAID: "g", ACTIVE: "g", AVAILABLE: "g", PAID_OUT: "g", ACCEPTED: "b", PREPARING: "y", READY: "y", PICKED_UP: "b", PLACED: "y", PENDING: "y", ASSIGNED: "b", DISPATCHING: "y", WAITING_FOR_RIDER: "y", ON_DELIVERY: "b", OFFER_PENDING: "y", CANCELLED: "r", REJECTED: "r", FAILED: "r", NEEDS_MANUAL_ASSIGNMENT: "r", REFUNDED: "r", OPEN: "y", RESOLVED: "g", blocked: "r", active: "g", pending: "y" }; return `<span class="badge ${m[s] || ""}">${esc(label || String(s).replace(/_/g, " "))}</span>`; };


  // ---------- small form helpers ----------
  const fld = (f, v) => { const val = (v && v[f.name] != null) ? v[f.name] : ""; const lab = `<label>${esc(f.label)}${f.required || f.plain ? "" : ' <span class="mut">(optional)</span>'}</label>`;
    if (f.type === "select") return `<div>${lab}<select name="${f.name}" ${f.required ? "required" : ""}>${f.options.map((o) => `<option value="${o[0]}" ${String(val) === o[0] ? "selected" : ""}>${esc(o[1])}</option>`).join("")}</select></div>`;
    return `<div>${lab}<input name="${f.name}" type="${f.type || "text"}" ${f.required ? "required" : ""} ${f.pattern ? `pattern="${f.pattern}"` : ""} ${f.max ? `maxlength="${f.max}"` : ""} ${f.inputmode ? `inputmode="${f.inputmode}"` : ""} autocomplete="${f.auto || "off"}" placeholder="${esc(f.placeholder || "")}" value="${esc(val)}">${f.hint ? `<p class="hint">${esc(f.hint)}</p>` : ""}</div>`; };
  SK.fld = fld;
  const PWHINT = "8+ characters with a letter and a number";
  const CONSENT = 'I agree to the Terms of Service and Privacy Policy, and consent to South Kitch storing my details to run my account.';
  const GOOGLE = '<svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3A12 12 0 0 1 24 36a12 12 0 1 1 7.9-21l5.7-5.7A20 20 0 1 0 44 24c0-1.3-.1-2.6-.4-3.9z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8A12 12 0 0 1 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7A20 20 0 0 0 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2A12 12 0 0 1 12.7 28l-6.5 5A20 20 0 0 0 24 44z"/><path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3a12 12 0 0 1-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"/></svg>';

  // ---------- Google sign-in button + popup ----------
var SKG=(function(){
var G='<svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true"><path fill="#FFC107" d="M43.6 20.1H42V20H24v8h11.3A12 12 0 0 1 24 36a12 12 0 1 1 7.9-21l5.7-5.7A20 20 0 1 0 44 24c0-1.3-.1-2.6-.4-3.9z"/><path fill="#FF3D00" d="M6.3 14.7l6.6 4.8A12 12 0 0 1 24 12c3 0 5.8 1.1 7.9 3l5.7-5.7A20 20 0 0 0 6.3 14.7z"/><path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2A12 12 0 0 1 12.7 28l-6.5 5A20 20 0 0 0 24 44z"/><path fill="#1976D2" d="M43.6 20.1H42V20H24v8h11.3a12 12 0 0 1-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.6-.4-3.9z"/></svg>';
var I={warn:'<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/><path d="M12 9v4M12 17h.01"/></svg>',user:'<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><circle cx="12" cy="8" r="4"/><path d="M4 21a8 8 0 0 1 16 0"/></svg>',wifi:'<svg width="30" height="30" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"><path d="M2 8.8a15 15 0 0 1 20 0M5 12.5a10 10 0 0 1 14 0M8.5 16a5 5 0 0 1 7 0M12 20h.01"/></svg>'};
var css='.skg-w{position:relative;width:100%}.skg-w .skg-v{width:100%}.skg-w:hover .skg-v{background:#fafbfd;border-color:#cfd4e0;color:#1c2234}.skg-w .skg-v.busy{opacity:.7;cursor:progress}.skg-w .skg-v.busy:after{content:"";width:16px;height:16px;border-radius:50%;border:2px solid #cfd4e0;border-top-color:#e00016;animation:skgs .7s linear infinite;margin-left:4px}@keyframes skgs{to{transform:rotate(360deg)}}.skg-r{pointer-events:none}.skg-w.ok .skg-r{pointer-events:auto}.skg-r{position:absolute;left:0;top:0;right:0;bottom:0;overflow:hidden;opacity:.01;z-index:2;border-radius:12px}.skg-i{transform-origin:0 0;width:400px}'
+'.gpd{border:0;padding:0;border-radius:24px;width:min(440px,92vw);max-width:92vw;background:#fff;color:#101525;box-shadow:0 30px 80px rgba(60,10,8,.35);overflow:hidden}.gpd::backdrop{background:rgba(20,10,12,.55);-webkit-backdrop-filter:blur(3px);backdrop-filter:blur(3px)}.gpd .gp{padding:34px 30px 26px;text-align:center;animation:gpin .22s ease-out}@keyframes gpin{from{opacity:0;transform:translateY(10px) scale(.97)}to{opacity:1;transform:none}}.gpd .gp-ic{width:68px;height:68px;border-radius:50%;margin:0 auto 18px;display:grid;place-items:center;background:#fff0f1;color:#e00016;box-shadow:0 0 0 8px #fff7f8}.gpd h3{margin:0 0 8px;font-size:24px;line-height:1.2;font-weight:800;letter-spacing:-.03em;color:#101525}.gpd p{margin:0 0 24px;color:#586176;font-size:15px;line-height:1.55}.gpd button{display:flex;align-items:center;justify-content:center;width:100%;font:inherit;cursor:pointer}.gpd .gp-pri{height:50px;border:0;border-radius:12px;color:#fff;background:linear-gradient(100deg,#f20c20,#d90018);font-weight:700;font-size:15px;box-shadow:0 8px 20px rgba(224,0,22,.25)}.gpd .gp-pri:hover{background:linear-gradient(100deg,#d90018,#b90016);color:#fff}.gpd .gp-sec{height:48px;margin-top:10px;border:1px solid #e0e3eb;border-radius:12px;background:#fff;color:#1c2234;font-weight:600;font-size:14px}.gpd .gp-sec:hover{background:#fafbfd;border-color:#cfd4e0;color:#1c2234}';
function inject(){if(document.getElementById("skg-css"))return;var s=document.createElement("style");s.id="skg-css";s.textContent=css;document.head.appendChild(s)}
function popup(o){inject();var d=document.createElement("dialog");d.className="gpd";d.innerHTML='<div class="gp"><div class="gp-ic">'+(I[o.icon]||I.warn)+'</div><h3></h3><p></p><button type="button" class="gp-pri"></button>'+(o.sec?'<button type="button" class="gp-sec"></button>':'')+'</div>';
 d.querySelector("h3").textContent=o.title;d.querySelector("p").textContent=o.text;var a=d.querySelector(".gp-pri");a.textContent=o.pri||"OK";
 a.onclick=function(){d.close();if(o.onPri)o.onPri()};var b=d.querySelector(".gp-sec");if(b){b.textContent=o.sec;b.onclick=function(){d.close()}}
 d.addEventListener("close",function(){setTimeout(function(){d.remove()},50)});document.body.appendChild(d);d.showModal();a.focus();return d}
function toLogin(){var i=document.querySelector('input[name="identifier"]');if(i)i.focus()}
function fail(m){var t=String(m||"");
 if(/already/i.test(t))return popup({icon:"user",title:"Account already exists",text:"This email is already registered with South Kitch. Please log in using your existing email and password.",pri:"Go to Login",onPri:toLogin,sec:"Cancel"});
 if(/not (set up|configured)|unavailable/i.test(t))return popup({icon:"warn",title:"Google sign-in unavailable",text:"Google sign-in isn't set up yet. Please log in with your email or mobile number.",pri:"OK"});
 return popup({icon:"warn",title:"Google sign-in failed",text:t||"Something went wrong. Please try again.",pri:"OK"})}
var GS="https://accounts.google.com/gsi/client";
function ready(ms){return new Promise(function(res,rej){var t=0;(function w(){if(window.google&&google.accounts&&google.accounts.id)return res();if(!document.querySelector('script[src^="'+GS+'"]')){var s=document.createElement("script");s.src=GS;s.async=true;document.head.appendChild(s)}t+=100;if(t>ms)return rej(new Error("load"));setTimeout(w,100)})()})}
var cp=null;function conf(){if(!cp)cp=fetch("/api/auth/google-config").then(function(r){if(!r.ok)throw new Error("cfg");return r.json()}).catch(function(){cp=null;return null});return cp}
var handler=null,inited=false;
function init(c){if(!inited){var o=google.accounts.id.initialize;google.accounts.id.initialize=function(x){x=Object.assign({},x,{callback:function(r){if(handler)handler(r)},use_fedcm_for_prompt:false});return o.call(google.accounts.id,x)};inited=true}
google.accounts.id.initialize({client_id:c.clientId,auto_select:false})}
function mount(host,o){inject();
 host.innerHTML='<div class="skg-w"><button type="button" class="'+o.cls+' skg-v">'+G+'Continue with Google</button><div class="skg-r"><div class="skg-i"></div></div></div>';
 var w=host.firstChild,v=w.querySelector(".skg-v"),gi=w.querySelector(".skg-i"),ok=false,pending=null;
 function load(){return Promise.all([conf(),ready(10000)]).then(function(a){var c=a[0];if(!c||!c.enabled||!c.clientId)throw new Error("cfg");handler=o.onCred;init(c);
  var bw=Math.max(200,Math.min(400,Math.round(w.offsetWidth)));google.accounts.id.renderButton(gi,{theme:"outline",size:"large",text:"continue_with",shape:"rectangular",width:bw,logo_alignment:"center"});
  gi.style.width=bw+"px";gi.style.transform="scale("+(w.offsetWidth/bw)+","+(w.offsetHeight/40)+")";ok=true;w.classList.add("ok")})}
 pending=load();pending.catch(function(){pending=null});
 v.onclick=function(){if(ok)return;v.classList.add("busy");(pending||(pending=load())).then(function(){v.classList.remove("busy")},function(e){pending=null;v.classList.remove("busy");
  if(e&&e.message==="cfg")return fail("Google sign-in is not set up.");
  popup({icon:"wifi",title:"Couldn't reach Google",text:"Check your internet connection and try again.",pri:"Try again",onPri:function(){v.click()},sec:"Cancel"})})}}
return{mount:mount,fail:fail,popup:popup}})();

  // ---------- login / register / forgot password / OTP ----------
  SK.loginCard = (cfg, done) => {
    const root = cfg.root, st = { view: "login", needTotp: false, dev: "", otp: false, phone: "" };
    const page = (title, sub, body, alt) => {
      const role = cfg.role || "portal";
      const data = {
        rider: { badge: "Rider Portal", heading: "Ride Fast, Deliver Happiness", copy: "Be a part of our delivery team and earn more!", perks: [["clock", "Flexible", "Timings"], ["wallet", "Earn", "More"], ["user", "Be Your", "Own Boss"]], art: `<svg viewBox="0 0 520 340" role="img" aria-label="Delivery scooter illustration"><g fill="#8f0a25" opacity=".45"><rect x="20" y="150" width="34" height="120"/><rect x="60" y="110" width="40" height="160"/><rect x="106" y="170" width="30" height="100"/><rect x="400" y="130" width="38" height="140"/><rect x="444" y="90" width="44" height="180"/><rect x="494" y="160" width="26" height="110"/></g><path d="M118 70a14 14 0 0 1 28 0c0 14-14 30-14 30s-14-16-14-30z" fill="#fff" opacity=".9"/><circle cx="132" cy="70" r="5" fill="#d90018"/><ellipse cx="260" cy="300" rx="205" ry="20" fill="#5d061c" opacity=".35"/><path d="M58 265h405" stroke="#ffd4d9" stroke-width="5" stroke-linecap="round" opacity=".65"/><circle cx="170" cy="250" r="47" fill="#171d32"/><circle cx="170" cy="250" r="27" fill="#dce4f5"/><circle cx="365" cy="250" r="47" fill="#171d32"/><circle cx="365" cy="250" r="27" fill="#dce4f5"/><path d="M170 250l65-88h90l40 88h-94l-37-54h-40" fill="none" stroke="#f7f8ff" stroke-width="17" stroke-linecap="round" stroke-linejoin="round"/><path d="M210 177q-5-40 34-52l67 4q34 7 42 41l-10 54H203z" fill="#f20d2b" stroke="#a90025" stroke-width="7"/><path d="M248 125l-6-36 45-10 28 39" fill="#20283d"/><circle cx="286" cy="75" r="29" fill="#ffcc9f"/><path d="M258 70q8-45 49-23l20 31-42-4z" fill="#161d32"/><rect x="115" y="145" width="76" height="65" rx="10" fill="#fff" stroke="#c90019" stroke-width="7"/><path d="M137 167h31m-31 15h31" stroke="#ed102b" stroke-width="7" stroke-linecap="round"/><path d="M390 120q22-38 44 0m-22-26v50" stroke="#fff" stroke-width="6" fill="none" stroke-linecap="round" opacity=".8"/></svg>` },
        restaurant: { badge: "Restaurant Portal", heading: "Grow Your Restaurant Business", copy: "Join us and reach more food lovers in your area.", perks: [["store", "Get More", "Orders"], ["chart", "Grow Your", "Business"], ["star", "Trusted", "Platform"]], art: `<svg viewBox="0 0 560 380" role="img" aria-label="Chicken biryani bowl"><defs><radialGradient id="rbr" cx=".5" cy=".25" r=".85"><stop offset="0" stop-color="#ffd98a"/><stop offset=".6" stop-color="#f0a53c"/><stop offset="1" stop-color="#c9731a"/></radialGradient><linearGradient id="rbb" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stop-color="#55555e"/><stop offset="1" stop-color="#141418"/></linearGradient><radialGradient id="rbw" cx=".5" cy=".3" r=".8"><stop offset="0" stop-color="#c98648"/><stop offset="1" stop-color="#5a2e14"/></radialGradient><radialGradient id="rbt" cx=".35" cy=".3" r=".8"><stop offset="0" stop-color="#ff7457"/><stop offset="1" stop-color="#b7240f"/></radialGradient><radialGradient id="rbm" cx=".4" cy=".3" r=".8"><stop offset="0" stop-color="#b8683a"/><stop offset="1" stop-color="#5b2a12"/></radialGradient><clipPath id="rbc"><path d="M82 196Q90 120 200 98Q280 78 360 98Q470 122 478 196Q280 252 82 196Z"/></clipPath><filter id="rbf" x="-20%" y="-20%" width="140%" height="140%"><feGaussianBlur stdDeviation="5"/></filter></defs><ellipse cx="280" cy="338" rx="262" ry="24" fill="#000" opacity=".5"/><ellipse cx="280" cy="306" rx="240" ry="44" fill="url(#rbw)"/><ellipse cx="280" cy="300" rx="228" ry="38" fill="none" stroke="#e8aa6a" stroke-opacity=".35" stroke-width="3"/><path d="M58 196Q68 300 170 324L390 324Q492 300 502 196Z" fill="url(#rbb)"/><ellipse cx="280" cy="196" rx="224" ry="50" fill="#2b2b32" stroke="#6a6a74" stroke-width="3"/><ellipse cx="280" cy="200" rx="208" ry="42" fill="#0f0f12"/><path d="M82 196Q90 120 200 98Q280 78 360 98Q470 122 478 196Q280 252 82 196Z" fill="url(#rbr)"/><g clip-path="url(#rbc)" fill="none" stroke-width="5" stroke-linecap="round" opacity=".9"><path d="M210 107q7 -5 13 -3" stroke="#fbe38e"/><path d="M118 162q8 -3 15 -2" stroke="#fff0b0"/><path d="M253 97q4 -1 9 -0" stroke="#fbe38e"/><path d="M130 116q7 5 13 3" stroke="#fbe38e"/><path d="M314 94q5 1 10 0" stroke="#ffd36b"/><path d="M196 106q4 -2 9 -1" stroke="#d9741c"/><path d="M152 162q7 -2 13 -1" stroke="#fbe38e"/><path d="M365 160q6 -0 13 -0" stroke="#fbe38e"/><path d="M251 128q6 -1 13 -0" stroke="#f6b64a"/><path d="M179 111q7 -5 14 -3" stroke="#f6b64a"/><path d="M290 199q7 -3 14 -1" stroke="#fff0b0"/><path d="M127 141q7 -4 14 -2" stroke="#e8892b"/><path d="M249 210q4 1 9 0" stroke="#f6b64a"/><path d="M216 132q6 4 12 2" stroke="#fff0b0"/><path d="M416 208q6 2 12 1" stroke="#fff0b0"/><path d="M372 127q6 2 13 1" stroke="#e8892b"/><path d="M194 137q7 -6 13 -3" stroke="#e8892b"/><path d="M222 166q6 -3 12 -2" stroke="#f6b64a"/></g><g fill="#7a3a14" opacity=".8"><path d="M150 170q8-6 16 0-8 5-16 0zM410 168q8-6 16 0-8 5-16 0zM300 190q8-6 16 0-8 5-16 0zM230 140q8-6 16 0-8 5-16 0z"/></g><g><ellipse cx="196" cy="132" rx="34" ry="24" fill="url(#rbm)"/><ellipse cx="188" cy="124" rx="14" ry="7" fill="#e6a06a" opacity=".45"/><ellipse cx="300" cy="104" rx="40" ry="26" fill="url(#rbm)"/><ellipse cx="290" cy="95" rx="16" ry="7" fill="#e6a06a" opacity=".45"/><ellipse cx="392" cy="136" rx="33" ry="23" fill="url(#rbm)"/><ellipse cx="384" cy="128" rx="13" ry="6" fill="#e6a06a" opacity=".45"/><ellipse cx="262" cy="170" rx="30" ry="19" fill="url(#rbm)"/></g><g fill="#4f9a3a"><path d="M332 92q-14-22 8-30 10 18-8 30zM338 92q22-14 32 8-18 10-32-8z"/><path d="M212 108q-12-18 8-26 9 16-8 26zM218 108q18-10 26 6-14 8-26-6z" fill="#5fae45"/><path d="M416 150q-10-16 8-22 8 14-8 22z"/></g><g fill="none" stroke="#fff" stroke-linecap="round" filter="url(#rbf)" opacity=".4"><path d="M330 70q-26-34 0-64" stroke-width="9"/><path d="M380 74q-24-30 4-56" stroke-width="8"/><path d="M270 66q-18-28 4-50" stroke-width="7"/></g><circle cx="42" cy="290" r="38" fill="url(#rbt)"/><ellipse cx="30" cy="276" rx="11" ry="7" fill="#fff" opacity=".35" transform="rotate(-30 30 276)"/><path d="M42 254l-9-9 9 4 9-4-8 9z" fill="#3f8a2e"/><g fill="#3c8a2c"><path d="M-6 252q16-34 44-20-6 26-44 20z"/><path d="M-4 226q26-10 36 14-24 10-36-14z" fill="#4da13a"/></g></svg>` },
        admin: { badge: "Admin Portal", heading: "Admin Dashboard Control & Monitor", copy: "Manage users, orders, restaurants and keep the platform running smoothly.", perks: [["users", "Manage", "Users"], ["log", "Track", "Orders"], ["chart", "View", "Analytics"], ["shield", "Ensure", "Security"]], art: `<svg viewBox="0 0 560 360" role="img" aria-label="Admin analytics laptop and security illustration"><g opacity=".45" fill="#343e63"><rect x="35" y="25" width="190" height="170" rx="12"/><rect x="55" y="48" width="70" height="10" rx="4"/><rect x="55" y="70" width="140" height="7" rx="3"/><rect x="55" y="88" width="115" height="7" rx="3"/><rect x="55" y="122" width="150" height="55" rx="8"/><rect x="390" y="85" width="130" height="125" rx="12"/></g><path d="M95 250l42-150q5-15 20-15h245q15 0 20 15l42 150q4 14-12 14H108q-18 0-13-14z" fill="#c7cbe0" stroke="#f5f6ff" stroke-width="8"/><path d="M142 112h250l34 127H108z" fill="#111a34" stroke="#7e88b5" stroke-width="6"/><path d="M130 220l40-35 35 17 52-74 39 40 58-62" fill="none" stroke="#ff344d" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/><g fill="#f20d2b"><rect x="150" y="190" width="22" height="31" rx="4"/><rect x="190" y="174" width="22" height="47" rx="4"/><rect x="230" y="154" width="22" height="67" rx="4"/><rect x="270" y="135" width="22" height="86" rx="4"/></g><path d="M105 265h350l-34 26H140z" fill="#8c94b8"/><path d="M420 40l48 18v48q-5 46-48 67-43-21-48-67V58z" fill="#f20d2b" stroke="#ff7180" stroke-width="6"/><path d="M402 103l13 14 27-34" stroke="#fff" stroke-width="10" fill="none" stroke-linecap="round" stroke-linejoin="round"/></svg>` }
      }[role] || { badge: "Portal", heading: "Welcome to South Kitch", copy: "Sign in to continue.", perks: [], art: "" };
      const icon = role === "rider" ? "bike" : role === "restaurant" ? "store" : "shield";
      root.innerHTML = `<div class="login login-${role}">
        <section class="login-visual" aria-label="${esc(data.badge)}">
          <div class="visual-brand">${SK.ic("utensils", 42)}<span>South Kitch<small>Food Delivery</small></span></div>
          <div class="visual-copy"><h1>${esc(data.heading)}</h1><p>${esc(data.copy)}</p></div>
          <div class="visual-art">${data.art}</div>
          <div class="visual-benefits">${data.perks.map((p) => `<span>${SK.ic(p[0], 28)}<em>${p[1]}<br>${p[2]}</em></span>`).join("")}</div>
        </section>
        <section class="login-form-side"><div class="lcard">
          <div class="portal-badge">${SK.ic(icon, 22)}${esc(data.badge)}</div>
          <h2>${esc(title)}</h2><p class="sub">${esc(sub)}</p>${body}<div class="alt">${alt}</div>
        </div></section></div>`;
    };
    const on = (id, fn) => { const f = $(id); if (f) f.onsubmit = async (e) => { e.preventDefault(); const b = e.target.querySelector("button.pri"); if (b) b.disabled = true; try { await fn(Object.fromEntries(new FormData(e.target))); } catch (x) { fail(x); if (b) b.disabled = false; } }; };
    const go = (v, extra) => { st.view = v; Object.assign(st, extra || {}); render(); };
    const link = (id, v) => { const a = $(id); if (a) a.onclick = (e) => { e.preventDefault(); go(v, { dev: "", otp: false }); }; };
    const render = () => ({ login, register, forgot, otp })[st.view]();
    function login() {
      // [portal name, placeholder, icon, show Google button]
      const L = { rider: ["Rider", "Mobile Number", "user", true], restaurant: ["Restaurant", "Email / Mobile Number", "mail", true], admin: ["Admin", "Username", "user", false] }[cfg.role] || ["", cfg.idLabel || "Email or mobile number", "user", false];
      const rk = "sk_id_" + cfg.role; let saved = ""; try { saved = localStorage.getItem(rk) || ""; } catch (e) { /* storage unavailable */ }
      const title = L[0] ? L[0] + " Login" : (cfg.title || "Log in");
      const sub = cfg.role === "admin" ? "Welcome back! Please sign in." : (L[0] ? "Welcome back! Please sign in to continue." : (cfg.subtitle || ""));
      page(title, sub,
        `<form id="lf">
          <div class="fi">${SK.ic(L[2], 20)}<input name="identifier" required autocomplete="username" aria-label="${esc(L[1])}" placeholder="${esc(L[1])}" value="${esc(saved)}" ${saved ? "" : "autofocus"}></div>
          <div class="fi">${SK.ic("lock", 20)}<input name="password" type="password" required autocomplete="current-password" aria-label="Password" placeholder="Password"></div>
          ${st.needTotp ? `<div class="fi">${SK.ic("shield", 20)}<input name="totp" inputmode="numeric" maxlength="6" pattern="[0-9]{6}" required autofocus aria-label="Authenticator code" placeholder="6-digit authenticator code"></div>` : ""}
          <div class="rmrow"><label class="chk"><input type="checkbox" name="remember" ${saved ? "checked" : ""}>Remember me</label><a href="#" id="l-fg">Forgot Password?</a></div>
          <button class="pri full lg">Login ${SK.ic("arrow", 18)}</button>
        </form>${L[3] ? `<div class="or"><span>or</span></div><div id="l-gg"></div>` : ""}`,
        `${cfg.register ? `<div class="newacc">New ${esc(L[0] || "user")}? <a href="#" id="l-rg">Register Here</a></div>` : ""}<div class="subl">${cfg.otp ? '<a href="#" id="l-ot">Log in with OTP</a>' : ""}<a href="/">← Customer site</a></div>`);
      link("l-fg", "forgot"); link("l-rg", "register"); link("l-ot", "otp");
      const g = $("l-gg");
      if (g && cfg.role !== "admin") SKG.mount(g, { cls: "gbtn", onCred: (r) => { SK.api("/auth/google", { method: "POST", body: { credential: r.credential, role: cfg.role }, noAuthRedirect: true }).then((j) => done(j.token)).catch((e) => SKG.fail(e && e.message)); } });
      on("lf", async (d) => {
        try { if (d.remember) localStorage.setItem(rk, d.identifier); else localStorage.removeItem(rk); } catch (e) { /* storage unavailable */ }
        try { done((await SK.api("/auth/login", { method: "POST", body: { identifier: d.identifier, password: d.password, role: cfg.role, totp: d.totp }, noAuthRedirect: true })).token); }
        catch (e) {
          if (e.data && e.data.needTotp) { st.needTotp = true; fail(e); render(); return; }
          if ((e.data && e.data.googleOnly) || /google/i.test(e.message || "")) {
            SKG.popup({ icon: "user", title: "This account uses Google", text: "It was created with Google, so it has no password. Use Continue with Google, or choose Forgot Password to create one.", pri: "Forgot Password", onPri: () => go("forgot", { sent: false, dev: "" }), sec: "Cancel" });
            const b = $("lf") && $("lf").querySelector("button.pri"); if (b) b.disabled = false;
            return;
          }
          throw e;
        }
      });
    }
    function register() {
      const f = cfg.registerFields;
      page(cfg.registerTitle || "Create your account", cfg.registerSub || "", `<form id="rf">${f.map((x) => fld(x)).join("")}<label class="chk" style="margin-top:14px;align-items:flex-start"><input type="checkbox" name="consent" required style="margin-top:3px"><span>${CONSENT}</span></label><button class="pri full lg" style="margin-top:16px">Create account</button></form>`,
        `<a href="#" id="l-bk">← Back to log in</a>`);
      link("l-bk", "login");
      on("rf", async (d) => { const b = { role: cfg.role, consent: d.consent === "on" }; f.forEach((x) => { if (d[x.name]) b[x.name] = d[x.name]; }); done((await SK.api("/auth/register", { method: "POST", body: b, noAuthRedirect: true })).token); });
    }
    function forgot() {
      if (!st.sent) page("Reset your password", "We will send a reset code to your email or phone.", `<form id="ff"><label>Email or mobile number</label><input name="identifier" required autofocus><button class="pri full lg" style="margin-top:16px">Send reset code</button></form>`, `<a href="#" id="l-bk">← Back to log in</a>`);
      else page("Enter your reset code", "If the account exists, a code was sent.", `${st.dev ? `<p class="hint" style="margin-bottom:6px">Demo reset code: <b style="color:var(--acc)">${esc(st.dev)}</b></p>` : ""}<form id="ff2"><label>Reset code</label><input name="token" required value="${esc(st.dev)}"><label>New password <span class="mut">(${PWHINT})</span></label><input name="password" type="password" required autocomplete="new-password"><button class="pri full lg" style="margin-top:16px">Set new password</button></form>`, `<a href="#" id="l-bk">← Back to log in</a>`);
      link("l-bk", "login");
      if ($("l-bk")) $("l-bk").onclick = (e) => { e.preventDefault(); go("login", { sent: false, dev: "" }); };
      on("ff", async (d) => { const r = await SK.api("/auth/forgot-password", { method: "POST", body: d }); go("forgot", { sent: true, dev: r.devToken || "" }); });
      on("ff2", async (d) => { await SK.api("/auth/reset-password", { method: "POST", body: d }); SK.toast("Password updated. Please log in."); go("login", { sent: false, dev: "" }); });
    }
    function otp() {
      page("Log in with OTP", "We will send a 6-digit code to your registered mobile number.", st.otp
        ? `<form id="of"><label>OTP sent to ${esc(st.phone)}</label><input name="otp" inputmode="numeric" maxlength="6" required autofocus placeholder="6-digit code">${st.dev ? `<p class="hint" style="margin-top:8px">Demo OTP: <b style="color:var(--acc)">${esc(st.dev)}</b></p>` : ""}<button class="pri full lg" style="margin-top:16px">Verify and log in</button></form>`
        : `<form id="of"><label>Mobile number</label><input name="phone" inputmode="numeric" pattern="[0-9]{10}" required autofocus placeholder="10-digit number"><button class="pri full lg" style="margin-top:16px">Send OTP</button></form>`, `<a href="#" id="l-bk">← Back to log in</a>`);
      link("l-bk", "login");
      on("of", async (d) => { if (!st.otp) { const r = await SK.api("/auth/otp/request", { method: "POST", body: { phone: d.phone, role: cfg.role } }); go("otp", { otp: true, phone: d.phone, dev: r.devOtp || "" }); } else done((await SK.api("/auth/otp/verify", { method: "POST", body: { phone: st.phone, otp: d.otp, role: cfg.role } })).token); });
    }
    render();
  };
  SK.PWHINT = PWHINT; SK.CONSENT = CONSENT;

  // ---------- contact verification (phone / email) ----------
  SK.verifyBlock = (host, me, reload) => {
    const rows = [["phone", "Mobile number", me.phone, me.phoneVerified], ["email", "Email", me.email, me.emailVerified]].filter((r) => r[2]);
    host.innerHTML = rows.map((r) => `<div class="card" style="margin-bottom:10px"><div class="row sp"><div><b>${r[1]}</b><p class="hint">${esc(r[2])}</p></div>${r[3] ? '<span class="badge g">Verified</span>' : `<button class="sm" data-send="${r[0]}">Send code</button>`}</div>${r[3] ? "" : `<form data-ver="${r[0]}" class="row" style="margin-top:10px"><input name="code" inputmode="numeric" maxlength="6" placeholder="6-digit code" style="max-width:180px" required><button class="pri sm">Verify</button><span class="hint" data-dev="${r[0]}"></span></form>`}</div>`).join("") || '<p class="hint">No contact details on this account.</p>';
    host.querySelectorAll("[data-send]").forEach((b) => { b.onclick = () => SK.act(async () => { const r = await SK.api("/auth/verify/request", { method: "POST", body: { channel: b.dataset.send } }); SK.toast("Code sent."); if (r.devCode) host.querySelector(`[data-dev="${b.dataset.send}"]`).innerHTML = `Demo code: <b style="color:var(--acc)">${r.devCode}</b>`; }); });
    host.querySelectorAll("[data-ver]").forEach((f) => { f.onsubmit = (e) => { e.preventDefault(); SK.act(async () => { await SK.api("/auth/verify/confirm", { method: "POST", body: { channel: f.dataset.ver, code: new FormData(f).get("code") } }); SK.toast("Verified."); reload(); }); }; });
  };

  // ---------- security: password, two-factor, sessions ----------
  SK.securityCard = async (el) => {
    const draw = async () => {
      const me = await SK.api("/auth/me");
      el.innerHTML = `<div class="card"><h3>Verification</h3><p class="hint" style="margin-bottom:10px">Verify at least one contact to place orders, go online or be approved.</p><div id="vb"></div></div>
      <div class="card"><h3>Password</h3>${me.hasPassword ? `<form id="pw"><div class="two"><div><label>Current password</label><input name="current" type="password" required autocomplete="current-password"></div><div><label>New password</label><input name="next" type="password" required autocomplete="new-password"><p class="hint">${PWHINT}</p></div></div><button style="margin-top:12px">Change password</button><p class="hint" style="margin-top:6px">Other devices are signed out when you change it.</p></form>` : '<p class="hint">This account has no password yet. Sign out, choose Log in, then Forgot password to create one.</p>'}</div>
      <div class="card"><h3>Two-factor sign-in</h3>${me.totpEnabled ? `<p style="margin-bottom:10px"><span class="badge g">On</span> You need a code from your authenticator app at every login.</p><form id="t-off"><div class="two"><div><label>Password</label><input name="password" type="password" required></div><div><label>Authenticator code</label><input name="code" inputmode="numeric" maxlength="6" required></div></div><button class="dng" style="margin-top:12px">Turn off</button></form>` : `<p class="hint" style="margin-bottom:10px">Adds a second step at login using Google Authenticator, Microsoft Authenticator or Authy.</p><div id="t-box"><button id="t-on" ${me.hasPassword ? "" : "disabled"}>Set up two-factor sign-in</button></div>`}</div>
      <div class="card"><h3>Sessions</h3><p class="hint" style="margin-bottom:10px">Sign out everywhere, for example if you lost a phone.</p><button class="dng" id="la">Log out on all devices</button></div>`;
      SK.verifyBlock($("vb"), me, draw);
      const pw = $("pw"); if (pw) pw.onsubmit = (e) => { e.preventDefault(); SK.act(async () => { await SK.api("/auth/change-password", { method: "POST", body: Object.fromEntries(new FormData(pw)) }); pw.reset(); SK.toast("Password changed."); }); };
      const on = $("t-on"); if (on) on.onclick = () => SK.act(async () => { const r = await SK.api("/auth/2fa/setup", { method: "POST" });
        $("t-box").innerHTML = `<p>1. In your authenticator app choose <b>Enter a setup key</b> and type this key:</p><p style="font:700 18px monospace;letter-spacing:.1em;margin:8px 0;word-break:break-all;color:var(--acc)">${r.secret.match(/.{1,4}/g).join(" ")}</p><p class="hint">Account: ${esc(me.email || me.phone || me.name)} · Type: time-based</p><form id="t-en" style="margin-top:12px"><label>2. Enter the 6-digit code it shows</label><div class="row"><input name="code" inputmode="numeric" maxlength="6" required style="max-width:180px"><button class="pri">Turn on</button></div></form>`;
        $("t-en").onsubmit = (e) => { e.preventDefault(); SK.act(async () => { await SK.api("/auth/2fa/enable", { method: "POST", body: Object.fromEntries(new FormData(e.target)) }); SK.toast("Two-factor sign-in is on."); draw(); }); }; });
      const off = $("t-off"); if (off) off.onsubmit = (e) => { e.preventDefault(); SK.act(async () => { await SK.api("/auth/2fa/disable", { method: "POST", body: Object.fromEntries(new FormData(off)) }); SK.toast("Two-factor sign-in is off."); draw(); }); };
      $("la").onclick = () => { if (confirm("Sign out on every device, including this one?")) SK.act(async () => { await SK.api("/auth/logout-all", { method: "POST" }); SK.clear(); }); };
    };
    await draw();
  };

  // ---------- rider / restaurant application (verify, details, payout, documents, submit) ----------
  const DOCLBL = { ID_PROOF: "ID proof (Aadhaar, PAN, Voter ID or Passport)", DRIVING_LICENCE: "Driving licence", VEHICLE_RC: "Vehicle registration (RC)", PHOTO: "Your photo", BUSINESS_LICENCE: "FSSAI food licence certificate", OWNER_ID: "Owner ID proof", GST_CERTIFICATE: "GST certificate" };
  const PFIELDS = {
    rider: [{ name: "vehicleType", label: "Vehicle", type: "select", required: 1, options: [["BIKE", "Motorbike"], ["SCOOTER", "Scooter"], ["BICYCLE", "Bicycle"], ["CAR", "Car"]] }, { name: "vehicleNumber", label: "Vehicle registration number", required: 1, placeholder: "TN 09 AB 1234", max: 15 }, { name: "licenceNumber", label: "Driving licence number", required: 1, max: 25 },
      { name: "idType", label: "ID type", type: "select", required: 1, options: [["AADHAAR", "Aadhaar"], ["PAN", "PAN"], ["VOTER_ID", "Voter ID"], ["PASSPORT", "Passport"]] }, { name: "idLast4", label: "Last 4 characters of ID number", required: 1, max: 4, hint: "We store only the last 4." }, { name: "serviceArea", label: "Area / city you will deliver in", required: 1, max: 100 }],
    restaurant: [{ name: "businessName", label: "Restaurant name", required: 1, max: 100 }, { name: "cuisine", label: "Cuisine", required: 1, max: 100, placeholder: "South Indian, Biryani" }, { name: "address", label: "Full outlet address", required: 1, max: 200 },
      { name: "fssai", label: "FSSAI licence number", required: 1, max: 14, pattern: "[0-9]{14}", inputmode: "numeric", hint: "14 digits" }, { name: "gst", label: "GST number", max: 15 }],
  };
  SK.openDoc = (id) => SK.act(async () => { const r = await fetch("/api/auth/documents/" + id + "/file", { headers: { Authorization: "Bearer " + tok } }); if (!r.ok) throw new Error("Could not open the document."); const u = URL.createObjectURL(await r.blob()); window.open(u, "_blank", "noopener"); setTimeout(() => URL.revokeObjectURL(u), 60000); });
  SK.applicationView = async (root, me0, cfg) => {
    const draw = async () => {
      const me = await SK.api("/auth/me"); if (me.status === "active") return location.reload();
      const locked = me.status === "pending" && me.submitted, p = me.profile || {}, docs = Object.fromEntries(me.documents.map((d) => [d.type, d]));
      const missing = me.requiredDocs.filter((t) => !docs[t]);
      const ready = !!me.profile && !!me.payout && !missing.length && (me.phoneVerified || me.emailVerified);
      const st = locked ? '<span class="badge y">Under review</span>' : me.status === "rejected" ? '<span class="badge r">Needs changes</span>' : '<span class="badge">Not submitted</span>';
      const stepNo = (n, ok) => `<span class="av" style="width:28px;height:28px;font-size:13px;${ok ? "background:rgba(79,220,142,.2);color:var(--mint)" : ""}">${ok ? "✓" : n}</span>`;
      root.innerHTML = `<div class="login" style="align-items:start"><div style="width:min(760px,100%);margin:0 auto"><div class="row sp" style="margin-bottom:16px"><div class="lbrand" style="margin:0">${SK.ic("chef", 34)}<b>South Kitch</b></div><button class="sm" id="lo">Log out</button></div>
      <div class="card"><div class="row sp"><div><h2>${cfg.role === "rider" ? "Rider application" : "Restaurant application"}</h2><p class="hint">Welcome, ${esc(me.name)}. Complete the steps below. An admin reviews your application before you can start.</p></div>${st}</div>
      ${me.status === "rejected" && me.reviewNote ? `<p style="margin-top:12px;color:var(--red)"><b>Admin note:</b> ${esc(me.reviewNote)}. Fix the issue and submit again.</p>` : ""}
      ${locked ? '<p style="margin-top:12px" class="hint">Your application was submitted. You will be able to log in to the dashboard as soon as it is approved. You can close this page.</p>' : ""}</div>
      <div class="card"><div class="row" style="margin-bottom:10px">${stepNo(1, me.phoneVerified || me.emailVerified)}<h3 style="margin:0">Verify your contact</h3></div><div id="vb"></div></div>
      <div class="card"><div class="row" style="margin-bottom:10px">${stepNo(2, !!me.profile)}<h3 style="margin:0">Your details</h3></div>
        <form id="pf"><div class="two">${PFIELDS[cfg.role].map((f) => fld(f, p)).join("")}</div>
        <h3 style="margin:18px 0 6px">Payout details ${me.payout ? `<span class="badge g">Saved: ${esc(me.payout.label)} ····${esc(me.payout.last4)}</span>` : ""}</h3><p class="hint" style="margin-bottom:6px">Stored encrypted. Used only to pay your earnings.${me.payout ? " Leave blank to keep the saved details." : ""}</p>
        <div class="two">${fld({ plain: 1, name: "method", label: "Payout method", type: "select", options: [["UPI", "UPI"], ["BANK", "Bank account"]] }, {})}${fld({ plain: 1, name: "holder", label: "Account holder name", max: 100 }, {})}${fld({ plain: 1, name: "upiId", label: "UPI ID", placeholder: "name@bank" }, {})}${fld({ plain: 1, name: "accountNumber", label: "Bank account number", inputmode: "numeric", max: 18 }, {})}${fld({ plain: 1, name: "ifsc", label: "IFSC code", max: 11 }, {})}</div>
        ${locked ? "" : '<button class="pri" style="margin-top:14px">Save details</button>'}</form></div>
      <div class="card"><div class="row" style="margin-bottom:10px">${stepNo(3, !missing.length)}<h3 style="margin:0">Documents</h3></div><p class="hint" style="margin-bottom:10px">JPEG, PNG, WebP or PDF, up to 5 MB. Stored privately; only you and the review team can see them.</p>
        ${[...me.requiredDocs.map((t) => [t, 1]), ...me.optionalDocs.map((t) => [t, 0])].map(([t, req]) => { const d = docs[t]; return `<div class="row sp" style="padding:10px 0;border-top:1px solid var(--line)"><div><b>${esc(DOCLBL[t] || t)}</b> ${req ? "" : '<span class="mut">(optional)</span>'}<br>${d ? `${SK.badge(d.status === "PENDING" ? "PENDING" : d.status, d.status.toLowerCase())} <a href="#" data-view="${d.id}" style="color:var(--acc)">View</a> ${d.note ? `<span class="hint">· ${esc(d.note)}</span>` : ""}` : '<span class="hint">Not uploaded</span>'}</div>${locked ? "" : `<label class="sm" style="margin:0"><input type="file" data-doc="${t}" accept="image/jpeg,image/png,image/webp,application/pdf" style="max-width:220px"></label>`}</div>`; }).join("")}</div>
      <div class="card"><div class="row" style="margin-bottom:10px">${stepNo(4, locked)}<h3 style="margin:0">Submit for review</h3></div>
        ${locked ? '<p class="hint">Submitted. Waiting for admin review.</p>' : `<p class="hint" style="margin-bottom:10px">${ready ? "Everything is ready." : "Still needed: " + [!(me.phoneVerified || me.emailVerified) ? "verify contact" : "", !me.profile ? "details" : "", !me.payout ? "payout details" : "", ...missing.map((t) => (DOCLBL[t] || t).toLowerCase())].filter(Boolean).join(", ") + "."}</p><button class="pri lg" id="sb" ${ready ? "" : "disabled"}>Submit application</button>`}</div></div></div>`;
      $("lo").onclick = SK.logout;
      SK.verifyBlock($("vb"), me, draw);
      const sync = () => { const m = root.querySelector('[name=method]'), up = root.querySelector('[name=upiId]'), ac = root.querySelector('[name=accountNumber]'), ifc = root.querySelector('[name=ifsc]'); if (!m) return; const u = m.value === "UPI"; [up, ac, ifc].forEach((x, i) => { x.closest("div").style.display = (i === 0) === u ? "" : "none"; }); }; sync(); const mm = root.querySelector('[name=method]'); if (mm) mm.onchange = sync;
      const pf = $("pf"); if (pf && !locked) pf.onsubmit = (e) => { e.preventDefault(); const d = Object.fromEntries(new FormData(pf)), profile = {}; PFIELDS[cfg.role].forEach((f) => { profile[f.name] = d[f.name]; });
        const body = { profile }; if (d.holder || d.upiId || d.accountNumber || d.ifsc) body.payout = { method: d.method, holder: d.holder, upiId: d.upiId, accountNumber: d.accountNumber, ifsc: d.ifsc }; else if (!me.payout) { SK.toast("Enter your payout details.", 1); return; }
        SK.act(async () => { await SK.api("/auth/application", { method: "PUT", body }); SK.toast("Details saved."); draw(); }); };
      root.querySelectorAll("[data-view]").forEach((a) => { a.onclick = (e) => { e.preventDefault(); SK.openDoc(a.dataset.view); }; });
      root.querySelectorAll("[data-doc]").forEach((i) => { i.onchange = () => { const f = i.files[0]; if (!f) return; if (f.size > 5242880) return SK.toast("File is larger than 5 MB.", 1); SK.act(async () => { const r = await fetch("/api/auth/documents/" + i.dataset.doc, { method: "PUT", headers: { Authorization: "Bearer " + tok, "Content-Type": f.type || "application/octet-stream" }, body: f }); const j = await r.json().catch(() => ({})); if (!r.ok) throw new Error(j.error || "Upload failed."); SK.toast("Uploaded."); draw(); }); }; });
      const sb = $("sb"); if (sb) sb.onclick = () => SK.act(async () => { await SK.api("/auth/application/submit", { method: "POST" }); SK.toast("Application submitted."); draw(); });
    };
    await draw();
    if (!window._applPoll) window._applPoll = setInterval(async () => { try { const m = await SK.api("/auth/me"); if (m.status === "active") location.reload(); } catch (e) { /* ignore */ } }, 8000);
  };

  // Notification bell (restaurant + rider)
  SK.bell = (host) => {
    host.innerHTML = `<button class="bell" id="bellb" aria-label="Notifications">${SK.ic("bell", 20)}<i id="belln" hidden></i></button><div class="pop" id="pop" hidden></div>`;
    const load = async () => { try { const r = await SK.api("/notifications"); const n = $("belln"); n.hidden = !r.unread; n.textContent = r.unread; SK._notes = r.items; } catch (e) { /* ignore */ } };
    $("bellb").onclick = async () => {
      const p = $("pop"); p.hidden = !p.hidden;
      if (!p.hidden) { await load(); p.innerHTML = (SK._notes || []).length ? SK._notes.map((n) => `<div class="it ${n.read ? "" : "un"}">${esc(n.message)}<br><small>${SK.when(n.createdAt)}</small></div>`).join("") : '<div class="it mut">No notifications yet</div>'; await SK.api("/notifications/read", { method: "POST" }).catch(() => {}); $("belln").hidden = true; }
    };
    load(); setInterval(load, 8000);
  };

  // App shell. cfg: {role,title,brandSub,mode:'side'|'mobile',views:[{id,label,icon,render(el,ctx)}],login:{...},bell:true}
  SK.run = (cfg) => {
    SK._cfg = cfg; role = cfg.role; tok = sessionStorage.getItem("sk_" + role) || "";
    document.body.dataset.portal = role;
    const root = $("root");
    const u = SK.me();
    const toLogin = () => {
      sessionStorage.removeItem("sk_" + role); tok = "";
      SK.loginCard({ ...cfg.login, role, root }, (t) => { sessionStorage.setItem("sk_" + role, t); location.reload(); });
    };
    if (!u || u.role !== role || u.exp * 1000 < Date.now()) return toLogin();
    SK.api("/auth/me", { noAuthRedirect: true }).then((me) => {
      if (me.status === "blocked") { SK.toast("This account is suspended.", 1); return toLogin(); }
      if (me.applicant && me.status !== "active") return SK.applicationView(root, me, { role });
      start(u);
    }).catch(() => toLogin());
  };
  function start(u) {
    const cfg = SK._cfg, root = $("root");
    const mobile = cfg.mode === "mobile";
    const nav = cfg.views.map((v) => `<button class="nv" data-v="${v.id}">${SK.ic(v.icon, 20)}<span>${esc(v.label)}</span><span class="cnt" id="cnt-${v.id}" hidden></span></button>`).join("");
    root.innerHTML = mobile
      ? `<div class="mob"><div class="mtop"><div class="row" style="gap:8px;color:var(--acc)">${SK.ic("chef", 28)}<b style="font:700 19px var(--serif);color:var(--ink)">${esc(cfg.title)}</b></div><div class="row"><div style="position:relative" id="bellh"></div><button class="sm" id="lo">Log out</button></div></div><div class="mview" id="view"></div><nav class="mnav">${nav}</nav></div>`
      : `<div class="shell"><aside class="side"><div class="brand">${SK.ic("chef", 34)}<div><b>South Kitch</b><small>${esc(cfg.brandSub)}</small></div></div><nav class="snav">${nav}</nav><div class="sfoot"><span class="av">${SK.ini(u.name)}</span><div class="nm"><b>${esc(u.name || "Account")}</b><span>${esc(u.role)}</span></div><button class="sm" id="lo">Log out</button></div></aside><section class="main"><header class="top"><h1 id="vt"></h1><div class="topr"><div style="position:relative" id="bellh"></div></div></header><div class="view" id="view"></div></section></div>`;
    $("lo").onclick = SK.logout;
    if (cfg.bell) SK.bell($("bellh"));
    const ctx = { me: u, badge: (id, n) => { const c = $("cnt-" + id); if (c) { c.hidden = !n; c.textContent = n; } }, poll: (fn, ms) => { fn().catch(fail); tmr = setInterval(() => fn().catch(() => {}), ms || 3000); }, go: (id) => { location.hash = id; } };
    const show = () => {
      clearInterval(tmr);
      const id = (location.hash || "").slice(1), v = cfg.views.find((x) => x.id === id) || cfg.views[0];
      document.querySelectorAll(".nv").forEach((b) => b.classList.toggle("on", b.dataset.v === v.id));
      const vt = $("vt"); if (vt) vt.textContent = v.label;
      const el = $("view"); el.innerHTML = '<p class="hint">Loading…</p>';
      Promise.resolve(v.render(el, ctx)).catch(fail);
    };
    document.querySelectorAll(".nv").forEach((b) => { b.onclick = () => { if (location.hash === "#" + b.dataset.v) show(); else location.hash = b.dataset.v; }; });
    window.addEventListener("hashchange", show);
    if (cfg.onStart) cfg.onStart(ctx);
    show();
  }
})();
/* South Kitch portals - password show/hide toggle (UI only).
   Wraps every password field with an eye button. No form logic is touched:
   the toggle is a <span role="button">, so it never submits a form and is never
   picked up by button selectors. */
(function () {
  var EYE = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/></svg>';
  var OFF = '<svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9.9 4.24A9.1 9.1 0 0 1 12 5c6.5 0 10 7 10 7a17.6 17.6 0 0 1-3.2 4.2M6.6 6.6A17.7 17.7 0 0 0 2 12s3.5 7 10 7a9.7 9.7 0 0 0 5.4-1.6"/><path d="M14.1 14.1a3 3 0 1 1-4.2-4.2"/><path d="M2 2l20 20"/></svg>';

  function enhance() {
    var list = document.querySelectorAll('input[type="password"]:not([data-pw])');
    for (var i = 0; i < list.length; i++) wrap(list[i]);
  }

  function wrap(inp) {
    inp.setAttribute("data-pw", "1");
    var box = document.createElement("span");
    box.className = "pw";
    inp.parentNode.insertBefore(box, inp);
    box.appendChild(inp);

    var eye = document.createElement("span");
    eye.className = "pw-eye";
    eye.setAttribute("role", "button");
    eye.setAttribute("tabindex", "0");
    eye.setAttribute("aria-label", "Show password");
    eye.setAttribute("aria-pressed", "false");
    eye.innerHTML = EYE;
    box.appendChild(eye);

    function flip() {
      var show = inp.type === "password";
      var s = inp.selectionStart, e = inp.selectionEnd;
      inp.type = show ? "text" : "password";
      eye.innerHTML = show ? OFF : EYE;
      eye.setAttribute("aria-pressed", show ? "true" : "false");
      eye.setAttribute("aria-label", show ? "Hide password" : "Show password");
      inp.focus();
      try { inp.setSelectionRange(s, e); } catch (x) { /* not supported for this type */ }
    }
    eye.addEventListener("mousedown", function (ev) { ev.preventDefault(); });
    eye.addEventListener("click", flip);
    eye.addEventListener("keydown", function (ev) {
      if (ev.key === "Enter" || ev.key === " ") { ev.preventDefault(); flip(); }
    });
  }

  var queued = false;
  function schedule() {
    if (queued) return;
    queued = true;
    requestAnimationFrame(function () { queued = false; enhance(); });
  }

  function init() {
    enhance();
    new MutationObserver(schedule).observe(document.body, { childList: true, subtree: true });
  }
  if (document.body) init(); else document.addEventListener("DOMContentLoaded", init);
})();