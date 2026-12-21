import {add,teams,check,dateET,collect,lineups} from './cloud_data.mjs'
import {players,sleeper} from './cloud_players.mjs'
import {rotation} from './cloud_rotation.mjs'
import {depth} from './cloud_depth.mjs'
import {marketReport,lead} from './cloud_market_trial.mjs'
import {trial,seal} from './cloud_trial.mjs'
import {forecast} from './cloud_model.mjs'
import {indexes,last} from './cloud_index.mjs'
import {score,forwardScore,rotationScore,cutoffs} from './cloud_score.mjs'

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
        const result=score(issued,original,observed,days,start)
        if(days!==1)result.played=observed.filter(g=>g.date===origin)
          .map(({id,tip,home,away})=>({id,tip,home,away}))
        if(days!==1){
          const stop=cutoffs(origin)[days].date
          result.beforeTuesday=observed.filter(g=>g.date>=origin && g.date<stop)
            .map(({date,home,away,h,a})=>({date,home,away,h,a}))
        }
        db.once(key,result)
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

export async function run(db,initial,clock=Date.now,load=collect,loadPlayers=players,loadNews=sleeper,loadFive=lineups){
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
      let control=null,context=null,roles=null
      const excess=cutoffs(start)
      if(!playerThrough && issue && add(start,7)<=add(last,1) && beforeTip()){
        try{
          const batch=await loadPlayers(data.season,start,initial.playerSeed)
          const seasonGames=data.season.filter(g=>g.date<=batch.through).length
          const modelIssue={...issue,seasonGames}
          control=rotation(initial.playerSeed,modelIssue,batch.games)
          predictions=control
          if(data.slate?.length && beforeTip()){
            const [injuries,five]=await Promise.all([loadNews(db,start,clock),loadFive(start,data.slate,clock)])
            const news={names:batch.names,injuries,lineups:five,coverage:{}}
            predictions=rotation(initial.playerSeed,modelIssue,batch.games,news,excess)
            context={start,seasonGames,batch,injuries,five,slate:data.slate,coverage:news.coverage}
            if(initial.playerSeed.depth){
              try{
                roles=depth(initial.playerSeed,modelIssue,batch.games,news,excess)
                for(const n of [7,28])for(const code of teams)
                  roles[n][code].RotationToday=predictions.today[n][code]
              }catch(error){
                roles=null
                db.once('depthError/'+start,{message:String(error).slice(0,150)})
              }
            }
          }
          playerThrough=batch.through
        }catch(error){
          predictions=null
          control=null
          db.once('playerError/'+start,{message:String(error).slice(0,150)})
        }
      }
      const issued=new Date(clock()).toISOString()
      if(predictions && !beforeTip()){predictions=null;control=null;playerThrough=null}
      db.atomic(()=>{
        const summary=trial(db,issue,predictions,data.season,start,issued)
        // Same scoring inputs, independent history of gaps for the no-news control.
        const path=k=>k.startsWith('score/')?k:'control/'+k
        const baseline=trial({read:k=>db.read(path(k)),once:(k,v)=>db.once(path(k),v),
          put:(k,v)=>db.put(path(k),v)},issue,control,data.season,start,issued)
        const previous=db.read('public/trial.json')
        if(summary.issuedUtc){
          db.once(cutoffKey,playerThrough)
          if(context){
            if(roles)db.once('depth/'+start,{issuedUtc:issued,windows:roles,excess})
            db.put('pregame',context)
            db.once('morning/'+start,{five:context.five,coverage:context.coverage,
              injuries:context.injuries,issuedUtc:issued,playerThrough,version:'calendar-v1'})
            summary.availability={at:context.injuries.at,sleeper:context.injuries.ok,teams:context.coverage}
          }else if(previous?.start===start)summary.availability=previous.availability
        }
        for(const n of [7,28]){
          const w=summary.windows[n],b=baseline.windows[n]
          if(b.scored && b.scored===w.scored)w.controlRmse=b.rmse
          if(previous?.start===start && previous.windows[n].preview)w.preview=previous.windows[n].preview
        }
        summary.market=marketReport(db,issue,start,data.slate,[],data.season)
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
    // Jan 17 has a 10:30 a.m. Eastern game. Seal Paired before the 9:45 check.
    if(day==='2027-01-17' && now<Date.parse(day+'T14:35Z'))return Date.parse(day+'T14:35Z')
    for(const hour of [14,15,16])for(const minute of ['05','15']){
      const candidate=Date.parse(day+'T'+hour+':'+minute+':00Z')
      if(candidate>now && ['10:05','10:15','11:15'].includes(local.format(candidate)))return candidate
    }
  }
  return null
}

// One check per distinct tip time. Reuse the morning's exact inputs, even if
// earlier games on this slate have finished. Never write to the score ledger.
export function nextPreview(slate,now){
  const dates=slate.map(g=>g.tip-10*60000).filter(t=>t>now)
  return dates.length?Math.min(...dates):null
}

export async function refresh(db,seed,target,clock=Date.now,load=lineups){
  const start=dateET(target),context=db.read('pregame')
  const summary=db.read('public/trial.json')
  if(context?.start!==start || summary?.start!==start || clock()<target)return
  const {batch,seasonGames,injuries}=context
  const slate=context.slate.filter(g=>g.tip===target+600000 && g.tip>clock())
  if(!slate.length || db.has('preview/'+target))return
  const five=await load(start,slate,clock)
  // Never replace morning information with a failed or downgraded report.
  const ready=slate.filter(({home,away})=>[home,away].some(c=>five.teams[c]?.confirmed) &&
    [home,away].every(c=>!context.five.teams[c]?.confirmed || five.teams[c]?.confirmed))
  const news={names:batch.names,injuries,lineups:five,coverage:{}}
  const issue=db.read('issue/'+start)
  const predictions=rotation(seed,{...issue,seasonGames},batch.games,news)
  const now=clock(),at=new Date(now).toISOString()
  if(now>=target+600000 || dateET(now)!==start)return
  for(const n of [7,28]){
    const w=summary.windows[n]
    if(!w.teams)continue
    const update=seal(issue,predictions,n,db.read('trial/'+add(start,-n)+'/'+n),at)
    if(!update)continue
    w.preview??={}
    for(const {home,away} of ready)for(const code of [home,away]){
      const {Rotation,Persistence}=update.teams[code]
      w.preview[code]={at,Rotation,Persistence,...news.coverage[code]}
    }
  }
  db.atomic(()=>{
    db.once('preview/'+target,{five,at})
    db.put('public/trial.json',summary)
  })
}

// Both jobs share the season alarm. Don't depend on the player feed for Market.
export function nextEvent(slate,now,next,hasPlayers){
  const preview=hasPlayers?nextPreview(slate,now):null
  const market=Math.min(...slate.map(g=>g.tip-lead).filter(t=>t>now))
  const at=Math.min(preview??Infinity,market)
  return next && at<=next?{at,preview:at===preview,market:at===market,daily:at===next}:null
}
