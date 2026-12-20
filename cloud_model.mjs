// Private daily.plan equivalent. Publish only the fields allowed by daily.public_snapshot.
import { seed } from './cloud_seed.mjs'

const dayMs=86400000
const positions=new Map(seed.teams.map((t,i)=>[t,i]))
const fields=['pts','ast','blk','reb','stl','tov']

function dayNumber(date) {
  if (typeof date!=='string' || !/^\d{4}-\d\d-\d\d$/.test(date) ||
      new Date(date).toISOString().slice(0,10)!==date) throw new Error('Invalid game date')
  return Date.parse(date)/dayMs
}

function addGame(profile,own,other,date,opp) {
  const scoring=2*(own.pts-other.pts), assists=own.ast-other.ast
  const blocks=3*(own.blk-other.blk), rebounds=2*(own.reb-other.reb)
  const steals=8*own.stl, turnovers=-5*own.tov, result=scoring>0?50:-50
  const move=scoring+assists+blocks+rebounds+steals+turnovers+result
  const d=profile.drivers
  d.Scoring+=scoring
  d.Assists+=assists
  d.Blocks+=blocks
  d.Rebounds+=rebounds
  d.Steals+=steals
  d.Turnovers+=turnovers
  d.Result+=result
  profile.path.push({date,opp,move})
  profile.total+=move
  return move
}

// Store only the lower triangle of [X y]' W [X y]. Each row has 3–4 features.
function accumulate(matrix,indices,values,weight) {
  for (let i=0;i<indices.length;i++) {
    const row=matrix[indices[i]], factor=values[i]*weight
    for (let j=0;j<indices.length;j++) {
      if (indices[j]<=indices[i]) row[indices[j]]+=factor*values[j]
    }
  }
}

// Cholesky factorization. The last row is the response, so factoring its
// off-diagonal entries does the forward solve before back substitution.
function solve(matrix,penalty) {
  const n=matrix.length-1, rows=matrix.map(r=>r.slice())
  for(let i=0;i<=n;i++) {
    const row=rows[i]
    if(i<n) row[i]+=penalty(i)
    for(let j=0;j<=i && j<n;j++) {
      let value=row[j]
      for(let k=0;k<j;k++) value-=row[k]*rows[j][k]
      if (i===j && !(value>0)) throw new Error('Invalid ridge matrix')
      row[j]=i===j?Math.sqrt(value):value/rows[j][j]
    }
  }
  const beta=rows[n]
  for(let i=n-1;i>=0;i--) {
    for(let j=i+1;j<n;j++) beta[i]-=rows[j][i]*beta[j]
    beta[i]/=rows[i][i]
    if(!Number.isFinite(beta[i])) throw new Error('Nonfinite model coefficient')
  }
  return beta
}

export function forecast(season,start,issuedUtc) {
  const origin=dayNumber(start), anchor=dayNumber(seed.anchor)
  if (origin<=anchor || season.length!==1230) throw new Error('Schedule coverage mismatch')
  const teams=seed.teams.map(code=>({code,path:[],total:0,sd:null,
    drivers:{Scoring:0,Assists:0,Blocks:0,Rebounds:0,Steals:0,Turnovers:0,Result:0}}))
  const previous=teams.map(()=>null), games=teams.map(()=>0), upcoming=teams.map(()=>[])
  const decay=2**((anchor-origin)/150)
  const mean=seed.mean.map(row=>row.map(x=>x*decay))
  const diff=seed.diff.map(row=>row.map(x=>x*decay))
  const ordered=season.slice().sort((a,b)=>a.date<b.date?-1:a.date>b.date?1:0)
  const lastRegularGame=ordered.at(-1).date
  if (start>lastRegularGame) throw new Error('Regular season ended')
  let seasonGames=0
  for(const g of ordered) {
    const {date,home,away,neutral,h,a}=g
    const day=dayNumber(date), i=positions.get(home), j=positions.get(away)
    if(g.season!==2026 || day<=anchor+1 || typeof neutral!=='boolean' ||
       i===undefined || j===undefined || i===j || previous[i]===day || previous[j]===day)
      throw new Error('Invalid game or duplicate team date')
    const venue=neutral?0:1
    const rest=Number(previous[j]===day-1)-Number(previous[i]===day-1)
    previous[i]=previous[j]=day
    games[i]++
    games[j]++
    if(day<origin) {
      for(const box of [h,a]) {
        if(!box || fields.some(k=>!Number.isSafeInteger(box[k]) || box[k]<0))
          throw new Error('Invalid team box')
      }
      if(h.pts===a.pts) throw new Error('Tied game')
      const x=addGame(teams[i],h,a,date,away), y=addGame(teams[j],a,h,date,home)
      const weight=2**((day-origin)/150)
      accumulate(mean,[0,i+1,j+1,mean.length-1],[1,1,1,(x+y)/2],weight)
      accumulate(diff,[0,1,i+2,j+2,diff.length-1],[venue,rest,1,-1,(x-y)/2],weight)
      seasonGames++
    } else {
      if(h!==null || a!==null) throw new Error('Future result in forecast window')
      if(day<origin+28) {
        upcoming[i].push({date,opp:away,venue,rest})
        upcoming[j].push({date,opp:home,venue:-venue || 0,rest:-rest || 0})
      }
    }
  }
  if(games.some(n=>n!==82) || teams.some(t=>!t.path.length)) throw new Error('Missing schedule or history')

  // Each game supplies both sides at equal weight. The sum of their squared
  // errors is twice the sum of squared errors on the mean and half-difference.
  // Paired has a mean of league drift. Adjusted splits the two team effects
  // into (own + opponent)/2 and (own - opponent)/2. The original penalty of
  // 12 therefore halves for unshared terms and stays 12 on split effects.
  const drift=mean.at(-1)[0]/mean[0][0]
  const paired=solve(diff,()=>6)
  const shared=solve(mean,k=>k===0?0:12)
  const adjusted=solve(diff,k=>k<2?6:12)
  for(const [i,t] of teams.entries()) {
    const moves=t.path.map(g=>g.move), average=t.total/moves.length
    if(moves.length>1)
      t.sd=Math.sqrt(moves.reduce((sum,x)=>sum+(x-average)**2,0)/(moves.length-1))
    const form=seed.history[i].concat(moves).slice(-20).reduce((sum,x)=>sum+x,0)/20
    for(const n of [7,28]) {
      const fixtures=[], benchmarks={Drift:0,Form:0,Adjusted:0}
      let estimate=0
      for(const f of upcoming[i]) {
        if(n===7 && Date.parse(f.date)/dayMs>=origin+7) break
        const j=positions.get(f.opp)
        const effect=b=>b[0]*f.venue+b[1]*f.rest+b[2+i]-b[2+j]
        const change=drift+effect(paired)
        const adj=shared[0]+shared[1+i]+shared[1+j]+effect(adjusted)
        const fixture={...f,change}
        if(n===7 && f.date===start) fixture.benchmarks={Drift:drift,Form:form,Adjusted:adj}
        fixtures.push(fixture)
        estimate+=change
        benchmarks.Form+=form
        benchmarks.Adjusted+=adj
      }
      const games=fixtures.length, [lo,hi]=seed.bands[n]
      benchmarks.Drift=drift*games
      t[n]={estimate,low:estimate+lo*Math.sqrt(games),high:estimate+hi*Math.sqrt(games),
            benchmarks,fixtures,games}
    }
  }
  return {issuedUtc:new Date(issuedUtc).toISOString(),start,through:new Date((origin-1)*dayMs).toISOString().slice(0,10),
          model:'Paired',lastRegularGame,seasonGames,teams}
}
