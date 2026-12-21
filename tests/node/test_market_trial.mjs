import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {add} from '../../worker/cloud_data.mjs'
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

test('all combinations require a matching morning seal for both teams and score only once',async()=>{
  for(const scenario of ['valid','partial','late','different','invalid','stale','missing']){
    const db=setup()
    const issuedUtc=scenario==='late'?start+'T16:20:00Z':
      scenario==='stale'?'2026-12-24T15:16:00Z':start+'T15:16:00Z'
    const roles={issuedUtc,windows:{}}
    for(const n of [7,28]){
      const games=n===7?2:10,Paired=n===7?20:50
      const morning={issuedUtc,teams:{}}
      roles.windows[n]={}
      for(const team of ['BOS','ATL']){
        morning.teams[team]={games,Paired,Rotation:22,Persistence:21}
        const row={Depth:25,NoMoves:30,DepthToday:2,NoMovesToday:5,RotationToday:1}
        if(team==='ATL' && scenario==='partial')continue
        if(team==='ATL' && scenario==='invalid')row.NoMovesToday=NaN
        if(team==='ATL' && scenario==='missing')row.DepthToday=null
        roles.windows[n][team]=row
      }
      db.put('trial/'+start+'/'+n,morning)
    }
    if(scenario==='different')roles.issuedUtc=start+'T15:17:00Z'
    db.put('depth/'+start,roles)
    await captureMarket(db,target,()=>target,()=>[pair])
    for(const n of [7,28]){
      const w=db.read('public/trial.json').market.windows[n]
      assert.equal(w.pending,2)
      assert.deepEqual(w.blends,{scored:0,results:null})
      assert.deepEqual(w.optimized,{alias:n===7?'RotationSplice':'NoMovesSplice',first:'2026-12-21',
        selected:scenario==='valid',reserved:scenario==='valid'?1:0,blocked:0,scored:0,blocks:0,results:null})
      if(scenario!=='valid'){
        for(const team of ['BOS','ATL']){
          assert(!w.teams[team].blends)
          assert(!w.teams[team].weights)
        }
        continue
      }
      const b=w.teams.BOS.blends
      assert.equal(Object.keys(b).length,15)
      assert.deepEqual(w.teams.BOS.weights,w.teams.ATL.weights)
      assert(Math.abs(w.teams.BOS.weights.Market-.7)<1e-8)
      assert(Math.abs(b.RotationSplice-51)<1e-8)
      assert(Math.abs(b.DepthSplice-53)<1e-8)
      assert(Math.abs(b.NoMovesSplice-55)<1e-8)
      assert(Math.abs(b.EqualSplice-53)<1e-8)
      assert(Math.abs(b.Fixed-(23+.75*30+.25*8/3))<1e-8)
      assert(Math.abs(b.Matchup-(23+.7*30+.3*8/3))<1e-8)
      const end=w.due,read=()=>marketReport(db,null,end).windows[n]
      assert.equal(read().blends.scored,0)
      const teams={}
      for(const [code,t] of Object.entries(w.teams))teams[code]={games:t.games,estimate:t.Paired,actual:0}
      db.put('score/'+start+'/'+n,{start,days:n,endExclusive:end,played:[game],teams})
      const done=read()
      assert.equal(done.blends.scored,2)
      assert.equal(done.matched,2)
      assert.equal(Object.keys(done.blends.results).length,15)
      assert.equal(done.optimized.blocks,1)
      assert.equal(done.optimized.scored,2)
      assert.deepEqual(Object.keys(done.optimized.results).sort(),
        ['DepthSplice','EqualSplice','NoMovesSplice','RotationSplice'])
      for(const [label,result] of Object.entries(done.optimized.results))
        assert.deepEqual(result,done.blends.results[label])
      assert(Math.abs(done.blends.results.RotationSplice.mae-40)<1e-8)
      for(const name of ['Matchup','Fixed','EqualSplice']){
        const x=b[name],y=w.teams.ATL.blends[name]
        assert.equal(done.blends.results[name].mae,(Math.abs(x)+Math.abs(y))/2)
        assert.equal(done.blends.results[name].rmse,Math.sqrt((x*x+y*y)/2))
      }
      assert.deepEqual(read(),done)
    }
  }
})

