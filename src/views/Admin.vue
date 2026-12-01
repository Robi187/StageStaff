<template>
  <div>
    <Navbar />
    <div class="page-container--wide">

      <div class="tabs">
        <button
          v-for="tab in tabs" :key="tab.id"
          class="tab-btn" :class="{ 'tab-btn--active': activeTab === tab.id }"
          @click="activeTab = tab.id"
        >{{ tab.label }}</button>
      </div>

      <!-- Tab 1: SCHICHTEN -->
      <div v-if="activeTab === 'schichten'" class="tab-content">
        <div v-if="!loadingShifts" class="low-ja-widget" :class="lowJaOccs.length === 0 ? 'low-ja-widget--ok' : ''">
          <div class="low-ja-header">
            <span class="low-ja-dot"></span>
            <span class="low-ja-title">DIESE WOCHE</span>
            <span v-if="lowJaOccs.length > 0" class="low-ja-badge">{{ lowJaOccs.length }} zu wenig</span>
            <span v-else class="low-ja-badge low-ja-badge--ok">Alle besetzt</span>
          </div>
          <div v-if="lowJaOccs.length > 0" class="low-ja-list">
            <button
              v-for="occ in lowJaOccs"
              :key="occ.id"
              class="low-ja-item"
              @click="openOcc(occ.id)"
            >
              <span class="low-ja-date">{{ formatDate(occ.date) }}</span>
              <span class="low-ja-shift">{{ occ.shift.title }}</span>
              <span class="low-ja-count" :class="jaCount(occ) === 0 ? 'count-zero' : 'count-low'">
                {{ jaCount(occ) }}/{{ totalStaff }}
              </span>
            </button>
          </div>
        </div>

        <div class="week-nav">
          <button class="week-arrow" @click="prevWeek">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="15 18 9 12 15 6"/>
            </svg>
          </button>
          <span class="week-label">{{ weekLabel }}</span>
          <button class="week-arrow" @click="nextWeek">
            <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="9 18 15 12 9 6"/>
            </svg>
          </button>
        </div>

        <div class="section-header">
          <span class="section-title">ALLE SCHICHTEN</span>
          <button class="btn-outline btn-add" @click="showCreateModal = true">+ SCHICHT</button>
        </div>

        <div v-if="loadingShifts && sortedWeekOccs.length === 0" class="shift-list" aria-busy="true">
          <div v-for="n in 3" :key="n" class="skeleton" style="height: 56px"></div>
        </div>
        <div v-else-if="shiftsError" class="error-box">{{ shiftsError }}</div>
        <div v-else-if="sortedWeekOccs.length === 0" class="empty-state">Keine Termine in dieser Woche.</div>
        <div v-else class="shift-list">
          <button
            v-for="occ in sortedWeekOccs"
            :key="occ.id"
            type="button"
            class="occ-flat-row"
            :class="{ 'occ-flat-row--cancelled': occ.cancelled }"
            @click="openOcc(occ.id)"
          >
            <div class="occ-flat-main">
              <span class="occ-flat-title">{{ occ.shift.title }}</span>
              <span class="occ-flat-date">{{ formatDate(occ.date) }}</span>
              <span v-if="occ.cancelled" class="tag tag--cancelled">Abgesagt</span>
            </div>
            <span
              v-if="!occ.cancelled"
              class="occ-flat-count"
              :class="jaCount(occ) === 0 ? 'count-zero' : jaCount(occ) < totalStaff ? 'count-low' : 'count-ok'"
              :title="`${jaCount(occ)} von ${totalStaff} haben zugesagt`"
            >{{ jaCount(occ) }}/{{ totalStaff }}</span>
            <svg class="occ-flat-chevron" width="14" height="14" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <polyline points="9 18 15 12 9 6"/>
            </svg>
          </button>
        </div>
      </div>

      <!-- Tab 2: ANTWORTEN -->
      <div v-if="activeTab === 'antworten'" class="tab-content">
        <AntwortenTab />
      </div>

      <!-- Tab 3: KALENDER -->
      <div v-if="activeTab === 'kalender'" class="tab-content">
        <KalenderTab />
      </div>

      <!-- Tab 4: BENUTZER -->
      <div v-if="activeTab === 'benutzer'" class="tab-content">
        <div class="invite-card card">
          <div class="invite-header">
            <h3 class="invite-title">EINLADUNGSLINK ERSTELLEN</h3>
            <p class="invite-desc">Gültig 7 Tage, einmalig verwendbar:</p>
          </div>
          <div class="invite-url-row">
            <input type="text" :value="inviteUrl" readonly class="invite-input" placeholder="Noch kein Link generiert" aria-label="Einladungslink" @focus="$event.target.select()" />
            <button class="btn-copy btn-outline" @click="copyInviteUrl" :disabled="!inviteUrl">
              {{ copied ? '✓ Kopiert' : 'KOPIEREN' }}
            </button>
          </div>
          <div v-if="inviteError" class="error-box invite-error">{{ inviteError }}</div>
          <button class="btn-generate btn-outline" @click="generateInvite" :disabled="generatingLink">
            {{ generatingLink ? 'Generiere…' : 'NEUEN LINK GENERIEREN' }}
          </button>
        </div>

        <div class="users-section">
          <div class="users-header">
            <span class="section-title">{{ users.length }} ACCOUNT{{ users.length !== 1 ? 'S' : '' }}</span>
          </div>
          <div v-if="userActionError" class="error-box invite-error">{{ userActionError }}</div>
          <div v-if="loadingUsers" class="user-list" aria-busy="true">
            <div v-for="n in 4" :key="n" class="skeleton" style="height: 66px"></div>
          </div>
          <div v-else-if="usersError" class="error-box">{{ usersError }}</div>
          <div v-else-if="users.length === 0" class="empty-state">Noch keine Mitarbeiter – erstelle oben einen Einladungslink.</div>
          <div v-else class="user-list">
            <div v-for="user in users" :key="user.id" class="user-item">
              <div class="user-avatar-lg">{{ user.name[0] }}</div>
              <div class="user-meta">
                <div class="user-name-row">
                  <span class="user-name">{{ user.name }}</span>
                  <span class="role-badge" :class="user.role === 'ADMIN' ? 'role-badge--admin' : 'role-badge--staff'">
                    {{ user.role }}
                  </span>
                </div>
                <div class="user-email">{{ user.email }}</div>
              </div>
              <div v-if="user.role !== 'ADMIN'" class="user-actions">
                <button class="btn-delete-user" :disabled="deletingUserId === user.id" @click="deleteUser(user)">
                  {{ deletingUserId === user.id ? '…' : 'LÖSCHEN' }}
                </button>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>

    <!-- Create Shift Modal -->
    <div v-if="showCreateModal" class="modal-overlay" @click.self="showCreateModal = false">
      <div class="modal card">
        <div class="modal-header">
          <h3 class="modal-title">SCHICHT ERSTELLEN</h3>
          <button class="modal-close" @click="showCreateModal = false">
            <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2">
              <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
            </svg>
          </button>
        </div>
        <form @submit.prevent="createShift" class="modal-form">
          <div class="form-group">
            <label class="form-label">Titel *</label>
            <input type="text" v-model="newShift.title" placeholder="z.B. Abendschicht" required />
          </div>
          <div class="form-group">
            <label class="form-label">Datum (erster Termin) *</label>
            <input type="date" v-model="newShift.validFrom" required />
          </div>
          <div class="form-row">
            <div class="form-group">
              <label class="form-label">Beginn *</label>
              <input type="time" v-model="newShift.startTime" required />
            </div>
            <div class="form-group">
              <label class="form-label">Ende *</label>
              <input type="time" v-model="newShift.endTime" required />
            </div>
          </div>
          <div v-if="createError" class="error-box">{{ createError }}</div>
          <button type="submit" class="btn-primary" :disabled="creatingShift">
            {{ creatingShift ? 'Erstelle…' : 'SCHICHT ERSTELLEN' }}
          </button>
        </form>
      </div>
    </div>

  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAppCache } from '../stores/appCache';
