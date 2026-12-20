import {add,teams,check,dateET,collect} from './cloud_data.mjs'
import {players} from './cloud_players.mjs'
import {rotation} from './cloud_rotation.mjs'
import {trial} from './cloud_trial.mjs'
import {forecast} from './cloud_model.mjs'
import {indexes,last} from './cloud_index.mjs'
import {score,forwardScore,rotationScore} from './cloud_score.mjs'

export function publicIssue(issue){
  const {issuedUtc,start,through,seasonGames,model,lastRegularGame}=issue
  return {issuedUtc,start,through,seasonGames,model,lastRegularGame,teams:issue.teams.map(t=>{
    const row={code:t.code}
    for(const days of [7,28]){
      const {estimate,low,high,games,benchmarks:{Drift,Form,Adjusted},fixtures}=t[days]
      check([estimate,low,high,Drift,Form,Adjusted].every(Number.isFinite),'model')
      row[days]={estimate,low,high,games,benchmarks:{Drift,Form,Adjusted}}
      if(days===28)row[days].fixtures=fixtures.map(({date,opp,venue,change})=>({date,opp,venue,change}))
    }
    return row
  }),paper:{skipped:30,decisions:0,scored:0,reason:'no_entitlement'}}
}

export function gap(start,issuedUtc,now){
  return {start,issuedUtc,checkedAt:new Date(now).toISOString(),auth:null,
    rows:teams.map(team=>({team,quote:null,reason:'no_entitlement'}))}
}

function scoreDue(db,observed,start,{forward,rotation}){
  let blocked=0
  const forwardRmse={}
  for(const days of [1,7,28]){
    // Revisit unresolved scores on later days if a source correction arrives.
    for(let origin='2026-12-20';origin<=last && add(origin,days)<=start && add(origin,days)<=add(last,1);origin=add(origin,1)){
      const key='score/'+origin+'/'+days
      if(!db.has('issue/'+origin)||db.has(key))continue
      try{
        const issued=db.read('issue/'+origin),original=db.read('season/'+origin)
        db.once(key,score(issued,original,observed,days,start))
      }catch{blocked++}
    }
    if(days===1 || add(forward.start,days)>start)continue
    if(!db.has('forward/'+days)){
      try{db.once('forward/'+days,forwardScore(forward,observed,days,start))}
      catch{blocked++;continue}
    }
    if(!db.has('rotation/'+days)){
      try{db.once('rotation/'+days,rotationScore(rotation,db.read('forward/'+days),days))}
      catch{blocked++;continue}
    }
    const result=db.read('rotation/'+days)
    forwardRmse[days]={Paired:result.pairedRmse,Rotation:result.rmse}
  }
  return {blockedScores:blocked,forwardRmse}
}

export async function run(db,initial,clock=Date.now,load=collect,loadPlayers=players){
  const start=dateET(clock()),closing=start>last
  if(start<'2026-12-20'||start>add(last,3))return
  const key='issue/'+start
  let stage='capture'
  try{
    const data=db.read('capture/'+start)??await load(start)
    const through=closing?last:add(start,-1)
    stage='forecast'
    let issue=db.read(key),view=db.read('public/daily.json')
    if(!closing && !issue){
      const calculated=forecast(data.season,start,new Date(clock()).toISOString())
      const now=clock()
      check(dateET(now)===start && now<data.tip,'deadline')
      calculated.issuedUtc=new Date(now).toISOString()
      if(start===initial.issue.start){
        // The separately issued challengers must never enter the first sealed score.
        const fresh=publicIssue(calculated)
        for(const t of initial.daily.teams)for(const n of [7,28]){
          const other=fresh.teams.find(x=>x.code===t.code)[n]
          check(Math.abs(t[n].estimate-other.estimate)<1e-7,'first issue parity')
        }
        issue=initial.issue;view=initial.daily
      }else{issue=calculated;view=publicIssue(issue)}
    }
    stage='checks'
    const report=indexes(data,through,clock(),db.read)
    check(dateET(clock())===start,'day rolled')
    const at=new Date(clock()).toISOString()
    stage='storage'
    db.atomic(()=>{
      db.once('capture/'+start,data)
      if(!closing){
        db.once(key,issue)
        db.once('season/'+start,data.season.map(({date,home,away,neutral})=>({date,home,away,neutral})))
        const paper=start===initial.issue.start?initial.paper:gap(start,issue.issuedUtc,clock())
        db.once('paper/'+start,paper)
        db.put('public/daily.json',view)
      }
      const scores=scoreDue(db,data.season,start,initial)
      db.put('public/checks.json',report.checks)
      db.put('public/trend.json',report.trend)
      db.once('report/'+at,{reports:report.reports,alerts:report.alerts})
      db.put('latestAlerts',report.alerts)
      db.put('public/status.json',{at,start,through,ok:true,teams:teams.length,
        seasonGames:data.season.filter(g=>g.h).length,dates:report.trend.days.length,
        paperGaps:db.read('paper/'+start)?.rows.length??0,...scores})
    })
    // Publish Paired first. A late player feed must never take down the primary issue.
    if(initial.playerSeed && start>initial.issue.start){
      const cutoffKey='playerThrough/'+start
      let predictions=null,playerThrough=db.read(cutoffKey)??null
      const beforeTip=()=>dateET(clock())===start && clock()<(data.tip??Infinity)
      if(!playerThrough && issue && add(start,7)<=add(last,1) && beforeTip()){
        try{
          const batch=await loadPlayers(data.season,start,initial.playerSeed)
          const seasonGames=data.season.filter(g=>g.date<=batch.through).length
          predictions=rotation(initial.playerSeed,{...issue,seasonGames},batch.games)
          playerThrough=batch.through
        }catch(error){
          db.once('playerError/'+start,{message:String(error).slice(0,150)})
        }
      }
      const issued=new Date(clock()).toISOString()
      if(predictions && !beforeTip()){predictions=null;playerThrough=null}
      db.atomic(()=>{
        const summary=trial(db,issue,predictions,data.season,start,issued)
        if(summary.issuedUtc)db.once(cutoffKey,playerThrough)
        db.put('public/trial.json',{...summary,playerThrough:summary.issuedUtc?playerThrough:null})
      })
    }
    if(report.alerts.length)console.warn('Index discrepancy. Review the private alerts.')
  }catch(err){
    db.put('public/status.json',{at:new Date(clock()).toISOString(),start,ok:false,stage})
    db.once('error/'+clock(),{stage,message:String(err).slice(0,150)})
    if(!closing && !db.has(key))db.once('paper/'+start,gap(start,null,clock()))
    throw err
  }
}

// Resolve Eastern wall time across the March daylight-saving transition.
export function nextRun(now){
  const local=new Intl.DateTimeFormat('en-GB',{timeZone:'America/New_York',hour:'2-digit',minute:'2-digit'})
  const today=dateET(now)
  for(const day of [today,add(today,1)]){
    if(day>add(last,3))break
    for(const hour of [14,15,16])for(const minute of ['05','15']){
      const candidate=Date.parse(day+'T'+hour+':'+minute+':00Z')
      if(candidate>now && ['10:05','10:15','11:15'].includes(local.format(candidate)))return candidate
    }
  }
  return null
}
