import test from 'node:test'
import assert from 'node:assert/strict'
import os from 'node:os'
import path from 'node:path'
import { parseTasks, readTasks, writeTasks } from './tasks.ts'

const task = { id: '1', title: 'Fix login', status: 'todo', createdAt: '2027-01-01T00:00:00Z' }

test('parseTasks keeps valid tasks and drops unknown fields', () => {
  assert.deepEqual(parseTasks([{ ...task, extra: 1 }]), [
    { ...task, doneAt: undefined, jiraKey: undefined, url: undefined, kind: undefined, due: undefined, note: undefined },
  ])
})

test('parseTasks rejects bad input', () => {
  for (const bad of [{}, [{ ...task, status: 'nope' }], [{ ...task, title: ' ' }], [{ ...task, url: 'javascript:alert(1)' }], [{ ...task, due: 'tomorrow' }], [null]])
    assert.throws(() => parseTasks(bad))
})

test('write then read round-trips, and a missing file is an empty list', async () => {
  process.env.TASKS_FILE = path.join(os.tmpdir(), `tasks-${process.pid}`, 'tasks.json')
  assert.deepEqual(await readTasks(), [])
  await writeTasks(parseTasks([task]))
  assert.equal((await readTasks())[0].title, 'Fix login')
})