import Navbar from '../components/Navbar.vue';
import AntwortenTab from '../components/AntwortenTab.vue';
import KalenderTab from '../components/KalenderTab.vue';
import api from '../api/axios';
import { swrMonth, swrUsers, monthsOfWeek, getWeekBounds, monthKey, jaCount } from '../api/queries';

const appCache = useAppCache();

const route = useRoute();
const router = useRouter();

const tabs = [
  { id: 'schichten', label: 'SCHICHTEN' },
  { id: 'antworten', label: 'ANTWORTEN' },
  { id: 'kalender', label: 'KALENDER' },
  { id: 'benutzer', label: 'MITARBEITER' }
];
// Tab + week live in the URL so coming back from a Termin restores the same view
const activeTab = ref(tabs.some(t => t.id === route.query.tab) ? route.query.tab : 'schichten');
const weekOffset = ref(Number.parseInt(route.query.w, 10) || 0);

watch([activeTab, weekOffset], ([tab, w]) => {
  const query = {};
  if (tab !== 'schichten') query.tab = tab;
  if (w) query.w = String(w);
  router.replace({ query });
});

const WEEKDAYS_SHORT = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];
const MONTHS = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

function formatDate(dateStr) {
  const d = new Date(dateStr);
  return `${WEEKDAYS_SHORT[d.getDay()]}, ${d.getDate()}. ${MONTHS[d.getMonth()]} ${d.getFullYear()}`;
}

