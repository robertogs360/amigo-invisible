(() => {
  const API = window.CONFIG.API_URL;
  const $ = (s) => document.querySelector(s);
  const TOKEN_KEY = "ai-reyes-token";

  // ---------- Reyes Magos (SVG) ----------
  function king({ x, robe, trim, skin, beard, gift, ribbon, beardShape }) {
    const beardPath = beardShape === "short"
      ? "M30 84 Q50 108 70 84 Q62 94 50 94 Q38 94 30 84Z"
      : "M27 80 Q50 132 73 80 Q63 94 50 94 Q37 94 27 80Z";
    return `
    <g transform="translate(${x} 0)">
      <path d="M18 196 Q20 118 50 104 Q80 118 82 196Z" fill="${robe}"/>
      <path d="M18 196 Q20 186 50 184 Q80 186 82 196Z" fill="${trim}"/>
      <path d="M50 104 L50 196" stroke="${trim}" stroke-width="5" opacity=".9"/>
      <circle cx="50" cy="76" r="27" fill="${skin}"/>
      <path d="${beardPath}" fill="${beard}"/>
      <path d="M40 87 Q50 82 60 87" stroke="${beard === "#ffffff" ? "#e6e6e6" : beard}" stroke-width="5" fill="none" stroke-linecap="round"/>
      <circle cx="41" cy="73" r="3.4" fill="#2b1d14"/><circle cx="59" cy="73" r="3.4" fill="#2b1d14"/>
      <circle cx="42.2" cy="71.8" r="1.1" fill="#fff"/><circle cx="60.2" cy="71.8" r="1.1" fill="#fff"/>
      <ellipse cx="34" cy="82" rx="5" ry="3" fill="#ff7d8f" opacity=".55"/>
      <ellipse cx="66" cy="82" rx="5" ry="3" fill="#ff7d8f" opacity=".55"/>
      <g class="crown">
        <path d="M27 56 L28 28 L39 42 L50 20 L61 42 L72 28 L73 56Z" fill="#ffd34d" stroke="#e8a92a" stroke-width="2" stroke-linejoin="round"/>
        <circle cx="50" cy="20" r="3.5" fill="#ffd34d" stroke="#e8a92a" stroke-width="1.5"/>
        <circle cx="50" cy="46" r="4" fill="#e2504c"/><circle cx="37" cy="49" r="3" fill="#3aa0e0"/><circle cx="63" cy="49" r="3" fill="#3fb37f"/>
      </g>
      <g class="present">
        <rect x="34" y="128" width="32" height="26" rx="4" fill="${gift}"/>
        <rect x="47.5" y="128" width="5" height="26" fill="${ribbon}"/>
        <rect x="34" y="137" width="32" height="5" fill="${ribbon}"/>
        <ellipse cx="44" cy="126" rx="6" ry="4" fill="${ribbon}" transform="rotate(-25 44 126)"/>
        <ellipse cx="56" cy="126" rx="6" ry="4" fill="${ribbon}" transform="rotate(25 56 126)"/>
        <circle cx="31" cy="144" r="6" fill="${skin}"/><circle cx="69" cy="144" r="6" fill="${skin}"/>
      </g>
    </g>`;
  }

  const KINGS_SVG = `
  <svg viewBox="0 0 330 200" role="img" aria-label="Melchor, Gaspar y Baltasar con sus regalos">
    <g class="k k1">${king({ x: 0, robe: "#e2504c", trim: "#ffd34d", skin: "#ffd9bf", beard: "#ffffff", gift: "#3fb37f", ribbon: "#ffd34d" })}</g>
    <g class="k k2">${king({ x: 115, robe: "#2f8f6b", trim: "#ffd34d", skin: "#f8cfae", beard: "#9a5a2c", gift: "#e2504c", ribbon: "#fff3d6" })}</g>
    <g class="k k3">${king({ x: 230, robe: "#7a4cc2", trim: "#ffd34d", skin: "#8a5a3c", beard: "#2b1d14", gift: "#3aa0e0", ribbon: "#ffd34d", beardShape: "short" })}</g>
  </svg>
  <div class="kings-names"><span>Melchor</span><span>Gaspar</span><span>Baltasar</span></div>`;
  document.querySelectorAll("[data-kings]").forEach((el) => (el.innerHTML = KINGS_SVG));

  // ---------- estrellas y nieve ----------
  const stars = $(".stars");
  for (let i = 0; i < 70; i++) {
    const s = document.createElement("i");
    s.style.left = Math.random() * 100 + "%";
    s.style.top = Math.random() * 100 + "%";
    s.style.animationDelay = Math.random() * 4 + "s";
    s.style.transform = `scale(${0.4 + Math.random()})`;
    stars.appendChild(s);
  }
  const snow = $(".snow");
  for (let i = 0; i < 28; i++) {
    const f = document.createElement("i");
    f.textContent = Math.random() < 0.25 ? "✦" : "❄";
    f.style.left = Math.random() * 100 + "%";
    f.style.animationDuration = 9 + Math.random() * 12 + "s";
    f.style.animationDelay = -Math.random() * 20 + "s";
    f.style.fontSize = 8 + Math.random() * 12 + "px";
    snow.appendChild(f);
  }

  // ---------- API ----------
  async function api(path, opts = {}) {
    const token = localStorage.getItem(TOKEN_KEY);
    const res = await fetch(API + path, {
      ...opts,
      headers: { "Content-Type": "application/json", ...(token ? { Authorization: "Bearer " + token } : {}) },
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const e = new Error(data.error || "No se ha podido conectar.");
      e.status = res.status;
      throw e;
    }
    return data;
  }

  // ---------- listas ----------
  const URL_RE = /\bhttps?:\/\/[^\s<>"']+/gi;
  const cleanUrl = (u) => u.replace(/[).,;:!?»”'"\]]+$/, "");

  function slugTitle(url) {
    try {
      const u = new URL(url);
      const segs = u.pathname.split("/").map((s) => { try { return decodeURIComponent(s); } catch { return s; } })
        .filter((s) => /[a-záéíóúñ]{3,}/i.test(s) && /[-_ ]/.test(s));
      const best = segs.sort((a, b) => b.length - a.length)[0];
      if (!best) return null;
      const t = best.replace(/\.(html?|php|aspx?)$/i, "").replace(/[-_+]+/g, " ").replace(/\s+/g, " ").replace(/\s+[a-z]{0,2}\d{5,}$/i, "").trim();
      return t.charAt(0).toUpperCase() + t.slice(1);
    } catch { return null; }
  }
  const host = (url) => { try { return new URL(url).hostname.replace(/^www\./, ""); } catch { return url; } };

  function linkChip(url, titles) {
    const a = document.createElement("a");
    a.className = "chip";
    a.href = url;
    a.target = "_blank";
    a.rel = "noopener noreferrer";
    const t = document.createElement("span");
    t.className = "chip-title";
    t.textContent = titles?.[url] || slugTitle(url) || "Ver en la tienda";
    const h = document.createElement("span");
    h.className = "chip-host";
    h.textContent = "🔗 " + host(url);
    a.append(t, h);
    return a;
  }

  function renderList(el, text, titles, emptyMsg) {
    el.innerHTML = "";
    const lines = (text || "").split(/\r?\n/).map((l) => l.replace(/^\s*([-*•·]|\d+[.)])\s+/, "").trim()).filter(Boolean);
    if (!lines.length) {
      const li = document.createElement("li");
      li.className = "empty";
      li.textContent = emptyMsg;
      el.appendChild(li);
      return;
    }
    for (const line of lines) {
      const li = document.createElement("li");
      const urls = [...line.matchAll(URL_RE)].map((m) => cleanUrl(m[0]));
      const words = line.replace(URL_RE, " ").replace(/\s+/g, " ").replace(/^[\s).,;:!?»”'"\]]+/, "").trim();
      if (words) li.append(document.createTextNode(words));
      urls.forEach((u) => li.append(linkChip(u, titles)));
      el.appendChild(li);
    }
  }

  const fmtDate = (iso) => iso ? new Date(iso).toLocaleString("es-ES", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }) : "";

  // ---------- vistas ----------
  function show(view) {
    $("#loading").hidden = true;
    $("#login-view").hidden = view !== "login";
    $("#app-view").hidden = view !== "app";
  }

  let saved = "";
  let myTitles = {};
  function renderMine(mine) {
    saved = mine.text || "";
    myTitles = mine.titles || {};
    $("#my-text").value = saved;
    renderList($("#my-list"), saved, mine.titles, "Todavía no has escrito nada. ¡Los Reyes esperan tu carta!");
    $("#save-status").textContent = mine.updatedAt ? "Guardada el " + fmtDate(mine.updatedAt) : "";
  }

  async function loadApp() {
    const d = await api("/me");
    $("#me-name").textContent = d.name;
    $("#test-banner").hidden = !d.test;
    const t = d.target;
    $("#target-name").textContent = t ? t.name : "¡Aún no hay sorteo!";
    $("#target-name-2").textContent = t ? t.name : "tu amigo invisible";
    renderList($("#target-list"), t?.text, t?.titles, t ? `${t.name} todavía no ha escrito su carta. ¡Vuelve en unos días!` : "");
    $("#target-updated").textContent = t?.updatedAt ? "Actualizada el " + fmtDate(t.updatedAt) : "";
    renderMine(d.mine);
    show("app");
    const reveal = $("#reveal");
    reveal.classList.remove("open");
    requestAnimationFrame(() => setTimeout(() => reveal.classList.add("open"), 250));
  }

  $("#login-form").addEventListener("submit", async (e) => {
    e.preventDefault();
    const f = e.target;
    const btn = f.querySelector("button");
    $("#login-error").textContent = "";
    btn.disabled = true;
    btn.textContent = "Abriendo el palacio…";
    try {
      const { token } = await api("/login", {
        method: "POST",
        body: JSON.stringify({ user: f.user.value, password: f.password.value.trim().toLowerCase() }),
      });
      localStorage.setItem(TOKEN_KEY, token);
      f.reset();
      await loadApp();
    } catch (err) {
      $("#login-error").textContent = err.message;
    } finally {
      btn.disabled = false;
      btn.textContent = "Entrar ✨";
    }
  });

  $("#logout").addEventListener("click", () => {
    localStorage.removeItem(TOKEN_KEY);
    show("login");
  });

  const status = $("#save-status");
  $("#my-text").addEventListener("input", (e) => {
    const dirty = e.target.value !== saved;
    status.textContent = dirty ? "Sin guardar…" : "";
    status.classList.toggle("dirty", dirty);
    renderList($("#my-list"), e.target.value, myTitles, "Todavía no has escrito nada. ¡Los Reyes esperan tu carta!");
  });
  $("#my-text").addEventListener("keydown", (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) $("#save").click();
  });

  $("#save").addEventListener("click", async () => {
    const btn = $("#save");
    btn.disabled = true;
    status.classList.remove("dirty");
    status.textContent = "Los camellos llevan tu carta… 🐪";
    try {
      const { mine } = await api("/list", { method: "PUT", body: JSON.stringify({ text: $("#my-text").value }) });
      renderMine(mine);
      status.textContent = "¡Carta entregada! ✨ " + fmtDate(mine.updatedAt);
    } catch (err) {
      status.textContent = err.message;
      status.classList.add("dirty");
      if (err.status === 401) show("login");
    } finally {
      btn.disabled = false;
    }
  });

  window.addEventListener("beforeunload", (e) => {
    if (!$("#app-view").hidden && $("#my-text").value !== saved) e.preventDefault();
  });

  // ---------- arranque ----------
  if (localStorage.getItem(TOKEN_KEY)) {
    loadApp().catch((err) => {
      if (err.status === 401) localStorage.removeItem(TOKEN_KEY);
      show("login");
    });
  } else {
    show("login");
  }
})();
