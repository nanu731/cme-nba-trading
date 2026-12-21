// Same release assets, identities and score checks as ingest.py and daily.bridge.
export const teams='ATL BKN BOS CHA CHI CLE DAL DEN DET GSW HOU IND LAC LAL MEM MIA MIL MIN NOP NYK OKC ORL PHI PHX POR SAC SAS TOR UTA WAS'.split(' ')
export const aliases={GS:'GSW',NY:'NYK',NO:'NOP',SA:'SAS',UTAH:'UTA',WSH:'WAS'}
const base='https://github.com/sportsdataverse/sportsdataverse-data/releases/download/'
const summary='https://site.api.espn.com/apis/site/v2/sports/basketball/nba/summary?event='
const east=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York'})
export const dateET=ms=>east.format(ms)
export const add=(date,n)=>new Date(Date.parse(date)+n*86400000).toISOString().slice(0,10)
export function check(ok,message){if(!ok) throw new Error(message)}

// Schedule cells contain multiline arrays with escaped quotes.
export function csv(text,visit){
  const rows=[]
  let headers,fields=[],offset=0,quoted=false
  for(let i=0;i<=text.length;i++){
    const c=text[i]??'\n'
    if(c==='"'){
      if(quoted && text[i+1]==='"')i++
      else quoted=!quoted
    }else if(!quoted && (c===','||c==='\n')){
      let value=text.slice(offset,i)
      if(value.endsWith('\r'))value=value.slice(0,-1)
      if(value.startsWith('"'))value=value.slice(1,-1).replaceAll('""','"')
      fields.push(value);offset=i+1
      if(c==='\n'){
        if(!headers){headers=fields;check(headers.includes('game_id'),'headers')}
        else if(fields.length>1){
          check(fields.length===headers.length,'columns')
          const row={}
          for(let k=0;k<fields.length;k++) row[headers[k]]=fields[k]
          if(visit)visit(row)
          else rows.push(row)
        }
        fields=[]
      }
    }
  }
  check(!quoted && (visit ? headers : rows.length),'csv')
  return rows
}
function bridge(row,data){
  const {header,boxscore,plays}=data, m=header.competitions[0],last=plays.at(-1)
  check(header.id===row.game_id && m.id===row.game_id && header.competitions.length===1 &&
    header.season.year===2027 && header.season.type===2 && m.status.type.completed===true &&
    m.status.type.name==='STATUS_FINAL' && m.neutralSite===(row.neutral_site==='true') &&
    m.date===row.date && last.type.text==='End Game','summary')
  return boxscore.teams.map(b=>{
    const side=b.homeAway, c=m.competitors.find(x=>x.homeAway===side)
    check(c.team.abbreviation===row[side+'_abbreviation'] && c.team.abbreviation===b.team.abbreviation &&
      String(last[side+'Score'])===c.score,'summary score')
    row[side+'_score']=c.score
    const s=Object.fromEntries(b.statistics.map(x=>[x.name,x.displayValue]))
    check(Object.keys(s).length===b.statistics.length,'duplicate statistics')
    return {...row,team_home_away:side,team_abbreviation:c.team.abbreviation,team_score:c.score,
      assists:s.assists,blocks:s.blocks,steals:s.steals,offensive_rebounds:s.offensiveRebounds,
      defensive_rebounds:s.defensiveRebounds,total_rebounds:s.totalRebounds,turnovers:s.turnovers,
      team_turnovers:s.teamTurnovers,total_turnovers:s.totalTurnovers,
      field_goals_made:s['fieldGoalsMade-fieldGoalsAttempted'].split('-')[0],
      free_throws_made:s['freeThrowsMade-freeThrowsAttempted'].split('-')[0],
      three_point_field_goals_made:s['threePointFieldGoalsMade-threePointFieldGoalsAttempted'].split('-')[0]}
  })
}
function box(g,pair,side){
  const b=pair.find(x=>x.team_home_away===side)
  check(b && b.season==='2027' && b.season_type==='2' && b.game_date===g.game_date &&
    b.team_abbreviation===g[side+'_abbreviation'] && b.team_score===g[side+'_score'],'pair')
  const n=k=>{check(/^[0-9]{1,3}$/.test(b[k]),'count');return +b[k]}
  const pts=n('team_score'),ast=n('assists'),reb=n('total_rebounds'),tov=n('total_turnovers')
  const made=n('field_goals_made'),three=n('three_point_field_goals_made')
  check(reb===n('offensive_rebounds')+n('defensive_rebounds') &&
    tov===n('turnovers')+n('team_turnovers') && made>=three && made>=ast &&
    pts===2*made+three+n('free_throws_made'),'box')
  return {pts,ast,reb,tov,blk:n('blocks'),stl:n('steals')}
}
async function read(url){
  const response=await fetch(url,{signal:AbortSignal.timeout(40000)})
  check(response.ok,'source '+response.status)
  return response.text()
}
export async function collect(start,load=read){
  const [schedule,boxes]=await Promise.all(['espn_nba_schedules/nba_schedule_2027.csv',
    'espn_nba_team_boxscores/team_box_2027.csv'].map(async path=>csv(await load(base+path))))
  const ids=new Set(),appearances=new Set(),season=[],bridged=[],slate=[]
  const pairs=Map.groupBy(boxes,b=>b.game_id)
  let cup,tip=Infinity
  for(const row of schedule){
    if(row.season_type!=='2'||row.status_type_name==='STATUS_POSTPONED'||row.notes_headline.includes('All-Star'))continue
    const id=row.game_id,date=row.game_date,ms=Date.parse(row.date)
    check(row.season==='2027' && dateET(ms)===date && date>='2026-10-01' && date<='2027-04-11' &&
      /^\d+$/.test(id) && !ids.has(id) && ['true','false'].includes(row.neutral_site),'schedule')
    ids.add(id)
    const code=s=>aliases[row[s+'_abbreviation']]??row[s+'_abbreviation']
    const game={season:2026,date,id,tip:ms,home:code('home'),away:code('away'),neutral:row.neutral_site==='true',h:null,a:null}
    check(teams.includes(game.home) && teams.includes(game.away) && game.home!==game.away,'team')
    if(date===start){
      check(row.status_type_name==='STATUS_SCHEDULED','early tip')
      tip=Math.min(tip,ms)
      slate.push({id,home:game.home,away:game.away,tip:ms})
    }
    if(date<start){
      let pair=pairs.get(id)??[]
      if(row.status_type_name!=='STATUS_FINAL'||pair.length!==2){
        check(date>=add(start,-3) && bridged.length<32,'missing historical final')
        pair=bridge(row,JSON.parse(await load(summary+id)))
        bridged.push(id)
      }else check(row.status_type_completed==='true','incomplete')
      check(pair.length===2,'boxes')
      game.h=box(row,pair,'home');game.a=box(row,pair,'away')
      check(game.h.pts!==game.a.pts && game.h.stl<=game.a.tov && game.a.stl<=game.h.tov,'final')
    }
    if(row.notes_headline.includes('NBA Cup Championship')){
      check(!cup && date<'2026-12-14' && game.h,'cup');cup=game;continue
    }
    for(const t of [game.home,game.away]){
      check(!appearances.has(date+t),'duplicate')
      appearances.add(date+t)
    }
    season.push(game)
  }
  check(cup && season.length===1230 && teams.every(t=>season.filter(g=>g.home===t||g.away===t).length===82),'coverage')
  season.sort((a,b)=>a.date.localeCompare(b.date)||a.home.localeCompare(b.home))
  return {season,cup,bridged,tip,slate}
}

