/**
 * A small API in the style of Laravel, so that the kit runs without a backend: paginated lists with `meta`,
 * 422 with `errors`, permissions checked on every request, refresh tokens that work once.
 * For development and tests. It keeps everything in memory and has no real password storage.
 */
import { randomBytes } from 'node:crypto'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { accounts, permissionsOf, seed, type Person, type Role } from './people.ts'

export interface DemoOptions {
  /** Life of an access token in seconds. */
  tokenSeconds?: number
  now?: () => number
}

class Refusal extends Error {
  constructor(readonly status: number, message: string, readonly errors?: Record<string, string[]>) {
    super(message)
  }
}

const texts = {
  en: { login: 'These credentials do not match our records.', many: 'Too many attempts. Try again in a minute.', required: 'This field is required.', email: 'Enter a valid e-mail address.', taken: 'This e-mail address is already in use.', role: 'Choose a role.', self: 'You cannot delete your own account.', demote: 'You cannot take away your own rights.', forbidden: 'You are not allowed to do this.', missing: 'Not found.', auth: 'Unauthenticated.', invalid: 'Some fields are not valid.' },
  th: { login: 'อีเมลหรือรหัสผ่านไม่ถูกต้อง', many: 'ลองหลายครั้งเกินไป รอหนึ่งนาทีแล้วลองใหม่', required: 'ต้องกรอกช่องนี้', email: 'รูปแบบอีเมลไม่ถูกต้อง', taken: 'อีเมลนี้ถูกใช้แล้ว', role: 'เลือกบทบาท', self: 'ลบบัญชีของตัวเองไม่ได้', demote: 'ถอนสิทธิ์ของตัวเองไม่ได้', forbidden: 'คุณไม่มีสิทธิ์ทำรายการนี้', missing: 'ไม่พบข้อมูล', auth: 'ยังไม่ได้เข้าสู่ระบบ', invalid: 'มีบางช่องไม่ถูกต้อง' },
}

