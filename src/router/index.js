import { createRouter, createWebHistory } from 'vue-router';
import { useAuthStore } from '../stores/auth';
// The screens staff use every day ship in the main bundle — no extra round trip on navigation
import Schichten from '../views/Schichten.vue';
import MonthView from '../views/MonthView.vue';
import OccurrenceDetail from '../views/OccurrenceDetail.vue';

const lazyViews = {
  Login: () => import('../views/Login.vue'),
  Register: () => import('../views/Register.vue'),
  Admin: () => import('../views/Admin.vue'),
  Einstellungen: () => import('../views/Einstellungen.vue')
};

const routes = [
  { path: '/', redirect: '/schichten' },
  { path: '/login', component: lazyViews.Login, meta: { guest: true } },
  { path: '/register', component: lazyViews.Register, meta: { guest: true } },
  { path: '/schichten', component: Schichten, meta: { requiresAuth: true } },
  { path: '/schichten/:year(\\d{4})/:month(\\d{1,2})', component: MonthView, meta: { requiresAuth: true } },
  { path: '/schichten/:occurrenceId', component: OccurrenceDetail, meta: { requiresAuth: true } },
  { path: '/admin', component: lazyViews.Admin, meta: { requiresAuth: true, requiresAdmin: true } },
  { path: '/einstellungen', component: lazyViews.Einstellungen, meta: { requiresAuth: true } },
  { path: '/:pathMatch(.*)*', redirect: '/schichten' }
];

const router = createRouter({
  history: createWebHistory(),
  routes,
  scrollBehavior: (to, from, savedPosition) => savedPosition || { top: 0 }
});

router.beforeEach((to) => {
  const auth = useAuthStore();
  if (to.meta.requiresAuth && !auth.isAuthenticated) return '/login';
  if (to.meta.guest && auth.isAuthenticated) return '/schichten';
  if (to.meta.requiresAdmin && !auth.isAdmin) return '/schichten';
  return true;
});

// Once the first screen is up, quietly load the remaining screens in the background
router.isReady().then(() => {
  const idle = window.requestIdleCallback || (cb => setTimeout(cb, 1500));
  idle(() => {
    const auth = useAuthStore();
    const wanted = auth.isAuthenticated
      ? ['Einstellungen', ...(auth.isAdmin ? ['Admin'] : [])]
      : ['Login', 'Register'];
    wanted.forEach(name => lazyViews[name]().catch(() => {}));
  });
});

export default router;
