import {test} from 'node:test'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {run} from '../../worker/cloud_job.mjs'
const source=JSON.parse(gunzipSync(readFileSync('data/basketball.json.gz'))).filter(g=>g.season===2026)
const cup={...source[0],date:'2026-12-11'} // Synthetic input for scheduler checks only.
function database(){
  const entries=new Map()
  return {entries,read:k=>entries.get(k),has:k=>entries.has(k),put:(k,v)=>entries.set(k,v),
    once:(k,v)=>{if(!entries.has(k))entries.set(k,v)},atomic:fn=>fn()}
}
const initial={issue:{start:'2026-12-20'},forward:{start:'2026-12-21'}}
function archive(date){
  return {tip:Date.parse(date+'T20:00Z'),cup,season:source.map(g=>g.date>=date?{...g,h:null,a:null}:g.h?g:{...g,h:cup.h,a:cup.a})}
}

test('failed source, recovery, replay and cutoff keep one gap and never backdate',async()=>{
  const db=database(),day='2026-12-21'
  const clock=()=>Date.parse(day+'T15:15Z')
  await assert.rejects(run(db,initial,clock,()=>{throw new Error('capture')}))
  const gap=db.read('paper/'+day)
  assert.equal(gap.rows.length,30)
  assert(gap.rows.every(r=>r.quote===null))
  assert(!db.has('public/daily.json'))
  await run(db,initial,clock,archive)
  const original=db.read('public/daily.json')
  assert.equal(original.teams.length,30)
  assert(!('path' in original.teams[0]))
  assert.equal(db.read('paper/'+day),gap)
  await run(db,initial,()=>clock()+3600000,()=>{throw new Error('must use seal')})
  assert.equal(db.read('public/daily.json'),original)
  assert.equal([...db.entries.keys()].filter(k=>k.startsWith('paper/')).length,1)
  const late=database()
  await assert.rejects(run(late,initial,()=>clock()+86400000/4,archive),/deadline/)
  assert(!late.has('issue/'+day))
})

import {nextRun} from '../../worker/cloud_job.mjs'
test('alarms use Eastern time year-round and stop after closing checks',()=>{
  for(const [before,after] of [['2026-12-20T06:00','2026-12-20T15:05'],
    ['2026-12-20T15:05','2026-12-20T15:15'],['2026-12-20T15:16','2026-12-20T16:15'],
    ['2027-03-13T16:16','2027-03-14T14:05'],['2027-03-14T14:16','2027-03-14T15:15']]){
    assert.equal(nextRun(Date.parse(before+'Z')),Date.parse(after+'Z'))
  }
  assert.equal(nextRun(Date.parse('2027-04-14T15:15Z')),null)
})

test('a blocked Rotation score leaves Paired intact and retries with the same outcomes',async()=>{
  const db=database(),forward=JSON.parse(readFileSync('data/forward.json'))
  const tick=(date,rotation)=>run(db,{...initial,forward,rotation},()=>Date.parse(date+'T15:15Z'),archive)
  const rotation=JSON.parse(readFileSync('web/rotation-forward.json'))
  await tick('2026-12-27',rotation)
  assert(!db.has('forward/7'))
  assert(!db.has('rotation/7'))
  assert.deepEqual(db.read('public/status.json').forwardRmse,{})
  await tick('2026-12-28',{})
  const paired=db.read('forward/7')
  assert(paired)
  assert.equal(db.read('public/status.json').blockedScores,1)
  assert.equal(db.read('public/daily.json').model,'Paired')
  assert(!db.has('rotation/7'))
  await tick('2026-12-28',rotation)
  assert.equal(db.read('forward/7'),paired)
  const week=db.read('rotation/7')
  assert.equal(week.pairedRmse,paired.rmse)
  assert.equal(db.read('public/status.json').blockedScores,0)
  assert(!db.has('rotation/28'))
  await tick('2027-01-18',rotation)
  assert.equal(db.read('rotation/7'),week)
  assert.equal(db.read('rotation/28').pairedRmse,db.read('forward/28').rmse)
  assert.deepEqual(db.read('public/status.json').forwardRmse,{
    7:{Paired:paired.rmse,Rotation:week.rmse},
    28:{Paired:db.read('forward/28').rmse,Rotation:db.read('rotation/28').rmse}})
})

import {existsSync} from 'node:fs'

test('rolling trial recovers before tip, then seals independently of the primary issue',
  {skip:!existsSync('private/rotation-seed.json')},async()=>{
    const db=database(),day='2026-12-21',clock=()=>Date.parse(day+'T15:15Z')
    const playerSeed=JSON.parse(readFileSync('private/rotation-seed.json'))
    const tick=load=>run(db,{...initial,playerSeed},clock,archive,load)
    await tick(()=>{throw Error('late')})
    const daily=db.read('public/daily.json')
    assert.equal(db.read('public/trial.json').windows[7].teams,null)
    // Simulate complete prior boxes for games beyond the private seed.
    const rows=(id,pts)=>Array.from({length:5},(_,i)=>
      [id+i,48,1,i?0:pts,0,0,0,0,0,0,0,0,0,0])
    const games=archive(day).season.filter(g=>g.date>=playerSeed.start && g.date<day)
      .map((g,i)=>({...g,players:{home:rows(9000000+i*10,g.h.pts),away:rows(9000005+i*10,g.a.pts)}}))
    await tick(()=>({games,through:'2026-12-20'}))
    const result=db.read('public/trial.json')
    for(const n of [7,28]){
      assert.equal(Object.keys(result.windows[n].teams).length,30)
      assert.equal(result.windows[n].pending,1)
      assert.equal(result.windows[n].rmse,null)
    }
    await tick(()=>assert.fail('reloaded sealed predictions'))
    assert.deepEqual(db.read('public/trial.json'),result)
    assert.equal(db.read('public/daily.json'),daily)
  })
