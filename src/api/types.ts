/** What the kit expects from the API: Laravel's pagination and validation answers. */

export interface User {
  id: number
  name: string
  email: string
  role: 'admin' | 'editor' | 'guest'
  active: boolean
  created_at: string
}

/** The person who is signed in. */
export interface Me {
  id: number
  name: string
  email: string
  role: string
  permissions: string[]
}

export interface Session {
  access_token: string
  user: Me
}

export interface Pagination {
  current_page: number
  per_page: number
  total: number
  last_page: number
}

export interface Page<T> {
  data: T[]
  meta: Pagination
}

export interface Stats {
  total: number
  active: number
  by_role: { role: User['role']; count: number }[]
  newest: User[]
}
