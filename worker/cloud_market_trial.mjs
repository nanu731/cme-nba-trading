// Market replaces one game in a sealed Paired forecast. A missing pair never
// earns a score, even if another model has a forecast for the same game.
import {add,dateET} from './cloud_data.mjs'
import {market,quotes} from './cloud_market.mjs'
import {score as pairedScore} from './cloud_score.mjs'

const models=['Paired','Market','DARKO','Mix']
const players=['Rotation','Depth','NoMoves']
const labels=['Paired','Market','Persistence',...players,
  ...players.flatMap(k=>[k+'Half',k+'Splice']),'Matchup','Fixed','EqualSplice']
// Both frozen optima are existing forecasts. Keep the 15-way comparison intact.
const aliases={7:'RotationSplice',28:'NoMovesSplice'}
const first='2026-12-21'
const splices=['RotationSplice','DepthSplice','NoMovesSplice','EqualSplice']
const complete=row=>labels.every(k=>Number.isFinite(row.blends?.[k]))
const key=(date,n)=>'market/'+date+'/'+n
const entries=(keys,f)=>Object.fromEntries(keys.map(k=>[k,f(k)]))

export function blends({Market,Paired,Rotation,Persistence,Depth,NoMoves},today){
  const values={Market,Paired,Rotation,Persistence,Depth,NoMoves}
  const opening=Market-Paired+today.PairedToday
  for(const name of ['Rotation','Depth','NoMoves']){
    values[name+'Half']=(values[name]+Market)/2
    values[name+'Splice']=values[name]-today[name+'Today']+opening
  }
  return Object.values(values).every(Number.isFinite)?values:null
}

// Reversing the teams reverses each signed half-gap, so both receive the same weights.
export function matchup(rows){
  if(!Array.isArray(rows) || rows.length!==2 ||
      !rows.every(r=>r && ['Paired',...players].every(k=>Number.isFinite(r[k+'Today']))))return null
  const values=rows.map(r=>blends(r,r))
  if(!values.every(Boolean))return null
  const opening=rows.map(r=>({Market:r.Market-r.Paired+r.PairedToday,...entries(players,k=>r[k+'Today'])}))
  const gap=k=>(opening[0][k]-opening[1][k])/2
  const marketGap=gap('Market'),Market=Math.min(1,.5+Math.abs(marketGap)/200)
  const agreement=entries(players,k=>1/(1+Math.abs(gap(k)-marketGap)/100))
  const sum=f=>players.reduce((s,k)=>s+f(k),0)
  const total=sum(k=>agreement[k])
  const weights={Market,...entries(players,k=>(1-Market)*agreement[k]/total)}
  const result=opening.map((today,i)=>{
    const later=sum(k=>values[i][k]-today[k])/3
    const Matchup=later+Market*today.Market+sum(k=>weights[k]*today[k])
    const Fixed=later+.75*today.Market+.25*sum(k=>today[k])/3
    const EqualSplice=later+today.Market
    return {blends:{...values[i],Matchup,Fixed,EqualSplice},weights}
  })
  return result.every(complete)?result:null
}

export function revision(issue,n,{id,tip,home,away,p,d},at,morning,roles){
  const codes=[home,away]
  const rows=codes.map(code=>issue.teams.find(t=>t.code===code)?.[n])
  const changes=rows.map((row,i)=>row?.fixtures.find(g=>g.date===issue.start && g.opp===codes[1-i])?.change)
  if(!changes.every(Number.isFinite))return null
  const updates=[p,d,(p+d)/2].map(v=>market(...changes,v))
  const result=entries(codes,code=>{
    const i=codes.indexOf(code),Paired=rows[i].estimate
    const [Market,DARKO,Mix]=updates.map(pair=>Paired-changes[i]+pair[i])
    return {id,tip,opp:codes[1-i],at,games:rows[i].games,Paired,Market,DARKO,Mix}
  })
  // Compare whole pairs from the same morning seal. Never use pre-tip previews.
  const sealed=Date.parse(roles?.issuedUtc)
  if(roles && morning?.issuedUtc===roles.issuedUtc && sealed>=Date.parse(issue.issuedUtc) &&
      sealed<=Date.parse(at) && dateET(sealed)===issue.start){
    const forecasts=matchup(codes.map((code,i)=>{
      const base=morning.teams?.[code],role=roles.windows?.[n]?.[code],row=result[code]
      if(!role || base?.Paired!==row.Paired || base.games!==row.games)return null
      return {...role,...base,Market:row.Market,PairedToday:changes[i]}
    }))
    if(forecasts)codes.forEach((code,i)=>Object.assign(result[code],forecasts[i]))
  }
  return result
}

