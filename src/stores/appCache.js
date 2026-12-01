import { defineStore } from 'pinia';

const TTL = 60 * 1000;                     // data younger than this is not refetched
const PERSIST_MAX_AGE = 24 * 60 * 60 * 1000; // stale data older than this is not shown at all
const STORAGE_PREFIX = 'ssc:';

function currentUserId() {
  try {
    return JSON.parse(localStorage.getItem('user') || 'null')?.id || null;
  } catch {
    return null;
  }
}

function storageKey(key) {
  const uid = currentUserId();
  return uid ? `${STORAGE_PREFIX}${uid}:${key}` : null;
}

function readStored(key) {
  const sk = storageKey(key);
  if (!sk) return null;
  try {
    const entry = JSON.parse(localStorage.getItem(sk) || 'null');
    if (entry && Date.now() - entry.fetchedAt < PERSIST_MAX_AGE) return entry;
  } catch { /* storage unavailable or corrupt — ignore */ }
  return null;
}

function writeStored(key, entry) {
  const sk = storageKey(key);
  if (!sk) return;
  try {
    localStorage.setItem(sk, JSON.stringify(entry));
  } catch { /* quota/private mode — cache stays in memory only */ }
}

function removeStored(predicate) {
  try {
    for (let i = localStorage.length - 1; i >= 0; i--) {
      const k = localStorage.key(i);
      if (k?.startsWith(STORAGE_PREFIX) && predicate(k)) localStorage.removeItem(k);
    }
  } catch { /* ignore */ }
}

/**
 * Stale-while-revalidate cache: views render whatever we have instantly
 * (also across app restarts via localStorage) and refresh in the background.
 */
export const useAppCache = defineStore('appCache', () => {
  const cache = new Map();
  const inflight = new Map();

  function entry(key) {
    let e = cache.get(key);
    if (!e) {
      e = readStored(key);
      if (e) cache.set(key, e);
    }
    return e || null;
  }

  function isFresh(e) {
    return !!e && Date.now() - e.fetchedAt < TTL;
  }

  /** Cached data regardless of age, or null. */
  function peek(key) {
    return entry(key)?.data ?? null;
  }

  function set(key, data) {
    const e = { data, fetchedAt: Date.now() };
    cache.set(key, e);
    writeStored(key, e);
  }

  /** Change cached data in place (e.g. after the user saved something) without a refetch. */
  function update(key, fn) {
    const e = entry(key);
    if (!e) return;
    const next = { data: fn(e.data), fetchedAt: e.fetchedAt };
    cache.set(key, next);
    writeStored(key, next);
  }

  /** Fetch once even if several components ask for the same key at the same time. */
  function fetchFresh(key, fetcher) {
    if (inflight.has(key)) return inflight.get(key);
    const p = fetcher()
      .then(data => { set(key, data); return data; })
      .finally(() => inflight.delete(key));
    inflight.set(key, p);
    return p;
  }

  async function getOrFetch(key, fetcher) {
    const e = entry(key);
    if (isFresh(e)) return e.data;
    return fetchFresh(key, fetcher);
  }

  /**
   * Calls onData with cached data right away (if any), then again with fresh data
   * once it arrives. Only throws if there is nothing at all to show.
   */
  async function swr(key, fetcher, onData) {
    const e = entry(key);
    if (e) onData(e.data);
    if (isFresh(e)) return e.data;
    try {
      const data = await fetchFresh(key, fetcher);
      onData(data);
      return data;
    } catch (err) {
      if (e) return e.data; // keep showing what we have
      throw err;
    }
  }

  /** Marks entries stale: they still render instantly but get refetched on next use. */
  function invalidate(...keyList) {
    keyList.forEach(k => {
      const e = entry(k);
      if (!e) return;
      const stale = { data: e.data, fetchedAt: 0 };
      cache.set(k, stale);
      writeStored(k, stale);
    });
  }

  function invalidatePattern(prefix) {
    for (const [k, e] of cache) {
      if (k.startsWith(prefix)) cache.set(k, { data: e.data, fetchedAt: 0 });
    }
    const uid = currentUserId();
    if (uid) removeStored(k => k.startsWith(`${STORAGE_PREFIX}${uid}:${prefix}`));
  }

  /** All keys currently held in memory that start with prefix. */
  function keys(prefix = '') {
    return [...cache.keys()].filter(k => k.startsWith(prefix));
  }

  function clear() {
    cache.clear();
    inflight.clear();
    removeStored(() => true);
  }

  return { peek, set, update, getOrFetch, swr, invalidate, invalidatePattern, keys, clear };
});
