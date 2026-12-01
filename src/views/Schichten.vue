<template>
  <Navbar />
  <div :class="activeTab === 'schichten' ? 'page-container' : 'page-container--wide'">

    <div class="page-greeting">
      <p class="greeting-date">{{ todayLabel }}</p>
      <h1 class="greeting-name">{{ auth.isAdmin ? 'Grüezi' : 'Hallo' }}, {{ auth.user?.name?.split(' ')[0] }}</h1>
    </div>

    <div v-if="tabs.length > 1" class="tabs">
      <button
        v-for="tab in tabs" :key="tab.id"
        class="tab-btn" :class="{ 'tab-btn--active': activeTab === tab.id }"
        @click="activeTab = tab.id"
      >{{ tab.label }}</button>
    </div>

    <div v-if="activeTab === 'schichten'">
      <div v-if="refreshing" class="refresh-bar" aria-hidden="true"></div>

      <div v-if="loading" class="month-grid" aria-busy="true">
        <div v-for="n in 6" :key="n" class="skeleton month-skeleton"></div>
      </div>

      <div v-else-if="loadError" class="error-box">{{ loadError }}</div>

      <div v-else-if="months.length === 0" class="empty-state">
        Aktuell sind keine kommenden Termine eingetragen.
      </div>

      <div v-else class="month-grid">
        <button
          v-for="month in months"
          :key="month.key"
          class="month-card"
          :class="{ 'month-card--current': month.isCurrent }"
          @click="openMonth(month)"
          @pointerenter="prefetchMonth(month.year, month.monthNum)"
          @touchstart.passive="prefetchMonth(month.year, month.monthNum)"
        >
          <div v-if="month.isCurrent" class="current-dot" title="Aktueller Monat"></div>

          <div class="month-card-body">
            <div class="month-name">{{ month.name }}</div>
            <div class="month-year">{{ month.year }}</div>
            <div class="month-count">
              {{ month.occurrences.length }} Termin{{ month.occurrences.length !== 1 ? 'e' : '' }}
              <span v-if="!auth.isAdmin && month.open > 0" class="open-badge">{{ month.open }} offen</span>
            </div>
          </div>

          <div class="dots-row">
            <span
              v-for="occ in month.occurrences"
              :key="occ.id"
              class="dot"
              :class="auth.isAdmin ? adminDotClass(occ) : dotClass(occ.myResponse?.status)"
              :title="auth.isAdmin ? adminDotTitle(occ) : undefined"
            ></span>
          </div>
        </button>
      </div>
    </div>

    <div v-else-if="activeTab === 'antworten'">
      <AntwortenTab />
    </div>

    <div v-else-if="activeTab === 'kalender'">
      <KalenderTab />
    </div>

  </div>
</template>

<script setup>
import { ref, computed, onMounted, watch } from 'vue';
import { useRoute, useRouter } from 'vue-router';
import { useAuthStore } from '../stores/auth';
import Navbar from '../components/Navbar.vue';
import AntwortenTab from '../components/AntwortenTab.vue';
import KalenderTab from '../components/KalenderTab.vue';
import { swrDashboard, prefetchMonth, jaCount } from '../api/queries';

const auth = useAuthStore();
const route = useRoute();
const router = useRouter();

const tabs = auth.isAdmin
  ? [{ id: 'schichten', label: 'SCHICHTEN' }]
  : [
      { id: 'schichten', label: 'SCHICHTEN' },
      { id: 'antworten', label: 'ANTWORTEN' },
      { id: 'kalender', label: 'KALENDER' }
    ];

// Tab lives in the URL so "Zurück" from a detail page lands on the same tab
const activeTab = ref(tabs.some(t => t.id === route.query.tab) ? route.query.tab : 'schichten');
watch(activeTab, tab => {
  router.replace({ query: tab === 'schichten' ? {} : { tab } });
});

const loading = ref(true);
const refreshing = ref(false);
const loadError = ref('');
const occurrences = ref([]);
const totalStaff = ref(0);

const WEEKDAYS = ['Sonntag', 'Montag', 'Dienstag', 'Mittwoch', 'Donnerstag', 'Freitag', 'Samstag'];
const MONTHS_FULL = ['Januar', 'Februar', 'März', 'April', 'Mai', 'Juni',
                     'Juli', 'August', 'September', 'Oktober', 'November', 'Dezember'];
const MONTHS_SHORT = ['Jan', 'Feb', 'Mär', 'Apr', 'Mai', 'Jun', 'Jul', 'Aug', 'Sep', 'Okt', 'Nov', 'Dez'];

const now = new Date();
const todayLabel = `${WEEKDAYS[now.getDay()].toUpperCase()}, ${now.getDate()}. ${MONTHS_SHORT[now.getMonth()].toUpperCase()} ${now.getFullYear()}`;

function dotClass(status) {
  if (status === 'JA') return 'dot--ja';
  if (status === 'NEIN') return 'dot--nein';
  if (status === 'VIELLEICHT') return 'dot--wenn';
  return 'dot--none';
}

function adminDotClass(occ) {
  if (occ.cancelled) return 'dot--nein';
  if (!occ.responses?.length) return 'dot--none';
  return jaCount(occ) >= 3 ? 'dot--ja' : 'dot--partial';
}

function adminDotTitle(occ) {
  return `${jaCount(occ)}/${totalStaff.value} zugesagt`;
}