test('old totals and incomplete pairs cannot dilute the matched scores',async()=>{
  for(const scenario of ['old totals','old row','missing opponent blend','different weights']){
    const db=setup(),issuedUtc=start+'T15:16:00Z',day=start+'/7'
    const base={games:2,Paired:20,Rotation:22,Persistence:21}
    const role={Depth:25,NoMoves:30,DepthToday:2,NoMovesToday:5,RotationToday:1}
    db.put('trial/'+day,{issuedUtc,teams:{BOS:base,ATL:base}})
    db.put('depth/'+start,{issuedUtc,windows:{7:{BOS:role,ATL:role}}})
    await captureMarket(db,target,()=>target,()=>[pair])
    const state=db.read('marketState/7'),rows=db.read('market/'+day)
    if(scenario==='old totals'){
      state.blendCount=2
      state.blendTotals={Market:{abs:20,sq:200}}
      db.put('marketState/7',state)
    }else{
      if(scenario==='different weights')rows.ATL.weights={...rows.ATL.weights,Market:.8}
      else if(scenario==='old row')delete rows.ATL.blends.Fixed
      else delete rows.ATL.blends
      db.put('market/'+day,rows)
    }
    const endExclusive='2027-01-01',final={games:2,estimate:20,actual:1}
    db.put('score/'+day,{start,days:7,endExclusive,played:[game],teams:{BOS:final,ATL:final}})
    const done=marketReport(db,null,endExclusive).windows[7]
    assert.equal(done.scored,2)
    assert.deepEqual(done.blends,{scored:0,results:null})
    assert.equal(done.optimized.blocks,0)
    assert.equal(done.optimized.blocked,1)
    assert.equal(done.optimized.results,null)
    assert.deepEqual(db.read('marketState/7').blendTotals,state.blendTotals)
  }
})

test('the frozen optima reproduce the existing splice forecasts and historical errors',()=>{
  const report=marketReport(setup(),null,start)
  const study=JSON.parse(readFileSync('web/optimized.json'))
  const reference=JSON.parse(readFileSync('web/matchup.json'))
  for(const n of [7,28]){
    const {alias}=report.windows[n].optimized
    const {fit}=study[n]
    assert.equal(alias,fit.alias)
    assert.deepEqual(fit.weights,{Rotation:n===7?1:0,Depth:0,NoMoves:n===28?1:0})
    assert.deepEqual({rmse:fit.rmse,mae:fit.mae},reference[n].models[alias])
  }
})

test('an existing issue cannot acquire a selection on a morning retry',async()=>{
  const db=setup(),issuedUtc=start+'T15:16:00Z'
  const base={games:2,Paired:20,Rotation:22,Persistence:21}
  const role={Depth:25,NoMoves:30,DepthToday:2,NoMovesToday:5,RotationToday:1}
  db.put('trial/'+start+'/7',{issuedUtc,teams:{BOS:base,ATL:base}})
  db.put('depth/'+start,{issuedUtc,windows:{7:{BOS:role,ATL:role}}})
  await captureMarket(db,target,()=>target,()=>[pair])
  const state=db.read('marketState/7')
  delete state.optimized
  db.put('marketState/7',state)
  const window=marketReport(db,db.read('issue/'+start),start).windows[7]
  assert.equal(window.optimized.selected,false)
  assert.equal(window.pending,2)
  assert.equal(Object.keys(window.teams.BOS.blends).length,15)
})

