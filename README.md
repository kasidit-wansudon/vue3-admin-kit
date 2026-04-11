# vue3-admin-kit

Production-ready admin panel starter kit built with Vue 3, TypeScript, PrimeVue 4, Pinia, and Vue Router. Includes auth flow, CRUD tables, dark mode, and i18n (EN/TH).

[![Vue](https://img.shields.io/badge/Vue-3.4-green)](https://vuejs.org)
[![TypeScript](https://img.shields.io/badge/TypeScript-5-blue)](https://typescriptlang.org)
[![PrimeVue](https://img.shields.io/badge/PrimeVue-4-purple)](https://primevue.org)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](LICENSE)

## Features

- JWT authentication with auto-refresh
- Protected routes with role-based guards
- Generic `useCrud` composable for any resource
- PrimeVue 4 DataTable with sort, filter, pagination
- Dark/light mode toggle (persisted)
- i18n: English and Thai
- Axios interceptor with 401 auto-logout
- Vite + TypeScript + ESLint + Prettier

## Quick Start

```bash
git clone https://github.com/kasidit-wansudon/vue3-admin-kit
cd vue3-admin-kit
cp .env.example .env
npm install
npm run dev
```

## Project Structure

```
vue3-admin-kit/
├── src/
│   ├── router/
│   │   └── index.ts            # Routes with auth meta
│   ├── stores/
│   │   ├── auth.ts             # Pinia: token, user, login/logout
│   │   └── app.ts              # Pinia: theme, locale, sidebar
│   ├── layouts/
│   │   ├── AdminLayout.vue     # Sidebar + topbar + <router-view>
│   │   └── AuthLayout.vue      # Centered card layout
│   ├── views/
│   │   ├── auth/
│   │   │   ├── LoginView.vue
│   │   │   └── ForgotPasswordView.vue
│   │   ├── dashboard/
│   │   │   └── DashboardView.vue
│   │   └── users/
│   │       ├── UserListView.vue
│   │       └── UserFormView.vue
│   ├── components/
│   │   ├── AppDataTable.vue    # Wrapper: PrimeVue DataTable + toolbar
│   │   ├── AppFormDialog.vue   # Create/edit dialog wrapper
│   │   ├── AppConfirm.vue      # Confirm delete dialog
│   │   ├── AppBreadcrumb.vue
│   │   └── AppThemeToggle.vue
│   ├── composables/
│   │   ├── useApi.ts           # Axios instance + auth header
│   │   ├── useCrud.ts          # Generic CRUD: list/create/update/delete
│   │   └── useToast.ts         # PrimeVue toast wrapper
│   ├── i18n/
│   │   ├── en.json
│   │   └── th.json
│   └── types/
│       └── api.ts              # API response type definitions
├── .env.example
├── vite.config.ts
└── tailwind.config.ts
```

## `useCrud` Composable

```typescript
// Generic CRUD for any resource
const {
  items,       // Ref<T[]>
  loading,     // Ref<boolean>
  pagination,  // Ref<Pagination>
  fetchList,   // (params?) => Promise<void>
  create,      // (data: Partial<T>) => Promise<T>
  update,      // (id, data: Partial<T>) => Promise<T>
  remove,      // (id) => Promise<void>
} = useCrud<User>('/api/v1/users')

// Usage in component
const { items: users, fetchList, create } = useCrud<User>('/api/v1/users')
onMounted(() => fetchList({ per_page: 20 }))
```

## API Integration

```typescript
// src/composables/useApi.ts
const api = axios.create({ baseURL: import.meta.env.VITE_API_URL })

// Auto-attach Bearer token
api.interceptors.request.use(config => {
  const auth = useAuthStore()
  if (auth.token) config.headers.Authorization = `Bearer ${auth.token}`
  return config
})

// Auto-logout on 401
api.interceptors.response.use(null, error => {
  if (error.response?.status === 401) useAuthStore().logout()
  return Promise.reject(error)
})
```

## Environment Variables

| Variable | Description | Example |
|----------|-------------|---------|
| `VITE_API_URL` | Backend API base URL | `https://api.example.com` |
| `VITE_APP_NAME` | App name in title | `Admin Panel` |
| `VITE_DEFAULT_LOCALE` | Default language | `en` |

## Routes

| Path | Component | Guard |
|------|-----------|-------|
| `/login` | LoginView | guest only |
| `/` | DashboardView | auth required |
| `/users` | UserListView | auth + `users.view` |
| `/users/create` | UserFormView | auth + `users.create` |
| `/users/:id/edit` | UserFormView | auth + `users.edit` |

## Related Projects

- [vue3-form-engine](https://github.com/kasidit-wansudon/vue3-form-engine)
- [vue3-data-table](https://github.com/kasidit-wansudon/vue3-data-table)
- [laravel-api-scaffold](https://github.com/kasidit-wansudon/laravel-api-scaffold)

## License

MIT
