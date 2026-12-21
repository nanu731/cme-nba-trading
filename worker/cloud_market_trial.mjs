// Market replaces one game in a sealed Paired forecast. A missing pair never
// earns a score, even if another model has a forecast for the same game.
import {add,dateET} from './cloud_data.mjs'
import {market,quotes} from './cloud_market.mjs'

const models=['Paired','Market','DARKO','Mix']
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
  if(roles && morning?.issuedUtc===roles.issuedUtc && Date.parse(roles.issuedUtc)<=Date.parse(at)){
    const forecasts=codes.map((code,i)=>{
      const base=morning.teams[code],role=roles.windows[n]?.[code],row=result[code]
      if(!role || base?.Paired!==row.Paired || base.games!==row.games)return null
      return blends({...base,...role,Market:row.Market},{...role,PairedToday:changes[i]})
    })
    if(forecasts.every(Boolean))codes.forEach((code,i)=>{result[code].blends=forecasts[i]})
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

function score(db,state,day,n){
  const outcome=db.read('score/'+day+'/'+n)
  if(outcome?.start!==day || outcome.days!==n || outcome.endExclusive!==add(day,n))return false
  const issued=db.read(key(day,n)),morning=db.read('trial/'+day+'/'+n)
  for(const [code,r] of Object.entries(issued)){
    const final=outcome.teams?.[code]
    if(!outcome.played?.some(g=>g.id===r.id && g.tip===r.tip &&
        ((g.home===code && g.away===r.opp)||(g.away===code && g.home===r.opp))))return false
    if(!Number.isSafeInteger(final?.actual)||final.games!==r.games||final.estimate!==r.Paired)return false
  }
  const teams={}
  for(const [code,r] of Object.entries(issued)){
    const row={...r,actual:outcome.teams[code].actual}
    teams[code]=row
    addErrors(state.total,row,models)
    state.scored++
    const other=morning?.teams[code]
    if(other?.Paired===r.Paired && other.games===r.games && morning.issuedUtc<=r.at){
      row.Rotation=other.Rotation
      row.Persistence=other.Persistence
      addErrors(state.common,row,[...models,'Rotation','Persistence'])
      state.matched++
      if(r.blends){
        addErrors(state.blendTotals,{...r.blends,actual:row.actual},Object.keys(r.blends))
        state.blendCount++
      }
    }
  }
  const result={start:day,teams}
  db.once('marketScore/'+day+'/'+n,result)
  if(!state.latest||day>state.latest.start)state.latest=result
  return true
}

// Called inside the existing transaction after Paired scoring and on each capture.
export function marketReport(db,issue,start,slate=[]){
  const checked=slate.filter(g=>db.has('marketCheck/'+g.tip)).length
  const windows={}
  for(const n of [7,28]){
    const id='marketState/'+n
    const state=db.read(id)??{queue:[],total:{},common:{},scored:0,matched:0}
    state.blendTotals??={}
    state.blendCount??=0
    const due=issue?.start===start && add(start,n)<=add(issue.lastRegularGame,1)?add(start,n):null
    const teams=db.read(key(start,n))??{}
    if(Object.keys(teams).length&&!state.queue.includes(start))state.queue.push(start)
    let blocked=0,pending=0
    state.queue=state.queue.filter(day=>{
      if(add(day,n)<=start){
        if(score(db,state,day,n))return false
        blocked++
      }
      pending+=Object.keys(db.read(key(day,n))).length
      return true
    })
    db.put(id,state)
    windows[n]={teams,due,pending,blocked,scored:state.scored,matched:state.matched,
      blends:{scored:state.blendCount,results:metrics(state.blendTotals,state.blendCount)},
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
    const roles=db.read('depth/'+start)
    for(const n of [7,28]){
      if(add(start,n)>add(issue.lastRegularGame,1))continue
      const k=key(start,n),rows=db.read(k)??{}
      const morning=db.read('trial/'+start+'/'+n)
      for(const pair of pairs){
        if(rows[pair.home]||rows[pair.away])continue
        Object.assign(rows,revision(issue,n,pair,at,morning,roles))
      }
      if(Object.keys(rows).length)db.put(k,rows)
    }
    summary.market=marketReport(db,issue,start,slate)
    db.put('public/trial.json',summary)
  })
}
