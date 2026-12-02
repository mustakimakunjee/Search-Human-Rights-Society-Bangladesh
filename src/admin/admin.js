import { SECTIONS } from "./schema.js";

const $ = (s, el = document) => el.querySelector(s);
const FILES = Object.fromEntries(SECTIONS.flatMap((g) => g.files).map((f) => [f.key, f]));

const state = { email: "", cache: {}, current: null, work: null, lang: "en", dirty: false, previews: {} };

/* ---------------- helpers ---------------- */
function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v === undefined || v === null || v === false) continue;
    if (k === "class") el.className = v;
    else if (k.startsWith("on")) el.addEventListener(k.slice(2), v);
    else if (k === "text") el.textContent = v;
    else el.setAttribute(k, v === true ? "" : v);
  }
  for (const kid of kids.flat()) if (kid !== null && kid !== undefined && kid !== false) el.append(kid instanceof Node ? kid : document.createTextNode(kid));
  return el;
}
async function api(path, opts = {}) {
  const res = await fetch(path, {
    method: opts.method || "GET",
    credentials: "same-origin",
    headers: opts.body ? { "content-type": "application/json" } : {},
    body: opts.body ? JSON.stringify(opts.body) : undefined,
  });
  let data = {};
  try { data = await res.json(); } catch {}
  if (res.status === 401 && path !== "/api/login") { showLogin(); throw new Error("unauthorized"); }
  if (!res.ok) { const e = new Error(data.error || `Error ${res.status}`); e.status = res.status; throw e; }
  return data;
}
function toast(msg, isError = false) {
  const t = $("#toast");
  t.textContent = msg;
  t.className = "toast" + (isError ? " is-error" : "");
  t.hidden = false;
  clearTimeout(toast.t);
  toast.t = setTimeout(() => (t.hidden = true), 6000);
}
const clone = (o) => JSON.parse(JSON.stringify(o ?? null));
function setDirty(v) {
  state.dirty = v;
  $("#savebar").hidden = !v;
  $("#save-msg").textContent = v ? "You have unsaved changes · পরিবর্তন সেভ করা হয়নি" : "";
}
window.addEventListener("beforeunload", (e) => { if (state.dirty) { e.preventDefault(); e.returnValue = ""; } });

/* ---------------- views ---------------- */
function show(id) {
  for (const v of ["login-view", "setup-view", "app-view"]) $("#" + v).hidden = v !== id;
}
function showLogin() { show("login-view"); setTimeout(() => $("#email").focus(), 50); }

async function boot() {
  try {
    const res = await fetch("/api/session", { credentials: "same-origin" });
    const data = await res.json().catch(() => ({}));
    if (res.status === 503 || data.configured === false) return show("setup-view");
    if (res.ok) { state.email = data.email; return startApp(); }
    showLogin();
  } catch { showLogin(); }
}

/* ---------------- login ---------------- */
$("#login-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const msg = $("#login-msg");
  const btn = e.target.querySelector("[type=submit]");
  msg.textContent = "";
  btn.disabled = true;
  try {
    const out = await api("/api/login", { method: "POST", body: { email: $("#email").value, password: $("#password").value } });
    state.email = out.email;
    $("#password").value = "";
    startApp();
  } catch (err) {
    msg.textContent = {
      invalid_login: "Wrong email or password. · ইমেইল বা পাসওয়ার্ড ভুল।",
      too_many_attempts: "Too many attempts. Try again in 15 minutes. · অনেকবার চেষ্টা হয়েছে, ১৫ মিনিট পর আবার চেষ্টা করুন।",
      not_configured: "The admin panel is not set up yet.",
    }[err.message] || "Could not log in. Please try again.";
  } finally { btn.disabled = false; }
});
$(".pw-toggle").addEventListener("click", (e) => {
  const i = $("#password"); const showPw = i.type === "password";
  i.type = showPw ? "text" : "password";
  e.target.textContent = showPw ? "Hide" : "Show";
  e.target.setAttribute("aria-label", showPw ? "Hide password" : "Show password");
});

/* ---------------- app shell ---------------- */
function startApp() {
  show("app-view");
  $("#who").textContent = state.email;
  const nav = $("#side-nav");
  nav.replaceChildren(
    h("button", { class: "side-link", type: "button", "data-view": "home", onclick: () => go("home") }, "🏠 Dashboard", h("small", { lang: "bn", text: "ড্যাশবোর্ড" })),
    ...SECTIONS.map((g) => h("div", { class: "side-group" },
      h("p", { class: "side-h", text: g.group }),
      ...g.files.map((f) => h("button", { class: "side-link", type: "button", "data-view": f.key, onclick: () => go(f.key) }, f.label, h("small", { lang: "bn", text: f.bn })))
    ))
  );
  go(location.hash.slice(1) || "home", true);
}
document.addEventListener("click", (e) => {
  const b = e.target.closest("[data-view]");
  if (b && b.closest(".side-foot")) go(b.dataset.view);
});
$("#logout").addEventListener("click", async () => {
  if (state.dirty && !confirm("Discard unsaved changes?")) return;
  await fetch("/api/logout", { method: "POST" }).catch(() => {});
  setDirty(false);
  state.cache = {};
  showLogin();
});
$("#menu-btn").addEventListener("click", () => {
  const open = document.body.classList.toggle("side-open");
  $("#menu-btn").setAttribute("aria-expanded", String(open));
});

