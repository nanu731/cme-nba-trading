import test from 'node:test'
import assert from 'node:assert/strict'
import {existsSync,readFileSync} from 'node:fs'
import {gunzipSync} from 'node:zlib'
import {rotation} from '../../worker/cloud_rotation.mjs'
import {forecast} from '../../worker/cloud_model.mjs'
import {depth} from '../../worker/cloud_depth.mjs'

const read=file=>JSON.parse(readFileSync(file))
const files=['private/rotation-seed.json','private/depth-seed.json']

test('Worker reproduces the private Python forecasts and opening games across both horizons',
  {skip:!files.every(file=>existsSync(file))},()=>{
    const seed=read(files[0])
    seed.depth=read(files[1])
    const season=JSON.parse(gunzipSync(readFileSync('data/basketball.json.gz'))).filter(g=>g.season===2026)
    const issue=forecast(season,seed.start,seed.start+'T15:00Z')
    const roles=depth(seed,issue,[]),base=rotation(seed,issue,[])
    for(const n of [7,28]){
      assert.equal(Object.keys(roles[n]).length,30)
      for(const [team,values] of Object.entries(roles[n])){
        const rows={...values,Rotation:base[n][team],RotationToday:base.today[n][team]}
        for(const [name,estimate] of Object.entries(rows)){
          const expected=seed.depth.reference[n][team][name]
          assert(Math.abs(estimate-expected)<1e-6,[team,n,name,estimate,expected].join(' '))
        }
      }
    }
  })

import {blends} from '../../worker/cloud_market_trial.mjs'

// Both pinned files contain only simple numeric, date and team fields.
function csv(name){
  const [fields,...rows]=readFileSync('data/'+name+'.csv','utf8').trim().split('\n').map(line=>line.split(','))
  return rows.map(row=>Object.fromEntries(fields.map((key,i)=>[key,row[i]])))
}

test('Worker combination formulas reproduce every matched replay score',()=>{
  const report=read('web/blends.json')
  const key=r=>[r.game_id,r.start,r.days,r.team].join('/')
  const extras=new Map(csv('blend_inputs').map(r=>[key(r),r]))
  const numbers=row=>Object.fromEntries(Object.entries(row).map(([k,v])=>[k,Number(v)]))
  const errors={7:{},28:{}}
  for(const r of csv('market_windows')){
    if(!r.Market)continue
    const forecasts=blends(numbers(r),numbers(extras.get(key(r))))
    extras.delete(key(r))
    assert.equal(Object.keys(forecasts).length,12)
    for(const [model,v] of Object.entries(forecasts))(errors[r.days][model]??=[]).push(v-r.actual)
  }
  assert.equal(extras.size,0)
  for(const n of [7,28])for(const [name,values] of Object.entries(errors[n])){
    const {rmse,mae}=report[n].models[name]
    assert.equal(values.length,report[n].games*2)
    assert(Math.abs(Math.sqrt(values.reduce((s,e)=>s+e*e,0)/values.length)-rmse)<1e-8)
    assert(Math.abs(values.reduce((s,e)=>s+Math.abs(e),0)/values.length-mae)<1e-8)
  }
})
