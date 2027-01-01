import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'
import { judge, offSite, safePath } from './policy.ts'

test('safePath allows files inside the roots and nothing else', () => {
  const base = fs.mkdtempSync(path.join(os.tmpdir(), 'pip-'))
  const root = path.join(base, 'Projects')
  fs.mkdirSync(path.join(root, 'app'), { recursive: true })
  for (const f of ['app/build.rpm', 'app/.env', 'app/.env.local', 'app/server.key']) fs.writeFileSync(path.join(root, f), 'x')
  fs.writeFileSync(path.join(base, 'outside.txt'), 'x')
  fs.symlinkSync(path.join(base, 'outside.txt'), path.join(root, 'link.txt'))

  assert.equal(safePath(path.join(root, 'app/build.rpm'), [root]), fs.realpathSync(path.join(root, 'app/build.rpm')))
  for (const bad of ['app/.env', 'app/.env.local', 'app/server.key', 'link.txt', '../outside.txt', 'app/../../outside.txt'])
    assert.throws(() => safePath(path.join(root, bad), [root]), bad)
})

test('judge: reading is free, the browser needs approval, the rest is refused', () => {
  const ms = 'mcp__claude_ai_Microsoft_365__'
  const ok = { action: 'send build.rpm to Asha', file: '/home/u/Downloads/build.rpm' }
  assert.equal(judge('mcp__tasks__add_task', {}), true)
  assert.equal(judge(ms + 'outlook_email_search', {}), true)
  assert.notEqual(judge(ms + 'outlook_send_mail', {}), true)
  assert.notEqual(judge(ms + 'outlook_send_mail', {}, ok), true) // connector never sends, even when approved
  assert.notEqual(judge(ms + 'teams_send_chat_message', {}, ok), true)
  assert.notEqual(judge(ms + 'outlook_batch_delete_messages', {}, ok), true)
  assert.notEqual(judge('Bash', { command: 'ls' }, ok), true)
  assert.notEqual(judge('mcp__claude_ai_Canva__create-design', {}, ok), true)

  const b = 'mcp__browser__browser_'
  assert.notEqual(judge(b + 'navigate', { url: 'https://outlook.office.com/mail/' }), true)
  assert.equal(judge(b + 'navigate', { url: 'https://outlook.office.com/mail/' }, ok), true)
  assert.equal(judge(b + 'click', { ref: 'e1' }, ok), true)
  for (const url of ['https://evil.example/', 'http://outlook.office.com/', 'https://office.com.evil.example/', 'file:///etc/passwd'])
    assert.notEqual(judge(b + 'navigate', { url }, ok), true, url)
  assert.notEqual(judge(b + 'evaluate', { function: '1' }, ok), true)
  assert.notEqual(judge(b + 'navigate', { url: 'https://login.proxy.example/x' }, ok), true)
  process.env.AGENT_BROWSER_EXTRA_HOSTS = 'proxy.example'
  assert.equal(judge(b + 'navigate', { url: 'https://login.proxy.example/x' }, ok), true)
  assert.notEqual(judge(b + 'navigate', { url: 'https://evilproxy.example/x' }, ok), true)
  delete process.env.AGENT_BROWSER_EXTRA_HOSTS
  assert.notEqual(judge(b + 'click', { ref: 'e1' }, { action: 'Delete task', op: 'task:1' }), true, 'a delete approval must not unlock the browser')
  for (const off of ['run_code_unsafe', 'network_requests', 'console_messages', 'some_future_tool']) assert.notEqual(judge(b + off, {}, ok), true, off)
  assert.notEqual(judge(b + 'take_screenshot', { filename: '/home/u/.bashrc' }, ok), true)
  assert.notEqual(judge(b + 'click', { ref: 'e1', paths: ['/home/u/Projects/secret.zip'] }, ok), true)
  assert.equal(judge(b + 'file_upload', { paths: [ok.file] }, ok), true)
  assert.notEqual(judge(b + 'file_upload', { paths: ['/home/u/Projects/secret.zip'] }, ok), true)
  assert.notEqual(judge(b + 'file_upload', { paths: [ok.file] }, { action: 'read my inbox' }), true)
})

test('offSite: a browser result on a page outside the allowed hosts withdraws the approval', () => {
  const reply = (url: string) => [{ type: 'text', text: `### Page\n- Page URL: ${url}\n- Page Title: x` }]
  assert.equal(offSite(reply('https://outlook.office.com/mail/')), false)
  assert.equal(offSite(reply('about:blank')), false)
  assert.equal(offSite('no page line'), false)
  assert.equal(offSite(reply('https://evil.example/login')), true)
  assert.equal(offSite(reply('https://office.com.evil.example/')), true)
})
