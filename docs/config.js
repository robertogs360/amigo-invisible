// Dirección del Worker (API). En local usa wrangler dev.
window.CONFIG = {
  API_URL: ["localhost", "127.0.0.1"].includes(location.hostname)
    ? "http://localhost:8787"
    : "https://amigo-invisible-reyes.robertoenelbeat.workers.dev",
};
