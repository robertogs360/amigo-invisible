// Amigo invisible de Reyes — API (Cloudflare Worker + KV)
//
// Secret FAMILY_JSON (generado por scripts/sorteo.mjs, nunca en el repo):
// { "sessionKey": "...", "members": { "robertohijo": { "name", "email", "salt", "hash", "target" } } }
// KV LISTS: "list:<user>" -> { text, titles: {url: title}, updatedAt }

const PBKDF2_ITER = 100000;
const MAX_TEXT = 6000;
const MAX_LINKS = 25;
const SESSION_DAYS = 90;
const URL_RE = /\bhttps?:\/\/[^\s<>"']+/gi;

export default {
  async fetch(request, env) {
    const cors = corsHeaders(env);
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
    try {
      const url = new URL(request.url);
      const family = JSON.parse(env.FAMILY_JSON || "{}");
      if (!family.members) return json({ error: "La app aún no está configurada." }, 500, cors);

      if (url.pathname === "/login" && request.method === "POST") return await login(request, family, cors);

      const user = await auth(request, family);
      if (!user) return json({ error: "Sesión caducada, vuelve a entrar." }, 401, cors);

      if (url.pathname === "/me" && request.method === "GET") return await me(user, family, env, cors);
      if (url.pathname === "/list" && request.method === "PUT") return await saveList(request, user, env, cors);
      return json({ error: "No encontrado" }, 404, cors);
    } catch (e) {
      return json({ error: "Algo ha fallado en el servidor." }, 500, cors);
    }
  },
};

function corsHeaders(env) {
  return {
    "Access-Control-Allow-Origin": env.ALLOWED_ORIGIN || "*",
    "Access-Control-Allow-Methods": "GET, POST, PUT, OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type, Authorization",
    "Access-Control-Max-Age": "86400",
  };
}

function json(data, status, cors) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { ...cors, "Content-Type": "application/json; charset=utf-8", "Cache-Control": "no-store" },
  });
}

// ---------- auth ----------
const enc = new TextEncoder();
const b64u = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf))).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, "0")).join("");

function findMember(family, login) {
  const l = String(login || "").trim().toLowerCase();
  for (const [id, m] of Object.entries(family.members)) {
    if (id === l || (m.email && m.email.toLowerCase() === l)) return id;
  }
  return null;
}

async function pbkdf2(password, saltHex) {
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const salt = new Uint8Array(saltHex.match(/../g).map((h) => parseInt(h, 16)));
  return hex(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: PBKDF2_ITER }, key, 256));
}

function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let r = 0;
  for (let i = 0; i < a.length; i++) r |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return r === 0;
}

async function hmac(key, data) {
  const k = await crypto.subtle.importKey("raw", enc.encode(key), { name: "HMAC", hash: "SHA-256" }, false, ["sign"]);
  return b64u(await crypto.subtle.sign("HMAC", k, enc.encode(data)));
}

async function login(request, family, cors) {
  const body = await request.json().catch(() => ({}));
  const id = findMember(family, body.user);
  const m = id && family.members[id];
  // calcula el hash aunque el usuario no exista, para no dar pistas por tiempo
  const h = await pbkdf2(String(body.password || ""), m ? m.salt : "00".repeat(16));
  if (!m || !safeEqual(h, m.hash)) return json({ error: "Usuario o contraseña incorrectos." }, 401, cors);
  const payload = b64u(enc.encode(JSON.stringify({ u: id, exp: Date.now() + SESSION_DAYS * 864e5 })));
  const token = payload + "." + (await hmac(family.sessionKey, payload));
  return json({ token, name: m.name }, 200, cors);
}

async function auth(request, family) {
  const t = (request.headers.get("Authorization") || "").replace(/^Bearer\s+/i, "");
  const [payload, sig] = t.split(".");
  if (!payload || !sig) return null;
  if (!safeEqual(sig, await hmac(family.sessionKey, payload))) return null;
  try {
    const p = JSON.parse(atob(payload.replace(/-/g, "+").replace(/_/g, "/")));
    if (p.exp < Date.now() || !family.members[p.u]) return null;
    return p.u;
  } catch {
    return null;
  }
}

// ---------- data ----------
async function getList(env, id) {
  return (await env.LISTS.get("list:" + id, "json")) || { text: "", titles: {}, updatedAt: null };
}

