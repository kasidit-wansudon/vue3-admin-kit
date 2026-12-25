import { createRouter, createWebHistory, type RouteLocationRaw, type RouterHistory } from 'vue-router'
import PageMessage from '../components/PageMessage.vue'
import AdminLayout from '../layouts/AdminLayout.vue'
import { useAuthStore } from '../stores/auth'

declare module 'vue-router' {
  interface RouteMeta {
    /** Only for people who are not signed in. Every other page needs a session. */
    guest?: boolean
    /** The layout shows "not allowed" instead of the page when the user lacks this right. */
    permission?: string
    /** Key of the page title in the i18n files. */
    title?: 'nav.dashboard' | 'nav.users' | 'user.create' | 'user.edit' | 'login.title' | 'error.missing'
  }
}

/**
 * Where to go after signing in. The value comes from the address, so it may come from an attacker: vue-router
 * hands "//evil.example" to location.assign() when pushState refuses it, and the browser leaves the site.
 */
export function safeTarget(redirect: unknown): string {
  return typeof redirect === 'string' && /^\/(?![/\\])[^\s\\]*$/.test(redirect) ? redirect : '/'
}

export function createAppRouter(history: RouterHistory = createWebHistory(import.meta.env.BASE_URL)) {
  const router = createRouter({
    history,
    scrollBehavior: (_to, _from, saved) => saved ?? { top: 0 },
    routes: [
      { path: '/login', name: 'login', component: () => import('../views/LoginView.vue'), meta: { guest: true, title: 'login.title' } },
      {
        path: '/',
        component: AdminLayout,
        children: [
          { path: '', name: 'dashboard', component: () => import('../views/DashboardView.vue'), meta: { title: 'nav.dashboard' } },
          { path: 'users', name: 'users', component: () => import('../views/UserListView.vue'), meta: { permission: 'users.view', title: 'nav.users' } },
          { path: 'users/create', name: 'user-create', component: () => import('../views/UserFormView.vue'), meta: { permission: 'users.create', title: 'user.create' } },
          { path: 'users/:id(\\d+)/edit', name: 'user-edit', component: () => import('../views/UserFormView.vue'), props: true, meta: { permission: 'users.edit', title: 'user.edit' } },
          { path: ':rest(.*)*', name: 'missing', component: PageMessage, props: { kind: 'missing' }, meta: { title: 'error.missing' } },
        ],
      },
    ],
  })

  router.beforeEach(async (to): Promise<RouteLocationRaw | boolean> => {
    const auth = useAuthStore()
    await auth.restore()
    // App.vue shows "no connection" with a button to try again.
    if (auth.offline) return false
    if (to.meta.guest) return auth.user ? safeTarget(to.query.redirect) : true
    if (!auth.user) return { name: 'login', query: to.fullPath === '/' ? {} : { redirect: to.fullPath } }
    return true
  })
  return router
}
