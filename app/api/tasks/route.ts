import { connection } from 'next/server'
import { denyNonLocal } from '@/lib/guard'
import { parseTasks, readTasks, writeTasks } from '@/lib/tasks'

export async function GET(request: Request) {
  const denied = denyNonLocal(request)
  if (denied) return denied
  await connection() // always answer at request time, never from a build-time snapshot
  return Response.json(await readTasks())
}

export async function PUT(request: Request) {
  const denied = denyNonLocal(request)
  if (denied) return denied
  let tasks
  try {
    tasks = parseTasks(await request.json())
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 })
  }
  await writeTasks(tasks)
  return Response.json(tasks)
}
