import {teams,add,points,check} from './cloud_data.mjs'
export const last='2027-04-11'
const launch='2026-12-14'
function due(date){
  const day=add(date,1)
  // This season begins after the November change. Chicago springs forward March 14.
  return day+(day<'2027-03-14'?'T15:00:00Z':'T14:00:00Z')
}
function stamp(s){
  if(typeof s!=='string'||!/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d{1,3})?Z$/.test(s))return NaN
  const ms=Date.parse(s)
  return Number.isFinite(ms)&&new Date(ms).toISOString().slice(0,19)===s.slice(0,19)?ms:NaN
}
// A normalized release is read only from private storage after an explicit grant.
// No public write path. No feed, permission, or settlement is inferred from estimates.
export function indexes({season,cup},through,now,read=()=>null){
  const grant=read('grant'),from=stamp(grant?.validFrom)
  const licensed=grant?.nbaDailyInternal===true && grant.retainAndCompare===true &&
    typeof grant.licenseRef==='string' && grant.licenseRef.trim() && from<=now && now<stamp(grant.validUntil)
  const regular=Object.fromEntries(teams.map(code=>[code,0]))
  const adjustments={[cup.home]:points(cup.h,cup.a,true),[cup.away]:points(cup.a,cup.h,true)}
  const days=[],trend=[],reports=[],alerts=[]
  let i=0
  for(let date=add(season[0].date,-1);date<=through;date=add(date,1)){
    while(season[i]?.date===date){
      const g=season[i++]
      regular[g.home]+=points(g.h,g.a);regular[g.away]+=points(g.a,g.h)
    }
    const rows=teams.map(code=>{
      const bonus=date>=cup.date?(adjustments[code]??0):0
      return {code,regular:regular[code],cup:bonus,estimate:7500+regular[code]+bonus}
    })
    trend.push({date,rows:rows.map(({code,estimate})=>({code,estimate}))})
    if(date<launch)continue
    const dueUtc=due(date),time=Date.parse(dueUtc),methodReview=dueUtc.slice(0,10)>='2026-12-31'
    const missing=now<time?'pending_publication':!licensed || time<from?'no_license':'missing'
    const raw=missing==='missing'?read('official/'+date):null
    const invalid=raw!=null && (!Array.isArray(raw)||raw.some(r=>!r||r.close_date!==date||
      !teams.some(c=>'NBA'+c===r.symbol)||typeof r.level!=='string'||! /^-?[0-9]{1,10}(?:\.[0-9]{1,2})?$/.test(r.level)||
      typeof r.release!=='string'||!r.release.trim()||!(time<=stamp(r.published_utc)&&stamp(r.published_utc)<=now)))
    const details=rows.map(row=>{
      const matches=invalid?[]:(raw??[]).filter(r=>r.symbol==='NBA'+row.code)
      const official=matches.length===1?matches[0]:null
      let status=invalid||matches.length>1?'invalid':missing,differenceCents=null
      if(official && date===last)status='qualification_unresolved'
      else if(official){
        differenceCents=row.estimate*100-Math.round(Number(official.level)*100)
        status=(methodReview?'provisional_':'')+(differenceCents?'discrepancy':'match')
        if(differenceCents)alerts.push({date,code:row.code,differenceCents,methodReview})
      }
      row.status=official?'private':status
      return {...row,official,status,differenceCents}
    })
    reports.push({date,dueUtc,methodReview,rows:details})
    days.push({date,dueUtc,methodReview,rows})
  }
  check(days.length && days.at(-1).date===through,'dates')
  const checkedUtc=new Date(now).toISOString().replace(/\.\d{3}Z$/,'Z')
  return {checks:{checkedUtc,days:days.slice(-7)},trend:{days:trend},reports,alerts}
}
