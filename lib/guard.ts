const LOCAL = /^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/

// Single-user local tool with no login: answer only requests addressed to this machine.
// The Host check stops DNS rebinding (a web page pointing its own domain at 127.0.0.1); the Origin
// check stops another website open in the browser from posting to the dashboard or its agent.
export function denyNonLocal(request: Request): Response | null {
  const origin = request.headers.get('origin')
  const ok = LOCAL.test(request.headers.get('host') ?? '') && (!origin || LOCAL.test(origin.replace(/^https?:\/\//, '')))
  return ok ? null : Response.json({ error: 'Local access only' }, { status: 403 })
}
