import { createRouter, createWebHistory } from 'vue-router';
import HomeView from './views/HomeView.vue';

export const router = createRouter({
  history: createWebHistory(),
  routes: [
    // Audience pages are part of the main download.
    { path: '/', component: HomeView },
    // The dashboard is downloaded only when it's opened, so audience phones stay light.
    { path: '/dashboard', component: () => import('./views/DashboardView.vue') },
    { path: '/:pathMatch(.*)*', component: () => import('./views/NotFoundView.vue') },
  ],
});