function addErrors(totals,row,labels){
  for(const label of labels){
    const err=row[label]-row.actual
    const sum=totals[label]??={abs:0,sq:0}
    sum.abs+=Math.abs(err)
    sum.sq+=err**2
  }
}

function metrics(totals,count){
  if(!count)return null
  return entries(Object.keys(totals),k=>({rmse:Math.sqrt(totals[k].sq/count),mae:totals[k].abs/count}))
}

// All labels share one denominator. Never mix older totals or half a game into it.
function compatible({blendTotals,blendCount}){
  if(blendCount===0)return !Object.keys(blendTotals).length
  return Number.isSafeInteger(blendCount) && blendCount>0 && blendCount%2===0 &&
    Object.keys(blendTotals).length===labels.length && labels.every(k=>
      [blendTotals[k]?.abs,blendTotals[k]?.sq].every(v=>Number.isFinite(v) && v>=0))
}

function sameWeights(a,b){
  const keys=['Market',...players]
  return a?.Market>=.5 && keys.every(k=>Number.isFinite(a[k]) && a[k]>=0 && a[k]===b?.[k]) &&
    Math.abs(keys.reduce((s,k)=>s+a[k],0)-1)<1e-12
}

function score(db,state,day,n,canBlend,observed,start){
  const outcome=db.read('score/'+day+'/'+n)
  if(outcome?.start!==day || outcome.days!==n || outcome.endExclusive!==add(day,n))return false
  const issued=db.read(key(day,n)),morning=db.read('trial/'+day+'/'+n)
  const verified=played=>Object.entries(issued).every(([code,r])=>played?.some(g=>
    g.id===r.id && g.tip===r.tip &&
    ((g.home===code && g.away===r.opp)||(g.away===code && g.home===r.opp))))
  if(!verified(outcome.played)){
    // A later correction may confirm the captured games. Keep the Paired seal intact.
    if(!observed || !verified(observed.filter(g=>g.date===day)))return false
    try{
      const fresh=pairedScore(db.read('issue/'+day),db.read('season/'+day),observed,n,start)
      if(fresh.start!==day || Object.entries(fresh.teams).some(([code,row])=>{
        const sealed=outcome.teams?.[code]
        return sealed?.actual!==row.actual || sealed.games!==row.games || sealed.estimate!==row.estimate
      }))return false
    }catch{return false}
  }
  for(const [code,r] of Object.entries(issued)){
    const final=outcome.teams?.[code]
    if(!Number.isSafeInteger(final?.actual)||final.games!==r.games||final.estimate!==r.Paired)return false
  }
  const matches=code=>{
    const r=issued[code],other=morning?.teams?.[code]
    return other && other.Paired===r.Paired && other.games===r.games &&
      Number.isFinite(other.Rotation) && Number.isFinite(other.Persistence) && Date.parse(morning.issuedUtc)<=Date.parse(r.at)
  }
  const teams={},sample=state.optimized
  const selected=sample.starts.includes(day),before=sample.scored
  for(const [code,r] of Object.entries(issued)){
    const row={...r,actual:outcome.teams[code].actual}
    teams[code]=row
    addErrors(state.total,row,models)
    state.scored++
    if(matches(code)){
      const other=morning.teams[code]
      row.Rotation=other.Rotation
      row.Persistence=other.Persistence
      addErrors(state.common,row,[...models,'Rotation','Persistence'])
      state.matched++
      const opp=issued[r.opp]
      if(canBlend && opp?.opp===code && opp.id===r.id && opp.tip===r.tip && matches(r.opp) &&
          complete(r) && complete(opp) && sameWeights(r.weights,opp.weights)){
        const forecast={...r.blends,actual:row.actual}
        addErrors(state.blendTotals,forecast,labels)
        state.blendCount++
        if(selected){
          addErrors(sample.totals,forecast,splices)
          sample.scored++
        }
      }
    }
  }
  if(sample.scored>before)sample.blocks++
  const result={start:day,teams}
  db.once('marketScore/'+day+'/'+n,result)
  if(!state.latest||day>state.latest.start)state.latest=result
  return true
}

