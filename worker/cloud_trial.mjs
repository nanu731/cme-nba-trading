// Run after scoreDue in the same transaction. Only a verified Paired score
// can supply outcomes, including when a delayed score arrives out of order.
import {add,teams,dateET} from './cloud_data.mjs'

const models=['Paired','Rotation','Persistence']
const map=(keys,f)=>Object.fromEntries(keys.map(key=>[key,f(key)]))
const key=(day,n)=>'trial/'+day+'/'+n

export function seal(issue,rotation,n,prior,issuedUtc){
  const at=Date.parse(issuedUtc)
  if(!Number.isFinite(at) || dateET(at)!==issue.start || !(at>=Date.parse(issue.issuedUtc)) ||
     issue.through!==add(issue.start,-1) || issue.teams.length!==teams.length)return null
  const rows={}
  for(const t of issue.teams){
    const {games,estimate:Paired}=t[n],Rotation=rotation[n]?.[t.code]
    if(!Number.isSafeInteger(games) || games<0 || !Number.isFinite(Rotation) || !Number.isFinite(Paired) ||
       (games===0 && (Rotation!==0 || Paired!==0)))return null
    const prev=prior?.teams[t.code]
    const repeat=prev && (prev.Rotation-prev.Paired)*(Rotation-Paired)>0
    rows[t.code]={games,Paired,Rotation,Persistence:repeat?Rotation:(Paired+Rotation)/2}
  }
  if(!teams.every(code=>rows[code]))return null
  return {issuedUtc,start:issue.start,teams:rows}
}

const empty=()=>map(models,()=>({squares:0,absolute:0}))
function errors(totals,count){
  return {rmse:map(models,m=>Math.sqrt(totals[m].squares/count)),
    mae:map(models,m=>totals[m].absolute/count)}
}

function record(db,state,day,n){
  const scored=db.read('score/'+day+'/'+n)
  if(scored?.start!==day || scored.days!==n || scored.endExclusive!==add(day,n))return false
  const issued=db.read(key(day,n))
  const rows=map(teams,code=>{
    const r=issued.teams[code],result=scored.teams?.[code]
    if(!Number.isSafeInteger(result?.actual) || result.games!==r.games || result.estimate!==r.Paired)return null
    return {...r,actual:result.actual}
  })
  if(teams.some(code=>!rows[code]))return false
  const result={...issued,teams:rows}
  db.once('trialScore/'+day+'/'+n,result)
  state.scored++
  for(const code of teams)for(const m of models){
    const error=rows[code][m]-rows[code].actual
    for(const sum of [state.total[m],state.byTeam[code][m]]){
      sum.squares+=error**2
      sum.absolute+=Math.abs(error)
    }
  }
  if(!state.latest || state.latest.start<day)state.latest=result
  return true
}

export function trial(db,issue,rotation,observed,start,issuedUtc=issue?.issuedUtc){
  const report={start,issuedUtc:null,windows:{}}
  for(const n of [7,28]){
    const id='trialState/'+n
    const state=db.read(id)??{queue:[],scored:0,total:empty(),byTeam:map(teams,empty),latest:null}
    const due=issue?.start===start && add(start,n)<=add(issue.lastRegularGame,1)?add(start,n):null
    let current=db.read(key(start,n))
    if(due && !current && rotation){
      current=seal(issue,rotation,n,db.read(key(add(start,-n),n)),issuedUtc)
      if(current){
        db.once(key(start,n),current)
        state.queue.push(start)
      }
    }
    if(current && (!report.issuedUtc || current.issuedUtc>report.issuedUtc))report.issuedUtc=current.issuedUtc
    let blocked=0
    state.queue=state.queue.filter(day=>{
      if(add(day,n)>start)return true
      if(record(db,state,day,n))return false
      blocked++
      return true
    })
    db.put(id,state)
    const {scored,latest}=state
    report.windows[n]={due,issuedUtc:current?.issuedUtc??null,teams:current?.teams??null,pending:state.queue.length-blocked,blocked,scored,
      ...(scored?errors(state.total,scored*teams.length):{rmse:null,mae:null}),
      byTeam:scored?map(teams,c=>errors(state.byTeam[c],scored)):null,latest}
  }
  return report
}
