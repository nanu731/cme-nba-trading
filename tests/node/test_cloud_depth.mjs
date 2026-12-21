import test from 'node:test'
import assert from 'node:assert/strict'
import {rotation} from '../../worker/cloud_rotation.mjs'
import {depth} from '../../worker/cloud_depth.mjs'

function example(){
  const start='2026-12-21',issue={start,seasonGames:0,teams:[]}
  const seed={start,games:0,players:{},recent:{},league:[480,...Array(10).fill(0)],weights:{},
    depth:{dates:{},appearances:{},since:{},minutes:{},weights:{}}}
  for(const n of [7,28]){
    const w=Array(37).fill(0)
    w[14]=1 // Only the player with effect 1 contributes to the home estimate.
    w[27]=-1
    seed.weights[n]=w
    seed.depth.weights[n]={Depth:w,NoMoves:w}
    const play=Array(28).fill(0),duration=Array(28).fill(0)
    play[0]=1
    duration[0]=40
    seed.depth.minutes[n]={Depth:[play,duration],NoMoves:[play,duration]}
  }
  for(const [code,opp,base] of [['ATL','BOS',0],['BOS','ATL',10]]){
    const lineup=[]
    for(let j=1;j<=6;j++){
      const id=base+j
      seed.players[id]=[code,Number(id===1),...Array(13).fill(0)]
      lineup.push([id,40,Number(j<=5)])
      seed.depth.appearances[id]=[[40,Number(j<=5)]]
      seed.depth.since[id]=0
    }
    seed.recent[code]=[lineup]
    seed.depth.dates[code]=[Date.parse(start)/86400000+719162]
    const f={date:start,opp,venue:0,rest:0}
    issue.teams.push({code,7:{fixtures:[f]},28:{fixtures:[f,{...f,date:'2026-12-28'}]}})
  }
  return {seed,issue}
}

test('same-day estimates use only the start date, including when a team is idle',()=>{
  const {seed,issue}=example()
  const first=depth(seed,issue,[])
  assert.deepEqual(first[7].ATL,{Depth:40,NoMoves:40,DepthToday:40,NoMovesToday:40})
  assert.deepEqual(first[28].BOS,{Depth:-80,NoMoves:-80,DepthToday:-40,NoMovesToday:-40})
  const control=rotation(seed,issue,[])
  assert.equal(control.today[28].ATL,control[7].ATL)
  assert.equal(control.today[28].ATL*2,control[28].ATL)
  for(const t of issue.teams)for(const n of [7,28])t[n].fixtures.shift()
  const later=depth(seed,issue,[])
  assert.deepEqual(later[7].ATL,{Depth:0,NoMoves:0,DepthToday:0,NoMovesToday:0})
  assert.deepEqual(later[28].ATL,{Depth:40,NoMoves:40,DepthToday:0,NoMovesToday:0})
  assert.equal(rotation(seed,issue,[]).today[28].ATL,0)
})

test('same-day reports rule out only that game and the prior injury signal fades',()=>{
  const {seed,issue}=example()
  const news={names:{1:'Jose One'},injuries:{rows:[{code:'ATL',name:'José One',status:'Out'}]},
    lineups:{teams:{}}}
  const run=()=>depth(seed,issue,[],news)
  seed.depth.minutes[28].Depth[0][23]=-.5
  const result=run()
  assert.equal(result[7].ATL.Depth,0)
  assert.equal(result[28].ATL.DepthToday,0)
  // At a one-week lead, the injury term halves and the player gets weight 30.
  assert.equal(result[28].ATL.Depth,240*30/230)
  assert.equal(result[28].BOS.Depth,-result[28].ATL.Depth)
  news.names[2]='Jose One'
  assert.deepEqual(run(),depth(seed,issue,[]))
  news.names[2]='Other'
  news.lineups.teams.ATL={confirmed:true,starters:[1,2,3,4,5],inactive:[]}
  assert.deepEqual(run(),depth(seed,issue,[]))
  news.lineups.teams.ATL={confirmed:true,starters:[2,3,4,5,6],inactive:[1]}
  assert.deepEqual(run(),result)
})

test('a new box changes affiliation even at zero minutes and preserves the old role prior',()=>{
  const {seed,issue}=example()
  seed.start='2026-12-20'
  issue.seasonGames=1
  for(const code of ['ATL','BOS'])seed.depth.dates[code][0]--
  const row=(id,m,pts,pm)=>[id,m,Number(m>0),pts,...Array(9).fill(0),pm]
  const home=[2,3,4,5,6].map(id=>row(id,48,20,10))
  const away=[11,12,13,14,15].map(id=>row(id,48,18,-10))
  away.push(row(1,0,0,0))
  const game={date:seed.start,home:'ATL',away:'BOS',h:{pts:100},a:{pts:90},players:{home,away}}
  // Tenure is one game for the new player in Depth, two games in NoMoves.
  const duration=seed.depth.minutes[7].Depth[1]
  duration[0]=10
  duration[9]=140
  seed.depth.minutes[28].Depth[1][0]=0
  seed.depth.minutes[28].Depth[1][7]=36 // Mean minutes across positive appearances.
  const before=structuredClone(seed)
  const result=depth(seed,issue,[game])
  assert.equal(result[7].BOS.Depth,240*20/(20+6*30))
  assert.equal(result[7].BOS.NoMoves,240/7)
  assert.equal(result[28].BOS.DepthToday,240*40/(40+5*44+40))
  assert.deepEqual(seed,before)
  assert.throws(()=>depth(seed,issue,[{...game,date:issue.start}]),/cutoff/)
})

test('insufficient positive projections and malformed minute fits cannot produce a forecast',()=>{
  const {seed,issue}=example()
  const [play]=seed.depth.minutes[7].Depth
  play[0]=0
  assert.throws(()=>depth(seed,issue,[]),/Insufficient/)
  play.pop()
  assert.throws(()=>depth(seed,issue,[]),/Invalid minute/)
})

test('private excess sums start on Tuesday and preserve both full forecasts',()=>{
  const {seed,issue}=example()
  const cut={7:{date:'2026-12-22'},28:{date:'2026-12-28'}}
  const r=rotation(seed,issue,[],null,cut),d=depth(seed,issue,[],null,cut)
  assert.equal(d[28].ATL.NoMoves,80)
  assert.equal(r[28].BOS,2*r[7].BOS)
  assert.deepEqual(cut[28].ATL,{Rotation:r[7].ATL,Depth:40,NoMoves:40})
  assert.deepEqual(cut[7].BOS,{Rotation:0,Depth:0,NoMoves:0})
})
