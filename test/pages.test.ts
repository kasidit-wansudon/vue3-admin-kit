import { AxiosError } from 'axios'
import { createPinia, setActivePinia } from 'pinia'
import { createMemoryHistory, type LocationQuery } from 'vue-router'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { plain } from '../src/api/client'
import { errorText, fieldErrors } from '../src/api/errors'
import { api } from '../src/api/http'
import { readListQuery, writeListQuery } from '../src/composables/useListQuery'
import en from '../src/i18n/en.json'
import th from '../src/i18n/th.json'
import { createAppRouter, safeTarget } from '../src/router'
import { useAuthStore } from '../src/stores/auth'
import { wire } from './wire'

let net: Awaited<ReturnType<typeof wire>>
beforeEach(async () => {
  localStorage.clear()
  setActivePinia(createPinia())
  net = await wire([api, plain])
})
afterEach(async () => {
  await net.close()
})

describe('routes', () => {
  it('send a stranger to the sign-in and remember where he wanted to go', async () => {
    const router = createAppRouter(createMemoryHistory())
    await router.push('/users?page=2')
    expect(router.currentRoute.value.fullPath).toBe('/login?redirect=/users?page=2')
  })

  it('send somebody who is signed in away from the sign-in', async () => {
    await useAuthStore().login('mali@example.com', 'demo-admin')
    const router = createAppRouter(createMemoryHistory())
    await router.push('/login?redirect=/users/create')
    expect(router.currentRoute.value.name).toBe('user-create')
    await router.push('/login?redirect=//evil.example')
    expect(router.currentRoute.value.fullPath).toBe('/')
  })

  it('decide nothing while the server cannot be reached', async () => {
    net.online = false
    const router = createAppRouter(createMemoryHistory())
    await router.push('/users')
    expect(useAuthStore().offline).toBe(true)
    expect(router.currentRoute.value.name).toBeUndefined()
  })
})

it('follows only redirects inside the site', () => {
  for (const good of ['/', '/users?page=2&sort=-name', '/users/4/edit#top']) expect(safeTarget(good)).toBe(good)
  for (const bad of ['//evil.example', '/\\evil.example', '/x\\..\\y', 'https://evil.example', 'javascript:alert(1)', '/\t/evil.example', '', undefined, ['/users', '/x']]) {
    expect(safeTarget(bad)).toBe('/')
  }
})

describe('the address of a list', () => {
  const rules = { sort: 'name', sortable: ['name', 'created_at'] }
  const normal = { page: 1, per_page: 10, sort: 'name', search: '' }

  it('survives whatever somebody types into it', () => {
    const odd: LocationQuery[] = [{ page: '-1' }, { page: '1.5' }, { page: 'abc' }, { page: '1e99' }, { per_page: '100000' }, { sort: 'password' }, { sort: '--name' }, { page: null }]
    for (const query of odd) {
      expect(readListQuery(query, rules)).toEqual(normal)
    }
    expect(readListQuery({ page: ['3', '4'] }, rules).page).toBe(3)
  })

  it('holds only what differs from the default, and reads back the same', () => {
    expect(writeListQuery(normal, rules)).toEqual({})
    const query = { page: 3, per_page: 25, sort: '-created_at', search: 'ก & b' }
    expect(readListQuery(writeListQuery(query, rules), rules)).toEqual(query)
  })
})

describe('errors', () => {
  const failure = (status: number, data: unknown) => new AxiosError('x', 'y', undefined, null, { status, data } as never)

  it('of the validation go to their fields', () => {
    expect(fieldErrors(failure(422, { message: 'm', errors: { email: ['first', 'second'], name: 'alone' } }))).toEqual({ email: 'first', name: 'alone' })
    for (const other of [failure(422, { message: 'm' }), failure(422, ''), failure(500, { errors: { a: ['b'] } }), new Error('x')]) expect(fieldErrors(other)).toBeNull()
  })

  it('of the server do not show its inside to the user', () => {
    expect(errorText(failure(500, { message: 'SQLSTATE[42S02]: users' }))).toBe(en.error.server)
    expect(errorText(failure(403, { message: 'Not for you' }))).toBe('Not for you')
    expect(errorText(failure(502, '<html>'))).toBe(en.error.server)
    expect(errorText(new AxiosError('Network Error'))).toBe(en.error.network)
  })
})

it('has every text in both languages, with the same placeholders', () => {
  const flat = (value: object, path = ''): [string, string][] =>
    Object.entries(value).flatMap(([key, v]) => (typeof v === 'string' ? [[path + key, [...new Set(v.match(/\{\w+\}/g))].sort().join()]] : flat(v as object, `${path}${key}.`)))
  expect(flat(th)).toEqual(flat(en))
})
