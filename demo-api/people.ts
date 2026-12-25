export const permissionsOf = {
  admin: ['users.view', 'users.create', 'users.edit', 'users.delete'],
  editor: ['users.view', 'users.edit'],
  guest: [] as string[],
} as const

export type Role = keyof typeof permissionsOf

export interface Person {
  id: number
  name: string
  email: string
  role: Role
  active: boolean
  created_at: string
}

/** Accounts of the demo. They exist only in the memory of the development server. */
export const accounts: Record<string, string> = {
  'mali@example.com': 'demo-admin',
  'tom@example.com': 'demo-editor',
  'ivy@example.com': 'demo-guest',
}

const first = ['Anong', 'Bram', 'Chai', 'Dara', 'Elif', 'Farid', 'Gita', 'Hugo', 'Ines', 'Jun', 'Kanya', 'Lars', 'Maya', 'Nok', 'Omar', 'Ploy']
const last = ['Adams', 'Boonmee', 'Costa', 'Dahl', 'Eze', 'Fischer']

/** 60 invented people, the same ones at every start. */
export function seed(): Person[] {
  const people: Person[] = [
    { id: 1, name: 'Mali Srisuk', email: 'mali@example.com', role: 'admin', active: true, created_at: '2026-01-05T08:00:00Z' },
    { id: 2, name: 'Tom Berg', email: 'tom@example.com', role: 'editor', active: true, created_at: '2026-01-19T08:00:00Z' },
    { id: 3, name: 'Ivy Stone', email: 'ivy@example.com', role: 'guest', active: true, created_at: '2026-02-02T08:00:00Z' },
  ]
  for (let i = 0; people.length < 60; i++) {
    const name = `${first[i % first.length]} ${last[(i * 5 + Math.floor(i / 16)) % last.length]}`
    people.push({
      id: i + 4,
      name,
      email: `${name.toLowerCase().replace(' ', '.')}${i}@example.com`,
      role: i % 9 === 0 ? 'editor' : 'guest',
      active: i % 7 !== 3,
      created_at: new Date(Date.UTC(2026, 1, 3 + i * 4, 9, 30)).toISOString(),
    })
  }
  return people
}