export function createDemoApi({ tokenSeconds = 60, now = Date.now }: DemoOptions = {}) {
  const people = seed()
  let nextId = people.length + 1
  const access = new Map<string, { user: number; until: number; family: string }>()
  const refresh = new Map<string, { user: number; family: string; used: boolean }>()
  const failures = new Map<string, number[]>()

  const secret = () => randomBytes(24).toString('base64url')
  const cookieOf = (req: IncomingMessage) => /(?:^|;\s*)refresh=([^;]+)/.exec(req.headers.cookie ?? '')?.[1]
  const setCookie = (res: ServerResponse, value: string, age: number) =>
    res.setHeader('Set-Cookie', `refresh=${value}; HttpOnly; SameSite=Strict; Path=/api/v1/auth; Max-Age=${age}`)

  function endFamily(family: string) {
    for (const store of [access, refresh]) for (const [key, entry] of store) if (entry.family === family) store.delete(key)
  }

  function open(res: ServerResponse, person: Person, family = secret()) {
    const token = secret()
    const next = secret()
    access.set(token, { user: person.id, family, until: now() + tokenSeconds * 1000 })
    refresh.set(next, { user: person.id, family, used: false })
    setCookie(res, next, 30 * 24 * 3600)
    const { id, name, email, role } = person
    return { access_token: token, token_type: 'Bearer', expires_in: tokenSeconds, user: { id, name, email, role, permissions: permissionsOf[role] } }
  }

  return async function handle(req: IncomingMessage, res: ServerResponse, next?: () => void): Promise<void> {
    const url = new URL(req.url ?? '/', 'http://demo')
    if (!url.pathname.startsWith('/api/v1/')) return next?.()
    const path = url.pathname.slice('/api/v1/'.length)
    const t = texts[req.headers['accept-language']?.startsWith('th') ? 'th' : 'en']
    const send = (status: number, body?: unknown) => {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' })
      res.end(body === undefined ? undefined : JSON.stringify(body))
    }

    async function body(): Promise<Record<string, unknown>> {
      let raw = ''
      for await (const chunk of req) {
        raw += chunk
        if (raw.length > 100_000) throw new Refusal(413, 'Too large.')
      }
      try {
        const data: unknown = JSON.parse(raw || '{}')
        if (data && typeof data === 'object' && !Array.isArray(data)) return data as Record<string, unknown>
      } catch { /* answered below */ }
      throw new Refusal(400, 'Send a JSON object.')
    }

    function person(): Person {
      const entry = access.get(/^Bearer (.+)$/.exec(req.headers.authorization ?? '')?.[1] ?? '')
      const found = entry && entry.until > now() && people.find((p) => p.id === entry.user && p.active)
      if (!found) throw new Refusal(401, t.auth)
      return found
    }
    function allowed(permission: string): Person {
      const me = person()
      if (!(permissionsOf[me.role] as readonly string[]).includes(permission)) throw new Refusal(403, t.forbidden)
      return me
    }

    function check(data: Record<string, unknown>, old?: Person): Partial<Person> {
      const errors: Record<string, string[]> = {}
      const out: Partial<Person> = {}
      const wants = (key: string) => !old || key in data
      const text = (key: string) => (typeof data[key] === 'string' ? data[key].trim() : '')
      if (wants('name')) {
        out.name = text('name')
        if (!out.name) errors.name = [t.required]
      }
      if (wants('email')) {
        out.email = text('email').toLowerCase()
        if (!out.email) errors.email = [t.required]
        else if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(out.email)) errors.email = [t.email]
        else if (people.some((p) => p.email === out.email && p.id !== old?.id)) errors.email = [t.taken]
      }
      if (wants('role')) {
        if (typeof data.role === 'string' && Object.hasOwn(permissionsOf, data.role)) out.role = data.role as Role
        else errors.role = [t.role]
      }
      if (wants('active')) out.active = data.active !== false
      if (Object.keys(errors).length) throw new Refusal(422, t.invalid, errors)
      return out
    }

    function list() {
      const q = url.searchParams
      const search = (q.get('search') ?? '').trim().toLowerCase()
      const sort = q.get('sort') ?? 'name'
      const down = sort.startsWith('-')
      const key = (['name', 'email', 'role', 'created_at'].find((k) => k === sort.replace('-', '')) ?? 'name') as keyof Person
      const rows = people
        .filter((p) => `${p.name} ${p.email}`.toLowerCase().includes(search))
        .sort((a, b) => (String(a[key]).localeCompare(String(b[key])) || a.id - b.id) * (down ? -1 : 1))
      const per_page = Math.min(100, Math.max(1, Number(q.get('per_page')) || 15))
      const current_page = Math.max(1, Math.floor(Number(q.get('page')) || 1))
      return {
        data: rows.slice((current_page - 1) * per_page, current_page * per_page),
        meta: { current_page, per_page, total: rows.length, last_page: Math.max(1, Math.ceil(rows.length / per_page)) },
      }
    }

    async function route(): Promise<void> {
      const call = `${req.method} ${path}`
      if (call === 'POST auth/login') {
        const data = await body()
        const email = typeof data.email === 'string' ? data.email.trim().toLowerCase() : ''
        const recent = (failures.get(email) ?? []).filter((at) => at > now() - 60_000)
        if (recent.length >= 5) throw new Refusal(429, t.many)
        const who = people.find((p) => p.email === email && p.active)
        if (!who || !Object.hasOwn(accounts, email) || accounts[email] !== data.password) {
          failures.set(email, [...recent, now()])
          throw new Refusal(422, t.login, { email: [t.login] })
        }
        failures.delete(email)
        return send(200, open(res, who))
      }
      if (call === 'POST auth/refresh') {
        const old = refresh.get(cookieOf(req) ?? '')
        // A token that comes a second time was copied by somebody, or sent by two tabs at once. Nobody can tell
        // which, so the whole session ends. The kit has to take care that its own tabs never do this.
        if (old?.used) endFamily(old.family)
        const who = old && !old.used && people.find((p) => p.id === old.user && p.active)
        if (!who) {
          setCookie(res, '', 0)
          throw new Refusal(401, t.auth)
        }
        old.used = true
        return send(200, open(res, who, old.family))
      }
      if (call === 'POST auth/logout') {
        const old = refresh.get(cookieOf(req) ?? '')
        if (old) endFamily(old.family)
        setCookie(res, '', 0)
        return send(204)
      }
      if (call === 'GET stats') {
        person()
        const by_role = (Object.keys(permissionsOf) as Role[]).map((role) => ({ role, count: people.filter((p) => p.role === role).length }))
        const newest = [...people].sort((a, b) => b.created_at.localeCompare(a.created_at)).slice(0, 5)
        return send(200, { data: { total: people.length, active: people.filter((p) => p.active).length, by_role, newest } })
      }
      if (call === 'GET users') {
        allowed('users.view')
        return send(200, list())
      }
      if (call === 'POST users') {
        allowed('users.create')
        const data = check(await body())
        const created = { ...data, id: nextId++, created_at: new Date(now()).toISOString() } as Person
        people.push(created)
        return send(201, { data: created })
      }
      const id = /^users\/(\d+)$/.exec(path)?.[1]
      if (!id) throw new Refusal(404, t.missing)
      const me = allowed({ GET: 'users.view', PATCH: 'users.edit', DELETE: 'users.delete' }[req.method ?? ''] ?? 'nothing')
      const at = people.findIndex((p) => p.id === Number(id))
      const found = people[at]
      if (!found) throw new Refusal(404, t.missing)
      if (req.method === 'PATCH') {
        const change = check(await body(), found)
        // Without this an editor could make himself an administrator, or an administrator lock himself out.
        if (change.role && change.role !== found.role && (me.role !== 'admin' || me.id === found.id)) throw new Refusal(422, t.invalid, { role: [me.id === found.id ? t.demote : t.forbidden] })
        if (me.id === found.id && change.active === false) throw new Refusal(422, t.invalid, { active: [t.demote] })
        Object.assign(found, change)
      }
      if (req.method === 'DELETE') {
        if (me.id === found.id) throw new Refusal(422, t.self)
        people.splice(at, 1)
        return send(204)
      }
      return send(200, { data: found })
    }

    try {
      await route()
    } catch (error) {
      if (!(error instanceof Refusal)) throw error
      send(error.status, { message: error.message, ...(error.errors && { errors: error.errors }) })
    }
  }
}
