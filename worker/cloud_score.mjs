// cloud_deploy.py verifies both original forecast files before packaging them.
import { add, check, dateET, points, teams } from './cloud_data.mjs'

export const FORWARD_SHA='c7e96f65545c408f62664053f3d3c9d6b87f84ffe8ec2263b19c283bf7ba6d2b'
export const ROTATION_SHA='8dd73a8c600b17ff7ab87886465ebbc15ceeacd92cfad536788f21400cfeef5a'
const challengers=['Drift','Form','Adjusted']
const mean=(rows,f)=>rows.length?rows.reduce((sum,r)=>sum+f(r),0)/rows.length:null
const rms=(rows,f)=>Math.sqrt(mean(rows,r=>f(r)**2))
const error=r=>r.estimate-r.actual
const hit=r=>Number(r.low<=r.actual && r.actual<=r.high)
const entries=(keys,fn)=>Object.fromEntries(keys.map(k=>[k,fn(k)]))
const iso=d=>typeof d==='string' && add(d,0)===d
const tuple=g=>[g.date,g.home,g.away,g.neutral]

function closed(original,observed,start,end,today) {
  check(iso(start) && iso(today) && today>=end,'Window not closed')
  // Include the previous day in the rest check but never in scored outcomes.
  const prior=add(start,-1)
  const slate=rows=>rows.filter(r=>prior<=r[0] && r[0]<end).map(r=>JSON.stringify(r)).sort()
  const before=slate(original), after=slate(observed.map(tuple))
  check(before.length===after.length && before.every((row,i)=>row===after[i]),'Changed schedule or rest day')
  const games=observed.filter(g=>start<=g.date && g.date<end)
  const played=new Set()
  for(const g of games) {
    for(const [team,box] of [[g.home,g.h],[g.away,g.a]]) {
      check(teams.includes(team) && !played.has(g.date+team),'Unexpected team or duplicate game')
      played.add(g.date+team)
      check(box && ['pts','ast','blk','reb','stl','tov'].every(k=>
        Number.isSafeInteger(box[k]) && box[k]>=0),'Incomplete final boxes')
    }
    check(g.h.pts!==g.a.pts,'Tied game')
  }
  return games
}

function complete(benchmarks) {
  return benchmarks && Object.keys(benchmarks).length===challengers.length &&
    challengers.every(k=>Number.isFinite(benchmarks[k]))
}

function gameDay(issued,games) {
  const expected=new Map(), rows={}
  const withChallengers=issued.teams.some(t=>'benchmarks' in t[7])
  for(const t of issued.teams) {
    for(const f of t[7].fixtures??[]) {
      if(f.date!==issued.start) continue
      check(!expected.has(t.code) && Number.isFinite(f.change),'Invalid game forecast')
      check(withChallengers?complete(f.benchmarks):!f.benchmarks,'Partial game-day baselines')
      expected.set(t.code,f)
    }
  }
  for(const {home,away,h,a} of games) {
    for(const [team,opp,x,y] of [[home,away,h,a],[away,home,a,h]]) {
      const f=expected.get(team)
      check(f?.opp===opp,'Unmatched game-day forecast')
      const parts={Scoring:2*(x.pts-y.pts),Assists:x.ast-y.ast,Blocks:3*(x.blk-y.blk),
        Rebounds:2*(x.reb-y.reb),Steals:8*x.stl,Turnovers:-5*x.tov,Result:x.pts>y.pts?50:-50}
      rows[team]={opp,estimates:{Flat:0,Paired:f.change,...f.benchmarks},parts,actual:points(x,y)}
      expected.delete(team)
    }
  }
  check(!expected.size,'Missing game-day outcome')
  const active=Object.values(rows), models=Object.keys(active[0]?.estimates??{}).sort()
  return {start:issued.start,days:1,activeTeams:active.length,teams:rows,
    mae:active.length?entries(models,k=>mean(active,r=>Math.abs(r.estimates[k]-r.actual))):null,
    rmse:active.length?entries(models,k=>rms(active,r=>r.estimates[k]-r.actual)):null}
}

function metrics(estimates,games) {
  const counts=entries(teams,()=>0), actual=entries(teams,()=>0)
  for(const {home,away,h,a} of games) {
    counts[home]++
    counts[away]++
    actual[home]+=points(h,a)
    actual[away]+=points(a,h)
  }
  check(Object.keys(estimates).length===teams.length,'Forecast team count')
  const results=entries(teams,code=>{
    const row=estimates[code]
    check(row && row.games===counts[code] && [row.estimate,row.low,row.high].every(Number.isFinite)
      && row.low<=row.high,'Invalid forecast or game count')
    return {games:row.games,estimate:row.estimate,low:row.low,high:row.high,actual:actual[code]}
  })
  const rows=Object.values(results)
  return {teams:results,rmse:rms(rows,error),mae:mean(rows,r=>Math.abs(error(r))),
    bias:mean(rows,error),coverage:mean(rows,hit)}
}

