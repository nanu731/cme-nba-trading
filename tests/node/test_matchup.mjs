import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {csv} from '../../worker/cloud_data.mjs'
import {matchup} from '../../worker/cloud_market_trial.mjs'

const near=(v,expected)=>assert(Math.abs(v-expected)<1e-8,`${v} vs ${expected}`)
const left={Market:75,Paired:20,PairedToday:5,Persistence:1,Rotation:60,Depth:20,NoMoves:-20,
  RotationToday:50,DepthToday:0,NoMovesToday:-50}
const right={...left,Market:-25,RotationToday:-50,NoMovesToday:50}

test('signed half-gaps set reciprocal opening shares while later games stay equally weighted',()=>{
  const result=matchup([left,right]),[{weights,blends}]=result
  assert.deepEqual(result,matchup([right,left]).reverse())
  assert.deepEqual(weights,result[1].weights)
  // Market gap +50, player gaps +50, 0, -50. Relative agreement is 1, 2/3, 1/2.
  near(weights.Market,.75)
  near(weights.Rotation,3/26)
  near(weights.Depth,2/26)
  near(weights.NoMoves,1.5/26)
  near(blends.Matchup,20+.75*60+(3-1.5)/26*50)
  near(blends.Fixed,65)
  near(blends.EqualSplice,80)
  const [changed]=matchup([{...left,Depth:left.Depth+12},right])
  assert.deepEqual(changed.weights,weights)
  for(const k of ['Matchup','Fixed','EqualSplice'])near(changed.blends[k],blends[k]+4)
})

test('even and extreme gaps bound the market share, missing or invalid inputs reject both sides',()=>{
  assert.deepEqual(matchup([left,left])[0].weights,{Market:.5,Rotation:1/6,Depth:1/6,NoMoves:1/6})
  assert.deepEqual(matchup([left,{...right,Market:-200}])[0].weights,{Market:1,Rotation:0,Depth:0,NoMoves:0})
  assert.equal(matchup([left]),null)
  for(const k of Object.keys(left))for(const value of [NaN,null,undefined,'0',Infinity])
    assert.equal(matchup([left,{...right,[k]:value}]),null)
})

test('Worker reproduces all matched replay errors and published examples from archived pairs',()=>{
  const report=JSON.parse(readFileSync('web/matchup.json'))
  const read=name=>csv(readFileSync('data/'+name+'.csv','utf8'))
  const key=r=>[r.game_id,r.start,r.days,r.team].join('/')
  const opening=new Map(read('blend_inputs').map(r=>[key(r),r]))
  const games=new Map(),rows={7:[],28:[]}
  for(const r of read('market_windows')){
    if(!r.Market)continue
    const id=[r.game_id,r.start,r.days].join('/')
    if(!games.has(id))games.set(id,[])
    games.get(id).push(r)
  }
  for(const pair of games.values()){
    assert.equal(pair.length,2)
    assert.equal(pair[0].team,pair[1].opp)
    assert.equal(pair[1].team,pair[0].opp)
    const result=matchup(pair.map(r=>{
      const fields={...r,...opening.get(key(r))}
      assert(opening.delete(key(r)))
      return Object.fromEntries(Object.entries(fields).map(([k,v])=>[k,Number(v)]))
    }))
    pair.forEach((r,i)=>rows[r.days].push({...r,...result[i]}))
  }
  assert.equal(opening.size,0)
  function check(sample,ref){
    assert.equal(sample.length,ref.games*2)
    for(const model of Object.keys(sample[0].blends)){
      const errors=sample.map(r=>r.blends[model]-r.actual)
      near(Math.sqrt(errors.reduce((s,e)=>s+e*e,0)/errors.length),ref.models[model].rmse)
      near(errors.reduce((s,e)=>s+Math.abs(e),0)/errors.length,ref.models[model].mae)
    }
  }
  for(const n of [7,28]){
    check(rows[n],report[n])
    const {example}=report[n]
    example.teams.forEach((team,i)=>{
      const row=rows[n].find(r=>r.team===team && r.start===example.start)
      near(row.blends.Matchup,example.estimates[i])
      for(const k of Object.keys(row.weights))near(row.weights[k],example.weights[k])
    })
  }
  check(rows[7].filter(r=>r.start<='2026-11-24'),report[7].november)
  check(rows[7].filter(r=>r.start>='2026-12-01'),report[7].december)
})
