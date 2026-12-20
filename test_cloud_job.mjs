import {test} from 'node:test'
import assert from 'node:assert/strict'
import {gunzipSync} from 'node:zlib'
import {readFileSync} from 'node:fs'
import {run} from './cloud_job.mjs'
const source=JSON.parse(gunzipSync(readFileSync('basketball.json.gz'))).filter(g=>g.season===2026)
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

import {nextRun} from './cloud_job.mjs'
test('alarms use Eastern time year-round and stop after closing checks',()=>{
  for(const [before,after] of [['2026-12-20T06:00','2026-12-20T15:05'],
    ['2026-12-20T15:05','2026-12-20T15:15'],['2026-12-20T15:16','2026-12-20T16:15'],
    ['2027-03-13T16:16','2027-03-14T14:05'],['2027-03-14T14:16','2027-03-14T15:15']]){
    assert.equal(nextRun(Date.parse(before+'Z')),Date.parse(after+'Z'))
  }
  assert.equal(nextRun(Date.parse('2027-04-14T15:15Z')),null)
})