// ── Schichten tab ────────────────────────────────
// Month data (same cache as the staff views), keyed "YYYY-M"
const monthData = ref({});
const loadingShifts = ref(true);
const shiftsError = ref('');
const totalStaff = ref(0);

function occsInRange(monday, sunday) {
  return monthsOfWeek(monday, sunday)
    .flatMap(([y, m]) => monthData.value[`${y}-${m}`]?.occurrences || [])
    .filter(occ => { const d = new Date(occ.date); return d >= monday && d <= sunday; })
    .sort((a, b) => new Date(a.date) - new Date(b.date));
}

const lowJaOccs = computed(() => {
  if (!totalStaff.value) return [];
  const { monday, sunday } = getWeekBounds(0);
  return occsInRange(monday, sunday)
    .filter(occ => !occ.cancelled && jaCount(occ) < totalStaff.value);
});

const showCreateModal = ref(false);
const creatingShift = ref(false);
const createError = ref('');
const newShift = ref({ title: '', validFrom: '', startTime: '18:00', endTime: '02:00' });

// ── Week navigation (used by Schichten tab) ─────
const weekBounds = computed(() => getWeekBounds(weekOffset.value));

const weekLabel = computed(() => {
  const { monday, sunday } = weekBounds.value;
  const fmt = d => `${d.getDate()}. ${MONTHS[d.getMonth()]}`;
  const yearSuffix = monday.getFullYear() !== sunday.getFullYear()
    ? ` ${monday.getFullYear()}` : '';
  return `${fmt(monday)}${yearSuffix} – ${fmt(sunday)} ${sunday.getFullYear()}`;
});

function prevWeek() { weekOffset.value--; }
function nextWeek() { weekOffset.value++; }
function openOcc(id) { router.push(`/schichten/${id}?from=admin`); }

const sortedWeekOccs = computed(() => {
  const { monday, sunday } = weekBounds.value;
  return occsInRange(monday, sunday);
});

// ── Benutzer tab ─────────────────────────────────
const users = ref([]);
const loadingUsers = ref(true);
const usersError = ref('');
const userActionError = ref('');
const deletingUserId = ref(null);
const inviteUrl = ref('');
const inviteError = ref('');
const generatingLink = ref(false);
const copied = ref(false);

// ── Lifecycle ─────────────────────────────────────
onMounted(() => {
  fetchShifts();
  fetchUsers();
});
watch(weekOffset, () => fetchShifts());

// ── Data fetching ──────────────────────────────────
async function fetchShifts() {
  // Needs this week's months for the "Diese Woche" box plus the browsed week
  const wanted = [
    ...monthsOfWeek(getWeekBounds(0).monday, getWeekBounds(0).sunday),
    ...monthsOfWeek(weekBounds.value.monday, weekBounds.value.sunday)
  ];
  const unique = [...new Map(wanted.map(([y, m]) => [`${y}-${m}`, [y, m]])).values()];
  shiftsError.value = '';
  try {
    const pending = Promise.all(unique.map(([y, m]) => swrMonth(y, m, data => {
      monthData.value = { ...monthData.value, [`${y}-${m}`]: data };
      totalStaff.value = data.totalStaff;
    })));
    // Cached months were applied synchronously — skeleton only while something is missing
    loadingShifts.value = !unique.every(([y, m]) => monthData.value[`${y}-${m}`]);
    await pending;
  } catch {
    shiftsError.value = 'Termine konnten nicht geladen werden.';
  } finally {
    loadingShifts.value = false;
  }
}

