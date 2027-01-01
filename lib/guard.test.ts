import test from 'node:test'
import assert from 'node:assert/strict'
import { denyNonLocal } from './guard.ts'

const req = (host?: string, origin?: string) => new Request('http://x/', { headers: { ...(host && { host }), ...(origin && { origin }) } })

test('denyNonLocal allows loopback hosts only', () => {
  for (const ok of ['localhost:3000', '127.0.0.1:3000', 'localhost', '[::1]:3000']) assert.equal(denyNonLocal(req(ok)), null)
  for (const bad of ['192.168.1.10:3000', 'evil.com', 'localhost.evil.com:3000', undefined]) assert.equal(denyNonLocal(req(bad))?.status, 403)
})

test('denyNonLocal rejects requests sent by another website', () => {
  assert.equal(denyNonLocal(req('127.0.0.1:3000', 'http://127.0.0.1:3000')), null)
  assert.equal(denyNonLocal(req('127.0.0.1:3000', 'https://evil.example'))?.status, 403)
})