const months = computed(() => {
  const groups = {};
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());

  occurrences.value.forEach(occ => {
    const d = new Date(occ.date);
    if (d < today) return;
    const year = d.getFullYear();
    const monthNum = d.getMonth() + 1;
    const key = `${year}-${String(monthNum).padStart(2, '0')}`;
    if (!groups[key]) {
      groups[key] = {
        key,
        year,
        monthNum,
        name: MONTHS_FULL[d.getMonth()],
        isCurrent: year === now.getFullYear() && monthNum === now.getMonth() + 1,
        occurrences: [],
        open: 0
      };
    }
    groups[key].occurrences.push(occ);
    // "offen" = still answerable and not answered yet
    const deadlinePassed = occ.deadline && new Date(occ.deadline) < now;
    if (!occ.cancelled && !deadlinePassed && !occ.myResponse) groups[key].open++;
  });

  return Object.values(groups).sort((a, b) => a.key.localeCompare(b.key));
});

function openMonth(month) {
  router.push(`/schichten/${month.year}/${month.monthNum}`);
}

onMounted(async () => {
  try {
    await swrDashboard(data => {
      occurrences.value = data.occurrences;
      totalStaff.value = data.totalStaff;
      if (loading.value) {
        loading.value = false;
        refreshing.value = true; // cached data shown, fresh data on its way
      }
    });
    // Most people open the first month next — have it ready before they tap
    const first = months.value[0];
    if (first) prefetchMonth(first.year, first.monthNum);
  } catch {
    loadError.value = 'Termine konnten nicht geladen werden. Bitte später erneut versuchen.';
  } finally {
    loading.value = false;
    refreshing.value = false;
  }
});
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

@media (max-width: 640px) {
  .tab-btn { padding: 10px 12px; letter-spacing: 0.1em; }
}

.page-greeting {
  margin-bottom: 48px;
}

.greeting-date {
  font-size: 11px;
  font-weight: 600;
  letter-spacing: 0.2em;
  color: var(--muted);
  margin-bottom: 10px;
  font-family: 'Raleway', system-ui, sans-serif;
}

.greeting-name {
  font-family: 'Bodoni Moda', Georgia, serif;
  font-size: 42px;
  font-weight: 400;
  color: var(--text);
  letter-spacing: 0.01em;
}

.empty-state {
  text-align: center;
  padding: 80px 20px;
  color: var(--muted);
  font-size: 14px;
}

/* Month grid */
.month-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 16px;
}

.month-card {
  position: relative;
  background: var(--card);
  border: 1px solid var(--border);
  border-radius: 16px;
  padding: 24px 24px 20px;
  text-align: left;
  cursor: pointer;
  transition: border-color 0.15s, background 0.15s, transform 0.15s;
  display: flex;
  flex-direction: column;
  gap: 18px;
  width: 100%;
  font-family: 'Raleway', system-ui, sans-serif;
  letter-spacing: 0;
  min-height: 180px;
}

.month-card:hover {
  border-color: var(--border-hover);
  background: var(--card-hover);
  transform: translateY(-2px);
  opacity: 1;
}

.month-card--current {
  border-color: var(--beige-border);
  background: linear-gradient(160deg, rgba(200, 185, 154, 0.06), var(--card) 55%);
}

.current-dot {
  position: absolute;
  top: 18px;
  right: 18px;
  width: 7px;
  height: 7px;
  border-radius: 50%;
  background: var(--beige);
  box-shadow: 0 0 0 4px rgba(200, 185, 154, 0.12);
}

.month-skeleton { min-height: 180px; border-radius: 16px; }

.open-badge {
  display: inline-block;
  margin-left: 6px;
  padding: 0 7px;
  border-radius: 999px;
  background: rgba(245, 158, 11, 0.12);
  color: #f59e0b;
  font-size: 10px;
  font-weight: 500;
  letter-spacing: 0.04em;
  vertical-align: 1px;
}

.month-card-body {
  flex: 1;
}

.month-name {
  font-family: 'Bodoni Moda', Georgia, serif;
  font-size: 28px;
  font-weight: 400;
  color: var(--text);
  letter-spacing: 0.01em;
  line-height: 1.1;
  margin-bottom: 4px;
}

.month-year {
  font-family: 'DM Mono', monospace;
  font-size: 11px;
  color: var(--very-muted);
  font-weight: 300;
  margin-bottom: 12px;
  letter-spacing: 0.05em;
}

.month-count {
  font-family: 'DM Mono', monospace;
  font-size: 12px;
  color: var(--muted);
  font-weight: 400;
  letter-spacing: 0.03em;
}

/* Dots row */
.dots-row {
  display: flex;
  flex-wrap: wrap;
  gap: 5px;
}

.dot {
  width: 8px;
  height: 8px;
  border-radius: 50%;
  flex-shrink: 0;
}

.dot--ja      { background: #22c55e; }
.dot--partial { background: #f59e0b; }
.dot--nein    { background: #ef4444; }
.dot--wenn    { background: #f59e0b; }
.dot--none    { background: #2E2840; }

/* Responsive */
@media (max-width: 768px) {
  .month-grid { grid-template-columns: repeat(2, 1fr); }
  .greeting-name { font-size: 32px; }
}

@media (max-width: 480px) {
  .month-grid { grid-template-columns: repeat(2, 1fr); gap: 10px; }
  .greeting-name { font-size: 26px; }
  .month-card { padding: 18px 16px 14px; min-height: 150px; gap: 12px; }
  .month-name { font-size: 24px; }
  .month-count { font-size: 11px; }
}

@media (max-width: 360px) {
  .month-grid { grid-template-columns: 1fr; }
}
</style>
