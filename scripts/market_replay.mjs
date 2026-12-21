// Reuse the live parser and revision. Publish only aggregate errors. The tracked
// archive holds team forecasts and outcomes without the predictor's raw feeds.
import assert from 'node:assert/strict'
import {readFileSync,writeFileSync} from 'node:fs'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {aliases,csv,add} from '../worker/cloud_data.mjs'
import {revision} from '../worker/cloud_market_trial.mjs'
import {replayQuotes} from '../worker/cloud_market.mjs'

const archive='data/market_windows.csv',site='web/market.json'
const models=['Market','DARKO','Mix','Paired','Rotation','Persistence','Flat','Form','Adjusted','Drift',
  'NoReports','NoMatchup','Team','Selected','Half','Depth','NoMoves','NoHealth','Roster','Blend',
  'RotationSilent','PersistenceSilent']
const columns=['game_id','start','days','team','opp','games','actual',...models]
const read=file=>readFileSync(file,'utf8')
const hash=s=>createHash('sha256').update(s).digest('hex')
const snapshots={
  11:'ab8a197c225af112d4d611d9e40afa821cac1d0cf069b1e6502091fe6d539672',
  12:'68b1efa4f1f04fe6338765185a76cd4d714b97df0fa747323f43b2931956ee3c'
}

function rebuild(controls){
  const feeds={}
  for(const [month,digest] of Object.entries(snapshots)){
    const raw=read('private/market-'+month+'.json')
    assert.equal(hash(raw),digest)
    feeds[month]=JSON.parse(raw)
  }
  const schedule=csv(read('private/records/2026-12-20/nba_schedule_2027.csv'))
    .filter(r=>r.season_type==='2' && !r.notes_headline.includes('Championship') && r.status_type_name!=='STATUS_POSTPONED')
  const lines=[columns.join(',')]
  for(const rows of Map.groupBy(controls,r=>r.start+'/'+r.days).values()){
    const {start,days}=rows[0]
    const code=k=>aliases[k]??k
    const slate=schedule.filter(g=>g.game_date===start).map(g=>({
      home:code(g.home_abbreviation),away:code(g.away_abbreviation),id:g.game_id,tip:Date.parse(g.date)}))
    assert.equal(rows.filter(r=>r.today!==null).length,slate.length*2)
    const pairs=replayQuotes(start,slate,feeds[start.slice(5,7)])
    for(const {home,away,id} of slate){
      const teams=[home,away].map((team,i)=>{
        const {today,Paired,games}=rows.find(r=>r.team===team)
        assert(Number.isFinite(today))
        return {code:team,[days]:{estimate:Paired,games,fixtures:[{date:start,opp:i?home:away,change:today}]}}
      })
      const pair=pairs.find(p=>p.id===id)
      const revised=pair?revision({start,teams},days,pair,pair.issuedUtc):null
      for(const team of [home,away]){
        const r={...rows.find(r=>r.team===team),game_id:id,opp:team===home?away:home,...revised?.[team]}
        lines.push(columns.map(k=>models.includes(k)?r[k]?.toFixed(8):r[k]).join(','))
      }
    }
  }
  return lines.join('\n')+'\n'
}

function score(all){
  const sample=all.filter(r=>r.Market!=='')
  if(!sample.length)return null
  const results={}
  for(const model of models){
    const errors=sample.map(r=>+r[model]-r.actual)
    const avg=f=>errors.reduce((s,x)=>s+f(x),0)/sample.length
    results[model]={rmse:Math.sqrt(avg(x=>x*x)),mae:avg(Math.abs)}
  }
  return {games:sample.length/2,eligible:all.length/2,dates:new Set(sample.map(r=>r.start)).size,models:results}
}

function summary(raw){
  const rows=csv(raw),out={}
  for(const n of [7,28]){
    const all=rows.filter(r=>+r.days===n)
    const seen=new Set()
    for(const pair of Map.groupBy(all,r=>r.game_id).values()){
      assert.equal(pair.length,2)
      const [a,b]=pair
      assert(a.team===b.opp && b.team===a.opp && a.start===b.start && !!a.Market===!!b.Market)
      assert(a.start>='2026-11-08' && add(a.start,n)<='2026-12-20')
      for(const r of pair){
        assert(!seen.has(r.start+r.team))
        seen.add(r.start+r.team)
        assert(r.games>0 && r.actual && Number.isSafeInteger(+r.actual))
        for(const k of models)assert(r[k]!==''?Number.isFinite(+r[k]):!a.Market && models.slice(0,3).includes(k))
      }
      if(a.Market)for(const m of models.slice(0,3))
        assert(Math.abs(+a[m]+ +b[m]-a.Paired-b.Paired)<3e-8)
    }
    out[n]={...score(all),december:score(all.filter(r=>r.start>='2026-12-01'))}
    assert.equal(out[n].games,n===7?184:86)
    assert.equal(out[n].eligible,n===7?230:109)
  }
  return JSON.stringify(out)+'\n'
}

if(process.argv[2]==='--build'){
  const controls=JSON.parse(execFileSync(process.env.PYTHON??'python3',['-B','-c',
    'import json,market_history; print(json.dumps(market_history.history(),allow_nan=False))'],
    {env:{...process.env,PYTHONPATH:'src'},maxBuffer:5000000}))
  const raw=rebuild(controls),report=summary(raw)
  writeFileSync(archive,raw)
  writeFileSync(site,report)
}else{
  const raw=read(archive)
  assert.equal(hash(raw),'edf3eb8674484cc433976860ce14f14d985c0fa377704dc78caa90faa84a2960')
  assert.equal(summary(raw),read(site))
}
console.log('Verified both Market windows on matched basketball outcomes')
