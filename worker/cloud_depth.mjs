// Fixed Python fits from src/depth.py. Only completed boxes change player roles.
// With no transaction feed, an observed change of team starts a new tenure.
import {history,load,matchup,ordinal,profile,statuses} from './cloud_rotation.mjs'

function role(id,player,games,dates,since){
  const recent=[]
  for(const [i,game] of games.entries()){
    if(dates[i]<since)continue
    const entry=game.find(row=>row[0]===id)
    recent.push(entry?entry.slice(1):[0,0])
  }
  const rookie=!player.appearances.length
  const active=rookie?[[8,0]]:player.appearances
  // Fill the remaining slots with appearances before this spell, without
  // counting the same minutes twice. Missed team games stay in the average.
  const seen=recent.filter(([m])=>m>0).length
  const older=active.slice(0,active.length-seen)
  const rows=older.concat(recent).slice(-14).reverse()
  let norm=0,avg=0,starter=0,share=0
  for(const [i,[m,s]] of rows.entries()){
    const w=2**(-i/5)
    norm+=w
    avg+=w*m
    starter+=w*s
    if(m>0)share+=w
  }
  const mean=list=>list.reduce((sum,[m])=>sum+m,0)/list.length
  const first=rows.findIndex(([m])=>m>0)
  const [last,started]=rows[0]
  return {avg:avg/norm,starter:starter/norm,share:share/norm,last,started,
    missed:first<0?rows.length:first,level:mean(active)/36,short:mean(rows.slice(0,3)),
    tenure:recent.length/14,rookie:Number(rookie)}
}

function pool({players,recent,dates},code,news){
  const games=recent[code],days=dates[code]
  const ids=new Set()
  for(const game of games)for(const [id] of game)if(players.get(id).team===code)ids.add(id)
  const status=news?statuses(code,ids,news):new Map()
  const lineup=news?.lineups.teams[code]
  if(lineup?.confirmed){
    for(const id of lineup.starters)status.delete(id)
    for(const id of lineup.inactive)status.set(id,'Out')
  }
  return [...ids].sort((a,b)=>a-b).map(id=>{
    const p=players.get(id)
    return {id,status:status.get(id),Depth:role(id,p,games,days,p.since),NoMoves:role(id,p,games,days,0)}
  })
}

function predictors(r,lead,status){
  const {avg,starter,share,last,started,missed,level,short,tenure,rookie}=r
  const distance=lead/28
  // Only the issue-day game can rule someone out. As in Python's availability(),
  // that same report also enters the decaying recent-injury feature.
  const loss=1-(load[status]??1)
  const previous=loss*2**(-lead/7),absent=lead===0?loss:0
  return [1,avg/36,starter,share,last/36,started,missed/14,level,
    short/36,tenure,rookie,Number(missed===0),Number(missed>3),
    starter*share,level*share,level*started,last/36*starter,
    level*(1-tenure),distance,distance*share,distance*last/36,
    distance*level,distance*missed/14,previous,previous*level,
    absent,absent*level,Number(lead===0 && status==='Available')]
}

const dot=(x,w)=>x.reduce((s,v,i)=>s+v*w[i],0)

function project(state,code,squad,model,lead,[play,duration]){
  const minutes=new Map()
  for(const player of squad){
    const {id,status}=player
    if(lead===0 && status==='Out')continue
    const x=predictors(player[model],lead,status)
    const probability=Math.min(1,Math.max(0,dot(x,play)))
    const conditional=Math.min(48,Math.max(0,dot(x,duration)))
    const weight=probability*conditional
    if(!Number.isFinite(weight))throw new Error('Invalid minute fit')
    if(weight>0)minutes.set(id,weight)
  }
  return profile(minutes,state.recent[code],state.players,state.league)
}

export function depth(seed,issue,games,news,excess){
  const state=history(seed,issue,games,seed.depth)
  const {teams,start}=issue
  const squads={},result={7:{},28:{}}
  for(const t of teams){
    const today=t[7].fixtures.some(f=>f.date===start)
    squads[t.code]=pool(state,t.code,today?news:null)
    for(const n of [7,28])result[n][t.code]={Depth:0,NoMoves:0,DepthToday:0,NoMovesToday:0}
  }
  for(const n of [7,28])for(const model of ['Depth','NoMoves']){
    const fit=seed.depth.minutes[n][model],weights=seed.depth.weights[n][model]
    const profiles={}
    for(const t of teams){
      profiles[t.code]={}
      for(const {date} of t[n].fixtures){
        const lead=ordinal(date)-ordinal(start)
        profiles[t.code][date]=project(state,t.code,squads[t.code],model,lead,fit)
      }
    }
    for(const t of teams){
      const row=result[n][t.code]
      for(const f of t[n].fixtures){
        const value=matchup(profiles[t.code][f.date],profiles[f.opp][f.date],f,weights)
        if(!Number.isFinite(value))throw new Error('Invalid depth estimate')
        row[model]+=value
        if(excess && f.date>=excess[n].date)excess[n][t.code][model]+=value
        if(f.date===start)row[model+'Today']=value
      }
    }
  }
  return result
}
