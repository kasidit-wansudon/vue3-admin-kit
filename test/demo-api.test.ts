import axios from 'axios'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { wire } from './wire'

let clock = 0
let net: Awaited<ReturnType<typeof wire>>
beforeEach(async () => {
  clock = 1_000_000
  net = await wire([axios.create()], { tokenSeconds: 60, now: () => clock })
})
afterEach(async () => {
  await net.close()
})

async function signIn(name: 'mali' | 'tom' | 'ivy') {
  const role = { mali: 'admin', tom: 'editor', ivy: 'guest' }[name]
  const { data } = await net.send('POST', '/api/v1/auth/login', { email: `${name}@example.com`, password: `demo-${role}` })
  const headers = { Authorization: `Bearer ${(data as { access_token: string }).access_token}` }
  return async (method: string, path: string, body?: unknown) => {
    const answer = await net.send(method, `/api/v1/${path}`, body, headers)
    return [answer.status, answer.data] as [number, { errors?: Record<string, string[]>; data: Record<string, unknown> }]
  }
}

it('ends the whole session when a refresh token comes a second time', async () => {
  const call = await signIn('mali')
  const stolen = net.cookie
  expect((await net.send('POST', '/api/v1/auth/refresh')).status).toBe(200)
  const fresh = net.cookie
  net.cookie = stolen
  expect((await net.send('POST', '/api/v1/auth/refresh')).status).toBe(401)
  net.cookie = fresh
  expect((await net.send('POST', '/api/v1/auth/refresh')).status).toBe(401)
  expect((await call('GET', 'stats'))[0]).toBe(401)
})

it('checks the rights itself and does not trust the buttons', async () => {
  const guest = await signIn('ivy')
  const editor = await signIn('tom')
  expect((await guest('GET', 'users'))[0]).toBe(403)
  expect((await editor('GET', 'users'))[0]).toBe(200)
  expect((await editor('POST', 'users', { name: 'a', email: 'a@b.co', role: 'admin' }))[0]).toBe(403)
  expect((await editor('DELETE', 'users/9'))[0]).toBe(403)
  expect((await editor('PATCH', 'users/2', { role: 'admin' }))[1].errors).toHaveProperty('role')
  expect((await editor('PATCH', 'users/9', { role: 'admin' }))[1].errors).toHaveProperty('role')
})

it('does not let an administrator lock himself out', async () => {
  const admin = await signIn('mali')
  expect((await admin('DELETE', 'users/1'))[0]).toBe(422)
  expect((await admin('PATCH', 'users/1', { role: 'guest' }))[0]).toBe(422)
  expect((await admin('PATCH', 'users/1', { active: false }))[0]).toBe(422)
})

it('validates, and names the field', async () => {
  const admin = await signIn('mali')
  const [status, { errors }] = await admin('POST', 'users', { name: ' ', email: 'TOM@example.com', role: 'toString' })
  expect(status).toBe(422)
  expect(Object.keys(errors!)).toEqual(['name', 'email', 'role'])
  expect((await admin('POST', 'users', '[1]'))[0]).toBe(400)
  expect((await admin('POST', 'users', '{'))[0]).toBe(400)
  const [, made] = await admin('POST', 'users', { id: 1, name: 'New', email: 'new@example.com', role: 'guest', created_at: 'x' })
  expect(made.data.id).toBe(61)
})

it('signs a person out who was switched off, and slows down guessing', async () => {
  const admin = await signIn('mali')
  const tom = await signIn('tom')
  await admin('PATCH', 'users/2', { active: false })
  expect((await tom('GET', 'stats'))[0]).toBe(401)
  const guess = () => net.send('POST', '/api/v1/auth/login', { email: 'ivy@example.com', password: 'x' }).then((r) => r.status)
  for (let i = 0; i < 5; i++) expect(await guess()).toBe(422)
  expect(await guess()).toBe(429)
  clock += 61_000
  expect(await guess()).toBe(422)
})
