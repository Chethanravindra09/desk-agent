import { askAgent, isSessionId } from '@/lib/agent'
import { denyNonLocal } from '@/lib/guard'

// { message, sessionId? } to talk to Pip, or { approve: id, sessionId } when the user presses Approve.
export async function POST(request: Request) {
  const denied = denyNonLocal(request)
  if (denied) return denied
  const { message, sessionId, approve } = await request.json().catch(() => ({}))
  const okMessage = typeof message === 'string' && !!message.trim() && message.length <= 4000
  if ((!okMessage && !isSessionId(approve)) || (sessionId !== undefined && !isSessionId(sessionId)))
    return Response.json({ error: 'Send { message } as text, up to 4000 characters.' }, { status: 400 })
  try {
    return Response.json(await askAgent(isSessionId(approve) ? '' : message.trim(), sessionId, isSessionId(approve) ? approve : undefined))
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 502 })
  }
}
