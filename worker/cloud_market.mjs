import {aliases,check,dateET} from './cloud_data.mjs'

const endpoint='https://nbapredictions.happybuddha1008.workers.dev/api/upsets?month='
const protocol='upset-watch-v1',minute=60000,day=1440*minute
// ESPN team IDs are 1-based. Match both IDs and abbreviations before assigning a side.
const espn='- ATL BOS NO CHI CLE DAL DEN DET GS HOU IND LAC LAL MIA MIL MIN BKN NY ORL PHI PHX POR SAC SA OKC UTAH WSH TOR MEM CHA'.split(' ')
function team(id,abbr,code){
  return typeof id==='string' && /^[1-9]\d?$/.test(id) && espn[id]===abbr &&
    typeof abbr==='string' && (aliases[abbr]??abbr)===code
}

function stamp(s){
  if(typeof s!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(s))return NaN
  const ms=Date.parse(s)
  return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,19)===s.slice(0,19)?ms:NaN
}

function implied(line){
  if(!Number.isInteger(line) || Math.abs(line)<100 || Math.abs(line)>100000)return NaN
  return line<0 ? -line/(100-line) : 100/(100+line)
}

// Freshness is measured at the original save. The provider has no bookmaker quote timestamp.
function timely(snapshot,issued){
  const {sources,source_retrieved_at}=snapshot,d=sources?.darko
  const fresh=(s,age)=>{const ms=stamp(s);return ms<=issued && issued-ms<=age}
  return snapshot.quote_time===null && fresh(source_retrieved_at,10*minute) &&
    sources?.market_retrieved_at===source_retrieved_at &&
    sources.schedule_retrieved_at===source_retrieved_at && fresh(d?.retrieved_at,day) &&
    fresh(d.observed_at,day) && fresh(d.rotation_as_of,day) && fresh(d.ratings_as_of,7*day) &&
    stamp(d.observed_at)<=stamp(d.retrieved_at) && stamp(d.rotation_as_of)<=stamp(d.observed_at) &&
    stamp(d.ratings_as_of)<=stamp(d.ratings_retrieved_at) && stamp(d.ratings_retrieved_at)<=stamp(d.observed_at) &&
    d.ratings_through===d.ratings_as_of.slice(0,10)
}

function saved(start,slate,archive,now){
  const replay=now===null,server=stamp(archive?.server_time)
  if(archive?.protocol!==protocol || archive.month!==start.slice(0,7) || !Array.isArray(archive.games))return []
  if(!replay && (archive.today!==start || dateET(now)!==start || !(server<=now && now-server<=10*minute)))return []
  const result=[]
  for(const {home,away,tip,id} of slate){
    if(typeof id!=='string' || !/^\d+$/.test(id) || !Number.isSafeInteger(tip) || dateET(tip)!==start ||
       home===away || slate.some(g=>g.id!==id && [g.home,g.away].some(t=>t===home||t===away)) ||
       slate.filter(g=>g.id===id).length!==1)continue
    const matches=archive.games.filter(g=>g?.game_id===id)
    if(matches.length!==1)continue
    const g=matches[0],s=g.watch?.snapshot
    if(g.date!==start || stamp(g.tipoff)!==tip || g.season_type!==2 || g.cup_final!==false ||
       !team(g.home_id,g.home_abbr,home) || !team(g.away_id,g.away_abbr,away))continue
    if(replay ? g.status!=='STATUS_FINAL' || !(server>=tip)
              : g.status!=='STATUS_SCHEDULED' || g.final!==null || now>=tip)continue
    if(g.watch?.state!=='saved' || g.watch.in_cohort!==true || s?.protocol!==protocol ||
       s.game_id!==id || stamp(s.tipoff)!==tip || s.home_id!==g.home_id || s.away_id!==g.away_id ||
       s.bookmaker!=='DraftKings' || s.model_ids?.darko!=='darko_rotation_preview_v1')continue
    const issued=stamp(s.issued_at)
    if(!(stamp(archive.collection_started_at)<=issued && issued<=server &&
       issued>=tip-60*minute && issued<=tip-50*minute && timely(s,issued)))continue
    const h=implied(s.home_moneyline),a=implied(s.away_moneyline),p=h/(h+a),d=s.darko_probability
    if(!Number.isFinite(p) || p===.5 || !Number.isFinite(s.market_probability) ||
       Math.abs(s.market_probability-p)>1e-12 || s.underdog_side!==(p<.5?'home':'away') ||
       !Number.isFinite(d) || d<0 || d>1)continue
    result.push({home,away,tip,id,p,d,issuedUtc:s.issued_at,
      retrievedUtc:s.source_retrieved_at,quoteTime:s.quote_time})
  }
  return result
}

async function read(url){
  const response=await fetch(url,{redirect:'manual',signal:AbortSignal.timeout(10000)})
  check(response.ok,'market source '+response.status)
  return response.json()
}

export async function quotes(start,slate,clock=Date.now,load=read){
  if(!slate.length || !/^\d{4}-\d\d-\d\d$/.test(start))return []
  try{
    const archive=await load(endpoint+start.slice(0,7))
    const now=clock()
    return Number.isSafeInteger(now)?saved(start,slate,archive,now):[]
  }catch{return []}
}

export function replayQuotes(start,slate,archive){
  return saved(start,slate,archive,null)
}

export function market(homeChange,awayChange,p){
  check([homeChange,awayChange,p].every(Number.isFinite) && p>=0 && p<=1,'market inputs')
  const mean=homeChange/2+awayChange/2,edge=200*(p-.5)
  return [mean+edge,mean-edge]
}
