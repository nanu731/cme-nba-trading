import test from 'node:test'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { gunzipSync } from 'node:zlib'
import { forecast } from '../../worker/cloud_model.mjs'
import { score, forwardScore, rotationScore, FORWARD_SHA, ROTATION_SHA } from '../../worker/cloud_score.mjs'

const start='2026-11-17', today='2026-12-19'
const observed=JSON.parse(gunzipSync(readFileSync(new URL('../../data/basketball.json.gz',import.meta.url))))
  .filter(g=>g.season===2026)
const original=observed.map(g=>g.date<start?g:{...g,h:null,a:null})
const issued=forecast(original,start,start+'T15:15:00.000Z')
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-8,actual+' vs '+expected)

// Reference metrics from daily.score_window with this issue date and archive.
test('one, seven and 28-day errors and interval scores agree with the Python replay',()=>{
  const day=score(issued,original,observed,1,today)
  assert.equal(day.activeTeams,10)
  close(day.rmse.Paired,100.93695601749654)
  close(day.rmse.Adjusted,98.93702787064156)
  close(day.mae.Form,80.97)
  for(const r of Object.values(day.teams)) assert.equal(Object.values(r.parts).reduce((a,b)=>a+b),r.actual)
  const week=score(issued,original,observed,7,today)
  close(week.rmse,220.27609430899707)
  close(week.bias,11.49015260249362)
  close(week.benchmarkRmse.Drift,208.5235397255565)
  close(week.activeIntervalScore,764.7748168022808)
  const month=score(issued,original,observed,28,today)
  close(month.rmse,464.07292595703956)
  close(month.activeWidth,1144.0619951727363)
  close(month.activeCoverage,23/30)
  close(month.flatRmse,435.2086089834774)
})

test('never reconstruct missing challenger estimates after tip',()=>{
  const bare=structuredClone(issued)
  for(const team of bare.teams) {
    delete team[7].benchmarks
    for(const f of team[7].fixtures) delete f.benchmarks
  }
  assert.equal(score(bare,original,observed,7,today).benchmarkRmse,null)
  assert.deepEqual(Object.keys(score(bare,original,observed,1,today).rmse).sort(),['Flat','Paired'])
  const partial=structuredClone(issued)
  delete partial.teams[0][7].benchmarks.Drift
  assert.throws(()=>score(partial,original,observed,7,today))
  const first=partial.teams.flatMap(t=>t[7].fixtures).find(f=>f.date===start)
  delete first.benchmarks.Form
  assert.throws(()=>score(partial,original,observed,1,today))
})

test('reject shifted rest dates, incomplete games, early or truncated windows',()=>{
  for(const days of [1,7,28]){
    assert.throws(()=>score(issued,original,observed,days,start))
    assert.throws(()=>score(issued,original,original,days,today))
    assert.throws(()=>score(issued,original,observed.filter(g=>g.date!==issued.through),days,today))
    const changed=observed.map(g=>g.date===start?{...g,neutral:!g.neutral}:g)
    assert.throws(()=>score(issued,original,changed,days,today))
  }
  assert.throws(()=>score({...issued,lastRegularGame:start},original,observed,7,today))
  assert.throws(()=>score(issued,original,observed,0,today))
})

test('frozen forward schedule scores synthetic examples only after each horizon closes',()=>{
  const raw=readFileSync(new URL('../../data/forward.json',import.meta.url))
  assert.equal(createHash('sha256').update(raw).digest('hex'),FORWARD_SHA)
  const frozen=JSON.parse(raw)
  const h={pts:110,ast:25,blk:5,reb:44,stl:8,tov:12}, a={pts:108,ast:22,blk:4,reb:40,stl:6,tov:11}
  const games=frozen.schedule.map(([date,home,away,neutral])=>({date,home,away,neutral,h,a}))
  for(const [days,last,end,count] of [[7,'2026-12-27','2026-12-28',53],[28,'2027-01-17','2027-01-18',211]]) {
    const result=forwardScore(frozen,games,days,end)
    assert.equal(result.freezeHash,FORWARD_SHA)
    assert.equal(Object.values(result.teams).reduce((s,r)=>s+r.actual,0),-3*count)
    assert.throws(()=>forwardScore(frozen,games,days,last))
    assert.throws(()=>forwardScore(frozen,games.slice(1),days,end))
    assert.throws(()=>forwardScore(frozen,games.map(g=>({...g,a:null})),days,end))
    assert.deepEqual(forwardScore(frozen,games.filter(g=>g.date<end),days,end),result)
  }
})

test('Rotation reuses the sealed Paired outcomes without borrowing intervals',()=>{
  const raw=readFileSync('web/rotation-forward.json')
  assert.equal(createHash('sha256').update(raw).digest('hex'),ROTATION_SHA)
  const rotation=JSON.parse(raw),frozen=JSON.parse(readFileSync('data/forward.json'))
  const {h,a}=observed[0]
  const games=frozen.schedule.map(([date,home,away,neutral])=>({date,home,away,neutral,h,a}))
  for(const days of [7,28]){
    const paired=forwardScore(frozen,games,days,frozen.windows[days].endExclusive)
    const result=rotationScore(rotation,paired,days)
    assert.equal(result.freezeHash,ROTATION_SHA)
    assert.equal(result.pairedRmse,paired.rmse)
    assert(!('coverage' in result))
    const errors=Object.entries(paired.teams).map(([code,row])=>{
      assert.equal(result.teams[code].actual,row.actual)
      return rotation.windows[days].teams[code].estimate-row.actual
    })
    close(result.rmse,Math.hypot(...errors)/Math.sqrt(30))
    close(result.mae,errors.reduce((s,e)=>s+Math.abs(e),0)/30)
    close(result.bias,errors.reduce((s,e)=>s+e,0)/30)
    assert.throws(()=>rotationScore(rotation,{...paired,freezeHash:'other'},days))
    assert.throws(()=>rotationScore(rotation,paired,days===7?28:7))
    assert.throws(()=>rotationScore({...rotation,issuedUtc:'2026-12-21T06:00:00Z'},paired,days))
    const wrong=structuredClone(rotation)
    wrong.windows[days].teams.ATL.games++
    assert.throws(()=>rotationScore(wrong,paired,days))
    delete wrong.windows[days].teams.ATL
    assert.throws(()=>rotationScore(wrong,paired,days))
  }
})
