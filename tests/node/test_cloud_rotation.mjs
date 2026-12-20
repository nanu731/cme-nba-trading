import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {rotation} from '../../worker/cloud_rotation.mjs'
import {forecast} from '../../worker/cloud_model.mjs'

const file='private/rotation-seed.json'

test('Rotation reproduces both sealed forward horizons with the original player state',
  {skip:!existsSync(file)},()=>{
    const seed=JSON.parse(readFileSync(file))
    const reference=JSON.parse(readFileSync('web/rotation-forward.json'))
    const season=JSON.parse(gunzipSync(readFileSync('data/basketball.json.gz'))).filter(g=>g.season===2026)
    const issue=forecast(season,seed.start,'2026-12-19T13:00:00Z')
    // Preserve the original 19th/20th rest inputs but score only the Dec 21 windows.
    for(const team of issue.teams) for(const n of [7,28]) {
      const end=reference.windows[n].endExclusive
      const fixtures=season.filter(g=>g.date>=reference.start && g.date<end &&
        [g.home,g.away].includes(team.code))
      const played=(team,day)=>season.some(g=>Date.parse(g.date)===Date.parse(day)-86400000 &&
        [g.home,g.away].includes(team))
      team[n].fixtures=fixtures.map(g=>{
        const home=g.home===team.code, opp=home?g.away:g.home
        return {opp,venue:g.neutral?0:home?1:-1,rest:+played(opp,g.date)-played(team.code,g.date)}
      })
    }
    const result=rotation(seed,issue,[])
    for(const team of issue.teams) for(const n of [7,28]) {
      const row=reference.windows[n].teams[team.code]
      assert.equal(team[n].fixtures.length,row.games)
      assert(Math.abs(result[n][team.code]-row.estimate)<5.01e-7,team.code+' '+n)
    }
  })

test('new boxes adjust rates once, exclude the issue day and never mutate the seed',()=>{
  const codes=['ATL','BOS']
  const seed={start:'2026-12-19',games:0,league:[480,...Array(10).fill(0)],players:{},recent:{},weights:{}}
  const game={date:seed.start,home:'ATL',away:'BOS',h:{pts:100},a:{pts:90},players:{}}
  const issue={start:'2026-12-20',seasonGames:1,teams:[]}
  for(const n of [7,28]) {
    seed.weights[n]=Array(37).fill(0)
    seed.weights[n][3]=1 // Own projected points only.
  }
  for(const [i,code] of codes.entries()) {
    const lineup=[],rows=[]
    for(let j=1;j<=5;j++) {
      const id=i*5+j
      seed.players[id]=[code,0,...Array(13).fill(0)]
      lineup.push([id,48,1])
      rows.push([id,48,1,i?18:20,...Array(9).fill(0),i?-10:10])
    }
    seed.recent[code]=[lineup]
    game.players[i?'away':'home']=rows
    const window={fixtures:[{opp:codes[1-i],venue:i?-1:1,rest:0}]}
    issue.teams.push({code,7:window,28:window})
  }
  const before=structuredClone(seed)
  const answer=rotation(seed,issue,[game])
  const d=2**(-1/180)
  assert(Math.abs(answer[7].ATL-240*(20*d+300*190/960)/(48*d+300))<1e-10)
  assert.deepEqual(answer[7],answer[28])
  assert.deepEqual(before,seed)
  assert.throws(()=>rotation(seed,issue,[]),/cutoff/)
  assert.throws(()=>rotation(seed,issue,[{...game,date:issue.start}]),/cutoff/)
  game.players.home.pop()
  assert.throws(()=>rotation(seed,issue,[game]),/Incomplete/)
})

test('only today changes for matched news, including the opposing projection',()=>{
  const start='2026-12-21',seed={start,games:0,league:[480,...Array(10).fill(0)],players:{},recent:{},weights:{}}
  const issue={start,seasonGames:0,teams:[]}
  for(const n of [7,28]){
    seed.weights[n]=Array(37).fill(0)
    seed.weights[n][3]=1
    seed.weights[n][16]=-1
  }
  for(const [code,opp,base] of [['ATL','BOS',0],['BOS','ATL',10]]){
    const lineup=[]
    for(let i=1;i<=6;i++){
      seed.players[base+i]=[code,0,40,i===1?50:0,...Array(11).fill(0)]
      lineup.push([base+i,40,Number(i<=5)])
    }
    seed.recent[code]=[lineup]
    const f={date:start,opp,venue:0,rest:0}
    issue.teams.push({code,7:{fixtures:[f]},28:{fixtures:[f,{...f,date:'2027-01-01'}]}})
  }
  const row={code:'ATL',name:'José One',status:'Out'}
  const news={names:{1:'Jose One'},injuries:{rows:[row]},lineups:{teams:{}},coverage:{}}
  const run=()=>rotation(seed,issue,[],news)
  const plain=rotation(seed,issue,[])
  const out=run()
  assert(out[7].ATL<0)
  assert.equal(out[7].ATL,-out[7].BOS)
  assert.equal(out[7].ATL,out[28].ATL)
  assert.equal(news.coverage.ATL.applied,1)
  news.names[2]='Jose One'
  assert.deepEqual(run(),plain)
  news.names[2]='Other'
  news.injuries.rows.push(row)
  assert.deepEqual(run(),plain)
  news.injuries.rows.pop()
  const lineup={confirmed:false,starters:[1,2,3,4,5],inactive:[]}
  news.lineups.teams.ATL=lineup
  assert.deepEqual(run(),out)
  lineup.confirmed=true
  assert.deepEqual(run(),plain)
  lineup.starters=[2,3,4,5,6]
  news.injuries.rows=[]
  assert(run()[7].ATL<0)
  lineup.inactive=[1]
  assert.deepEqual(run(),out)
  lineup.inactive=[1,2]
  assert.deepEqual(run(),plain)
  assert(news.coverage.ATL.fallback)
})
