import { promises as fs } from 'node:fs'
import path from 'node:path'

export const STATUSES = ['todo', 'doing', 'done'] as const
export type Status = (typeof STATUSES)[number]
export type Task = {
  id: string
  title: string
  status: Status
  createdAt: string
  doneAt?: string
  jiraKey?: string
  url?: string
  kind?: string
  due?: string // YYYY-MM-DD
  note?: string
}

const str = (v: unknown) => typeof v === 'string'
const optStr = (v: unknown) => v === undefined || str(v)

// Validates what the browser sends before it replaces the file on disk.
export function parseTasks(input: unknown): Task[] {
  if (!Array.isArray(input)) throw new Error('tasks must be an array')
  return input.map((t, i) => {
    const ok =
      t && typeof t === 'object' &&
      str(t.id) && str(t.title) && t.title.trim() !== '' && str(t.createdAt) &&
      STATUSES.includes(t.status) &&
      optStr(t.doneAt) && optStr(t.jiraKey) && optStr(t.kind) && optStr(t.note) &&
      (t.due === undefined || /^\d{4}-\d{2}-\d{2}$/.test(t.due)) &&
      (t.url === undefined || /^https?:\/\//.test(t.url))
    if (!ok) throw new Error(`task ${i} is invalid`)
    const { id, title, status, createdAt, doneAt, jiraKey, url, kind, due, note } = t
    return { id, title, status, createdAt, doneAt, jiraKey, url, kind, due, note }
  })
}

export const tasksFile = () => process.env.TASKS_FILE ?? path.join(/*turbopackIgnore: true*/ process.cwd(), 'data', 'tasks.json')

export async function readTasks(): Promise<Task[]> {
  try {
    return parseTasks(JSON.parse(await fs.readFile(/*turbopackIgnore: true*/ tasksFile(), 'utf8')))
  } catch (e) {
    if ((e as NodeJS.ErrnoException).code === 'ENOENT') return []
    throw e
  }
}

// shortcut: whole-list replace, last write wins across two open tabs; switch to per-task updates if that ever bites.
export async function writeTasks(tasks: Task[]) {
  const f = tasksFile()
  await fs.mkdir(path.dirname(f), { recursive: true })
  // write-then-rename so a crash mid-write cannot truncate the task list
  await fs.writeFile(f + '.tmp', JSON.stringify(tasks, null, 2))
  await fs.rename(f + '.tmp', f)
}
