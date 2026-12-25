import { computed } from 'vue'
import { useRoute, useRouter, type LocationQuery } from 'vue-router'

export interface ListQuery {
  page: number
  per_page: number
  /** Field name, with a minus in front for descending. */
  sort: string
  search: string
}

export interface ListRules {
  sort: string
  sortable: readonly string[]
  per_page?: number
  sizes?: readonly number[]
}

const text = (value: LocationQuery[string] | undefined) => (Array.isArray(value) ? value[0] : value) ?? ''

/** Reads the address. Anybody can type into it, so whatever makes no sense becomes the default. */
export function readListQuery(query: LocationQuery, rules: ListRules): ListQuery {
  const { sizes = [10, 25, 50], sortable } = rules
  const page = Number(text(query.page))
  const size = Number(text(query.per_page))
  const sort = text(query.sort)
  return {
    page: Number.isSafeInteger(page) && page > 0 ? page : 1,
    per_page: sizes.includes(size) ? size : (rules.per_page ?? sizes[0]!),
    sort: sortable.includes(sort.replace(/^-/, '')) ? sort : rules.sort,
    search: text(query.search).slice(0, 200),
  }
}

/** Only what differs from the default goes into the address. */
export function writeListQuery(query: ListQuery, rules: ListRules): Record<string, string> {
  const normal = readListQuery({}, rules)
  return Object.fromEntries(
    (Object.keys(normal) as (keyof ListQuery)[]).filter((key) => query[key] !== normal[key]).map((key) => [key, String(query[key])]),
  )
}

/**
 * Page, sorting and search of a list, kept in the address. So "back" returns to the same rows, a reload keeps
 * them, and the link can be sent to a colleague.
 */
export function useListQuery(rules: ListRules) {
  const route = useRoute()
  const router = useRouter()
  const query = computed(() => readListQuery(route.query, rules))

  /** A new search or order starts at page 1. Typing replaces the entry in the history, paging adds one. */
  function change(part: Partial<ListQuery>, how: 'push' | 'replace' = 'push') {
    const next = { ...query.value, ...('page' in part ? {} : { page: 1 }), ...part }
    return router[how]({ query: writeListQuery(next, rules) })
  }
  return { query, change }
}