async function fetchUsers() {
  usersError.value = '';
  try {
    await swrUsers(all => {
      users.value = all.filter(u => u.role !== 'ADMIN');
      loadingUsers.value = false;
    });
  } catch {
    usersError.value = 'Mitarbeiter konnten nicht geladen werden.';
  } finally {
    loadingUsers.value = false;
  }
}

// ── Shift actions ──────────────────────────────────
async function createShift() {
  createError.value = '';
  creatingShift.value = true;
  try {
    await api.post('/shifts', {
      title: newShift.value.title,
      startTime: newShift.value.startTime,
      endTime: newShift.value.endTime,
      validFrom: newShift.value.validFrom
    });
    const [y, m, d] = newShift.value.validFrom.split('-').map(Number);
    showCreateModal.value = false;
    newShift.value = { title: '', validFrom: '', startTime: '18:00', endTime: '02:00' };
    appCache.invalidate('dashboard', monthKey(y, m));
    // Jump to the week of the new Termin so the admin sees it right away
    const created = new Date(y, m - 1, d);
    // (+12h absorbs daylight-saving hour shifts)
    const DAY = 24 * 60 * 60 * 1000;
    weekOffset.value = Math.floor((created - getWeekBounds(0).monday + DAY / 2) / (7 * DAY));
    await fetchShifts();
  } catch (err) {
    createError.value = err.response?.data?.error || 'Fehler beim Erstellen.';
  } finally {
    creatingShift.value = false;
  }
}

// ── Invite & user actions ─────────────────────────
async function generateInvite() {
  generatingLink.value = true;
  inviteError.value = '';
  try {
    const { data } = await api.get('/auth/invite');
    inviteUrl.value = data.url;
    copied.value = false;
  } catch (err) {
    inviteError.value = err.response?.data?.error || 'Link konnte nicht erstellt werden.';
  } finally {
    generatingLink.value = false;
  }
}

async function copyInviteUrl(e) {
  try {
    await navigator.clipboard.writeText(inviteUrl.value);
    copied.value = true;
    setTimeout(() => { copied.value = false; }, 2000);
  } catch {
    // Clipboard blocked (e.g. older iOS) — select the text so it can be copied by hand
    e?.target?.closest('.invite-url-row')?.querySelector('input')?.select();
    inviteError.value = 'Kopieren nicht möglich – Link ist markiert, bitte manuell kopieren.';
  }
}

async function deleteUser(user) {
  if (!confirm(`${user.name} wirklich löschen? Alle Antworten dieser Person werden ebenfalls gelöscht.`)) return;
  userActionError.value = '';
  deletingUserId.value = user.id;
  try {
    await api.delete(`/users/${user.id}`);
    users.value = users.value.filter(u => u.id !== user.id);
    // Their answers disappear from every month/dashboard view too
    appCache.invalidate('users', 'dashboard');
    appCache.invalidatePattern('occurrences:');
  } catch (err) {
    userActionError.value = err.response?.data?.error || 'Benutzer konnte nicht gelöscht werden.';
  } finally {
    deletingUserId.value = null;
  }
}
</script>

<style scoped>
.tabs {
  display: flex;
  gap: 0;
  margin-bottom: 32px;
  border-bottom: 1px solid var(--border);
}

.tab-btn {
  background: transparent;
  border: none;
  color: var(--muted);
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.18em;
  padding: 10px 20px;
  border-radius: 0;
  border-bottom: 2px solid transparent;
  margin-bottom: -1px;
  width: auto;
  transition: color 0.15s, border-color 0.15s;
}

.tab-btn:hover { color: var(--text); opacity: 1; }
.tab-btn--active { color: var(--beige); border-bottom-color: var(--beige); }

/* Low JA widget */
.low-ja-widget {
  background: rgba(239, 68, 68, 0.06);
  border: 1px solid rgba(239, 68, 68, 0.25);
  border-radius: 12px;
  overflow: hidden;
  margin-bottom: 24px;
}

.low-ja-widget--ok {
  background: rgba(34, 197, 94, 0.05);
  border-color: rgba(34, 197, 94, 0.2);
}

