/* Member portal: login, registration, profile, ID card and card verification. */
(() => {
  const root = document.getElementById("member-app");
  const cfgEl = document.getElementById("member-config");
  if (!root || !cfgEl) return;
  const cfg = JSON.parse(cfgEl.textContent);
  const T = cfg.t;
  const BLOOD = ["A+", "A-", "B+", "B-", "AB+", "AB-", "O+", "O-"];
  const GENDERS = ["Male", "Female", "Other"];
  const state = { member: null, photo: "", code: "", tab: "profile", cardLang: cfg.lang };

  /* ---------- helpers ---------- */
  function h(tag, attrs = {}, ...kids) {
    const el = document.createElement(tag);
    for (const [k, v] of Object.entries(attrs)) {
      if (v === undefined || v === null || v === false) continue;
      if (k === "class") el.className = v;
      else if (k === "text") el.textContent = v;
      else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? "" : v);
    }
    for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) el.append(kid instanceof Node ? kid : document.createTextNode(kid));
    return el;
  }
  const errText = (code) => T.errors[code] || T.errors.generic;
  async function api(path, opts = {}) {
    const res = await fetch(path, {
      method: opts.method || "GET", credentials: "same-origin",
      headers: opts.body ? { "content-type": "application/json" } : {},
      body: opts.body ? JSON.stringify(opts.body) : undefined,
    });
    let data = {};
    try { data = await res.json(); } catch {}
    if (!res.ok) { const e = new Error(data.error || "generic"); e.status = res.status; e.data = data; throw e; }
    return data;
  }
  const bnDigits = (s, lang) => lang === "bn" ? String(s ?? "").replace(/[0-9]/g, (d) => "০১২৩৪৫৬৭৮৯"[d]) : String(s ?? "");
  const fmtDate = (iso, lang = cfg.lang) => {
    if (!iso) return "";
    const [y, m, d] = String(iso).slice(0, 10).split("-");
    return bnDigits(d && m ? `${d}-${m}-${y}` : iso, lang);
  };
  let uid = 0;
  function field(label, input, hint) {
    const target = input.matches("input,select,textarea") ? input : input.querySelector("input");
    const id = target.id || (target.id = "mf" + ++uid);
    return h("div", { class: "field" }, h("label", { for: id, text: label }), hint ? h("p", { class: "hint", text: hint }) : null, input);
  }
  function pwInput(attrs) {
    const input = h("input", { type: "password", ...attrs });
    const btn = h("button", { type: "button", class: "pw-toggle", text: T.show, onclick: () => {
      const show = input.type === "password"; input.type = show ? "text" : "password"; btn.textContent = show ? T.hide : T.show;
    } });
    const wrap = h("div", { class: "pw-wrap" }, input, btn);
    return { wrap, input };
  }
  function status(el, msg, ok = false) { el.textContent = msg || ""; el.className = "form-status" + (ok ? "" : " is-error"); }
  function busy(btn, on) { btn.disabled = on; btn.classList.toggle("is-busy", on); }

  /* ---------- photo: crop to 3:4 and shrink ---------- */
  function readPhoto(file) {
    return new Promise((resolve, reject) => {
      if (!file || !/^image\//.test(file.type)) return reject(new Error("bad_photo"));
      const img = new Image();
      img.onload = () => {
        const W = 360, H = 480, r = W / H;
        let sw = img.naturalWidth, sh = img.naturalHeight, sx = 0, sy = 0;
        if (sw / sh > r) { const nw = sh * r; sx = (sw - nw) / 2; sw = nw; } else { const nh = sw / r; sy = Math.max(0, (sh - nh) * 0.35); sh = nh; }
        const c = document.createElement("canvas"); c.width = W; c.height = H;
        const ctx = c.getContext("2d"); ctx.fillStyle = "#fff"; ctx.fillRect(0, 0, W, H);
        ctx.drawImage(img, sx, sy, sw, sh, 0, 0, W, H);
        URL.revokeObjectURL(img.src);
        resolve(c.toDataURL("image/jpeg", 0.86));
      };
      img.onerror = () => reject(new Error("bad_photo"));
      img.src = URL.createObjectURL(file);
    });
  }
  function photoPicker(initial, onChange) {
    let value = initial || "";
    const box = h("div", { class: "photo-picker" });
    const input = h("input", { type: "file", accept: "image/*", hidden: true, onchange: async (e) => {
      try { value = await readPhoto(e.target.files[0]); onChange(value); draw(); } catch (err) { alert(errText(err.message)); }
      e.target.value = "";
    } });
    const draw = () => box.replaceChildren(
      value ? h("img", { src: value, alt: "", class: "photo-preview" }) : h("div", { class: "photo-preview photo-empty", "aria-hidden": "true" }, h("span", { text: "👤" })),
      h("div", { class: "photo-actions" },
        h("button", { type: "button", class: "btn btn-outline btn-sm", onclick: () => input.click(), text: T.choose_photo }),
        value ? h("button", { type: "button", class: "btn-link", onclick: () => { value = ""; onChange(""); draw(); }, text: T.remove_photo }) : null,
        h("p", { class: "hint", text: T.photo_hint })),
      input);
    draw();
    return box;
  }

  /* ---------- boot ---------- */
  async function boot() {
    if (root.dataset.mode === "verify") return renderVerify();
    try {
      const d = await api("/api/member?a=me");
      Object.assign(state, { member: d.member, photo: d.photo, code: d.verify_code });
      renderDash();
    } catch (e) {
      if (e.status === 503) return root.replaceChildren(h("div", { class: "member-card-box notice-box", text: T.setup }));
      renderAuth(location.hash === "#register" ? "register" : "login");
    }
  }

  /* ---------- login / register ---------- */
  function renderAuth(which) {
    const tabs = h("div", { class: "seg", role: "tablist" },
      ...[["login", T.login_tab], ["register", T.register_tab]].map(([k, label]) =>
        h("button", { type: "button", role: "tab", "aria-selected": String(k === which), class: k === which ? "on" : "", onclick: () => { history.replaceState(null, "", k === "register" ? "#register" : location.pathname); renderAuth(k); }, text: label })));
    const body = which === "login" ? loginForm() : registerForm();
    root.replaceChildren(h("div", { class: "auth-shell panel" },
      h("div", { class: "auth-brand" }, h("img", { src: `/assets/img/logo-${cfg.lang}-176.webp`, alt: "", width: 72, height: 72 }), h("p", { text: cfg.org[cfg.lang] })),
      tabs, body));
  }
  function loginForm() {
    const login = h("input", { type: "text", autocomplete: "username", inputmode: "email", required: true });
    const pw = pwInput({ id: "m-login-pw", autocomplete: "current-password", required: true });
    const msg = h("p", { class: "form-status", role: "alert" });
    const btn = h("button", { class: "btn btn-green btn-lg", type: "submit", text: T.login_btn });
    return h("form", { class: "form", novalidate: true, onsubmit: async (e) => {
      e.preventDefault(); status(msg, ""); busy(btn, true);
      try {
        await api("/api/member?a=login", { method: "POST", body: { login: login.value, password: pw.input.value } });
        await boot();
      } catch (err) { status(msg, errText(err.message)); } finally { busy(btn, false); }
    } }, field(T.login_id, login), field(T.password, pw.wrap), btn, msg, h("p", { class: "hint", text: T.forgot }));
  }
  function registerForm() {
    const v = { photo: "" };
    const inp = (k, type = "text", extra = {}) => (v[k] = h("input", { type, ...extra }));
    const pw = pwInput({ id: "m-reg-pw", autocomplete: "new-password", required: true, minlength: 8 });
    const agree = h("input", { type: "checkbox", id: "m-agree" });
    const msg = h("p", { class: "form-status", role: "alert" });
    const btn = h("button", { class: "btn btn-red btn-lg", type: "submit", text: T.register_btn });
    return h("form", { class: "form", novalidate: true, onsubmit: async (e) => {
      e.preventDefault(); status(msg, "");
      if (!agree.checked) return status(msg, errText("agree"));
      busy(btn, true);
      try {
        await api("/api/member?a=register", { method: "POST", body: {
          name: v.name.value, name_bn: v.name_bn.value, phone: v.phone.value, email: v.email.value,
          password: pw.input.value, district: v.district.value, photo: v.photo,
        } });
        state.tab = "profile";
        await boot();
      } catch (err) { status(msg, errText(err.message)); } finally { busy(btn, false); }
    } },
      h("p", { class: "muted", text: T.reg_intro }),
      h("div", { class: "field-row" }, field(T.name, inp("name", "text", { autocomplete: "name", required: true })), field(T.name_bn, inp("name_bn", "text", { lang: "bn" }))),
      h("div", { class: "field-row" }, field(T.phone, inp("phone", "tel", { autocomplete: "tel", inputmode: "tel", required: true }), T.phone_hint), field(T.email, inp("email", "email", { autocomplete: "email" }))),
      h("div", { class: "field-row" }, field(T.new_password, pw.wrap, T.password_hint), field(T.district, inp("district", "text", { autocomplete: "address-level2" }))),
      h("div", { class: "field" }, h("span", { class: "label", text: T.photo }), photoPicker("", (p) => (v.photo = p))),
      h("label", { class: "check", for: "m-agree" }, agree, h("span", { text: T.agree })),
      btn, msg);
  }

  /* ---------- dashboard ---------- */
  function renderDash() {
    const m = state.member;
    const name = (cfg.lang === "bn" && m.name_bn) || m.name;
    const badge = h("span", { class: `badge badge-${m.status}`, text: T["status_" + m.status] || m.status });
    const tabs = [["profile", T.tab_profile], ["card", T.tab_card], ["password", T.tab_password]];
    const head = h("div", { class: "dash-head panel" },
      state.photo ? h("img", { class: "dash-photo", src: state.photo, alt: "" }) : h("div", { class: "dash-photo photo-empty", "aria-hidden": "true" }, "👤"),
      h("div", { class: "dash-who" }, h("p", { class: "muted", text: T.hello }), h("h2", { class: "h3", text: name }),
        h("p", { class: "dash-meta" }, badge, m.member_no ? h("span", { class: "mono", text: m.member_no }) : null)),
      h("button", { type: "button", class: "btn btn-outline btn-sm", text: T.logout, onclick: async () => {
        await fetch("/api/member?a=logout", { method: "POST" }).catch(() => {}); state.member = null; renderAuth("login");
      } }));
    const nav = h("div", { class: "seg seg-wide", role: "tablist" }, ...tabs.map(([k, label]) =>
      h("button", { type: "button", role: "tab", "aria-selected": String(k === state.tab), class: k === state.tab ? "on" : "", text: label, onclick: () => { state.tab = k; renderDash(); } })));
    const note = m.status === "pending" ? h("div", { class: "notice-box", text: T.pending_note })
      : m.status === "suspended" ? h("div", { class: "notice-box is-error", text: T.suspended_note }) : null;
    const body = state.tab === "card" ? cardView() : state.tab === "password" ? passwordView() : profileView();
    root.replaceChildren(...[head, note, nav, body].filter(Boolean));
  }

  function profileView() {
    const m = state.member;
    const draft = { photo: undefined };
    const inputs = {};
    const text = (k, label, type = "text", extra = {}) => field(label, (inputs[k] = h("input", { type, value: m[k] || "", ...extra })));
    const select = (k, label, values, labels = values) => field(label, (inputs[k] = h("select", {},
      h("option", { value: "", text: "—" }), ...values.map((val, i) => h("option", { value: val, selected: m[k] === val, text: labels[i] })))));
    const addr = h("textarea", { rows: 3 }); addr.value = m.address || ""; inputs.address = addr;
    const msg = h("p", { class: "form-status", role: "status" });
    const btn = h("button", { class: "btn btn-green btn-lg", type: "submit", text: T.save });
    const ro = (label, value) => h("div", { class: "ro" }, h("span", { text: label }), h("strong", { text: value || T.not_set }));
    const orgName = (k) => (cfg.lang === "bn" && m[k + "_bn"]) || m[k];
    return h("div", { class: "dash-grid" },
      h("form", { class: "form panel", novalidate: true, onsubmit: async (e) => {
        e.preventDefault(); status(msg, ""); busy(btn, true);
        const body = Object.fromEntries(Object.entries(inputs).map(([k, el]) => [k, el.value]));
        if (draft.photo !== undefined) body.photo = draft.photo;
        try {
          const out = await api("/api/member?a=me", { method: "PUT", body });
          state.member = out.member; if (draft.photo !== undefined) state.photo = draft.photo;
          renderDash(); const s = root.querySelector(".form-status"); if (s) status(s, T.saved, true);
        } catch (err) { status(msg, errText(err.message)); } finally { busy(btn, false); }
      } },
        h("h3", { class: "h3", text: T.personal }),
        h("div", { class: "field" }, h("span", { class: "label", text: T.photo }), photoPicker(state.photo, (p) => (draft.photo = p))),
        h("div", { class: "field-row" }, text("name", T.name), text("name_bn", T.name_bn, "text", { lang: "bn" })),
        h("div", { class: "field-row" }, text("father", T.father), text("mother", T.mother)),
        h("div", { class: "field-row" }, text("dob", T.dob, "date"), select("gender", T.gender, GENDERS, T.genders)),
        h("div", { class: "field-row" }, select("blood", T.blood, BLOOD), text("nid", T.nid, "text", { inputmode: "numeric" })),
        h("div", { class: "field-row" }, h("div", { class: "field" }, h("label", { text: T.phone }), h("input", { type: "tel", value: m.phone, readonly: true, disabled: true })), text("email", T.email, "email")),
        h("div", { class: "field-row" }, text("occupation", T.occupation), text("emergency", T.emergency, "tel")),
        h("div", { class: "field-row" }, text("district", T.district), text("upazila", T.upazila)),
        field(T.address, addr),
        btn, msg),
      h("aside", { class: "panel org-panel" },
        h("h3", { class: "h3", text: T.org }),
        ro(T.status, T["status_" + m.status]),
        ro(T.member_no, m.member_no),
        ro(T.designation, orgName("designation")),
        ro(T.committee, orgName("committee")),
        ro(T.joined, fmtDate(m.joined)),
        ro(T.valid_until, fmtDate(m.valid_until)),
        h("p", { class: "hint", text: T.org_note })));
  }

  function passwordView() {
    const cur = pwInput({ id: "m-pw-cur", autocomplete: "current-password" });
    const n1 = pwInput({ id: "m-pw-new", autocomplete: "new-password" });
    const n2 = pwInput({ id: "m-pw-new2", autocomplete: "new-password" });
    const msg = h("p", { class: "form-status", role: "status" });
    const btn = h("button", { class: "btn btn-green", type: "submit", text: T.change_password });
    const form = h("form", { class: "form panel narrow", novalidate: true, onsubmit: async (e) => {
      e.preventDefault(); status(msg, "");
      if (n1.input.value !== n2.input.value) return status(msg, errText("mismatch"));
      busy(btn, true);
      try {
        await api("/api/member?a=password", { method: "POST", body: { current: cur.input.value, next: n1.input.value } });
        form.reset(); status(msg, T.password_changed, true);
      } catch (err) { status(msg, errText(err.message)); } finally { busy(btn, false); }
    } }, field(T.current_password, cur.wrap), field(T.new_password, n1.wrap, T.password_hint), field(T.repeat_password, n2.wrap), btn, msg);
    return form;
  }

  /* ---------- ID card ---------- */
  function cardView() {
    const m = state.member;
    if (m.status !== "active" || !m.member_no) return h("div", { class: "panel notice-box", text: T.card_pending });
    const wrap = h("div", { class: "panel card-view" });
    const front = h("canvas", { class: "id-canvas", "aria-label": T.card_title + " (front)" });
    const back = h("canvas", { class: "id-canvas", "aria-label": T.card_title + " (back)" });
    const langSeg = h("div", { class: "seg seg-sm", role: "group", "aria-label": T.card_lang },
      ...[["bn", "বাংলা"], ["en", "English"]].map(([k, label]) => h("button", { type: "button", class: k === state.cardLang ? "on" : "", "aria-pressed": String(k === state.cardLang), text: label, onclick: () => { state.cardLang = k; renderDash(); } })));
    const dl = (canvas, side) => () => {
      const a = h("a", { href: canvas.toDataURL("image/png"), download: `${m.member_no}-${side}.png` });
      document.body.append(a); a.click(); a.remove();
    };
    const print = () => {
      const area = h("div", { id: "card-print" }, h("img", { src: front.toDataURL("image/png"), alt: "" }), h("img", { src: back.toDataURL("image/png"), alt: "" }));
      document.body.append(area); document.body.classList.add("printing-card");
      const done = () => { document.body.classList.remove("printing-card"); area.remove(); window.removeEventListener("afterprint", done); };
      window.addEventListener("afterprint", done);
      setTimeout(() => window.print(), 150);
    };
    wrap.append(...[
      h("div", { class: "card-toolbar" }, h("h3", { class: "h3", text: T.card_title }), langSeg),
      !state.photo ? h("p", { class: "notice-box", text: T.card_need_photo }) : null,
      h("div", { class: "card-pair" }, front, back),
      h("div", { class: "card-actions" },
        h("button", { type: "button", class: "btn btn-green", text: T.download_front, onclick: dl(front, "front") }),
        h("button", { type: "button", class: "btn btn-green", text: T.download_back, onclick: dl(back, "back") }),
        h("button", { type: "button", class: "btn btn-outline", text: T.download_pdf, onclick: print }))].filter(Boolean));
    drawCard(front, back, state.cardLang).catch((e) => console.error(e));
    return wrap;
  }

  const loadImg = (src) => new Promise((res) => { if (!src) return res(null); const i = new Image(); i.onload = () => res(i); i.onerror = () => res(null); i.src = src; });

  async function drawCard(front, back, lang) {
    const L = lang === "bn" ? cfg.t_bn : cfg.t_en;
    const m = state.member;
    const sans = lang === "bn" ? '"Hind Siliguri", "Noto Sans Bengali", sans-serif' : '"Inter", system-ui, sans-serif';
    const serif = lang === "bn" ? '"Noto Serif Bengali", "Hind Siliguri", serif' : '"Fraunces", Georgia, serif';
    try { await Promise.all([`700 20px ${sans}`, `600 20px ${sans}`, `400 20px ${sans}`, `700 20px ${serif}`].map((f) => document.fonts.load(f, lang === "bn" ? "অআ" : "Aa"))); } catch {}
    const [logo, photo] = await Promise.all([loadImg(`/assets/img/logo-${lang}.png`), loadImg(state.photo)]);
    const W = 638, H = 1011, S = 2;
    const G9 = "#06301c", G7 = "#00663a", R6 = "#d71920", INK = "#111a15", MUTED = "#5b6a62";
    const nameOf = (k) => (lang === "bn" && m[k + "_bn"]) || m[k] || "";
    const org = cfg.org[lang];

    function setup(c) {
      c.width = W * S; c.height = H * S;
      const x = c.getContext("2d"); x.scale(S, S); x.textBaseline = "alphabetic"; return x;
    }
    function wrapText(x, text, cx, y, maxW, lh, maxLines = 2) {
      const words = String(text).split(/\s+/); const lines = []; let line = "";
      for (const w of words) { const t = line ? line + " " + w : w; if (x.measureText(t).width > maxW && line) { lines.push(line); line = w; } else line = t; }
      if (line) lines.push(line);
      lines.slice(0, maxLines).forEach((l, i) => x.fillText(l, cx, y + i * lh));
      return Math.min(lines.length, maxLines) * lh;
    }
    function fit(x, text, weight, size, font, maxW) {
      let s = size; do { x.font = `${weight} ${s}px ${font}`; s -= 1; } while (x.measureText(text).width > maxW && s > 12);
    }
    function rr(x, X, Y, w, hh, r) { x.beginPath(); x.roundRect(X, Y, w, hh, r); }
    function header(x, tall) {
      const hh = tall ? 300 : 170;
      const g = x.createLinearGradient(0, 0, W, hh); g.addColorStop(0, G9); g.addColorStop(1, G7);
      x.fillStyle = g; x.fillRect(0, 0, W, hh);
      // soft rings for texture
      x.strokeStyle = "rgba(255,255,255,.06)"; x.lineWidth = 2;
      for (let r = 60; r < 420; r += 40) { x.beginPath(); x.arc(W + 20, -40, r, 0, Math.PI * 2); x.stroke(); }
      x.fillStyle = R6; x.fillRect(0, hh, W, 8);
      return hh;
    }
    function footer(x) {
      x.fillStyle = G9; x.fillRect(0, H - 54, W, 54); x.fillStyle = R6; x.fillRect(0, H - 60, W, 6);
      x.fillStyle = "rgba(255,255,255,.85)"; x.textAlign = "center"; x.font = `500 17px ${sans}`;
      x.fillText((cfg.site || location.origin).replace(/^https?:\/\//, ""), W / 2, H - 21);
    }
    function logoAt(x, cx, cy, r) {
      x.save(); x.beginPath(); x.arc(cx, cy, r + 6, 0, Math.PI * 2); x.fillStyle = "#fff"; x.shadowColor = "rgba(0,0,0,.25)"; x.shadowBlur = 16; x.fill(); x.restore();
      if (logo) { x.save(); x.beginPath(); x.arc(cx, cy, r, 0, Math.PI * 2); x.clip(); x.drawImage(logo, cx - r, cy - r, r * 2, r * 2); x.restore(); }
    }

    /* front */
    let x = setup(front);
    x.fillStyle = "#fff"; x.fillRect(0, 0, W, H);
    const hh = header(x, true);
    logoAt(x, W / 2, 92, 62);
    x.fillStyle = "#fff"; x.textAlign = "center";
    fit(x, org, 700, lang === "bn" ? 30 : 27, serif, W - 60);
    x.fillText(org, W / 2, 202);
    x.font = `700 ${lang === "bn" ? 19 : 15}px ${sans}`; x.fillStyle = "#ffd9db";
    if (lang !== "bn") x.letterSpacing = "3px";
    x.fillText(L.card_member, W / 2, 246);
    x.letterSpacing = "0px";
    // photo
    const pw = 230, ph = 300, px = (W - pw) / 2, py = hh + 34;
    x.save(); rr(x, px - 6, py - 6, pw + 12, ph + 12, 22); x.fillStyle = "#fff"; x.shadowColor = "rgba(6,48,28,.25)"; x.shadowBlur = 18; x.fill(); x.restore();
    x.save(); rr(x, px, py, pw, ph, 16); x.clip();
    if (photo) x.drawImage(photo, px, py, pw, ph); else { x.fillStyle = "#e3f1e8"; x.fillRect(px, py, pw, ph); x.fillStyle = "#9fb8a9"; x.font = `400 120px ${sans}`; x.fillText("👤", W / 2, py + ph / 2 + 40); }
    x.restore();
    x.strokeStyle = G7; x.lineWidth = 4; rr(x, px - 6, py - 6, pw + 12, ph + 12, 22); x.stroke();
    // name + role
    let y = py + ph + 62;
    x.fillStyle = G9; fit(x, nameOf("name"), 700, lang === "bn" ? 36 : 32, sans, W - 70); x.fillText(nameOf("name"), W / 2, y);
    y += 40;
    if (nameOf("designation")) { x.fillStyle = R6; fit(x, nameOf("designation"), 600, 24, sans, W - 70); x.fillText(nameOf("designation"), W / 2, y); y += 32; }
    if (nameOf("committee")) { x.fillStyle = MUTED; x.font = `500 19px ${sans}`; y += wrapText(x, nameOf("committee"), W / 2, y, W - 90, 26, 2); }
    // info rows
    const rows = [[L.member_no, m.member_no], [L.blood, m.blood], [L.valid_until, fmtDate(m.valid_until, lang)]].filter((r) => r[1]);
    let ry = Math.max(y + 14, 790);
    x.save(); rr(x, 50, ry - 4, W - 100, rows.length * 42 + 16, 14); x.fillStyle = "#f3f7f4"; x.fill(); x.restore();
    ry += 34;
    for (const [k, v] of rows) {
      x.textAlign = "left"; x.fillStyle = MUTED; x.font = `500 19px ${sans}`; x.fillText(k, 72, ry);
      x.textAlign = "right"; x.fillStyle = INK; x.font = `700 21px ${sans}`; x.fillText(v, W - 72, ry);
      ry += 42;
    }
    footer(x);

    /* back */
    x = setup(back);
    x.fillStyle = "#fff"; x.fillRect(0, 0, W, H);
    const bh = header(x, false);
    logoAt(x, 92, bh / 2, 52);
    x.fillStyle = "#fff"; x.textAlign = "left";
    fit(x, org, 700, lang === "bn" ? 25 : 22, serif, W - 190);
    wrapText(x, org, 168, bh / 2 - 4, W - 190, 32, 2);
    // watermark
    if (logo) { x.save(); x.globalAlpha = 0.06; x.drawImage(logo, W / 2 - 220, 330, 440, 440); x.restore(); }
    const info = [
      [L.member_no, m.member_no], [L.father, m.father], [L.phone.replace(/\s*\(.*\)/, ""), bnDigits(m.phone, lang)],
      [L.address, [m.address, m.upazila, m.district].filter(Boolean).join(", ")], [L.emergency, bnDigits(m.emergency, lang)],
      [L.joined, fmtDate(m.joined, lang)],
    ].filter((r) => r[1]);
    let by = bh + 64;
    for (const [k, v] of info) {
      x.textAlign = "left"; x.fillStyle = MUTED; x.font = `600 18px ${sans}`; x.fillText(k, 56, by);
      x.fillStyle = INK; x.font = `600 24px ${sans}`;
      by += wrapText(x, v, 56, by + 34, W - 112, 30, 2) + 38;
      x.strokeStyle = "#e6ebe7"; x.lineWidth = 1; x.beginPath(); x.moveTo(56, by - 26); x.lineTo(W - 56, by - 26); x.stroke();
    }
    // signature
    const sy = 760;
    x.strokeStyle = "#9aa79f"; x.lineWidth = 1.5; x.beginPath(); x.moveTo(W - 290, sy); x.lineTo(W - 56, sy); x.stroke();
    x.textAlign = "center"; x.fillStyle = MUTED; x.font = `500 17px ${sans}`; x.fillText(L.card_signature, W - 173, sy + 26);
    // return note
    x.textAlign = "left"; x.fillStyle = INK; x.font = `400 16px ${sans}`;
    const contact = [bnDigits(cfg.phone, lang), cfg.address[lang]].filter(Boolean).join(" · ");
    wrapText(x, L.card_found + (contact ? ": " + contact : lang === "bn" ? "।" : "."), 56, 822, W - 112, 22, 2);
    // verification box
    x.save(); rr(x, 40, 860, W - 80, 80, 14); x.fillStyle = "#eef5f0"; x.fill(); x.restore();
    const vurl = `${(cfg.site || location.origin).replace(/^https?:\/\//, "")}/member/verify/`;
    x.fillStyle = G7; fit(x, `${L.card_verify}: ${vurl}`, 600, 16, sans, W - 112); x.fillText(`${L.card_verify}: ${vurl}`, 56, 892);
    x.fillStyle = INK; x.font = `700 18px ${sans}`; x.fillText(`${L.member_no}: ${m.member_no}   ${L.card_code}: ${state.code}`, 56, 922);
    footer(x);
  }

  /* ---------- public verification page ---------- */
  function renderVerify() {
    const q = new URLSearchParams(location.search);
    const id = h("input", { type: "text", value: q.get("id") || "", autocomplete: "off", required: true, class: "mono" });
    const code = h("input", { type: "text", value: q.get("code") || "", autocomplete: "off", required: true, class: "mono" });
    const out = h("div", { class: "verify-out", "aria-live": "polite" });
    const btn = h("button", { class: "btn btn-green", type: "submit", text: T.verify_btn });
    const run = async () => {
      out.replaceChildren(); busy(btn, true);
      try {
        const d = await api(`/api/member?a=verify&id=${encodeURIComponent(id.value)}&code=${encodeURIComponent(code.value)}`);
        const nm = (k) => (cfg.lang === "bn" && d[k + "_bn"]) || d[k] || "";
        out.replaceChildren(h("div", { class: "notice-box " + (d.valid ? "is-ok" : "is-error") },
          h("strong", { text: d.valid ? "✓ " + T.verify_valid : "⚠ " + T.verify_inactive }),
          h("dl", { class: "verify-dl" },
            h("dt", { text: T.member_no }), h("dd", { class: "mono", text: d.member_no }),
            h("dt", { text: T.name }), h("dd", { text: nm("name") }),
            nm("designation") ? [h("dt", { text: T.designation }), h("dd", { text: nm("designation") })] : null,
            nm("committee") ? [h("dt", { text: T.committee }), h("dd", { text: nm("committee") })] : null,
            h("dt", { text: T.status }), h("dd", { text: T["status_" + d.status] || d.status }),
            d.valid_until ? [h("dt", { text: T.valid_until }), h("dd", { text: fmtDate(d.valid_until) })] : null)));
      } catch (err) {
        out.replaceChildren(h("div", { class: "notice-box is-error", text: err.status === 404 ? T.verify_invalid : errText(err.message) }));
      } finally { busy(btn, false); }
    };
    root.replaceChildren(h("form", { class: "form panel narrow", novalidate: true, onsubmit: (e) => { e.preventDefault(); run(); } },
      h("div", { class: "field-row" }, field(T.verify_id, id), field(T.verify_code, code)), btn, out));
    if (id.value && code.value) run();
  }

  boot();
})();
