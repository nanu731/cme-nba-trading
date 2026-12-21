import test from 'node:test'
import assert from 'node:assert/strict'
import {nextEvent,nextRun} from '../../worker/cloud_job.mjs'
import {marketReport,captureMarket,lead} from '../../worker/cloud_market_trial.mjs'

const start='2026-12-25',target=Date.parse(start+'T16:15Z')
const game={tip:target+lead,home:'BOS',away:'ATL',id:'123'}
const pair={...game,p:.7,d:.4,issuedUtc:start+'T16:00:00Z'}
function setup(){
  const store=new Map()
  const db={read:k=>structuredClone(store.get(k)),has:k=>store.has(k),
    put:(k,v)=>store.set(k,structuredClone(v)),once:(k,v)=>{assert(!store.has(k));db.put(k,v)},atomic:f=>f()}
  const teams=['BOS','ATL'].map((code,i)=>{
    const fixtures=[{date:start,opp:i?'BOS':'ATL',change:i?-30:10}]
    return {code,7:{games:2,estimate:20,fixtures},28:{games:10,estimate:50,fixtures}}
  })
  const issue={start,teams,issuedUtc:start+'T15:05Z',lastRegularGame:'2027-04-11'}
  db.put('issue/'+start,issue)
  db.put('capture/'+start,{slate:[game]})
  db.put('public/trial.json',{start,windows:{}})
  return db
}
test('market alarm shares noon collision, handles missing players and preserves lineup times',()=>{
  assert.equal(nextRun(target-1000),target)
  assert.deepEqual(nextEvent([game],target-1,target,false),{at:target,market:true,preview:false,daily:true})
  assert.equal(nextEvent([game],target,nextRun(target),false),null)
  assert.equal(nextEvent([game],target,nextRun(target),true).at,game.tip-600000)
  assert.equal(nextRun(Date.parse('2027-01-17T12:00Z')),Date.parse('2027-01-17T14:35Z'))
})
test('replace only today, seal once, keep concurrent trials and score delayed outcomes once',async()=>{
  const db=setup()
  const morning={issuedUtc:start+'T15:16:00Z',teams:{BOS:{games:2,Paired:20,Rotation:22,Persistence:21},
    ATL:{games:2,Paired:20,Rotation:18,Persistence:19}}}
  db.put('trial/'+start+'/7',morning)
  await captureMarket(db,target,()=>target,()=>[pair])
  await captureMarket(db,target,()=>target,()=>{throw Error('unexpected retry')})
  assert.deepEqual(db.read('trial/'+start+'/7'),morning)
  const report=db.read('public/trial.json').market
  assert.equal(report.checked,1)
  for(const n of [7,28]){
    const w=report.windows[n]
    assert.equal(w.pending,2)
    assert.equal(w.scored,0)
    const base=n===7?20:50
    assert(Math.abs(w.teams.BOS.Market-base-20)<1e-8)
    assert(Math.abs(w.teams.ATL.Market-base+20)<1e-8)
    assert(Math.abs(w.teams.BOS.DARKO-base+40)<1e-8)
    assert(Math.abs(w.teams.BOS.Mix-base+10)<1e-8)
  }
  const end='2027-01-01',read=()=>marketReport(db,null,end).windows[7]
  assert.equal(read().blocked,1)
  const score={start,days:7,endExclusive:end,teams:{BOS:{games:2,actual:40,estimate:20},ATL:{games:2,actual:0,estimate:21}}}
  db.put('score/'+start+'/7',score)
  assert.equal(read().blocked,1)
  score.teams.ATL.estimate=20
  db.put('score/'+start+'/7',score)
  assert.equal(read().blocked,1)
  for(const patch of [{id:'999'},{tip:game.tip+60000},{away:'LAL'}]){
    db.put('score/'+start+'/7',{...score,played:[{...game,...patch}]})
    assert.equal(read().blocked,1)
  }
  db.put('score/'+start+'/7',{...score,played:[game]})
  const done=read()
  assert.equal(done.scored,2)
  assert.equal(done.matched,2)
  assert.equal(done.results.Paired.rmse,20)
  assert(done.results.Market.rmse<1e-8)
  assert.equal(done.common.Rotation.mae,18)
  assert.deepEqual(read(),done)
})
test('missing, stale, late and failed observations cannot create forecasts',async()=>{
  for(const [ms,load] of [[-1,()=>[pair]],[300000,()=>[pair]],[0,()=>[]],[0,()=>{throw Error()}]]){
    const db=setup()
    await captureMarket(db,target,()=>target+ms,load)
    assert(!db.has('market/'+start+'/7'))
    assert(!db.has('market/'+start+'/28'))
  }
})