test('optimized dates are chosen at capture even if the earlier result is missing',async()=>{
  for(const n of [7,28]){
    const db=setup(),first='2026-12-21',next=add(first,n),end=add(next,n)
    async function capture(day){
      const issue=db.read('issue/'+start)
      issue.start=day
      issue.issuedUtc=day+'T15:05Z'
      const morning={issuedUtc:day+'T15:16Z',teams:{}}
      const role={Depth:25,NoMoves:30,DepthToday:2,NoMovesToday:5,RotationToday:1}
      for(const t of issue.teams){
        const row=t[n]
        row.fixtures[0].date=day
        morning.teams[t.code]={games:row.games,Paired:row.estimate,Rotation:22,Persistence:21}
      }
      const at=Date.parse(day+'T16:15Z'),g={...game,tip:at+lead}
      db.put('issue/'+day,issue)
      db.put('trial/'+day+'/'+n,morning)
      db.put('depth/'+day,{issuedUtc:morning.issuedUtc,windows:{[n]:{BOS:role,ATL:role}}})
      db.put('capture/'+day,{slate:[g]})
      db.put('public/trial.json',{start:day})
      await captureMarket(db,at,()=>at,()=>[{...pair,...g,issuedUtc:day+'T16:00Z'}])
      const window=db.read('public/trial.json').market.windows[n]
      assert.deepEqual(marketReport(db,issue,day).windows[n].optimized,window.optimized)
      return window.optimized.selected
    }
    function finish(day,actual){
      const rows=db.read('market/'+day+'/'+n),teams={}
      for(const [code,r] of Object.entries(rows))teams[code]={games:r.games,estimate:r.Paired,actual}
      db.put('score/'+day+'/'+n,{start:day,days:n,endExclusive:add(day,n),
        played:db.read('capture/'+day).slate,teams})
    }
    const overlap=add(next,-1)
    assert.equal(await capture(add(first,-1)),false)
    assert.equal(await capture(first),true)
    assert.equal(await capture(overlap),false)
    assert.equal(await capture(next),true)
    finish(overlap,1000)
    finish(next,0)
    const read=()=>marketReport(db,null,end).windows[n]
    assert.equal(read().optimized.reserved,2)
    assert.equal(read().optimized.blocked,1)
    assert.equal(read().optimized.blocks,1)
    assert.equal(read().optimized.scored,2)
    finish(first,0)
    const done=read()
    assert.equal(done.optimized.reserved,2)
    assert.equal(done.optimized.blocked,0)
    assert.equal(done.optimized.blocks,2)
    assert.equal(done.optimized.scored,4)
    assert.equal(done.blends.scored,6)
    assert.equal(done.audit.blocks,2)
    assert.equal(done.audit.scored,2)
    assert.equal(done.audit.scheduled,2)
    assert.deepEqual(done.audit.results,done.audit.full)
    assert(done.optimized.results.RotationSplice.rmse<100)
    assert(done.blends.results.RotationSplice.rmse>500)
    assert.deepEqual(read(),done)
  }
})

const anchor='2026-12-21'
function calendar(db,day=anchor){
  const at=Date.parse(day+'T16:15Z'),one={...game,tip:at+lead}
  const two={id:'234',home:'CHI',away:'CLE',tip:one.tip+60000},slate=[one,two]
  const issue=db.read('issue/'+start),issuedUtc=day+'T15:16Z'
  issue.start=day
  issue.issuedUtc=day+'T15:05Z'
  const roles={issuedUtc,windows:{}}
  issue.teams=slate.flatMap(({home,away})=>[home,away].map((code,i)=>{
    const t=structuredClone(issue.teams[i])
    t.code=code
    for(const n of [7,28])t[n].fixtures[0]={date:day,opp:i?home:away,change:i?-30:10}
    return t
  }))
  for(const n of [7,28]){
    const morning={issuedUtc,teams:{}}
    roles.windows[n]={}
    for(const t of issue.teams){
      morning.teams[t.code]={games:t[n].games,Paired:t[n].estimate,Rotation:22,Persistence:21}
      roles.windows[n][t.code]={Depth:25,NoMoves:30,DepthToday:2,NoMovesToday:5,RotationToday:1}
    }
    db.put('trial/'+day+'/'+n,morning)
  }
  db.put('depth/'+day,roles)
  db.put('issue/'+day,issue)
  db.put('capture/'+day,{slate})
  db.put('public/trial.json',{start:day})
  const source={...pair,...one,issuedUtc:day+'T16:00:00Z',retrievedUtc:day+'T15:59:00Z',quoteTime:null}
  const finish=(n,played=slate)=>{
    const teams={}
    for(const t of issue.teams)teams[t.code]={games:t[n].games,estimate:t[n].estimate,actual:0}
    db.put('score/'+day+'/'+n,{start:day,days:n,endExclusive:add(day,n),played,teams})
  }
  return {issue,slate,at,source,finish}
}

test('fixed dates count missed mornings and empty slates without sliding to a later pair',async()=>{
  const db=setup()
  await captureMarket(db,target,()=>target,()=>[pair])
  const next=add(anchor,7),{issue}=calendar(db,next)
  const report=marketReport(db,issue,next,[])
  const a=report.windows[7].audit
  assert.equal(a.first,anchor)
  assert.equal(a.origins,2)
  assert.equal(a.missedDays,1)
  assert.equal(a.emptyDays,1)
  assert.equal(a.next,add(next,7))
  assert.equal(a.scheduled,0)
  assert.equal(report.windows[28].audit.next,add(anchor,28))
  assert.deepEqual(marketReport(db,issue,next,[game]).windows[7].audit,a)
  for(const n of [7,28]){
    const end=marketReport(db,null,'2027-04-12').windows[n].audit
    assert.equal(end.next,null)
    assert.equal(end.origins,112/n)
  }
})