async function go(view, initial = false) {
  if (!initial && state.dirty && !confirm("You have unsaved changes. Leave without saving?\nপরিবর্তন সেভ করা হয়নি। তবুও যাবেন?")) return;
  setDirty(false);
  document.body.classList.remove("side-open");
  history.replaceState(null, "", "#" + view);
  document.querySelectorAll("[data-view]").forEach((b) => b.classList.toggle("active", b.dataset.view === view));
  $("#langs").hidden = true;
  if (view === "password") return renderPassword();
  if (!FILES[view]) return renderHome();
  state.current = view;
  const f = FILES[view];
  $("#crumb").textContent = f.i18n ? "Page content · পেজের লেখা" : "Settings · সেটিংস";
  $("#title").textContent = f.label;
  $("#subtitle").replaceChildren(f.view ? h("a", { href: f.view, target: "_blank", rel: "noopener", text: "View on website ↗" }) : "");
  const content = $("#content");
  content.replaceChildren(h("p", { class: "loading", text: "Loading… · লোড হচ্ছে…" }));
  try {
    if (!state.cache[view]) state.cache[view] = await api(`/api/content?file=${view}`);
    state.work = clone(state.cache[view].data);
    renderEditor();
  } catch (err) {
    if (err.message !== "unauthorized") content.replaceChildren(h("p", { class: "msg", text: "Could not load: " + err.message }));
  }
}

/* ---------------- dashboard ---------------- */
function renderHome() {
  state.current = null;
  $("#crumb").textContent = "";
  $("#title").textContent = "Welcome · স্বাগতম";
  $("#subtitle").textContent = "Choose what you want to edit. Changes go live about one minute after you save.";
  $("#content").replaceChildren(
    h("div", { class: "notice" },
      h("strong", { text: "How it works · কীভাবে কাজ করে" }),
      h("p", { lang: "bn", text: "বাম পাশ থেকে একটি পেজ বেছে নিন, English বা বাংলা ট্যাবে লেখা বদলান, তারপর \"Save & publish\" চাপুন। প্রায় ১ মিনিট পর ওয়েবসাইটে পরিবর্তন দেখা যাবে।" })
    ),
    ...SECTIONS.map((g) => h("section", { class: "dash-group" },
      h("h2", { text: g.group }),
      h("div", { class: "dash-grid" }, ...g.files.map((f) =>
        h("button", { class: "dash-card", type: "button", onclick: () => go(f.key) },
          h("strong", { text: f.label }), h("span", { lang: "bn", text: f.bn })
        )))
    ))
  );
}

/* ---------------- editor ---------------- */
function renderEditor() {
  const f = FILES[state.current];
  const langs = $("#langs");
  langs.hidden = !f.i18n;
  langs.querySelectorAll("button").forEach((b) => b.setAttribute("aria-selected", String(b.dataset.lang === state.lang)));
  const target = f.i18n ? (state.work[state.lang] ||= {}) : state.work;
  const form = h("div", { class: "editor", lang: f.i18n ? state.lang : null });
  if (f.i18n && state.lang === "bn") form.append(h("p", { class: "notice small", text: "আপনি বাংলা সংস্করণ এডিট করছেন। কোনো ঘর খালি থাকলে সেখানে ইংরেজি লেখা দেখাবে।" }));
  for (const field of f.fields) form.append(renderField(field, target));
  $("#content").replaceChildren(form);
}
$("#langs").addEventListener("click", (e) => {
  const b = e.target.closest("[data-lang]");
  if (!b || b.dataset.lang === state.lang) return;
  state.lang = b.dataset.lang; // switching tabs keeps unsaved edits (both languages are saved together)
  renderEditor();
});

