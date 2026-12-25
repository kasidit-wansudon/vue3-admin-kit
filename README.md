# vue3-admin-kit

A starting point for an admin panel: Vue 3, TypeScript, PrimeVue 4, Pinia and Vue Router, for an API that answers the way Laravel does. It has a sign-in, an overview, one complete resource (users) and the pieces to add the next one. In English and Thai, light and dark.

What it cares about most is the moment a session ends. In many panels you press "Save", land on the sign-in page, and what you typed is gone. Here a dialog asks for the password on top of the form, and then the refused request is sent again.

## Quick start

Needs Node 22.22.2 or newer.

```bash
git clone https://github.com/kasidit-wansudon/vue3-admin-kit
cd vue3-admin-kit
npm install
npm run dev
```

No backend is needed: the development server answers `/api/v1` with a [demo API](demo-api/api.ts) and 60 invented users, which last until it is restarted.

| Account | Password | Rights |
|---|---|---|
| `mali@example.com` | `demo-admin` | everything |
| `tom@example.com` | `demo-editor` | see and change users |
| `ivy@example.com` | `demo-guest` | only the overview |

To see a session end: sign in, open a user, change the name, and end the session behind the page's back in the browser's console. Then press "Save".

```js
fetch('/api/v1/auth/logout', { method: 'POST' })
```

## What is in it

**Session** ([`stores/auth.ts`](src/stores/auth.ts), [`api/http.ts`](src/api/http.ts))
- The access token is kept in memory only, the refresh token in an HttpOnly cookie. Neither is in localStorage.
- When the token expires, all waiting requests share one renewal and are repeated. Tabs take turns, so a server that accepts each refresh token once does not end the session.
- A lost connection does not sign anybody out. Signing out without a connection is completed at the next start.
- Signing out in one tab reaches the others. If another tab signs in as somebody else, the page starts over with nothing of the first user left.

**Lists** ([`useCrud`](src/composables/useCrud.ts), [`useListQuery`](src/composables/useListQuery.ts), [`AppDataTable`](src/components/AppDataTable.vue))
- Search, order and page are in the address, so "back", reload and a link to a colleague show the same rows.
- An older answer never replaces a newer one. Deleting the last row of the last page shows the page before it.

**Forms** ([`UserFormView`](src/views/UserFormView.vue))
- Messages of a 422 answer appear at their fields. When a user is edited, only changed fields are sent. Leaving with unsaved changes asks first, also for what was typed while the form was being saved.

**Rights:** a route names the right it needs, buttons ask `auth.can('users.create')`. This only decides what is shown; the API has to check every request itself, as the demo API does.

## `useCrud`

```ts
import { useCrud } from './composables/useCrud'
import type { User } from './api/types'

const {
  items,       // Ref<User[]>
  loading,     // Ref<boolean>
  error,       // Ref: why the last fetchList failed, or null
  pagination,  // Ref<{ current_page, per_page, total, last_page }>
  fetchList,   // (params?) => Promise<void>, never rejects; without params it repeats the last request
  find,        // (id) => Promise<User>
  create,      // (data) => Promise<User>
  update,      // (id, data) => Promise<User>, sends PATCH
  remove,      // (id) => Promise<void>
} = useCrud<User>('/api/v1/users')

await fetchList({ per_page: 20, sort: '-created_at' })
```

`find`, `create`, `update` and `remove` reject when the server refuses. After a change the list is loaded again. Call it inside `setup`; open list requests then stop together with the page.

To add a resource: a type in `src/api/types.ts`, a list and a form view modelled on the two user views, routes with their `permission` in `src/router/index.ts`, a line in `src/components/AppNav.vue`, texts in `src/i18n/en.json` and `th.json`. A text that is missing in Thai is a type error.

## Your API

```bash
cp .env.example .env
```

| Variable | |
|---|---|
| `VITE_API_URL` | Address of your API, for example `https://api.example.com`. Empty means the address of the site itself. As soon as it is set, the demo API is off. |
| `VITE_APP_NAME` | Name in the side bar and the browser tab |
| `VITE_DEFAULT_LOCALE` | `en` or `th` for a first visit |

It has to answer these requests; [`src/api/types.ts`](src/api/types.ts) has the types.

| Request | Answer |
|---|---|
| `POST /api/v1/auth/login` `{ email, password }` | `{ access_token, user: { id, name, email, role, permissions } }` and the refresh cookie |
| `POST /api/v1/auth/refresh` | The same with a new cookie, or 401 when the session is over |
| `POST /api/v1/auth/logout` | 204, removes the cookie |
| `GET /api/v1/stats` | `{ data: { total, active, by_role, newest } }` |
| `GET /api/v1/users?page&per_page&sort&search` | `{ data: [...], meta: { current_page, per_page, total, last_page } }` |
| `GET`, `PATCH`, `DELETE /api/v1/users/:id`, `POST /api/v1/users` | `{ data: user }`, or 204 after a delete |

Errors are `{ message, errors? }` with a list of messages per field, as in Laravel's validation. Every request carries `Accept-Language`. An API on another origin must allow credentials for your site (CORS), and its cookie needs `SameSite=None; Secure` if it is another site altogether.

This is the format of Laravel's API resources; the kit has been run against the demo API only, not against a real Laravel application.

## Publish

```bash
npm run build      # into dist/
npm run preview    # serves dist/ together with the demo API
```

`dist/` is a static site. The web server has to answer unknown paths with `index.html`. The demo API is not part of the build.

## Limits

- No registration, forgotten password or two-factor sign-in: they depend on your backend.
- If two people change the same field of the same user, the later save wins.
- If the answer to a renewal gets lost on the way, a server that accepts each refresh token once refuses the next one. Then the password is asked, as for any session that has ended.
- Tabs take turns through the Web Locks API, which browsers offer on HTTPS and localhost only. Over plain HTTP two tabs may renew at the same time.
- Stays on PrimeVue 4, which is under the MIT license. PrimeVue 5 has a license of its own.
- Checked on 25 December 2026 in Chromium 161, Firefox 162 and WebKit 27.2, the engine of Safari (the builds of Playwright 1.66). Not checked in Safari itself or on a phone.

## Tests

```bash
npm test               # session, lists, routes and demo API, over real HTTP
npm run test:browser   # the built site in Chrome: five tabs, rights, forms, both languages, axe, phone widths
npm run typecheck
npm run lint
```

`test:browser` needs a Chrome or Chromium; `CHROME_PATH=/path/to/chrome` names one that is not found by itself. For the other two engines: `npx playwright-core install firefox webkit`, then `ENGINE=firefox npm run test:browser` or `ENGINE=webkit npm run test:browser`. All tests use the demo API, whatever address is in `.env`.

## License

[MIT](LICENSE)
