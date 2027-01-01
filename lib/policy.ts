// What the agent is allowed to touch. Every tool call the agent makes is checked here in code, so the limits
// hold even if the model is confused or a web page, file or e-mail tries to talk it into something.
import { realpathSync } from 'node:fs'
import os from 'node:os'
import path from 'node:path'

/** The agent's display name: NEXT_PUBLIC_AGENT_NAME in .env.local. */
export const NAME = process.env.NEXT_PUBLIC_AGENT_NAME || 'Pip'

export const ROOTS = ['Projects', 'Downloads'].map(d => path.join(os.homedir(), d))

const SECRET =
  /(^|\/)(\.env[^/]*|\.npmrc|\.netrc|\.pgpass|\.git-credentials|id_[a-z0-9_]+|[^/]*\.(pem|key|p12|pfx|jks|kdbx|keystore))$|\/\.(ssh|gnupg|aws|kube|docker)(\/|$)/i

/** The real location of a file the agent may see, or an error. Links are followed first, so a link cannot lead outside. */
export function safePath(p: string, roots = ROOTS): string {
  const real = realpathSync(path.resolve(p))
  const inside = roots.some(r => {
    const root = realpathSync(r)
    return real === root || real.startsWith(root + path.sep)
  })
  if (!inside) throw new Error(`${NAME} can only see files under Projects and Downloads.`)
  if (SECRET.test(real)) throw new Error(`That looks like a credentials file. ${NAME} does not open those.`)
  return real
}

// `op` marks an approval for one exact local operation (delete, trash, remember); it never unlocks the browser
export type Approval = { action: string; file?: string; op?: string }

const MS = 'mcp__claude_ai_Microsoft_365__'
const MS_READ = new Set([
  'read_resource', 'get_me', 'get_granted_scopes', 'search_people',
  'outlook_email_search', 'outlook_calendar_search', 'find_meeting_availability', 'outlook_find_available_time',
  'chat_message_search', 'teams_list_chats', 'teams_list_teams', 'teams_list_channels', 'teams_list_channel_messages',
  'sharepoint_search', 'sharepoint_folder_search', 'sharepoint_find_site',
])
// The connector is used for reading only. Sending mail or Teams messages happens in the browser, after approval.
const BROWSER = 'mcp__browser__'
// Only these browser actions exist for the agent. Anything else the browser server offers (running scripts,
// reading network traffic, saving files, installing things) is refused, including tools added in future versions.
const BROWSER_OK = new Set(
  ['navigate', 'navigate_back', 'click', 'type', 'fill_form', 'press_key', 'select_option', 'hover', 'drag', 'find', 'snapshot', 'take_screenshot', 'wait_for', 'tabs', 'handle_dialog', 'file_upload', 'close']
    .map(t => `${BROWSER}browser_${t}`),
)
const MS_HOST = /(^|\.)(office\.com|office365\.com|microsoft\.com|microsoftonline\.com|live\.com|cloud\.microsoft|sharepoint\.com)$/
// extra sign-in hosts a company puts in front of Microsoft 365 (for example a security proxy): AGENT_BROWSER_EXTRA_HOSTS=example.com,other.com
const extraHosts = () => (process.env.AGENT_BROWSER_EXTRA_HOSTS ?? '').split(',').map(h => h.trim().toLowerCase()).filter(Boolean)
const NEED = 'This needs the user to press Approve first: call request_approval, then stop and wait.'

const msUrl = (u: unknown) => {
  try {
    const url = new URL(String(u))
    return url.protocol === 'https:' && (MS_HOST.test(url.hostname) || extraHosts().some(h => url.hostname === h || url.hostname.endsWith('.' + h)))
  } catch {
    return false
  }
}

/** True when a browser tool result shows a page outside the allowed hosts (a link or redirect led away). The approval is then withdrawn. */
// shortcut: reads the current tab's "Page URL" line from the browser server's reply; a page opened in a background tab is only caught when it becomes current.
export const offSite = (response: unknown) =>
  [...JSON.stringify(response ?? '').matchAll(/Page URL:\s*([^\s"\\]+)/g)].some(m => m[1] !== 'about:blank' && !msUrl(m[1]))

/** true = allowed; otherwise the reason it is refused (shown to the model). Unknown tools are refused. */
export function judge(tool: string, input: unknown, approved?: Approval): true | string {
  const args = (input ?? {}) as Record<string, unknown>
  if (tool.startsWith('mcp__tasks__') || tool === 'WebSearch' || tool === 'ToolSearch') return true
  if (tool.startsWith(MS)) {
    return MS_READ.has(tool.slice(MS.length)) || `The Microsoft 365 connector is read-only for ${NAME}. To send, use the browser after approval.`
  }
  if (tool.startsWith(BROWSER)) {
    if (!BROWSER_OK.has(tool)) return 'That browser action is switched off.'
    if (!approved || approved.op) return NEED
    if (args.url !== undefined && !msUrl(args.url)) return 'The browser may only open Outlook, Teams and Microsoft sign-in pages.'
    if (args.filename !== undefined) return `${NAME} may not save browser output to a file.`
    if (args.paths !== undefined || tool.endsWith('file_upload')) {
      const paths = ([] as unknown[]).concat(args.paths ?? [])
      if (!approved.file || !paths.length || paths.some(p => p !== approved.file)) return 'Only the file the user approved may be attached.'
    }
    return true
  }
  return `${NAME} does not have that tool.`
}
