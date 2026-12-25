import axios from 'axios'

export const createClient = () =>
  axios.create({
    baseURL: import.meta.env.VITE_API_URL || '/',
    // The refresh cookie has to travel to an API on another subdomain, too.
    withCredentials: true,
    // Without this, api.get('https://elsewhere.example') would send our token there.
    allowAbsoluteUrls: false,
    timeout: 15_000,
    headers: { Accept: 'application/json' },
  })

/** For signing in and renewing only. It has no interceptors, so a failed renewal cannot start another one. */
export const plain = createClient()