let uid = 0;
function renderField([key, label, type, opts = {}], obj) {
  const id = "f" + ++uid;
  const wrap = h("div", { class: "field field-" + type });
  const _append = wrap.append.bind(wrap);
  wrap.append = (...kids) => _append(...kids.filter((k) => k !== null && k !== undefined));
  const lab = h("label", { for: id, text: label });
  const hint = opts.hint ? h("p", { class: "hint", text: opts.hint }) : null;
  const change = (v) => { obj[key] = v; setDirty(true); };

  if (type === "string" || type === "url") {
    wrap.append(lab, hint, h("input", { id, type: type === "url" ? "url" : "text", value: obj[key] ?? "", placeholder: type === "url" ? "https://" : "", oninput: (e) => change(e.target.value) }));
  } else if (type === "text") {
    const ta = h("textarea", { id, rows: String(Math.min(10, Math.max(3, Math.ceil(String(obj[key] ?? "").length / 70)))), oninput: (e) => change(e.target.value) });
    ta.value = obj[key] ?? "";
    wrap.append(lab, hint, ta);
  } else if (type === "select") {
    wrap.append(lab, hint, h("select", { id, onchange: (e) => change(e.target.value) },
      ...opts.choices.map((c) => h("option", { value: c, selected: obj[key] === c, text: c }))));
  } else if (type === "image") {
    wrap.append(lab, hint, imageField(id, obj, key, change));
  } else if (type === "strings") {
    if (!Array.isArray(obj[key])) obj[key] = [];
    wrap.append(h("p", { class: "label", text: label }), hint, stringsField(obj[key]));
  } else if (type === "list") {
    if (!Array.isArray(obj[key])) obj[key] = [];
    wrap.append(h("p", { class: "label", text: label }), hint, listField(obj[key], opts.fields));
  }
  return wrap;
}

function imageField(id, obj, key, change) {
  const box = h("div", { class: "image-field" });
  const draw = () => {
    const v = obj[key] || "";
    const src = state.previews[v] || v;
    const fileInput = h("input", { type: "file", accept: "image/jpeg,image/png,image/webp,image/gif", hidden: true, onchange: (e) => upload(e.target.files[0]) });
    box.replaceChildren(
      v ? h("img", { src, alt: "" }) : h("div", { class: "img-empty", text: "No image · ছবি নেই" }),
      h("div", { class: "img-actions" },
        h("input", { id, type: "text", value: v, placeholder: "/assets/uploads/…", oninput: (e) => change(e.target.value) }),
        h("div", { class: "row" },
          h("button", { class: "btn btn-small", type: "button", onclick: () => fileInput.click() }, "Upload image · ছবি আপলোড"),
          v ? h("button", { class: "btn btn-small btn-ghost", type: "button", onclick: () => { change(""); draw(); } }, "Remove") : null
        ),
        fileInput
      )
    );
  };
  async function upload(file) {
    if (!file) return;
    if (file.size > 3 * 1024 * 1024) return toast("Image is larger than 3 MB. Please use a smaller image.", true);
    toast("Uploading… · আপলোড হচ্ছে…");
    try {
      const data = await new Promise((res, rej) => { const r = new FileReader(); r.onload = () => res(String(r.result).split(",")[1]); r.onerror = rej; r.readAsDataURL(file); });
      const out = await api("/api/upload", { method: "POST", body: { name: file.name, type: file.type, data } });
      state.previews[out.path] = URL.createObjectURL(file);
      change(out.path);
      draw();
      toast("Image uploaded. Press “Save & publish” to use it. · ছবি আপলোড হয়েছে, এখন সেভ করুন।");
    } catch (err) { toast("Upload failed: " + err.message, true); }
  }
  draw();
  return box;
}

function stringsField(arr) {
  const box = h("div", { class: "list" });
  const draw = () => box.replaceChildren(
    ...arr.map((v, i) => h("div", { class: "list-row" },
      h("input", { type: "text", value: v, "aria-label": `Item ${i + 1}`, oninput: (e) => { arr[i] = e.target.value; setDirty(true); } }),
      itemButtons(arr, i, draw))),
    h("button", { class: "btn btn-small btn-add", type: "button", onclick: () => { arr.push(""); setDirty(true); draw(); } }, "+ Add · যোগ করুন")
  );
  draw();
  return box;
}

function listField(arr, fields) {
  const box = h("div", { class: "list" });
  const draw = () => box.replaceChildren(
    ...arr.map((it, i) => {
      const title = it[fields.find((f) => f[2] === "string")?.[0]] || `Item ${i + 1}`;
      const d = h("details", { class: "list-item", open: !it.__collapsed && arr.length <= 1 ? true : null });
      d.append(
        h("summary", {}, h("span", { class: "num", text: String(i + 1) }), h("span", { class: "sum-title", text: title }), itemButtons(arr, i, draw)),
        h("div", { class: "list-body" }, ...fields.map((f) => renderField(f, it)))
      );
      return d;
    }),
    h("button", { class: "btn btn-small btn-add", type: "button", onclick: () => {
      const blank = Object.fromEntries(fields.map(([k, , t, o]) => [k, t === "select" ? o.choices[0] : ""]));
      arr.push(blank); setDirty(true); draw();
      const last = box.querySelectorAll(".list-item"); if (last.length) { last[last.length - 1].open = true; last[last.length - 1].querySelector("input,textarea,select")?.focus(); }
    } }, "+ Add item · নতুন যোগ করুন")
  );
  draw();
  return box;
}

