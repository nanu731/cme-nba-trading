import {DurableObject} from 'cloudflare:workers'
import {dateET} from './cloud_data.mjs'
import {captureMarket} from './cloud_market_trial.mjs'
import {run,nextRun,nextEvent,refresh} from './cloud_job.mjs'
import initial from './initial.mjs'

export class Courtline extends DurableObject {
  constructor(ctx,env){
    super(ctx,env)
    const sql=ctx.storage.sql
    sql.exec('CREATE TABLE IF NOT EXISTS records (k TEXT PRIMARY KEY, v TEXT NOT NULL)')
    this.db={
      read:k=>JSON.parse(sql.exec('SELECT v FROM records WHERE k=?',k).toArray()[0]?.v??'null'),
      has:k=>sql.exec('SELECT 1 FROM records WHERE k=?',k).toArray().length>0,
      once:(k,v)=>sql.exec('INSERT OR IGNORE INTO records VALUES (?,?)',k,JSON.stringify(v)),
      put:(k,v)=>sql.exec('INSERT OR REPLACE INTO records VALUES (?,?)',k,JSON.stringify(v)),
      atomic:fn=>ctx.storage.transactionSync(fn)
    }
  }
  async alarm(){
    // Keep the following attempt scheduled even when a feed fails or the isolate restarts.
    const now=Date.now(), next=nextRun(now)
    if(next)await this.ctx.storage.setAlarm(next)
    const event=this.db.read('nextEvent')
    if(event && event.at<=now && dateET(event.at)===dateET(now)){
      await this.scheduleEvent(now,next)
      if(event.market){
        try{await captureMarket(this.db,event.at)}
        catch{this.db.once('marketError/'+event.at,true)}
      }
      if(event.preview){
        try{await refresh(this.db,initial.playerSeed,event.at)}
        catch{this.db.once('previewError/'+event.at,true)}
      }
      if(!event.daily)return
    }
    try{
      await run(this.db,initial)
    }catch{
      const count=this.db.read('failures')??0
      this.db.put('failures',count+1)
      if(count<2 && next && next>now+120000)await this.ctx.storage.setAlarm(now+120000)
      return
    }
    this.db.put('failures',0)
    await this.scheduleEvent(Date.now(),next)
  }
  async scheduleEvent(now,next){
    const slate=this.db.read('capture/'+dateET(now))?.slate??[]
    const upcoming=nextEvent(slate,now,next,this.db.has('playerThrough/'+dateET(now)))
    this.db.put('nextEvent',upcoming)
    if(upcoming)await this.ctx.storage.setAlarm(upcoming.at)
  }
  async snapshot(path){
    // One bootstrap alarm on the first read. Reads cannot run a model or reset an active timer.
    let alarm=await this.ctx.storage.getAlarm()
    if(!alarm && !this.db.has('armed') && nextRun(Date.now())){
      alarm=Date.now()+3000
      await this.ctx.storage.setAlarm(alarm)
      this.db.once('armed',true)
    }
    if(path==='/status.json'){
      return JSON.stringify({...this.db.read('public/status.json'),nextUtc:alarm?new Date(alarm).toISOString():null})
    }
    const body=this.ctx.storage.sql.exec('SELECT v FROM records WHERE k=?','public'+path).toArray()[0]?.v
    if(!body && path==='/trial.json' && Date.now()<Date.parse('2026-12-21T15:15Z'))
      return JSON.stringify({start:'2026-12-21',pending:true})
    return body
  }
}

const paths=['/daily.json','/checks.json','/trend.json','/status.json','/trial.json']
const object=env=>env.DESK.getByName('nba-2026-27')
export default {
  async fetch(req,env){
    const {pathname}=new URL(req.url)
    if(!paths.includes(pathname)||req.method!=='GET')return new Response('Not found',{status:404})
    const value=await object(env).snapshot(pathname)
    return new Response(value??'{}',{status:value?200:503,headers:{'Content-Type':'application/json',
      'Cache-Control':'no-cache','X-Content-Type-Options':'nosniff'}})
  }
}
