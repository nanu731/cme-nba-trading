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

import {cutoffs,cutScore} from '../../worker/cloud_score.mjs'
import {matchup} from '../../worker/cloud_market_trial.mjs'
import {points} from '../../worker/cloud_data.mjs'
test('Tuesday scenarios keep one common target and count missing openers',()=>{
  assert.deepEqual(cutoffs('2026-12-21'),{7:{date:'2026-12-22'},28:{date:'2027-01-12'}})
  assert.equal(cutoffs('2026-12-22')[7].date,'2026-12-29')
  const first='2026-11-16',n=7,cut=cutoffs(first)[n]
  const issue=forecast(observed.map(g=>g.date<first?g:{...g,h:null,a:null}),first,first+'T15:05Z')
  const rows={}
  for(const t of issue.teams){
    if(t[n].fixtures[0]?.date!==first)continue
    rows[t.code]={Paired:t[n].estimate,matched:false,opp:t[n].fixtures[0].opp}
  }
  const grade=()=>cutScore(issue,n,rows,cut,observed,today)
  const baseline=grade()
  assert.equal(baseline.rows,Object.keys(rows).length)
  assert(baseline.rows>0)
  assert.equal(baseline.aligned,baseline.paired)
  assert.equal(baseline.equal,baseline.paired)
  assert.throws(()=>cutScore(issue,n,rows,cut,observed,first))
  for(const [team,r] of Object.entries(rows)){
    r.matched=true
    r.RotationSplice=r.EqualSplice=r.Paired
    cut[team]={Rotation:30,Depth:-30,NoMoves:0}
  }
  assert.equal(grade().matched,baseline.rows)
  assert.notEqual(grade().aligned,baseline.paired)
  cut.date='2026-11-18'
  assert.throws(grade)
})

test('Tuesday scoring reproduces every archived opener including missing Market pairs',()=>{
  // The three pinned CSVs contain only simple numeric, date and team fields.
  function csv(name){
    const [fields,...rows]=readFileSync('data/'+name+'.csv','utf8').trim().split('\n').map(line=>line.split(','))
    return rows.map(row=>Object.fromEntries(fields.map((key,i)=>[key,row[i]])))
  }
  const key=r=>[r.game_id,r.days,r.team].join('/')
  const cuts=new Map(csv('tuesday').map(r=>[key(r),r]))
  const openings=new Map(csv('blend_inputs').map(r=>[key(r),r]))
  const report=JSON.parse(readFileSync('web/optimized.json'))
  const pairs=new Map(),issues={},totals={7:{},28:{}}
  for(const r of csv('market_windows')){
    const id=r.game_id+'/'+r.days
    if(!pairs.has(id))pairs.set(id,[])
    pairs.get(id).push(r)
  }
  for(const pair of pairs.values()){
    assert.equal(pair.length,2)
    const {start,days}=pair[0],n=Number(days)
    const issue=issues[start]??=forecast(observed.map(g=>g.date<start?g:{...g,h:null,a:null}),start,start+'T15:05Z')
    const rows={},cut=cutoffs(start)[n]
    const matched=!!pair[0].Market
    const predictions=matched ? matchup(pair.map(r=>{
      const opening=openings.get(key(r))
      assert.equal(opening.start,start)
      openings.delete(key(r))
      return Object.fromEntries(Object.entries({...r,...opening}).map(([k,v])=>[k,Number(v)]))
    })) : []
    for(const [i,r] of pair.entries()){
      const c=cuts.get(key(r)),code=r.team
      cuts.delete(key(r))
      assert.equal(c.date,cut.date)
      assert.equal(!!r.Market,matched)
      const base=issue.teams.find(t=>t.code===code)[n]
      close(base.estimate,Number(r.Paired))
      const fixtures=base.fixtures.filter(f=>f.date<cut.date)
      close(fixtures.reduce((sum,f)=>sum+f.change,0),Number(c.Paired))
      let actual=0
      for(const g of observed){
        if(g.date<start || g.date>=cut.date)continue
        if(g.home===code)actual+=points(g.h,g.a)
        if(g.away===code)actual+=points(g.a,g.h)
      }
      assert.equal(actual,Number(c.actual))
      rows[code]={...predictions[i]?.blends,opp:r.opp,matched,Paired:base.estimate}
      cut[code]=Object.fromEntries(['Rotation','Depth','NoMoves'].map(k=>[k,r[k]-c[k]]))
    }
    const result=cutScore(issue,n,rows,cut,observed,'2026-12-20')
    for(const [k,v] of Object.entries(result))totals[n][k]=(totals[n][k]??0)+v
  }
  assert.equal(cuts.size,0)
  assert.equal(openings.size,0)
  const models={aligned:'Frozen',rolling:'Uncut',equal:'EqualSplice',paired:'Paired',flat:'Flat'}
  for(const n of [7,28]){
    const t=totals[n],expected=report[n].audit.tuesday.all
    assert.equal(t.rows,2*expected.eligible)
    assert.equal(t.matched,2*expected.games)
    assert.equal(t.flips,expected.flips)
    for(const [k,name] of Object.entries(models))close(Math.sqrt(t[k]/t.rows),expected.scores[name].rmse)
  }
})
