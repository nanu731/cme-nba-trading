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

import {nextPreview,refresh} from '../../worker/cloud_job.mjs'
test('pregame revisions use the frozen morning batch and never replace the scored issue',async()=>{
  const db=database(),day='2026-12-21',clock=()=>Date.parse(day+'T15:05Z')
  const data=archive(day),{home,away}=data.season.find(g=>g.date===day)
  data.slate=[{home,away,tip:data.tip}]
  const recent={},players={},names={},weights={}
  const codes=[...new Set(data.season.map(g=>g.home))]
  for(const [i,code] of codes.entries()){
    const lineup=[]
    for(let j=1;j<=6;j++){
      const id=10*i+j
      names[id]='Player '+id
      players[id]=[code,0,40,j===1?45:10,...Array(11).fill(0)]
      lineup.push([id,40,Number(j<=5)])
    }
    recent[code]=[lineup]
  }
  for(const n of [7,28]){
    weights[n]=Array(37).fill(0)
    weights[n][3]=1
    weights[n][16]=-1
  }
  const seed={start:day,games:data.season.filter(g=>g.date<day).length,
    players,recent,weights,league:[480,...Array(10).fill(0)]}
  const starters=recent[home][0].slice(0,5).map(p=>p[0])
  const injuries={at:new Date(clock()).toISOString(),ok:true,rows:[
    {code:home,name:names[starters[0]],status:'Out',updated:clock()}]}
  const tick=()=>run(db,{...initial,playerSeed:seed},clock,()=>data,
    ()=>({games:[],through:'2026-12-20',names}),()=>injuries,()=>({teams:{}}))
  await run(db,{...initial,playerSeed:seed},clock,()=>data,
    ()=>({games:[],through:'2026-12-20',names}),()=>{throw Error('news error')},()=>({teams:{}}))
  assert(!db.has('trial/'+day+'/7'))
  assert(!db.has('control/trial/'+day+'/7'))
  await tick()
  const morning=structuredClone(db.read('public/trial.json'))
  assert.equal(morning.availability.teams[home].applied,1)
  const target=nextPreview(data.slate,clock())
  assert.equal(target,data.tip-600000)
  assert.equal(nextPreview(data.slate,target),null)
  const confirmed=()=>({teams:{[home]:{confirmed:true,starters,inactive:[]}}})
  await refresh(db,seed,target,()=>data.tip,confirmed)
  assert.deepEqual(db.read('public/trial.json'),morning)
  await refresh(db,seed,target,()=>target,confirmed)
  for(const n of [7,28]){
    const w=db.read('public/trial.json').windows[n]
    assert.deepEqual(w.teams,morning.windows[n].teams)
    const base=db.read('control/trial/'+day+'/'+n).teams[home]
    for(const model of ['Rotation','Persistence']){
      assert.notEqual(w.teams[home][model],base[model])
      assert.equal(w.preview[home][model],base[model])
    }
    assert.equal(w.preview[home].applied,0)
    assert.equal(Object.keys(w.preview).length,2)
  }
  await tick()
  assert(!JSON.stringify(db.read('public/trial.json')).includes('Player '))
  assert(db.read('public/trial.json').windows[7].preview[home].usedFive)
})

import {captureMarket,lead} from '../../worker/cloud_market_trial.mjs'

test('corrected tip recovers Market only with the original schedule and sealed Paired outcomes',async()=>{
  const db=database(),start='2026-12-21',data=archive(start)
  const {home,away}=data.season.find(g=>g.date===start)
  const game={home,away,id:'123',tip:data.tip}
  data.slate=[game]
  async function tick(day,patch={}){
    const batch=day===start?data:archive(day)
    const row=batch.season.find(g=>g.date===start && g.home===home)
    Object.assign(row,game,patch)
    await run(db,{...initial,playerSeed:{}},()=>Date.parse(day+'T15:05Z'),()=>batch,
      ()=>{throw Error('no player feed')})
    return db.read('public/trial.json').market.windows[7]
  }
  await tick(start)
  await captureMarket(db,game.tip-lead,()=>game.tip-lead,()=>[{...game,p:.65,d:.52}])
  assert.equal((await tick('2026-12-28',{tip:game.tip+60000})).blocked,1)
  const key='score/'+start+'/7',sealed=structuredClone(db.read(key))
  assert.equal((await tick('2026-12-29',{id:'456'})).blocked,1)
  assert.equal((await tick('2026-12-30',{neutral:true})).blocked,1)
  assert.equal((await tick('2026-12-31',{h:{...cup.h,ast:cup.h.ast+1}})).blocked,1)
  const recovered=await tick('2027-01-01')
  assert.equal(recovered.blocked,0)
  assert.equal(recovered.scored,2)
  const cut=recovered.audit.tuesday
  assert.equal(cut.rows,2)
  assert.equal(cut.matched,0)
  assert.equal(cut.blocked,0)
  assert.equal(cut.rmse.paired,cut.rmse.aligned)
  assert.deepEqual((await tick('2027-01-01')).audit.tuesday,cut)
  assert.equal((await tick('2027-01-02')).scored,2)
  assert.deepEqual(db.read(key),sealed)
})

test('the scheduled morning seal feeds the pregame comparison without exposing the private player history',
  {skip:!existsSync('private/depth-seed.json')||!existsSync('private/rotation-seed.json')},async()=>{
    const db=database(),day='2026-12-20',data=archive(day)
    const {home,away}=data.season.find(g=>g.date===day)
    const game={home,away,id:'123',tip:data.tip}
    data.slate=[game]
    const seed=JSON.parse(readFileSync('private/rotation-seed.json'))
    seed.depth=JSON.parse(readFileSync('private/depth-seed.json'))
    const through='2026-12-18' // A delayed box feed must use only published player history.
    // Shift the bootstrap date back a day to exercise the first rolling issue with this seed.
    await run(db,{...initial,issue:{start:'2026-12-19'},playerSeed:seed},()=>Date.parse(day+'T15:05Z'),()=>data,
      ()=>({games:[],through,names:{}}),()=>({ok:false,rows:[]}),()=>({teams:{}}))
    const saved=db.read('depth/'+day)
    assert.equal(saved.issuedUtc,db.read('trial/'+day+'/7').issuedUtc)
    await captureMarket(db,game.tip-lead,()=>game.tip-lead,()=>[{...game,p:.65,d:.52}])
    const report=db.read('public/trial.json')
    for(const n of [7,28]){
      assert.equal(Object.keys(saved.windows[n]).length,30)
      const {teams}=report.market.windows[n]
      for(const code of [home,away]){
        assert.equal(Object.keys(teams[code].blends).length,15)
        assert.equal(teams[code].blends.Depth,saved.windows[n][code].Depth)
      }
    }
    assert(!JSON.stringify(report).includes('appearances'))
  })
