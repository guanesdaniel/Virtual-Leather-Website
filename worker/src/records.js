// Records that anyone visiting the shop can cause, before they pay: a saved design (design:<ref>), an open Stripe
// checkout (checkout:<session>), an open PayPal checkout (ppcheckout:<order>) and a checkout left unpaid (cart:...).
//
// They live in the Stats Durable Object's SQLite storage (stats.js, table rec), not in the KV namespace. The free plan
// allows 100,000 SQLite row writes a day but only 1,000 KV writes, so even a flood of fake carts can't use up the KV
// writes that paid orders, the order log and the review emails need, and the checkout needs no daily cap.
//
// Records saved in KV before this change (designs keep 30 days, unpaid carts 60) are still read from there.

const stub = (env) => env.STATS.get(env.STATS.idFromName('all'));

export function records(env) {
  if (!env.STATS) {
    return {
      get: (key) => env.DESIGNS.get(key, 'json'),
      put: (key, value, ttl) => env.DESIGNS.put(key, JSON.stringify(value), { expirationTtl: ttl }),
      delete: (key) => env.DESIGNS.delete(key),
      latest: (prefix, n) => kvLatest(env, prefix, n)
    };
  }
  return {
    async get(key) {
      const v = await stub(env).recGet(key);
      return v != null ? JSON.parse(v) : env.DESIGNS.get(key, 'json');
    },
    // ttl in seconds, as KV's expirationTtl.
    put: (key, value, ttl) => stub(env).recPut(key, JSON.stringify(value), Date.now() + ttl * 1000),
    // Only here: an old KV copy is left to expire by itself (a KV delete would be a KV write).
    delete: (key) => stub(env).recDelete(key),
    // The newest n records whose key starts with prefix (keys that sort by time), from here and from KV.
    async latest(prefix, n) {
      const [mine, old] = await Promise.all([stub(env).recLatest(prefix, n), kvLatestKeys(env, prefix, n)]);
      const byKey = new Map(mine.map((r) => [r.k, JSON.parse(r.v)]));
      const keys = [...new Set([...byKey.keys(), ...old])].sort().reverse().slice(0, n);
      return (await Promise.all(keys.map((k) => byKey.has(k) ? byKey.get(k) : env.DESIGNS.get(k, 'json')))).filter(Boolean);
    }
  };
}

async function kvLatestKeys(env, prefix, n) {
  const list = await env.DESIGNS.list({ prefix, limit: 1000 });
  return list.keys.map((k) => k.name).sort().reverse().slice(0, n);
}
async function kvLatest(env, prefix, n) {
  const names = await kvLatestKeys(env, prefix, n);
  return (await Promise.all(names.map((k) => env.DESIGNS.get(k, 'json')))).filter(Boolean);
}
