import test from 'node:test'
import assert from 'node:assert/strict'
import {quotes,replayQuotes,market} from '../../worker/cloud_market.mjs'

const start='2026-12-20',tip=Date.parse('2026-12-21T01:00:00Z'),minute=60000,now=tip-45*minute
const slate=[{home:'GSW',away:'NYK',tip,id:'123'}],utc=t=>new Date(t).toISOString()
const protocol='upset-watch-v1'
function fixture(issued=tip-55*minute){
  const source=utc(issued-5*minute),identity={game_id:'123',home_id:'9',away_id:'18',tipoff:utc(tip)}
  const snapshot={...identity,protocol,issued_at:utc(issued),bookmaker:'DraftKings',
    model_ids:{darko:'darko_rotation_preview_v1'},home_moneyline:-200,away_moneyline:150,
    market_probability:.625,darko_probability:.55,underdog_side:'away',source_retrieved_at:source,quote_time:null,
    sources:{market_retrieved_at:source,schedule_retrieved_at:source,
      darko:{retrieved_at:source,observed_at:source,rotation_as_of:source,ratings_as_of:source,
        ratings_retrieved_at:source,ratings_through:source.slice(0,10)}}}
  return {month:'2026-12',today:start,protocol,server_time:utc(now),collection_started_at:utc(tip-1440*minute),
    games:[{...identity,date:start,status:'STATUS_SCHEDULED',final:null,home_abbr:'GS',away_abbr:'NY',
      season_type:2,cup_final:false,watch:{state:'saved',in_cohort:true,snapshot}}]}
}
const live=(archive,at=now,games=slate)=>quotes(start,games,()=>at,()=>archive)

test('only paired saved home probabilities at T−60 through T−50 enter the live comparison',async()=>{
  for(const minutes of [60,50]){
    const issued=tip-minutes*minute,archive=fixture(issued)
    const result=await quotes(start,slate,()=>now,url=>{
      assert.equal(url,'https://nbapredictions.happybuddha1008.workers.dev/api/upsets?month=2026-12')
      return archive
    })
    assert.deepEqual(result,[{...slate[0],p:.625,d:.55,issuedUtc:utc(issued),
      retrievedUtc:utc(issued-5*minute),quoteTime:null}])
  }
  for(const issued of [tip-60*minute-1,tip-50*minute+1])assert.deepEqual(await live(fixture(issued)),[])
})

test('reject stale and future sources at save, including stale DARKO rotations and missing retrieval times',async()=>{
  const issued=tip-55*minute
  for(const at of [issued+1,issued-10*minute-1]){
    const a=fixture(),s=a.games[0].watch.snapshot
    s.source_retrieved_at=s.sources.market_retrieved_at=s.sources.schedule_retrieved_at=utc(at)
    assert.deepEqual(await live(a),[])
  }
  for(const change of [{rotation_as_of:utc(issued-1440*minute-1)},{ratings_as_of:utc(issued-10080*minute-1)},
    {retrieved_at:utc(issued+1)},{observed_at:'2026-12-20'},{ratings_retrieved_at:null},
    {ratings_through:'2026-12-22'},{ratings_retrieved_at:utc(issued-1)}]){
    const a=fixture()
    Object.assign(a.games[0].watch.snapshot.sources.darko,change)
    assert.deepEqual(await live(a),[])
  }
})

test('reject previews, conflicting IDs or tips, unmatched lines and unrelated probabilities',async()=>{
  for(const patch of [{game_id:'12'},{date:'2026-12-19'},{tipoff:utc(tip+1)},{home_abbr:'NY'},
    {away_id:'8'},{season_type:3},{cup_final:true},{status:'STATUS_IN_PROGRESS'},{final:{home:1,away:0}}]){
    const a=fixture()
    Object.assign(a.games[0],patch)
    assert.deepEqual(await live(a),[])
  }
  for(const patch of [{state:'preview'},{state:'unavailable'},{in_cohort:false}]){
    const a=fixture()
    Object.assign(a.games[0].watch,patch)
    assert.deepEqual(await live(a),[])
  }
  for(const patch of [{game_id:'9'},{home_id:'18'},{away_id:'9'},{tipoff:utc(tip+1)},{issued_at:'2026-12-21'},
    {home_moneyline:-99},{away_moneyline:null},{market_probability:.375},{market_probability:'0.625'},
    {underdog_side:'home'},{bookmaker:'Other'},{model_ids:null},{protocol:'other'},{quote_time:utc(tip)},
    {darko_probability:1.001},{darko_probability:null},{darko_probability:'0.55'},{source_retrieved_at:utc(now)}]){
    const a=fixture()
    Object.assign(a.games[0].watch.snapshot,patch)
    assert.deepEqual(await live(a),[])
  }
})

test('invalid or duplicate schedules and unavailable feeds yield no observations',async()=>{
  const a=fixture()
  for(const patch of [{month:'2026-11'},{today:'2026-12-19'},{protocol:'other'},{server_time:utc(now+1)},
    {server_time:utc(now-10*minute-1)},{collection_started_at:utc(now)},{games:a.games.concat(a.games)}])
    assert.deepEqual(await live({...a,...patch}),[])
  assert.deepEqual(await live(a,now,slate.concat(slate)),[])
  assert.deepEqual(await live(a,now,[slate[0],{...slate[0],away:'BOS',id:'124'}]),[])
  assert.deepEqual(await live({...a,server_time:utc(tip)},tip),[])
  assert.deepEqual(await quotes(start,slate,()=>now,async()=>{throw Error('timeout')}),[])
})

test('only explicit replay accepts finals, ignoring outcomes and closing lines',async()=>{
  const a=fixture(),expected=await live(a)
  assert.deepEqual(replayQuotes(start,slate,a),[])
  Object.assign(a.games[0],{status:'STATUS_FINAL',final:{home:80,away:120},closing:{home_probability:.3}})
  assert.deepEqual(await live(a),[])
  a.server_time=utc(tip+24*60*minute)
  assert.deepEqual(replayQuotes(start,slate,a),expected)
  assert.deepEqual(await live(a,null),[])
})

test('preserve the projected sum and shift equally in opposite directions',()=>{
  assert.deepEqual(market(30,-10,.625),[35,-15])
  assert.deepEqual(market(30,-10,.375),[-15,35])
  assert.deepEqual(market(30,-10,.5),[10,10])
  for(const args of [[NaN,0,.5],[0,Infinity,.5],[0,0,null],[0,0,-.1],[0,0,1.1]])
    assert.throws(()=>market(...args),/market inputs/)
})