export function score(issued,original,observed,days,today) {
  const {start,lastRegularGame}=issued
  check([1,7,28].includes(days) && iso(lastRegularGame) && issued.through===add(start,-1),'Invalid window')
  const endExclusive=add(start,days)
  check(endExclusive<=add(lastRegularGame,1),'Truncated regular-season window')
  check(issued.teams.length===teams.length && teams.every(k=>issued.teams.some(t=>t.code===k)),
    'Invalid forecast teams')
  const games=closed(original.map(tuple),observed,start,endExclusive,today)
  if(days===1) return gameDay(issued,games)
  const estimates=Object.fromEntries(issued.teams.map(t=>[t.code,t[days]]))
  const result=metrics(estimates,games)
  const rows=Object.values(result.teams), active=rows.filter(r=>r.games)
  let benchmarkRmse=null
  // The initial issue has no sealed challengers. Score it without backfilling.
  if(teams.some(k=>estimates[k].benchmarks!=null)) {
    for(const code of teams) {
      check(complete(estimates[code].benchmarks),'Incomplete forecast benchmarks')
      result.teams[code].benchmarks=estimates[code].benchmarks
    }
    benchmarkRmse=entries(challengers,k=>rms(rows,r=>r.benchmarks[k]-r.actual))
  }
  const width=r=>r.high-r.low
  return {start,days,endExclusive,...result,benchmarkRmse,activeWidth:mean(active,width),
    activeIntervalScore:mean(active,r=>width(r)+10*Math.max(0,r.low-r.actual,r.actual-r.high)),
    flatRmse:rms(rows,r=>r.actual),activeTeams:active.length,activeCoverage:mean(active,hit)}
}

export function forwardScore(frozen,observed,days,today) {
  const {start}=frozen
  check(start==='2026-12-21' && dateET(Date.parse(frozen.issuedUtc))<start &&
    [7,28].includes(days),'Invalid forward issue')
  const window=frozen.windows[days], end=add(start,days)
  check(window.endExclusive===end,'Wrong forward horizon')
  const games=closed(frozen.schedule,observed,start,end,today)
  return {days,freezeHash:FORWARD_SHA,...metrics(window.teams,games)}
}

// Use the first verified Paired outcomes even if later box corrections arrive.
export function rotationScore(frozen,paired,days) {
  const {start,through,pairedHash}=frozen
  check(frozen.model==='Rotation' && start==='2026-12-21' && through==='2026-12-18' &&
    dateET(Date.parse(frozen.issuedUtc))<start && [7,28].includes(days),'Invalid Rotation issue')
  check(pairedHash===FORWARD_SHA && paired.freezeHash===pairedHash && paired.days===days &&
    Number.isFinite(paired.rmse),'Unmatched Paired score')
  const window=frozen.windows[days]
  check(window.endExclusive===add(start,days) && Object.keys(window.teams).length===teams.length,
    'Invalid Rotation window')
  const results=entries(teams,code=>{
    const {games,estimate}=window.teams[code], observed=paired.teams[code]
    check(games===observed.games && Number.isFinite(estimate) && Number.isSafeInteger(observed.actual),
      'Invalid Rotation forecast or game count')
    return {games,estimate,actual:observed.actual}
  })
  const rows=Object.values(results)
  return {days,freezeHash:ROTATION_SHA,pairedHash,pairedRmse:paired.rmse,teams:results,
    rmse:rms(rows,error),mae:mean(rows,r=>Math.abs(error(r))),bias:mean(rows,error)}
}

// Scenarios only. No contract listing, publication time or official close is inferred.
export function cutoffs(start){
  return entries([7,28],n=>{
    const end=add(start,n)
    return {date:add(end,-((new Date(end).getUTCDay()+5)%7))}
  })
}

// Remove only the player contributions from Tuesday onward. The opener always stays.
export function cutScore(issue,n,rows,cut,observed,today){
  const {start}=issue,end=cutoffs(start)[n].date
  check(end===cut.date && today>=add(start,n),'Invalid Tuesday window')
  const games=observed.filter(g=>start<=g.date && g.date<end)
  const totals={rows:0,matched:0,flips:0,aligned:0,rolling:0,paired:0,equal:0,flat:0}
  for(const [code,r] of Object.entries(rows)){
    const base=issue.teams.find(t=>t.code===code)[n]
    const fixtures=base.fixtures.filter(f=>f.date<end)
    check(r.Paired===base.estimate && fixtures[0]?.date===start && fixtures[0].opp===r.opp &&
      rows[r.opp]?.opp===code && rows[r.opp].matched===r.matched,'Mismatched opener')
    const paired=fixtures.reduce((s,f)=>s+f.change,0)
    let rolling=r.Paired, aligned=paired, equal=paired
    if(r.matched){
      const extra=cut[code]
      rolling=r[n===7?'RotationSplice':'NoMovesSplice']
      aligned=rolling-extra[n===7?'Rotation':'NoMoves']
      equal=r.EqualSplice-(extra.Rotation+extra.Depth+extra.NoMoves)/3
      totals.matched++
    }
    let actual=0
    for(const f of fixtures){
      const game=games.find(g=>g.date===f.date && ((g.home===code && g.away===f.opp) ||
        (g.away===code && g.home===f.opp)))
      actual+=game.home===code?points(game.h,game.a):points(game.a,game.h)
    }
    totals.rows++
    if(rolling*aligned<0)totals.flips++
    for(const [k,value] of Object.entries({paired,rolling,aligned,equal,flat:0})){
      check(Number.isFinite(value) && Number.isSafeInteger(actual),'Incomplete cutoff')
      totals[k]+=(value-actual)**2
    }
  }
  return totals
}