.low-ja-widget--ok .low-ja-header {
  border-bottom: none;
}

.low-ja-widget--ok .low-ja-dot { background: #22c55e; }
.low-ja-widget--ok .low-ja-title { color: #4ade80; }

.low-ja-header {
  display: flex;
  align-items: center;
  gap: 8px;
  padding: 12px 18px;
  border-bottom: 1px solid rgba(239, 68, 68, 0.15);
}

.low-ja-dot {
  width: 6px;
  height: 6px;
  border-radius: 50%;
  background: #ef4444;
  flex-shrink: 0;
}

.low-ja-title {
  font-size: 10px;
  font-weight: 700;
  letter-spacing: 0.18em;
  color: #f87171;
  font-family: 'Raleway', system-ui, sans-serif;
  flex: 1;
}

.low-ja-badge {
  font-size: 10px;
  font-weight: 700;
  background: rgba(239, 68, 68, 0.2);
  color: #f87171;
  padding: 1px 7px;
  border-radius: 999px;
}

.low-ja-badge--ok {
  background: rgba(34, 197, 94, 0.15);
  color: #4ade80;
}

.low-ja-list {
  display: flex;
  flex-direction: column;
}

.low-ja-item {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 9px 18px;
  border-bottom: 1px solid rgba(239, 68, 68, 0.08);
  background: transparent;
  border-left: none;
  border-right: none;
  border-top: none;
  border-radius: 0;
  cursor: pointer;
  text-align: left;
  width: 100%;
  transition: background 0.15s;
}

.low-ja-item:last-child { border-bottom: none; }
.low-ja-item:hover { background: rgba(239, 68, 68, 0.06); opacity: 1; }

.low-ja-date {
  font-size: 12px;
  color: var(--text);
  font-family: 'DM Mono', monospace;
  min-width: 160px;
}

.low-ja-shift {
  font-size: 12px;
  color: var(--muted);
  flex: 1;
}

.low-ja-count {
  font-size: 12px;
  font-weight: 500;
  flex-shrink: 0;
  font-family: 'DM Mono', monospace;
}

.count-zero { color: #ef4444; }
.count-low  { color: #f59e0b; }

/* Section header */
.section-header {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 16px;
}

.section-title {
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.18em;
  color: var(--muted);
  font-family: 'Raleway', system-ui, sans-serif;
}

.btn-add { padding: 8px 16px; font-size: 11px; }

.empty-state { text-align: center; color: var(--muted); padding: 40px 0; font-size: 14px; }

/* Shift list */
.shift-list { display: flex; flex-direction: column; gap: 8px; }

.occ-flat-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 16px;
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: 12px;
  padding: 16px 20px;
  width: 100%;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s;
  font-family: 'Raleway', system-ui, sans-serif;
}

.occ-flat-row:hover { border-color: var(--border-hover); background: var(--card-hover); opacity: 1; }
.occ-flat-row--cancelled { opacity: 0.55; }

.occ-flat-count { font-size: 12px; font-family: 'DM Mono', monospace; flex-shrink: 0; }
.count-ok { color: #22c55e; }
.occ-flat-chevron { color: var(--very-muted); flex-shrink: 0; }
.invite-error { margin-bottom: 12px; }

.occ-flat-main { display: flex; align-items: center; gap: 16px; flex: 1; flex-wrap: wrap; }
.occ-flat-title { font-size: 14px; font-weight: 500; color: var(--text); }
.occ-flat-date { font-size: 13px; color: var(--muted); font-family: 'DM Mono', monospace; }

.tag {
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.08em;
  padding: 2px 8px;
  border-radius: 999px;
}
.tag--cancelled { background: rgba(127, 29, 29, 0.4); color: #f87171; }

/* Week navigation */
.week-nav {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 20px;
  gap: 12px;
}

.week-label {
  font-size: 13px;
  font-weight: 400;
  color: var(--text);
  font-family: 'DM Mono', monospace;
  text-align: center;
  flex: 1;
  letter-spacing: 0.02em;
}

.week-arrow {
  background: var(--card);
  border: 1px solid var(--border);
  color: var(--muted);
  border-radius: 8px;
  padding: 7px 10px;
  width: auto;
  display: flex;
  align-items: center;
  transition: border-color 0.15s, color 0.15s;
}

.week-arrow:hover { border-color: var(--border-hover); color: var(--text); opacity: 1; }

/* Users */
.invite-card { margin-bottom: 32px; }
.invite-header { margin-bottom: 16px; }
.invite-title { font-size: 11px; font-weight: 600; letter-spacing: 0.18em; color: var(--muted); font-family: 'Raleway', system-ui, sans-serif; }
.invite-desc { font-size: 12px; color: var(--muted); margin-top: 6px; }

.invite-url-row { display: flex; gap: 8px; margin-bottom: 12px; }
.invite-input { font-size: 16px; min-width: 0; }
@media (min-width: 641px) {
  .invite-input { font-size: 12px; }
}
.btn-copy { white-space: nowrap; flex-shrink: 0; }
.btn-generate { width: auto; }

.users-section { margin-top: 8px; }
.users-header { margin-bottom: 16px; }

.user-list { display: flex; flex-direction: column; gap: 8px; }

.user-item {
  display: flex;
  align-items: center;
  gap: 14px;
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: 10px;
  padding: 14px 18px;
}

.user-avatar-lg {
  width: 36px; height: 36px;
  border-radius: 50%;
  background: linear-gradient(135deg, #2A2438, #1E1B2C);
  border: 1px solid var(--beige-border);
  display: flex; align-items: center; justify-content: center;
  font-size: 14px; font-weight: 600; color: var(--beige);
  flex-shrink: 0;
  font-family: 'Raleway', system-ui, sans-serif;
}

.user-meta { flex: 1; }
.user-name-row { display: flex; align-items: center; gap: 8px; margin-bottom: 2px; }
.user-name { font-size: 14px; font-weight: 500; color: var(--text); }
.user-email { font-size: 12px; color: var(--muted); }

.role-badge {
  font-size: 9px; font-weight: 700; letter-spacing: 0.1em;
  padding: 2px 8px; border-radius: 999px;
}
.role-badge--admin { background: rgba(200, 185, 154, 0.12); color: var(--beige); }
.role-badge--staff { background: rgba(107, 104, 128, 0.2); color: var(--muted); }

.user-actions { display: flex; gap: 8px; }


.btn-delete-user {
  background: transparent;
  border: 1px solid rgba(127, 29, 29, 0.4);
  color: #f87171;
  font-size: 10px;
  font-weight: 600;
  letter-spacing: 0.1em;
  padding: 5px 10px;
  border-radius: 8px;
  width: auto;
  transition: background 0.15s;
}
.btn-delete-user:hover { background: rgba(248, 113, 113, 0.08); opacity: 1; }

/* Modal */
.modal-overlay {
  position: fixed; inset: 0;
  background: rgba(12, 11, 18, 0.8);
  display: flex; align-items: center; justify-content: center;
  z-index: 300;
  padding: 20px;
}

.modal {
  width: 100%; max-width: 440px;
  max-height: 90vh;
  overflow-y: auto;
}

.modal-header {
  display: flex; align-items: center; justify-content: space-between;
  margin-bottom: 24px;
}

.modal-title { font-size: 11px; font-weight: 700; letter-spacing: 0.2em; color: var(--beige); font-family: 'Raleway', system-ui, sans-serif; }

.modal-close {
  background: transparent; border: none; color: var(--muted);
  padding: 4px; width: auto; cursor: pointer;
}
.modal-close:hover { color: var(--text); opacity: 1; }

.modal-form { display: flex; flex-direction: column; gap: 16px; }


.form-row { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }

@media (max-width: 640px) {
  .user-actions { flex-direction: column; gap: 4px; }
  .tab-btn { padding: 10px 12px; letter-spacing: 0.1em; }

  .invite-url-row { flex-direction: column; }
  .btn-copy { width: 100%; justify-content: center; }

  .low-ja-date { min-width: 0; font-size: 11px; }
  .low-ja-item { flex-wrap: wrap; gap: 4px; }
  .low-ja-shift { min-width: 0; }

  .occ-flat-row { padding: 12px 14px; gap: 10px; }
  .occ-flat-date { font-size: 11px; }

  .user-item { flex-wrap: wrap; row-gap: 10px; }
  .user-meta { min-width: 0; }
  .user-email { overflow: hidden; text-overflow: ellipsis; white-space: nowrap; }
}
</style>
