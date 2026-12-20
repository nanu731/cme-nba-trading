import test from 'node:test'
import assert from 'node:assert/strict'
import {csv,points,dateET,add} from '../../worker/cloud_data.mjs'
import {indexes} from '../../worker/cloud_index.mjs'

test('read ESPN multiline cells and retain Eastern dates',()=>{
  assert.deepEqual(csv('game_id,field\r\n1,"here, ""a""\nnext"\n'),[{game_id:'1',field:'here, "a"\nnext'}])
  assert.throws(()=>csv('game_id,a\n1,"x'))
  assert.equal(dateET(Date.parse('2026-12-12T01:00:00Z')),'2026-12-11')
  assert.equal(add('2027-03-14',1),'2027-03-15')
})
const h={pts:94,ast:22,reb:53,tov:5,blk:3,stl:5},a={pts:84,ast:24,reb:47,tov:12,blk:4,stl:1}
const cup={home:'BOS',away:'SAS',date:'2026-12-11',h,a}
const data={season:[{...cup,date:'2026-12-10'}],cup}
const grant={licenseRef:'fixture',validFrom:'2026-12-14T00:00:00Z',validUntil:'2027-04-30T00:00:00Z',
  nbaDailyInternal:true,retainAndCompare:true}
const t=Date.parse('2026-12-15T15:00:00Z')
const row={release:'synthetic',close_date:'2026-12-14',symbol:'NBABOS',level:'7983.99',published_utc:'2026-12-15T15:00:00Z'}
test('no official reads before permission and due time, Cup result credited once',()=>{
  assert.equal(points(h,a,true),392)
  assert.equal(points(a,h,true),-104)
  const read=k=>{assert.equal(k,'grant');return grant}
  const report=indexes(data,'2026-12-14',t-1,read)
  assert.equal(report.checks.days[0].rows[0].status,'pending_publication')
  assert.equal(report.trend.days[0].rows[2].estimate,7500)
  assert.equal(report.trend.days[1].rows[2].estimate,7592)
  assert.equal(report.trend.days.at(-1).rows[2].estimate,7984)
  assert.equal(indexes(data,'2026-12-14',t).checks.days[0].rows[0].status,'no_license')
})
test('one hundredth discrepancy stays private and bad releases fail closed',()=>{
  const check=rows=>indexes(data,'2026-12-14',t,k=>k==='grant'?grant:rows)
  const r=check([row])
  assert.equal(r.alerts[0].differenceCents,1)
  assert.equal(r.checks.days[0].rows[2].status,'private')
  assert(!JSON.stringify(r.checks).includes('7983.99'))
  assert.equal(check([row,row]).reports[0].rows[2].status,'invalid')
  for(const patch of [{published_utc:'2026-12-15Z'},{level:'NaN'},{symbol:'BOSB'},{close_date:'2026-12-13'}])
    assert.equal(check([{...row,...patch}]).reports[0].rows[2].status,'invalid')
})

import {players,sleeper} from '../../worker/cloud_players.mjs'
test('player source matches IDs and permits only a single missing day',async()=>{
  const game={date:'2026-12-19',home:'ATL',away:'BOS',h:{pts:100},a:{pts:95}}
  const schedule='game_id,season,season_type,game_date,home_team_abbreviation,away_team_abbreviation,home_pts,away_pts\n1,2027,regular-season,2026-12-19,ATL,BOS,100,95'
  const header='game_id,side,team_tricode,person_id,minutes,position,points,field_goals_attempted,free_throws_attempted,three_pointers_attempted,rebounds_offensive,rebounds_defensive,assists,steals,blocks,turnovers,plus_minus_points,season,season_type_id'
  const rows=Array.from({length:10},(_,i)=>'1,'+(i<5?'home,ATL':'away,BOS')+','+
    (i+1)+',48:00,G,'+(i<5?20:19)+',10,4,3,1,2,3,4,0,1,5,2027,2')
  const load=(lines,start='2026-12-20')=>players([game],start,{start:game.date},
    path=>path.endsWith('gz')?schedule:[header,...lines].join('\n'))
  assert.equal((await load(rows)).games[0].players.away[4][0],10)
  assert.equal((await load([])).through,'2026-12-18')
  await assert.rejects(load([],'2026-12-21'),/missing player history/)
  await assert.rejects(load(rows.slice(1)),/minutes/)
})

function cache(){
  const db=new Map()
  return {read:k=>db.get(k),has:k=>db.has(k),once:(k,v)=>{if(!db.has(k))db.set(k,v)}}
}
test('Sleeper retains recent statuses only and reuses the snapshot across alarms',async()=>{
  const db=cache(),day=dateET(t),clock=()=>t
  const player={sport:'nba',active:true,team:'BOS',full_name:'Player One',injury_status:'Out',
    news_updated:t-48*3600000,injury_notes:'private'}
  const data=Object.fromEntries([{}, {news_updated:t+1},{news_updated:player.news_updated-1},
    {news_updated:null},{active:false},{sport:'nfl'},{team:null},{injury_status:'Active'}]
    .map((patch,i)=>[i,{...player,...patch}]))
  let requests=0
  const read=()=>sleeper(db,day,clock,async()=>{requests++;return data})
  const result=await read()
  assert.deepEqual(result,{at:new Date(t).toISOString(),ok:true,
    rows:[{code:'BOS',name:'Player One',status:'Out',updated:player.news_updated}]})
  assert.deepEqual(await read(),result)
  assert.equal(requests,1)
})
test('failed Sleeper attempts consume the daily request even on concurrent retries',async()=>{
  for(const load of [async()=>{throw Error('timeout')},async()=>({}),async()=>null]){
    const db=cache()
    let requests=0
    const read=day=>sleeper(db,day,()=>t,()=>{requests++;return load()})
    assert.equal((await read(add(dateET(t),-1))).ok,false)
    assert.equal(requests,0)
    const results=await Promise.all([read(dateET(t)),read(dateET(t))])
    assert.ok(results.every(r=>!r.ok && !r.rows.length))
    assert.equal((await read(dateET(t))).ok,false)
    assert.equal(requests,1)
  }
})

test('NBA names include seed games and respect the shared lagged cutoff',async()=>{
  const schedule=['game_id,season,season_type,game_date',
    '1,2027,regular-season,2026-12-18','2,2027,regular-season,2026-12-19',
    '3,2027,regular-season,2026-12-20','4,2027,preseason,2026-10-08'].join('\n')
  const boxes=['game_id,season,season_type_id,person_id,first_name,family_name',
    ...[1,2,3,4].map(i=>i+',2027,2,'+i+',Test,Name')].join('\n')
  const load=season=>players(season,'2026-12-20',{start:'2026-12-19'},
    path=>path.endsWith('gz')?schedule:boxes)
  assert.deepEqual((await load([])).names,{1:'Test Name',2:'Test Name'})
  assert.deepEqual((await load([{date:'2026-12-19',home:'ATL',away:'BOS'}])).names,{1:'Test Name'})
})