async function me(id, family, env, cors) {
  const m = family.members[id];
  const mine = await getList(env, id);
  let target = null;
  if (m.target && family.members[m.target]) {
    const l = await getList(env, m.target);
    target = { name: family.members[m.target].name, self: m.target === id, ...l };
  }
  return json({ name: m.name, test: !!family.test, mine, target }, 200, cors);
}

async function saveList(request, id, env, cors) {
  const body = await request.json().catch(() => ({}));
  const text = String(body.text || "").slice(0, MAX_TEXT);
  const old = await getList(env, id);
  const urls = [...new Set((text.match(URL_RE) || []).map(cleanUrl))].slice(0, MAX_LINKS);
  const titles = {};
  await Promise.all(
    urls.map(async (u) => {
      titles[u] = old.titles?.[u] || (await fetchTitle(u)) || slugTitle(u);
    })
  );
  const data = { text, titles, updatedAt: new Date().toISOString() };
  await env.LISTS.put("list:" + id, JSON.stringify(data));
  return json({ mine: data }, 200, cors);
}

// ---------- títulos de enlaces ----------
function cleanUrl(u) {
  return u.replace(/[).,;:!?»”'"\]]+$/, "");
}

const GENERIC = /robot|captcha|access denied|acceso denegado|just a moment|attention required|are you a human|forbidden|not found|no encontrad|error|^amazon(\.[a-z.]+)?$|^aliexpress|^iniciar sesi|^sign in|^log ?in/i;

async function fetchTitle(url) {
  try {
    const res = await fetch(url, {
      redirect: "follow",
      signal: AbortSignal.timeout(5000),
      headers: {
        "User-Agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0 Safari/537.36",
        "Accept": "text/html,application/xhtml+xml",
        "Accept-Language": "es-ES,es;q=0.9",
      },
    });
    if (!res.ok || !(res.headers.get("content-type") || "").includes("html")) return null;
    const reader = res.body.getReader();
    let html = "";
    const dec = new TextDecoder();
    while (html.length < 400000) {
      const { done, value } = await reader.read();
      if (done) break;
      html += dec.decode(value, { stream: true });
      if (/<\/head>/i.test(html)) break;
    }
    reader.cancel().catch(() => {});
    const og = html.match(/<meta[^>]+property=["']og:title["'][^>]*content=["']([^"']+)["']/i) ||
      html.match(/<meta[^>]+content=["']([^"']+)["'][^>]*property=["']og:title["']/i);
    const t = html.match(/<title[^>]*>([\s\S]*?)<\/title>/i);
    let title = decodeEntities((og?.[1] || t?.[1] || "").replace(/\s+/g, " ").trim());
    title = tidyTitle(title);
    if (!title || title.length < 4 || GENERIC.test(title)) return null;
    return title.length > 110 ? title.slice(0, 107).trimEnd() + "…" : title;
  } catch {
    return null;
  }
}

function tidyTitle(t) {
  // "Producto : Amazon.es: Electrónica" -> "Producto"
  return t
    .replace(/\s*[:|–-]\s*Amazon\.[a-z.]+.*$/i, "")
    .replace(/^Amazon\.[a-z.]+\s*:\s*/i, "")
    .replace(/\s*[|·]\s*[^|·]{2,40}$/, "")
    .trim();
}

function decodeEntities(s) {
  const named = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " ", ntilde: "ñ", Ntilde: "Ñ", aacute: "á", eacute: "é", iacute: "í", oacute: "ó", uacute: "ú", Aacute: "Á", Eacute: "É", Iacute: "Í", Oacute: "Ó", Uacute: "Ú", uuml: "ü", iexcl: "¡", iquest: "¿", euro: "€" };
  return s
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCodePoint(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCodePoint(+d))
    .replace(/&([a-z]+);/gi, (m, n) => named[n] ?? m);
}

// Si la tienda no deja leer la página, sacamos un título del propio enlace
function slugTitle(url) {
  try {
    const u = new URL(url);
    const segs = u.pathname.split("/").map((s) => decodeURIComponent(s)).filter((s) => /[a-záéíóúñ]{3,}/i.test(s) && /[-_ ]/.test(s));
    const best = segs.sort((a, b) => b.length - a.length)[0];
    if (best) {
      const t = best.replace(/\.(html?|php|aspx?)$/i, "").replace(/[-_+]+/g, " ").replace(/\s+/g, " ").replace(/\s+[a-z]{0,2}\d{5,}$/i, "").trim();
      return (t.charAt(0).toUpperCase() + t.slice(1)).slice(0, 100);
    }
    return null;
  } catch {
    return null;
  }
}
