import { AxiosError, type AxiosInstance, type AxiosResponse, type InternalAxiosRequestConfig } from 'axios'
import { createServer } from 'node:http'
import type { AddressInfo } from 'node:net'
import { vi } from 'vitest'
import { createDemoApi, type DemoOptions } from '../demo-api/api'

export interface Call { method: string; path: string; token: string; status: number }

/**
 * The demo API behind a real HTTP server, and a small "browser" in front of it that keeps the cookie as a
 * browser does and can lose its network.
 */
export async function wire(clients: AxiosInstance[], options: DemoOptions = {}) {
  // The stores of earlier tests would answer as if they were other tabs. Real tabs are in walkthrough.mjs.
  vi.stubGlobal('BroadcastChannel', undefined)
  window.scrollTo = () => {}
  const api = createDemoApi(options)
  const server = createServer((req, res) => void api(req, res, () => void res.writeHead(404).end()))
  await new Promise<void>((resolve) => server.listen(0, '127.0.0.1', resolve))
  const origin = `http://127.0.0.1:${(server.address() as AddressInfo).port}`

  const browser = {
    cookie: '',
    online: true,
    calls: [] as Call[],
    /** Runs before a request goes out; a test can hold it back here. */
    before: (() => {}) as (call: string) => Promise<void> | void,
    /** Runs when the answer is there, before the app sees it. */
    after: (() => {}) as (call: string) => Promise<void> | void,
    log: () => browser.calls.map((c) => `${c.method} ${c.path} ${c.status}`),
    async send(method: string, path: string, body?: unknown, headers: Record<string, string> = {}) {
      const response = await fetch(origin + path, {
        method,
        headers: { ...headers, 'Content-Type': 'application/json', Cookie: browser.cookie },
        body: body === undefined ? undefined : typeof body === 'string' ? body : JSON.stringify(body),
      })
      const set = response.headers.getSetCookie()[0]
      if (set) browser.cookie = /Max-Age=0/.test(set) ? '' : set.split(';')[0]!
      const text = await response.text()
      return { status: response.status, data: (text ? JSON.parse(text) : undefined) as never, headers: response.headers }
    },
    close: () => new Promise((resolve) => server.close(resolve)),
  }

  const adapter = async (config: InternalAxiosRequestConfig): Promise<AxiosResponse> => {
    const method = config.method!.toUpperCase()
    const path = new URL(clients[0]!.getUri(config), 'http://app').href.slice('http://app'.length)
    const name = `${method} ${path}`
    await browser.before(name)
    if (config.signal?.aborted) throw new AxiosError('canceled', AxiosError.ERR_CANCELED, config)
    if (!browser.online) throw new AxiosError('Network Error', AxiosError.ERR_NETWORK, config)
    const headers = Object.fromEntries(Object.entries(config.headers.toJSON()).map(([k, v]) => [k, String(v)]))
    const { status, data } = await browser.send(method, path, config.data as string | undefined, headers)
    browser.calls.push({ method, path, token: headers.Authorization ?? '', status })
    await browser.after(name)
    const response = { status, data, statusText: '', headers: {}, config } as AxiosResponse
    if (status >= 400) throw new AxiosError(`Status ${status}`, AxiosError.ERR_BAD_REQUEST, config, null, response)
    return response
  }
  for (const client of clients) client.defaults.adapter = adapter
  return browser
}

/** A promise that the test opens. */
export function gate() {
  let open = () => {}
  const wait = new Promise<void>((resolve) => (open = resolve))
  return { wait, open }
}
