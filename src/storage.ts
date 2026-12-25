/** localStorage that may be missing or full (private windows, blocked cookies). Then settings last until a reload. */
export const storage = {
  get(key: string): string | null {
    try {
      return localStorage.getItem(`admin-kit.${key}`)
    } catch {
      return null
    }
  },
  set(key: string, value: string | null) {
    try {
      if (value === null) localStorage.removeItem(`admin-kit.${key}`)
      else localStorage.setItem(`admin-kit.${key}`, value)
    } catch { /* see above */ }
  },
}
