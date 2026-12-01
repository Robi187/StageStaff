import api from './axios';
import { useAppCache } from '../stores/appCache';

// Shared data loaders — every view goes through the same cache keys,
// so a month loaded in one tab is instantly available in all others.

export const monthKey = (y, m) => `occurrences:${y}-${m}`;

const fetchers = {
  dashboard: async () => (await api.get('/dashboard')).data,
  users: async () => (await api.get('/users')).data,
  month: (y, m) => async () => (await api.get('/occurrences', { params: { year: y, month: m } })).data
};

export function swrDashboard(onData) {
  return useAppCache().swr('dashboard', fetchers.dashboard, onData);
}

export function swrUsers(onData) {
  return useAppCache().swr('users', fetchers.users, onData);
}

export function swrMonth(y, m, onData) {
  return useAppCache().swr(monthKey(y, m), fetchers.month(y, m), onData);
}

/** Warm the cache without rendering anything (e.g. on hover / idle). */
export function prefetchMonth(y, m) {
  return useAppCache().getOrFetch(monthKey(y, m), fetchers.month(y, m)).catch(() => {});
}

/** The 1–2 calendar months a Monday–Sunday week touches, as [year, month] pairs. */
export function monthsOfWeek(monday, sunday) {
  const a = [monday.getFullYear(), monday.getMonth() + 1];
  const b = [sunday.getFullYear(), sunday.getMonth() + 1];
  return a[0] === b[0] && a[1] === b[1] ? [a] : [a, b];
}

export function getWeekBounds(offset) {
  const today = new Date();
  const dow = today.getDay(); // 0=Sun
  const daysToMonday = dow === 0 ? -6 : 1 - dow;
  const monday = new Date(today);
  monday.setDate(today.getDate() + daysToMonday + offset * 7);
  monday.setHours(0, 0, 0, 0);
  const sunday = new Date(monday);
  sunday.setDate(monday.getDate() + 6);
  sunday.setHours(23, 59, 59, 999);
  return { monday, sunday };
}

/** Find an occurrence in any cached month (for instant detail pages). */
export function findCachedOccurrence(id) {
  const cache = useAppCache();
  for (const key of cache.keys('occurrences:')) {
    const occ = cache.peek(key)?.occurrences?.find(o => o.id === id);
    if (occ) return occ;
  }
  return null;
}

/**
 * Reflect the current user's own answer in every cached copy right away,
 * then mark those entries stale so the next visit refreshes in the background.
 */
export function applyMyResponse(occurrenceId, date, user, status, comment) {
  const cache = useAppCache();
  const d = new Date(date);
  const key = monthKey(d.getFullYear(), d.getMonth() + 1);
  const now = new Date().toISOString();

  const patchOcc = occ => {
    if (occ.id !== occurrenceId) return occ;
    const others = (occ.responses || []).filter(r => r.userId !== user.id);
    const prev = (occ.responses || []).find(r => r.userId === user.id);
    const mine = {
      ...(prev || {}),
      id: prev?.id || `local-${occurrenceId}`,
      userId: user.id,
      status,
      comment: comment === undefined ? (prev?.comment ?? null) : comment,
      updatedAt: now,
      user: { id: user.id, name: user.name }
    };
    const responses = [...others, mine];
    return { ...occ, responses, myResponse: mine, _count: { responses: responses.length } };
  };

  const patch = data => data && { ...data, occurrences: data.occurrences.map(patchOcc) };
  cache.update(key, patch);
  cache.update('dashboard', patch);
  cache.invalidate(key, 'dashboard');
}

export function statusLabel(status) {
  if (status === 'JA') return 'Zugesagt';
  if (status === 'NEIN') return 'Abgesagt';
  if (status === 'VIELLEICHT') return 'Wenn möglich frei';
  return 'Offen';
}

export function jaCount(occ) {
  return (occ.responses || []).filter(r => r.status === 'JA').length;
}
