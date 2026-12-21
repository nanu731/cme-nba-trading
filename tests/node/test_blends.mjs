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