// Called inside the existing transaction after Paired scoring and on each capture.
export function marketReport(db,issue,start,slate=[],newStarts=[],observed){
  const checked=slate.filter(g=>db.has('marketCheck/'+g.tip)).length
  const windows={}
  for(const n of [7,28]){
    const id='marketState/'+n
    const state=db.read(id)??{queue:[],total:{},common:{},scored:0,matched:0}
    state.blendTotals??={}
    state.blendCount??=0
    const canBlend=compatible(state)
    const due=issue?.start===start && add(start,n)<=add(issue.lastRegularGame,1)?add(start,n):null
    const teams=db.read(key(start,n))??{}
    const sample=state.optimized??={alias:aliases[n],first,next:first,starts:[],scored:0,blocks:0,totals:{}}
    // Reserve the entire horizon on issue, including when a result later stays blocked.
    if(canBlend && due && start>=sample.next && newStarts.includes(n)){
      sample.starts.push(start)
      sample.next=due
    }
    if(Object.keys(teams).length&&!state.queue.includes(start))state.queue.push(start)
    let blocked=0,pending=0
    state.queue=state.queue.filter(day=>{
      if(add(day,n)<=start){
        if(score(db,state,day,n,canBlend,observed,start))return false
        blocked++
      }
      pending+=Object.keys(db.read(key(day,n))).length
      return true
    })
    db.put(id,state)
    const scored=canBlend?state.blendCount:0
    windows[n]={teams,due,pending,blocked,scored:state.scored,matched:state.matched,
      blends:{scored,results:metrics(state.blendTotals,scored)},
      optimized:{alias:sample.alias,first:sample.first,selected:sample.starts.includes(start),
        reserved:sample.starts.length,blocked:sample.starts.filter(day=>add(day,n)<=start).length-sample.blocks,
        scored:sample.scored,blocks:sample.blocks,results:metrics(sample.totals,sample.scored)},
      results:metrics(state.total,state.scored),common:metrics(state.common,state.matched),latest:state.latest??null}
  }
  return {scheduled:slate.length,checked,windows}
}

export const lead=45*60000
export async function captureMarket(db,target,clock=Date.now,load=quotes){
  const start=dateET(target),tip=target+lead,id='marketCheck/'+tip
  const issue=db.read('issue/'+start),slate=db.read('capture/'+start)?.slate??[]
  const games=slate.filter(g=>g.tip===tip)
  if(!issue || !games.length || db.has(id) || clock()<target)return
  let pairs=[]
  try{
    if(clock()<target+5*60000)pairs=await load(start,games,clock)
  }catch{ /* A source failure leaves the game unpaired. */ }
  const now=clock(),at=new Date(now).toISOString()
  if(now>=target+5*60000 || dateET(now)!==start || !(now>=Date.parse(issue.issuedUtc)))pairs=[]
  const summary=db.read('public/trial.json')
  if(summary?.start!==start || db.has(id))return
  db.atomic(()=>{
    db.once(id,{at,pairs})
    const roles=db.read('depth/'+start),newStarts=[]
    for(const n of [7,28]){
      if(add(start,n)>add(issue.lastRegularGame,1))continue
      const k=key(start,n),rows=db.read(k)??{}
      const hadBlends=Object.values(rows).some(complete)
      const morning=db.read('trial/'+start+'/'+n)
      for(const pair of pairs){
        if(rows[pair.home]||rows[pair.away])continue
        Object.assign(rows,revision(issue,n,pair,at,morning,roles))
      }
      if(!hadBlends && Object.values(rows).some(complete))newStarts.push(n)
      if(Object.keys(rows).length)db.put(k,rows)
    }
    summary.market=marketReport(db,issue,start,slate,newStarts)
    db.put('public/trial.json',summary)
  })
}