test('calendar trial freezes the slate, counts both sides together and grades Paired fallback once',async()=>{
  for(const n of [7,28]){
    const db=setup(),{issue,slate,at,source,finish}=calendar(db)
    const morning=marketReport(db,issue,anchor,slate).windows[n].audit
    assert.equal(morning.alias,n===7?'RotationSplice':'NoMovesSplice')
    assert.equal(morning.scheduled,2)
    assert.equal(morning.pending,2)
    await captureMarket(db,at,()=>at,()=>[source])
    const view=()=>db.read('public/trial.json').market.windows[n]
    assert.deepEqual(db.read('marketCheck/'+source.tip).pairs,[source])
    assert(!JSON.stringify(view()).includes('retrievedUtc'))
    assert.equal(view().audit.matched,1)
    assert.equal(view().audit.pending,1)
    await captureMarket(db,at+60000,()=>at+60000,()=>[])
    assert.equal(view().audit.missed,1)
    assert.equal(view().audit.pending,0)
    const read=()=>marketReport(db,null,add(anchor,n)).windows[n].audit
    assert.equal(read().blocked,1)
    finish(n,[slate[0]])
    assert.equal(read().blocked,1)
    assert.equal(read().results,null)
    finish(n)
    const done=read()
    assert.equal(done.blocks,1)
    assert.equal(done.blocked,0)
    assert.equal(done.scored,1)
    assert.equal(done.fallback,1)
    assert.deepEqual(done.concentration,{teams:2,wins:1,checks:0,robust:null,dates:1,robustDates:null})
    const graded=db.read('auditScore/'+anchor+'/'+n)
    assert.equal(graded.teams.BOS.matched,true)
    assert.equal(graded.teams.CHI.matched,false)
    assert.equal(graded.teams.CHI[done.alias],graded.teams.CHI.Paired)
    const baseline=n===7?20:50
    assert.equal(done.results.Paired.rmse,baseline)
    assert.equal(done.full.Paired.rmse,baseline)
    for(const label of ['RotationSplice','DepthSplice','NoMovesSplice','EqualSplice']){
      const {BOS,ATL}=view().teams
      const x=BOS.blends[label],y=ATL.blends[label]
      assert.equal(done.results[label].worst,Math.max(Math.abs(x),Math.abs(y)))
      assert.equal(done.full[label].mae,(Math.abs(x)+Math.abs(y)+2*baseline)/4)
      assert.equal(done.full[label].rmse,Math.sqrt((x*x+y*y+2*baseline**2)/4))
    }
    assert.deepEqual(read(),done)
  }
})

test('a missed check and incomplete player pair stay in the calendar denominator',async()=>{
  const db=setup(),{issue,slate,at,source,finish}=calendar(db)
  marketReport(db,issue,anchor,slate)
  const roles=db.read('depth/'+anchor)
  delete roles.windows[7].ATL
  db.put('depth/'+anchor,roles)
  await captureMarket(db,at,()=>at,()=>[source])
  finish(7)
  const a=marketReport(db,null,add(anchor,8)).windows[7].audit
  assert.equal(a.missed,2)
  assert.equal(a.matched,0)
  assert.equal(a.scored,0)
  assert.equal(a.fallback,2)
  assert.equal(a.blocks,1)
  assert.equal(a.results,null)
  assert.equal(a.concentration,null)
  assert.deepEqual(a.full.RotationSplice,a.full.Paired)
})

test('recover a sealed morning after an interruption before the trial transaction',()=>{
  const db=setup()
  calendar(db)
  const read=()=>marketReport(db,null,add(anchor,1)).windows[7].audit
  const a=read()
  assert.equal(a.missedDays,0)
  assert.equal(a.scheduled,2)
  assert.equal(a.missed,2)
  assert.deepEqual(read(),a)
})

test('rolling coverage includes off-cycle games and separates source gaps from missed alarms',async()=>{
  const db=setup(),day=add(anchor,1)
  const {issue,slate,at}=calendar(db,day)
  marketReport(db,issue,day,slate)
  await captureMarket(db,at,()=>at,()=>[])
  const w=marketReport(db,null,add(day,1)).windows[7]
  assert.equal(w.audit.scheduled,0)
  assert.equal(w.daily.scheduled,2)
  assert.deepEqual(w.daily.gaps,{noCheck:1,noPair:1,incomplete:0})
  assert.equal(w.daily.missed,2)
  assert.equal(w.daily.missedDays,1)
  assert.equal(w.daily.pending,0)
})
