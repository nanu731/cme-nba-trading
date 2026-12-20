import test from 'node:test'
import assert from 'node:assert/strict'
import {teams,add} from '../../worker/cloud_data.mjs'
import {score} from '../../worker/cloud_score.mjs'
import {trial} from '../../worker/cloud_trial.mjs'

function database(){
  const data=new Map()
  return {
    read:k=>structuredClone(data.get(k)),
    put:(k,v)=>data.set(k,structuredClone(v)),
    once:(k,v)=>{assert(!data.has(k));data.set(k,structuredClone(v))}
  }
}
const start='2026-12-22'
function issue(day){
  const row={games:1,estimate:4,low:-20,high:20}
  return {start:day,through:add(day,-1),lastRegularGame:'2027-04-11',issuedUtc:day+'T15:00Z',
    teams:teams.map(code=>({code,7:row,28:row}))}
}
function rotation(v){
  const values=Object.fromEntries(teams.map(t=>[t,v]))
  return {7:values,28:values}
}
function outcome(day,n){
  const box={pts:100,ast:10,blk:4,stl:5,tov:8,reb:30}
  const games=teams.slice(0,15).map((home,i)=>({home,away:teams[i+15],date:day,neutral:false,
    h:{...box,pts:101},a:box}))
  return score(issue(day),games,games,n,add(day,n))
}

test('seal each horizon at actual issue time and use its own prior gap, never yesterday',()=>{
  const db=database()
  const run=(day,v)=>trial(db,issue(day),rotation(v),[],day,day+'T15:15Z')
  const first=run(start,8)
  assert.equal(first.issuedUtc,start+'T15:15Z')
  assert.deepEqual(first.windows[7].teams.ATL,{Paired:4,Rotation:8,Persistence:6,games:1})
  assert.deepEqual(run(start,12),first)
  assert.equal(run(add(start,1),8).windows[7].teams.ATL.Persistence,6)
  const next=run(add(start,7),10)
  assert.equal(next.windows[7].teams.ATL.Persistence,10)
  assert.equal(next.windows[28].teams.ATL.Persistence,7)
  assert.equal(run(add(start,14),2).windows[7].teams.ATL.Persistence,3)
  assert.equal(run(add(start,28),10).windows[28].teams.ATL.Persistence,10)
})

test('missing scores block all teams, retries pool all signed errors without changing outcomes',()=>{
  const db=database(),second=add(start,1)
  for(const day of [start,second])trial(db,issue(day),rotation(8),[],day)
  const run=day=>trial(db,null,null,[],day)
  const morning=add(second,7)
  db.put('score/'+second+'/7',outcome(second,7))
  const bad=outcome(start,7)
  bad.teams.WAS.games=0
  db.put('score/'+start+'/7',bad)
  const partial=run(morning)
  assert.equal(partial.windows[7].blocked,1)
  assert.equal(partial.windows[7].scored,1)
  assert.equal(partial.windows[28].pending,2)
  assert.equal(partial.windows[28].rmse,null)
  for(const day of [start,second]){
    for(const days of [7,28])db.put('score/'+day+'/'+days,outcome(day,days))
  }
  const final=run(add(second,28))
  for(const w of Object.values(final.windows)){
    assert.equal(w.scored,2)
    assert.equal(w.blocked,0)
    assert.equal(w.latest.start,second)
    assert.equal(w.latest.teams.ATL.actual,52)
    assert.equal(Object.keys(w.byTeam).length,30)
    assert.equal(w.rmse.Rotation,Math.sqrt(52**2+8**2))
    assert.equal(w.mae.Persistence,52)
    assert.deepEqual(w.byTeam.ATL.rmse,{Paired:48,Rotation:44,Persistence:46})
  }
  db.put('score/'+second+'/7',null)
  assert.deepEqual(run(add(second,28)),final)
})

test('missing player data, late timestamps and truncated windows never produce fake forecasts',()=>{
  const db=database(),r=rotation(8)
  delete r[7].ATL
  for(const value of [r,null]){
    assert.equal(trial(db,issue(start),value,[],start).windows[7].teams,null)
  }
  assert.equal(trial(db,issue(start),rotation(8),[],start,start+'T14:00Z').windows[7].teams,null)
  const last='2027-04-05'
  const w=trial(db,issue(last),rotation(8),[],last).windows
  assert.equal(w[7].due,'2027-04-12')
  assert.equal(w[28].due,null)
  assert.equal(w[28].teams,null)
})