// NBA's offset-free player timestamps are Eastern wall times.
const easternClock=new Intl.DateTimeFormat('sv-SE',{timeZone:'America/New_York',
  year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',second:'2-digit'})
function lineup(team,start,cutoff){
  const players=team.players
  if(!Array.isArray(players) || !players.length || !Number.isSafeInteger(team.teamId))return
  const status=players[0].lineupStatus
  const confirmed=status==='Confirmed'
  if(!confirmed && status!=='Expected')return
  const starters=[],inactive=[],ids=new Set()
  for(const p of players){
    if(!Number.isSafeInteger(p.personId) || p.personId<=0 || ids.has(p.personId) ||
       p.teamId!==team.teamId || p.lineupStatus!==status ||
       !['Active','Inactive'].includes(p.rosterStatus) ||
       !/^\d{4}-\d\d-\d\dT(?:[01]\d|2[0-3]):[0-5]\d:[0-5]\d$/.test(p.timestamp) ||
       p.timestamp.slice(0,10)!==start || p.timestamp>cutoff)return
    ids.add(p.personId)
    if(p.position){
      if(p.rosterStatus!=='Active' || !['PG','SG','SF','PF','C','G','F'].includes(p.position))return
      starters.push(p.personId)
    }else if(confirmed && p.rosterStatus==='Inactive')inactive.push(p.personId)
  }
  if(starters.length===5)return {starters,inactive,confirmed}
}

export async function lineups(start,slate,clock=Date.now,load=read){
  const url='https://stats.nba.com/js/data/leaders/00_daily_lineups_'+start.replaceAll('-','')+'.json'
  try{
    const games=slate.length ? JSON.parse(await load(url)).games : []
    const now=clock(),cutoff=easternClock.format(now).replace(' ','T')
    check(Array.isArray(games) && dateET(now)===start,'lineup date')
    const result={}
    for(const {home,away,tip} of slate){
      if(!(now<tip) || dateET(tip)!==start)continue
      const matches=games.filter(g=>g.homeTeam?.teamAbbreviation===home && g.awayTeam?.teamAbbreviation===away)
      if(matches.length!==1 || matches[0].gameStatus!==1)continue
      for(const team of [matches[0].homeTeam,matches[0].awayTeam]){
        const row=lineup(team,start,cutoff)
        if(row)result[team.teamAbbreviation]=row
      }
    }
    const ids=Object.values(result).flatMap(t=>t.starters.concat(t.inactive))
    check(new Set(ids).size===ids.length,'duplicate lineup player')
    return {at:new Date(now).toISOString(),ok:true,teams:result}
  }catch{
    return {at:new Date(clock()).toISOString(),ok:false,teams:{}}
  }
}

export function points(a,b,cup=false){
  return 2*(a.pts-b.pts)+a.ast-b.ast+3*(a.blk-b.blk)+2*(a.reb-b.reb)+8*a.stl-5*a.tov+
    (a.pts>b.pts?(cup?350:50):(cup?-25:-50))
}