function itemButtons(arr, i, draw) {
  const stop = (fn) => (e) => { e.preventDefault(); e.stopPropagation(); fn(); setDirty(true); draw(); };
  return h("span", { class: "item-btns" },
    h("button", { type: "button", title: "Move up", "aria-label": "Move up", disabled: i === 0, onclick: stop(() => arr.splice(i - 1, 0, arr.splice(i, 1)[0])) }, "↑"),
    h("button", { type: "button", title: "Move down", "aria-label": "Move down", disabled: i === arr.length - 1, onclick: stop(() => arr.splice(i + 1, 0, arr.splice(i, 1)[0])) }, "↓"),
    h("button", { type: "button", title: "Delete", "aria-label": "Delete", class: "del", onclick: (e) => { e.preventDefault(); e.stopPropagation(); if (confirm("Delete this item? · এটি মুছে ফেলবেন?")) { arr.splice(i, 1); setDirty(true); draw(); } } }, "✕")
  );
}

/* ---------------- save ---------------- */
$("#save").addEventListener("click", async () => {
  const key = state.current;
  if (!key) return;
  const btn = $("#save");
  btn.disabled = true;
  $("#save-msg").textContent = "Saving… · সেভ হচ্ছে…";
  try {
    const out = await api("/api/content", { method: "PUT", body: { file: key, data: state.work, sha: state.cache[key].sha } });
    state.cache[key] = { data: clone(state.work), sha: out.sha };
    setDirty(false);
    toast("Saved! The website will update in about 1 minute. · সেভ হয়েছে! প্রায় ১ মিনিটে সাইটে দেখা যাবে।");
  } catch (err) {
    if (err.message === "conflict") {
      $("#save-msg").textContent = "This page was changed elsewhere. Copy your text, reload the page and try again.";
    } else if (err.message !== "unauthorized") {
      $("#save-msg").textContent = "Save failed: " + err.message;
    }
  } finally { btn.disabled = false; }
});
$("#discard").addEventListener("click", () => {
  if (!confirm("Discard your changes? · পরিবর্তন বাতিল করবেন?")) return;
  state.work = clone(state.cache[state.current].data);
  setDirty(false);
  renderEditor();
});

/* ---------------- password ---------------- */
function renderPassword() {
  state.current = null;
  $("#crumb").textContent = "Account · অ্যাকাউন্ট";
  $("#title").textContent = "Change password · পাসওয়ার্ড পরিবর্তন";
  $("#subtitle").textContent = "Use at least 10 characters. A short sentence is easy to remember and hard to guess.";
  const msg = h("p", { class: "msg", role: "status" });
  const field = (id, label, type, ac, value = "") => h("div", { class: "field" }, h("label", { for: id, text: label }), h("input", { id, type, autocomplete: ac, value, required: true }));
  const form = h("form", { class: "editor narrow", onsubmit: async (e) => {
    e.preventDefault();
    msg.className = "msg";
    const cur = $("#pw-cur").value, n1 = $("#pw-new").value, n2 = $("#pw-new2").value, email = $("#pw-email").value;
    if (n1.length < 10) return (msg.textContent = "New password must be at least 10 characters. · নতুন পাসওয়ার্ড কমপক্ষে ১০ অক্ষরের হতে হবে।");
    if (n1 !== n2) return (msg.textContent = "The new passwords do not match. · দুটি নতুন পাসওয়ার্ড মেলেনি।");
    try {
      const out = await api("/api/password", { method: "POST", body: { current: cur, next: n1, email } });
      state.email = out.email; $("#who").textContent = out.email;
      form.reset(); $("#pw-email").value = out.email;
      msg.className = "msg ok";
      msg.textContent = "Password changed. Use the new password next time you log in. · পাসওয়ার্ড পরিবর্তন হয়েছে।";
    } catch (err) {
      msg.textContent = err.message === "wrong_password" ? "Current password is wrong. · বর্তমান পাসওয়ার্ড ভুল।" : "Could not change password: " + err.message;
    }
  } },
    field("pw-email", "Login email · লগইন ইমেইল", "email", "username", state.email),
    field("pw-cur", "Current password · বর্তমান পাসওয়ার্ড", "password", "current-password"),
    field("pw-new", "New password · নতুন পাসওয়ার্ড", "password", "new-password"),
    field("pw-new2", "Repeat new password · আবার লিখুন", "password", "new-password"),
    h("button", { class: "btn btn-primary", type: "submit" }, "Change password · পরিবর্তন করুন"),
    msg
  );
  $("#content").replaceChildren(form);
}

boot();
