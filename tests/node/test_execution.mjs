import test from 'node:test'
import assert from 'node:assert/strict'
import { mkdtempSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { paperExecution } from '../../scripts/paper.mjs'

const dir = () => mkdtempSync(join(tmpdir(), 'courtline-execution-'))
const order = { product: 'BOSBM', expiry: '2027-01-04T15:00:00Z', securityId: '123',
  quantity: 2, limit: 7100, side: 'long' }
const cancelled = key => ({ key, status: 'cancelled', filled: 1 })

test('a lost reply blocks other submissions and allows only lookup after restart', async () => {
  const path = dir()
  let attempts = 0
  const sim = { mode: 'synthetic', submit() { attempts++; throw Error('timeout') }, lookup() {} }
  await assert.rejects(paperExecution(path, order, sim), /timeout/)
  assert.equal((await paperExecution(path, order, sim)).filled, null)
  await assert.rejects(paperExecution(path, { ...order, product: 'LALBM' }, sim), /pending/)
  await assert.rejects(paperExecution(path, { ...order, limit: 7101 }, sim), /Conflicting/)
  sim.lookup = cancelled
  const result = await paperExecution(path, order, sim)
  assert.equal(result.filled, 1)
  sim.lookup = assert.fail
  assert.deepEqual(await paperExecution(path, { ...order, expiry: '2027-01-04T15:00:00.000Z' }, sim), result)
  assert.equal(attempts, 1)
})

test('reject concurrent dispatch and impossible or mismatched terminal reports', async () => {
  const path = dir()
  const sim = { mode: 'synthetic', submit: async ({ key }) => {
    await assert.rejects(paperExecution(path, order, sim), { code: 'EEXIST' })
    return { key, status: 'filled', filled: 3 }
  }, lookup: () => cancelled('other') }
  await assert.rejects(paperExecution(path, order, sim), /Unreconciled/)
  await assert.rejects(paperExecution(path, order, sim), /Unreconciled/)
  sim.lookup = key => ({ key, status: 'rejected', filled: 0 })
  assert.equal((await paperExecution(path, order, sim)).status, 'rejected')
})

test('non-paper adapters and torn writes fail closed', async () => {
  const path = dir()
  const sim = { mode: 'live', submit: assert.fail, lookup: assert.fail }
  await assert.rejects(paperExecution(path, order, sim), /Synthetic/)
  sim.mode = 'synthetic'
  writeFileSync(join(path, 'synthetic-execution.jsonl'), '{')
  await assert.rejects(paperExecution(path, order, sim), /Incomplete/)
})
