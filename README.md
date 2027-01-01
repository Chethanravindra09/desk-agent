# Daily Dashboard with a desktop agent

A personal task board that runs on your own laptop, plus a small AI agent you can talk to. The agent lives in the
dashboard's chat panel and as a 3D character on your desktop: he strolls along the bottom of the screen, sits at a
desk and types when idle, and comes when you press a shortcut.

- **Dashboard** (Next.js): to do / in progress / done columns, task types, due dates, notes, a 7-day chart.
- **Agent**: adds, updates and finishes tasks by chat; finds and reads files; searches the web; reads Microsoft 365
  mail, calendar and Teams; can send mail or Teams messages through its own browser after you approve.
- **Desktop character** (Electron + three.js): built-in character, or bring your own 3D model.

Everything runs locally and listens on `127.0.0.1` only. The agent runs on your Claude subscription through the
[Claude Agent SDK](https://docs.claude.com/en/api/agent-sdk/overview); no API key is needed if Claude Code is signed in.

## Requirements

| Needed for | What |
|---|---|
| Dashboard | Node.js 22 or newer |
| Agent | [Claude Code](https://claude.com/claude-code) installed and signed in (or a token from `claude setup-token`) |
| Desktop character | Linux desktop. Tested on GNOME (Wayland, through XWayland) |
| Auto-start | systemd user services |
| Sending mail / Teams | Google Chrome |
| Reading mail / Teams | The Microsoft 365 connector enabled in your Claude account |

The dashboard alone works anywhere Node runs. The character and the installer are Linux-only.

## Install

```sh
git clone <this repository> daily-dashboard
cd daily-dashboard
./install.sh
```

The installer builds the app, creates `.env.local` and `pip-rules.md` from the examples, installs two systemd user
services that start at login, and (on GNOME) binds **Ctrl+Alt+P** to call the character. Then open
<http://127.0.0.1:3000>.

Run `./install.sh` again after pulling new code or changing `.env.local`. `./install.sh --remove` takes the services
and the shortcut away and leaves your tasks and settings alone.

Without systemd: `npm install && npm run build && npm start`, and `npm run toy` for the character.

## Settings

| File | What it holds |
|---|---|
| `.env.local` | The agent's name (`NEXT_PUBLIC_AGENT_NAME`), optional Jira link base, model, Claude token, extra sign-in hosts. See `.env.example`. |
| `pip-rules.md` | The agent's personality and house rules, in plain language. Read on every message; no restart needed. |
| `data/tasks.json` | Your tasks. |
| `data/agent-notes.md` | What the agent has been allowed to remember about you. Edit or delete freely. |

None of these are in git.

## Using the character

- **Ctrl+Alt+P** or a click opens the chat; **Esc** or the **–** button closes it.
- **Drag** him anywhere: he sits there and stays. "Walk around" in the chat sets him free again.
- He checks in by himself at 09:30 (plan for the day), 14:00 (overdue tasks) and 17:30 (summary).

### Your own character

Put one of these in `toy/` and restart (`systemctl --user restart pip-toy`):

- `model.vrm` — a VRM avatar. Plays `toy/clips/walk.vrma`, `wave.vrma`, `idle.vrma` and `sit.vrma` if you add
  them (any VRM animation files with those names); otherwise it is posed by code.
- `model.glb` with animations named walk, idle, wave and sit — played as they are.
- `model.glb` with no skeleton but separately named parts (`Head`, `Right sleeve`, `Left sleeve`, `Right leg`,
  `Left leg`, `Right sneaker`, `Left sneaker`, `Right hand`, `Left hand`, optional `Tablet`) — knees and elbows are
  generated when it loads.

Model and clip files are not part of this repository; use ones you have the rights to.

## Sending mail and Teams messages

The Microsoft connector is used read-only. Sending happens in the agent's own Chrome profile
(`~/.config/pip-browser`), separate from your everyday browser:

```sh
npm run pip-login   # sign in to Outlook and Teams once, then close the window
```

## What the agent may do

The limits are enforced in code (`lib/policy.ts`), not only in its instructions:

- **Files**: may find and read files under `~/Projects` and `~/Downloads`. Credential files (`.env`, keys, `.ssh`, …) are refused.
- **Approve button**: deleting a task, moving a file to the Trash, remembering a fact, and every use of the browser
  happen only after you press Approve for that exact action. An approval works once and expires after 10 minutes.
- **Browser**: only Outlook, Teams and Microsoft sign-in pages (plus hosts you add), only a fixed set of actions
  (no scripts, no downloads), and only the one approved file may be attached. It never types passwords.
- **Microsoft 365 connector**: reading only.
- **Everything else** (shell, other tools, other connectors) is refused.

Be aware: an AI agent that reads mail and web pages can be misled by what it reads. The Approve step is there so
that nothing is sent or removed without you seeing it first. Read the approval card before you press it.

## Development

```sh
npm run dev     # dashboard with live reload
npm test        # unit tests (task validation, local-only guard, agent policy)
npm run toy     # the character, in the foreground
```

The dashboard service runs the built app, so after code changes run `./install.sh` (or `npm run build` and restart
`daily-dashboard.service`).

## Credits

Built with [Next.js](https://nextjs.org), [three.js](https://threejs.org), [three-vrm](https://github.com/pixiv/three-vrm),
[Electron](https://www.electronjs.org), [Playwright MCP](https://github.com/microsoft/playwright-mcp) and the Claude Agent SDK.

## Licence

[MIT](LICENSE). Character models and animation clips you add yourself keep their own licences.
