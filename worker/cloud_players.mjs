// Use NBA person IDs throughout. ESPN supplies team results only.
import {add,check,csv,dateET,teams} from './cloud_data.mjs'

const root='https://github.com/sportsdataverse/sportsdataverse-data/releases/download/'
async function source(path){
  const response=await fetch(root+path,{signal:AbortSignal.timeout(25000)})
  check(response.ok,'player source unavailable')
  const bytes=await response.arrayBuffer()
  const data=new Response(bytes)
  return new Uint8Array(bytes)[0]===31 ?
    new Response(data.body.pipeThrough(new DecompressionStream('gzip'))).text() : data.text()
}

const stats=['points','field_goals_attempted','free_throws_attempted','three_pointers_attempted',
  'rebounds_offensive','rebounds_defensive','assists','steals','blocks','turnovers']

function player(r){
  const [m,s]=r.minutes.split(':').map(Number)
  check(/^\d+:\d{1,2}$/.test(r.minutes) && s<=60 && ['F','C','G',''].includes(r.position) &&
    stats.every(k=>/^\d+$/.test(r[k])) && r.plus_minus_points && Number.isInteger(+r.plus_minus_points) &&
    +r.three_pointers_attempted<=+r.field_goals_attempted,'invalid player')
  return [+r.person_id,m+s/60,Number(!!r.position),...stats.map(k=>+r[k]),+r.plus_minus_points]
}

export async function players(season,start,seed,load=source){
  const [schedule,boxes]=await Promise.all(['nba_stats_schedules/nba_schedule_2027.csv.gz',
    'nba_stats_player_boxscores/player_boxscores_2027.csv'].map(load))
  const key=(date,home,away)=>date+home+away
  const finals=season.filter(g=>g.date>=seed.start && g.date<start)
  const wanted=new Map(finals.map(g=>[key(g.date,g.home,g.away),g]))
  const matched=new Map(),dates=new Map()
  for(const row of csv(schedule)){
    if(row.season_type!=='regular-season')continue
    if(row.season==='2027' && row.game_date && row.game_date<start)
      dates.set(row.game_id,row.game_date)
    const g=wanted.get(key(row.game_date,row.home_team_abbreviation,row.away_team_abbreviation))
    if(!g || !row.home_pts || !row.away_pts)continue
    check(row.season==='2027' && row.home_pts===String(g.h.pts) && row.away_pts===String(g.a.pts) &&
      !matched.has(row.game_id),'player schedule mismatch')
    matched.set(row.game_id,{...g,players:{home:[],away:[]}})
  }
  // Keep yesterday separate until we know both sides of every game are complete.
  const names={},recent={},yesterday=add(start,-1)
  csv(boxes,r=>{
    const date=dates.get(r.game_id)
    if(date && r.season==='2027' && r.season_type_id==='2' && /^\d+$/.test(r.person_id) &&
      r.first_name && r.family_name){
      const group=date===yesterday?recent:names
      group[r.person_id]=r.first_name+' '+r.family_name
    }
    const g=matched.get(r.game_id)
    if(!g || !r.minutes)return
    check(r.season==='2027' && r.season_type_id==='2' && ['home','away'].includes(r.side) &&
      r.team_tricode===g[r.side],'player assignment')
    g.players[r.side].push(player(r))
  })
  const games=[]
  let through=yesterday
  for(const g of matched.values()){
    let duration
    if(!g.players.home.length && !g.players.away.length)continue
    for(const rows of Object.values(g.players)){
      rows.sort((a,b)=>a[0]-b[0])
      const mins=rows.reduce((s,p)=>s+p[1],0)
      const length=48+5*Math.round((mins-240)/25)
      check(length>=48 && (!duration || length===duration) && Math.abs(mins-length*5)*60<5.01 &&
        rows.every(p=>p[1]<=length) && rows.filter(p=>p[2]).length===5,'player minutes')
      duration=length
    }
    games.push(g)
  }
  // Use one common cutoff if the publisher has only released part of yesterday.
  if(games.length<finals.length)through=add(start,-2)
  const ready=games.filter(g=>g.date<=through)
  const expected=finals.filter(g=>g.date<=through)
  const keys=new Set(ready.map(g=>key(g.date,g.home,g.away)))
  check(keys.size===ready.length && keys.size===expected.length &&
    expected.every(g=>keys.has(key(g.date,g.home,g.away))),'missing player history')
  if(through===yesterday)Object.assign(names,recent)
  return {through,games:ready,names}
}

// Sleeper permits one player-map request per day for noncommercial research.
// Reserve before I/O so even a timeout or interrupted alarm consumes today's attempt.
async function activePlayers(){
  const response=await fetch('https://api.sleeper.app/v1/players/nba?active=true',
    {signal:AbortSignal.timeout(12000),redirect:'manual'})
  check(response.ok,'Sleeper unavailable')
  return response.json()
}

export async function sleeper(db,start,clock=Date.now,load=activePlayers){
  const key='sleeper/'+start,attempt='sleeperAttempt/'+start
  const now=clock(),gap={at:new Date(now).toISOString(),rows:[],ok:false}
  if(dateET(now)!==start)return gap
  if(db.has(attempt))return db.read(key)??db.read(attempt)
  db.once(attempt,gap)
  try{
    const data=await load(),received=clock()
    check(received>=now && dateET(received)===start && data && !Array.isArray(data),'invalid snapshot')
    const rows=[]
    let roster=false
    for(const p of Object.values(data)){
      if(p?.sport!=='nba' || p.active!==true || !teams.includes(p.team) ||
        typeof p.full_name!=='string' || !p.full_name.trim())continue
      roster=true
      // news_updated measures general news freshness, not the injury publication time.
      const updated=p.news_updated,status=p.injury_status
      if(['Out','Doubtful','Questionable','Probable'].includes(status) &&
        Number.isSafeInteger(updated) && updated<=received && received-updated<=48*3600000)
        rows.push({code:p.team,name:p.full_name.trim(),status,updated})
    }
    check(roster,'no active players')
    const result={at:new Date(received).toISOString(),rows,ok:true}
    db.once(key,result)
    return result
  }catch{
    return gap
  }
}
