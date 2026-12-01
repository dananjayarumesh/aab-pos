import {
  createRouter,
  createWebHistory,
  type RouteRecordRaw,
  type Router,
  type RouterHistory,
} from 'vue-router'
import { useAuthStore } from '@/stores/auth'
import { useAdminStore } from '@/stores/admin'
import type { Capability } from '@/lib/permissions'
import { pageLoading } from '@/ui/feedback'

declare module 'vue-router' {
  interface RouteMeta {
    title?: string
    /** Back-office pages: needs a signed-in tenant user. */
    requiresAuth?: boolean
    /** Sign-in pages: redirect away when already signed in. */
    guestOnly?: boolean
    /** Super-admin pages. */
    admin?: boolean
    adminGuestOnly?: boolean
    capability?: Capability
    /** Menu entry to highlight (e.g. the item editor highlights "Items"). */
    menu?: string
  }
}

export const routes: RouteRecordRaw[] = [
  {
    path: '/',
    component: () => import('@/layouts/AuthLayout.vue'),
    meta: { guestOnly: true },
    children: [
      {
        path: 'login',
        name: 'login',
        component: () => import('@/views/auth/LoginView.vue'),
        meta: { title: 'Sign in' },
      },
      {
        path: 'signup',
        name: 'signup',
        component: () => import('@/views/auth/SignupView.vue'),
        meta: { title: 'Create account' },
      },
      {
        path: 'forgot-password',
        name: 'forgot-password',
        component: () => import('@/views/auth/ForgotPasswordView.vue'),
        meta: { title: 'Forgot password' },
      },
    ],
  },
  {
    // Reached from email links, whether or not someone is signed in.
    path: '/',
    component: () => import('@/layouts/AuthLayout.vue'),
    children: [
      {
        path: 'verify-email',
        name: 'verify-email',
        component: () => import('@/views/auth/VerifyEmailView.vue'),
        meta: { title: 'Verify email' },
      },
      {
        path: 'reset-password',
        name: 'reset-password',
        component: () => import('@/views/auth/ResetPasswordView.vue'),
        meta: { title: 'Reset password' },
      },
    ],
  },
  {
    path: '/',
    component: () => import('@/layouts/AppLayout.vue'),
    meta: { requiresAuth: true },
    children: [
      {
        path: '',
        name: 'dashboard',
        component: () => import('@/views/DashboardView.vue'),
        meta: { title: 'Dashboard' },
      },
      {
        path: 'items',
        name: 'items',
        component: () => import('@/views/catalog/ItemsView.vue'),
        meta: { title: 'Items', capability: 'catalog.view' },
      },
      {
        path: 'items/new',
        name: 'item-create',
        component: () => import('@/views/catalog/ItemEditView.vue'),
        meta: { title: 'New item', capability: 'catalog.manage', menu: 'items' },
      },
      {
        path: 'items/import',
        name: 'items-import',
        component: () => import('@/views/catalog/ItemImportView.vue'),
        meta: { title: 'Import / export items', capability: 'catalog.view' },
      },
      {
        path: 'items/:id',
        name: 'item-edit',
        component: () => import('@/views/catalog/ItemEditView.vue'),
        props: true,
        meta: { title: 'Item', capability: 'catalog.view', menu: 'items' },
      },
      {
        path: 'categories',
        name: 'categories',
        component: () => import('@/views/catalog/CategoriesView.vue'),
        meta: { title: 'Categories', capability: 'catalog.view' },
      },
      {
        path: 'tax-rates',
        name: 'tax-rates',
        component: () => import('@/views/pricing/TaxRatesView.vue'),
        meta: { title: 'Tax rates', capability: 'catalog.view' },
      },
      {
        path: 'discounts',
        name: 'discounts',
        component: () => import('@/views/pricing/DiscountsView.vue'),
        meta: { title: 'Discounts', capability: 'catalog.view' },
      },
      {
        path: 'customers',
        name: 'customers',
        component: () => import('@/views/CustomersView.vue'),
        meta: { title: 'Customers', capability: 'customers.view' },
      },
      {
        path: 'forbidden',
        name: 'forbidden',
        component: () => import('@/views/ForbiddenView.vue'),
        meta: { title: 'Not allowed' },
      },
    ],
  },
  {
    path: '/suspended',
    name: 'suspended',
    component: () => import('@/views/SuspendedView.vue'),
    meta: { title: 'Account suspended', requiresAuth: true },
  },
  {
    path: '/admin/login',
    component: () => import('@/layouts/AuthLayout.vue'),
    meta: { adminGuestOnly: true },
    children: [
      {
        path: '',
        name: 'admin-login',
        component: () => import('@/views/admin/AdminLoginView.vue'),
        meta: { title: 'Platform admin' },
      },
    ],
  },
  {
    path: '/admin',
    component: () => import('@/layouts/AdminLayout.vue'),
    meta: { admin: true },
    children: [
      {
        path: '',
        name: 'admin-tenants',
        component: () => import('@/views/admin/AdminTenantsView.vue'),
        meta: { title: 'Tenants' },
      },
    ],
  },
  {
    path: '/:pathMatch(.*)*',
    name: 'not-found',
    component: () => import('@/views/NotFoundView.vue'),
    meta: { title: 'Not found' },
  },
]

/** Builds the app router with its guards (tests pass a memory history). */
export function createAppRouter(history: RouterHistory): Router {
  const router = createRouter({
    history,
    routes,
    scrollBehavior: () => ({ top: 0 }),
  })

  router.beforeEach(async (to) => {
    pageLoading.start()

    if (to.meta.admin || to.meta.adminGuestOnly) {
      const admin = useAdminStore()
      if (to.meta.admin && !admin.isAuthenticated) {
        return { name: 'admin-login' }
      }
      if (to.meta.adminGuestOnly && admin.isAuthenticated) {
        return { name: 'admin-tenants' }
      }
      return true
    }

    const auth = useAuthStore()

    if (to.meta.guestOnly && auth.isAuthenticated) {
      return { name: 'dashboard' }
    }

    if (!to.meta.requiresAuth) {
      return true
    }

    if (!auth.isAuthenticated) {
      auth.clear()
      return { name: 'login', query: to.fullPath === '/' ? {} : { redirect: to.fullPath } }
    }

    if (!auth.loaded) {
      try {
        await auth.fetchMe()
      } catch {
        auth.clear()
        return { name: 'login', query: { redirect: to.fullPath } }
      }
    }

    if (auth.status === 'suspended' && to.name !== 'suspended') {
      return { name: 'suspended' }
    }

    if (to.meta.capability && !auth.can(to.meta.capability)) {
      return { name: 'forbidden' }
    }

    return true
  })

  router.afterEach((to, _from, failure) => {
    if (failure) {
      pageLoading.error()
    } else {
      pageLoading.finish()
    }
    document.title = to.meta.title ? `${to.meta.title} · AAB POS` : 'AAB POS'
  })

  router.onError(() => pageLoading.error())

  return router
}

const router = createAppRouter(createWebHistory(import.meta.env.BASE_URL))

export default router
