'use client'

import { useEffect, useRef, useState } from 'react'
import type { Status, Task } from '@/lib/tasks'

// the agent's display name: set NEXT_PUBLIC_AGENT_NAME in .env.local, then rebuild
const NAME = process.env.NEXT_PUBLIC_AGENT_NAME || 'Pip'

const COLUMNS: [Status, string][] = [['todo', 'To do'], ['doing', 'In progress'], ['done', 'Done today']]
const JIRA_URL = process.env.NEXT_PUBLIC_JIRA_URL?.replace(/\/+$/, '')
const KINDS = ['Task', 'Bug', 'Meeting', 'Review', 'Follow-up', 'Personal']
// quiet convenience: a title starting with an issue key such as "ABC-123 Fix login" gets a link to that issue
const JIRA_KEY = /^([A-Z][A-Z0-9_]*)-(\d+)[\s:,-]*(.*)$/
const localDay = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`
const isToday = (iso?: string) => !!iso && new Date(iso).toDateString() === new Date().toDateString()
const shortDate = (iso: string) => new Date(iso).toLocaleDateString(undefined, { day: 'numeric', month: 'short' })

export default function Dashboard() {
  // null = not loaded; editing stays off until the saved list is in, so a failed load can never overwrite it
  const [tasks, setTasks] = useState<Task[] | null>(null)
  const [error, setError] = useState('')
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState(KINDS[0])
  const [due, setDue] = useState('')
  const [note, setNote] = useState('')
  const [pipOpen, setPipOpen] = useState(false)
  const [chat, setChat] = useState<{ me: boolean; text: string; approval?: { id: string; action: string; file?: string } }[]>([])
  const [question, setQuestion] = useState('')
  const [busy, setBusy] = useState(false)
  const [sessionId, setSessionId] = useState<string>()
  const [greeting, setGreeting] = useState('')
  const [today, setToday] = useState('') // set after mount: the prerendered page must not bake in the build date

  useEffect(() => {
    const h = new Date().getHours()
    setGreeting(h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening')
    setToday(new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long' }))
    loadTasks()
    // the agent can change the board from the desktop toy, so look for changes every few seconds while the page is visible
    const poll = setInterval(() => document.visibilityState === 'visible' && loadTasks(true), 4000)
    return () => clearInterval(poll)
  }, [])

  // counts local edits, so a background refresh that started before an edit never overwrites it
  const edits = useRef(0)

  function loadTasks(quiet = false) {
    const seen = edits.current
    fetch('/api/tasks')
      .then(r => (r.ok ? r.json() : Promise.reject(new Error(`HTTP ${r.status}`))))
      .then(list => seen === edits.current && setTasks(list))
      .catch(e => quiet || setError(`Could not load tasks: ${e.message}`))
  }

  function ask(e: React.FormEvent) {
    e.preventDefault()
    const message = question.trim()
    if (!message || busy) return
    setQuestion('')
    setChat(c => [...c, { me: true, text: message }])
    talk({ message })
  }

  // also used by the Approve button, which sends { approve: id } in place of a message
  async function talk(body: { message: string } | { approve: string }) {
    setBusy(true)
    setChat(c => c.map(m => ({ ...m, approval: undefined }))) // an approval can be used once
    try {
      const r = await fetch('/api/agent', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ ...body, sessionId }) })
      const d = await r.json()
      if (!r.ok) throw new Error(d.error)
      setSessionId(d.sessionId)
      setChat(c => [...c, { me: false, text: d.reply, approval: d.approval }])
      loadTasks() // the agent may have changed the board
    } catch (err) {
      setChat(c => [...c, { me: false, text: `Sorry, that failed: ${(err as Error).message}` }])
    }
    setBusy(false)
  }

  function save(next: Task[]) {
    edits.current++
    setTasks(next)
    fetch('/api/tasks', { method: 'PUT', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(next) })
      .then(r => (r.ok ? setError('') : Promise.reject(new Error(`HTTP ${r.status}`))))
      .catch(e => setError(`Last change was not saved: ${e.message}`))
  }

  function add(input: string) {
    const text = input.trim()
    if (!tasks || !text) return
    const [, project, number, rest] = text.match(JIRA_KEY) ?? []
    const jiraKey = project && `${project}-${number}`
    const id = Date.now().toString(36) + Math.random().toString(36).slice(2, 8)
    save([
      ...tasks,
      {
        id,
        title: jiraKey ? rest || jiraKey : text,
        status: 'todo',
        createdAt: new Date().toISOString(),
        jiraKey,
        url: jiraKey && JIRA_URL ? `${JIRA_URL}/browse/${jiraKey}` : undefined,
        kind,
        due: due || undefined,
        note: note.trim() || undefined,
      },
    ])
  }

  const move = (t: Task, status: Status) =>
    save(tasks!.map(x => (x.id === t.id ? { ...x, status, doneAt: status === 'done' ? new Date().toISOString() : undefined } : x)))

  const visible = (status: Status) =>
    (tasks ?? []).filter(t => t.status === status && (status !== 'done' || isToday(t.doneAt)))
  const doneEarlier = (tasks ?? []).filter(t => t.status === 'done' && !isToday(t.doneAt)).length
  const counts = { todo: visible('todo').length, doing: visible('doing').length, done: visible('done').length }
  const total = counts.todo + counts.doing + counts.done
  const pct = total ? Math.round((counts.done / total) * 100) : 0
  // built only once tasks are loaded: dates must not be computed during the build-time prerender
  const week = !tasks ? [] : Array.from({ length: 7 }, (_, i) => {
    const d = new Date()
    d.setDate(d.getDate() - (6 - i))
    return {
      label: d.toLocaleDateString(undefined, { weekday: 'short' }),
      n: tasks.filter(t => t.doneAt && new Date(t.doneAt).toDateString() === d.toDateString()).length,
    }
  })
  const weekMax = Math.max(1, ...week.map(d => d.n))

  return (
    <main>
      <header className="hero">
        <div>
          <p className="eyebrow">{greeting || 'Daily dashboard'}</p>
          <h1>{today || 'Today'}</h1>
          <p className="sub">
            {total === 0 ? 'Nothing planned yet — add your first task below.' : `${counts.done} of ${total} done · ${counts.doing} in progress · ${counts.todo} to do`}
          </p>
        </div>
        <div className="ring" style={{ '--p': pct } as React.CSSProperties} role="img" aria-label={`${pct}% of today's tasks done`}>
          <b>{pct}%</b>
          <span>done today</span>
        </div>
      </header>

      {error && <p role="alert" className="error banner">{error}</p>}

      <section className="stats" aria-label="Summary">
        <div className="tile" data-status="todo"><i aria-hidden>○</i><b>{counts.todo}</b><span>To do</span></div>
        <div className="tile" data-status="doing"><i aria-hidden>▶</i><b>{counts.doing}</b><span>In progress</span></div>
        <div className="tile" data-status="done"><i aria-hidden>✓</i><b>{counts.done}</b><span>Done today</span></div>
        <div className="week">
          <h3>
            Last 7 days <b>{week.reduce((n, d) => n + d.n, 0)} done</b>
          </h3>
          <ol>
            {week.map((d, i) => (
              <li key={i} data-today={i === 6} style={{ '--h': d.n / weekMax } as React.CSSProperties} title={`${d.label}: ${d.n} done`}>
                <small>{d.n || ''}</small>
                <i aria-hidden />
                <span>{d.label}</span>
              </li>
            ))}
          </ol>
        </div>
      </section>

      <form
        className="add"
        onSubmit={e => {
          e.preventDefault()
          add(title)
          setTitle('')
          setDue('')
          setNote('')
        }}
      >
        <span aria-hidden>+</span>
        <input
          value={title}
          onChange={e => setTitle(e.target.value)}
          placeholder="What do you need to do? Any task, bug, meeting, review…"
          aria-label="New task"
          disabled={!tasks}
        />
        <select value={kind} onChange={e => setKind(e.target.value)} aria-label="Type" disabled={!tasks}>
          {KINDS.map(k => <option key={k}>{k}</option>)}
        </select>
        <input type="date" className="due" value={due} onChange={e => setDue(e.target.value)} aria-label="Due date (optional)" title="Due date (optional)" disabled={!tasks} />
        <button disabled={!tasks || !title.trim()}>Add task</button>
        <input
          className="note"
          value={note}
          onChange={e => setNote(e.target.value)}
          placeholder="Notes (optional) — who asked, details, links…"
          aria-label="Notes (optional)"
          disabled={!tasks}
        />
      </form>

      <section className="board" aria-label="My tasks">
        {COLUMNS.map(([status, label]) => (
          <div key={status} className="column" data-status={status}>
            <h2>
              <i aria-hidden /> {label} <span>{counts[status]}</span>
            </h2>
            {tasks && counts[status] === 0 && <p className="empty">Nothing here</p>}
            <ul>
              {visible(status).map(t => (
                <li key={t.id} className="card" data-status={status}>
                  <button
                    className="check"
                    onClick={() => move(t, status === 'done' ? 'todo' : 'done')}
                    aria-label={status === 'done' ? `Reopen ${t.title}` : `Mark ${t.title} done`}
                  >
                    ✓
                  </button>
                  <div className="body">
                    <p>{t.title}</p>
                    {t.note && <p className="note" title={t.note} tabIndex={0}>{t.note}</p>}
                    <div className="meta">
                      {t.kind && <span className="kind" data-kind={t.kind}>{t.kind}</span>}
                      {t.due && status !== 'done' && (
                        <span className="duechip" data-late={t.due < localDay()}>
                          {t.due === localDay() ? 'Due today' : t.due < localDay() ? `Overdue · ${shortDate(t.due + 'T00:00')}` : `Due ${shortDate(t.due + 'T00:00')}`}
                        </span>
                      )}
                      {t.jiraKey &&
                        (t.url ? (
                          <a className="key" href={t.url} target="_blank" rel="noreferrer">{t.jiraKey}</a>
                        ) : (
                          <span className="key">{t.jiraKey}</span>
                        ))}
                      {status !== 'done' && !isToday(t.createdAt) && <small>since {shortDate(t.createdAt)}</small>}
                      <span className="actions">
                        {status === 'todo' && <button onClick={() => move(t, 'doing')}>Start</button>}
                        {status === 'doing' && <button onClick={() => move(t, 'todo')}>Pause</button>}
                        <button className="ghost" onClick={() => save(tasks!.filter(x => x.id !== t.id))} aria-label={`Delete ${t.title}`}>
                          ✕
                        </button>
                      </span>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
            {status === 'done' && doneEarlier > 0 && <small className="earlier">{doneEarlier} finished on earlier days</small>}
          </div>
        ))}
      </section>

      <aside className="pip" aria-label={`${NAME}, your task helper`}>
        {pipOpen && (
          <div className="pipbox">
            <div className="log" aria-live="polite">
              <p>Hi, I&apos;m {NAME}. Tell me what to add, start or finish, or ask what&apos;s on your plate.</p>
              {chat.map((m, i) => (
                <p key={i} data-me={m.me}>
                  {m.text}
                  {m.approval && (
                    <span className="approve">
                      <strong>{NAME} wants to:</strong> {m.approval.action}
                      {m.approval.file && <em>File: {m.approval.file}</em>}
                      <span>
                        <button onClick={() => talk({ approve: m.approval!.id })} disabled={busy}>Approve</button>
                        <button className="ghost" onClick={() => talk({ message: 'No, cancel that.' })} disabled={busy}>Cancel</button>
                      </span>
                    </span>
                  )}
                </p>
              ))}
              {busy && <p className="thinking">{NAME} is thinking…</p>}
            </div>
            <form onSubmit={ask}>
              <input value={question} onChange={e => setQuestion(e.target.value)} placeholder={`Ask ${NAME}…`} aria-label={`Message to ${NAME}`} autoFocus />
              <button disabled={busy || !question.trim()}>Send</button>
            </form>
          </div>
        )}
        <button className="pipbtn" onClick={() => setPipOpen(o => !o)} aria-expanded={pipOpen}>
          <span aria-hidden>◉‿◉</span> {pipOpen ? 'Close' : `Ask ${NAME}`}
        </button>
      </aside>
    </main>
  )
}
