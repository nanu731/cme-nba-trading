import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { forecast } from '../../worker/cloud_model.mjs'

const games=JSON.parse(gunzipSync(readFileSync(new URL('../../data/basketball.json.gz',import.meta.url))))
  .filter(g=>g.season===2026)
const slate=day=>games.map(g=>g.date<day ? g : {...g,h:null,a:null})
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,actual+' vs '+expected)
const run=(rows,day='2026-12-19')=>forecast(rows,day,day+'T15:12:00.000Z')

// Reference values from daily.plan on the committed basketball.json.gz archive.
test('cloud projections retain Python ranges, rest effects and all three challengers',()=>{
  const result=run(slate('2026-12-19').reverse())
  assert.equal(result.teams.length,30)
  assert.equal(result.seasonGames,410)
  assert.equal(result.through,'2026-12-18')
  const atl=result.teams[0], was=result.teams.at(-1)
  assert.equal(atl.code,'ATL')
  assert.equal(was.code,'WAS')
  close(atl[7].estimate,0.519582308044999)
  close(atl[7].low,-224.23351810257495)
  close(atl[7].high,241.82172929640205)
  close(atl[7].benchmarks.Drift,-23.2970029596161)
  close(atl[7].benchmarks.Form,62.85)
  close(atl[7].benchmarks.Adjusted,10.798020851692414)
  close(was[28].low,-1514.2228049107734)
  close(was[28].high,-260.09510574203387)
  assert.deepEqual(atl[7].fixtures.map(f=>f.rest),[1,-1,1])
  close(atl[7].fixtures[0].benchmarks.Adjusted,27.497761854879265)
  assert.ok(atl[7].fixtures.every((f,i)=>i===0 || !f.benchmarks))
  assert.ok(atl[28].fixtures.every(f=>!f.benchmarks))
  for(const t of result.teams) {
    assert.equal(t.path.reduce((s,g)=>s+g.move,0),t.total)
    assert.equal(Object.values(t.drivers).reduce((s,n)=>s+n,0),t.total)
  }
})

test('early-season form includes the prior year and ridge weights decay with age',()=>{
  const day='2026-11-01', result=run(slate(day),day)
  assert.equal(result.seasonGames,88)
  const atl=result.teams[0]
  close(atl[7].estimate,241.85817349396737)
  close(atl[7].benchmarks.Form,75.2)
  close(atl[7].benchmarks.Adjusted,207.74325073098063)
  close(atl[7].benchmarks.Drift,-24.741463098786866)
  assert.ok(atl[7].fixtures.every(f=>!f.benchmarks))
})

test('reject incomplete schedules, malformed games and future leakage',()=>{
  const rows=slate('2026-12-19')
  assert.throws(()=>run(rows.slice(1)))
  for (const patch of [{a:null},{season:2027},{home:'XYZ'},{neutral:'0'},
                       {h:{...rows[0].h,stl:-1}},{h:rows[0].a}]) {
    assert.throws(()=>run([{...rows[0],...patch},...rows.slice(1)]))
  }
  assert.throws(()=>run([rows[1],...rows.slice(1)]))
  assert.throws(()=>run([...rows.slice(0,-1),{...rows.at(-1),h:rows[0].h}]))
})
