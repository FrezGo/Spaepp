// Bremse gegen Durchprobieren (Passwörter, Registrierungs- und Einladungscodes).
// Gezählt werden nur Fehlversuche; nach zu vielen in einem Zeitfenster antwortet der Server
// mit 429, bis das Fenster abgelaufen ist. Liegt nur im Speicher: ein Neustart setzt alles zurück.

export function createFailureLimiter({ max, windowMs, now = () => Date.now() }) {
  const hits = new Map(); // key -> { count, resetAt }

  function entry(key) {
    const e = hits.get(key);
    if (e && e.resetAt > now()) return e;
    hits.delete(key);
    return null;
  }

  return {
    /** Sekunden bis zum nächsten erlaubten Versuch, oder 0 wenn erlaubt. */
    blockedFor(key) {
      const e = entry(key);
      if (!e || e.count < max) return 0;
      return Math.max(1, Math.ceil((e.resetAt - now()) / 1000));
    },
    fail(key) {
      const e = entry(key);
      if (e) e.count += 1;
      else hits.set(key, { count: 1, resetAt: now() + windowMs });
      // Aufräumen, damit die Map nicht endlos wächst
      if (hits.size > 10_000) for (const k of hits.keys()) if (!entry(k)) hits.delete(k);
    },
    reset(key) {
      hits.delete(key);
    },
  };
}

/** Echte Absender-IP: hinter dem Cloudflare-Tunnel steht sie in CF-Connecting-IP. */
export function clientIp(req) {
  const cf = req.headers['cf-connecting-ip'];
  return typeof cf === 'string' && cf ? cf : req.ip;
}
