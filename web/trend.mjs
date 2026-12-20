import {names, logoURL} from './logos.mjs'

const $ = id => document.getElementById(id)
const team=$('trendTeam'), peer=$('trendPeer'), plot=$('trendPlot')
const params=new URLSearchParams(location.search)
const periods=[...document.querySelectorAll('[data-period]')]
const teams=Object.keys(names).sort((a,b)=>names[a].localeCompare(names[b]))
const number=new Intl.NumberFormat('en-US',{maximumFractionDigits:1})
const delta=new Intl.NumberFormat('en-US',{maximumFractionDigits:1,signDisplay:'exceptZero'})
const short=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',timeZone:'UTC'})
const long=new Intl.DateTimeFormat('en-US',{month:'short',day:'numeric',year:'numeric',timeZone:'UTC'})
const signed=n=>delta.format(n).replace('-','−')
const tone=n=>n>0?'pos':n<0?'neg':''
let period=periods.find(b=>b.dataset.period===params.get('range'))?.dataset.period || '28'
let historyDays, forecast, horizon, requested=false, size
let position, last, inspect, nearest

for(const code of teams){
  team.add(new Option(names[code],code))
  peer.add(new Option(names[code],code))
}

function parse({days}){
  if(!Array.isArray(days)||days.length<2||days.length>366) throw new Error('Invalid date range')
  return days.map(({date,rows},i)=>{
    const ms=Date.parse(date+'T00:00:00Z')
    if(new Date(ms).toISOString().slice(0,10)!==date ||
       (i && ms-Date.parse(days[i-1].date)!==86400000)) throw new Error('Missing date')
    const levels=new Map(rows.map(r=>[r.code,r.estimate]))
    if(rows.length!==teams.length || teams.some(code=>!Number.isSafeInteger(levels.get(code))))
      throw new Error('Missing team level')
    if(i===0 && rows.some(r=>r.estimate!==7500)) throw new Error('Missing season baseline')
    return {date,ms,levels}
  })
}

function showForecast(){
  if(historyDays.at(-1).date===forecast.lastRegularGame){
    $('trendForecast').innerHTML='<h2>Regular season complete</h2><p class="note">The final estimate excludes qualification awards.</p>'
    return
  }
  const p=forecast.teams.find(t=>t.code===team.value)[horizon]
  const span=Math.min(horizon,(Date.parse(forecast.lastRegularGame)-Date.parse(forecast.through))/86400000)
  const meaning=!p.games?'No games are scheduled in this window.':
    p.low<0&&p.high>0?'The range includes both a gain and a loss. '+signed(p.estimate)+' is only the model’s best guess.':
    p.low>=0?'The range stays at or above zero. Losses are still possible.':
    'The range stays at or below zero. Gains are still possible.'
  $('trendForecast').innerHTML='<h2>'+number.format(span)+'-day forecast · Game points</h2>'+
    '<strong class="'+tone(p.estimate)+'">'+signed(p.estimate)+'</strong> '+
    '<span class="note">over '+number.format(p.games)+(p.games===1?' game':' games')+'</span>'+
    '<p class="note">80% range &nbsp; '+signed(p.low)+' to '+signed(p.high)+'<br>Regular season · Excludes bonuses</p>'+
    '<p id="trendMeaning">'+meaning+'</p>'
}

// Level when charting one team, point change from a shared date for a pair.
// Daily bars use adjacent levels. Never imply an opening move on the first date.
function draw(){
  if(!historyDays) return
  const rows=period==='season'?historyDays:historyDays.slice(-Number(period)-1)
  const code=team.value, other=peer.value
  const first=rows[0], end=rows.at(-1)
  last=rows.length-1
  const raw=rows.map(r=>r.levels.get(code))
  const move=raw.at(-1)-raw[0]
  $('trendAsOf').textContent='Our index estimate · '+long.format(end.ms)
  $('trendSummary').innerHTML='<strong>'+number.format(raw.at(-1))+'</strong> '+
    '<b class="'+tone(move)+'">'+signed(move)+' pts</b> <span class="note">since '+short.format(first.ms)+'</span>'
  $('trendBounds').textContent='Low '+number.format(Math.min(...raw))+'  ·  High '+number.format(Math.max(...raw))
  $('trendHelp').textContent=(other?
    'Both lines start at zero on '+short.format(first.ms)+'. The higher line has gained more or lost less. Bars and high/low values belong to '+names[code]+'. ':
    'The line tracks our estimate of the team’s index. Bars above zero show points gained that day. Bars below show points lost. ')+
    'Tap a date or use the arrow keys. '+
    (end.date>='2026-12-30'?'We’re checking which scoring rules apply. ':'')+
    (end.date==='2027-04-11'?'Excludes qualification awards. ':'')+'No futures prices.'
  if(!size || size.width<140) return
  const base=c=>first.levels.get(c)
  const line=other?raw.map(n=>n-base(code)):raw
  const comparison=other?rows.map(r=>r.levels.get(other)-base(other)):[]
  const changes=raw.map((n,i)=>i?n-raw[i-1]:0)
  const high=Math.max(...line,...comparison), low=Math.min(...line,...comparison)
  const target=Math.max((high-low)/4,1)
  const unit=10**Math.floor(Math.log10(target))
  const step=Math.ceil(unit*[1,1.5,2,2.5,3,4,5,6,8,10].find(n=>n*unit>=target))
  const top=high===low?high+2:Math.ceil(high/step)*step
  const bottom=high===low?low-2:Math.floor(low/step)*step
  const {width:w,height:h}=size
  const right=w-7, left=String(Math.max(Math.abs(top),Math.abs(bottom))).length*8+20
  const x=i=>left+(right-left)*i/last
  const y=n=>12+(top-n)*(h-108)/(top-bottom)
  const barMax=Math.max(1,...changes.map(Math.abs))
  const barScale=21/barMax
  const zero=h-52, barWidth=Math.max(1,Math.min(14,(right-left)/last*.6))

  const path=values=>values.map((v,i)=>(i?'L':'M')+x(i).toFixed(2)+' '+y(v).toFixed(2)).join('')
  let svg='<svg width="100%" height="100%" aria-hidden="true"><defs><linearGradient id="trendFade" x2="0" y2="1">'+
    '<stop stop-color="var(--blue)" stop-opacity=".17"/><stop offset="1" stop-color="var(--blue)" stop-opacity=".01"/>'+
    '</linearGradient></defs>'
  for(let i=0;i<=Math.round((top-bottom)/step);i++){
    const v=top-i*step
    svg+='<text x="'+(left-9)+'" y="'+(y(v)+4)+'" text-anchor="end">'+(other?signed(v):number.format(v))+'</text>'+
      '<path d="M'+left+' '+y(v)+'H'+right+'" stroke="var(--line)"/>'
  }
  svg+='<path d="M'+left+' '+y(line[0])+'H'+right+'" stroke="#8591a4" stroke-dasharray="2 4"/>'+
    '<path d="M'+left+' '+zero+'H'+right+'" stroke="#a8b1c1"/>'+
    '<text x="'+(left-9)+'" y="'+(zero-17)+'" text-anchor="end">'+signed(barMax)+'</text>'+
    '<text x="'+(left-9)+'" y="'+(zero+25)+'" text-anchor="end">'+signed(-barMax)+'</text>'
  for(let i=1;i<=last;i++){
    if(!changes[i]) continue
    const value=changes[i]*barScale
    svg+='<rect x="'+(x(i)-barWidth/2)+'" y="'+(zero-Math.max(value,0))+'" width="'+barWidth+'" height="'+Math.abs(value)+
      '" rx="1" fill="'+(value<0?'var(--red)':'var(--green)')+'"/>'
  }
  const ticks=Math.min(last,Math.max(1,Math.floor((right-left)/100)))
  for(let i=0;i<=ticks;i++){
    const j=Math.round(last*i/ticks)
    svg+='<text x="'+x(j)+'" y="'+(h-5)+'" text-anchor="'+(i===0?'start':i===ticks?'end':'middle')+'">'+short.format(rows[j].ms)+'</text>'
  }
  const primary=path(line)
  if(!other) svg+='<path d="'+primary+'V'+y(bottom)+'H'+left+'Z" fill="url(#trendFade)"/>'
  svg+='<path d="'+primary+'" fill="none" stroke="var(--blue)" stroke-width="2.5" stroke-linejoin="round"/>'
  if(other) svg+='<path d="'+path(comparison)+'" fill="none" stroke="#99400e" stroke-width="2.5" stroke-linejoin="round" stroke-dasharray="6 4"/>'
  plot.innerHTML=svg+'<g id="trendCursor"></g></svg>'
  plot.setAttribute('aria-valuemax',last)
  nearest=p=>Math.round((p-left)*last/(right-left))
  inspect=index=>{
    const i=position=Math.max(0,Math.min(index,last))
    const daily=i?signed(changes[i])+' pts that day':'Start of range'
    const main=other?signed(line[i])+' pts':number.format(raw[i])
    $('trendReadout').innerHTML='<time datetime="'+rows[i].date+'">'+long.format(rows[i].ms)+'</time>'+
      '<span class="trendKey">'+(other?names[code]+' ':'')+'<b>'+main+'</b></span>'+
      (other?'<span class="trendKey">'+names[other]+' <b>'+signed(comparison[i])+' pts</b></span>':'')+
      '<span class="'+tone(changes[i])+'">'+(other?names[code]+' · ':'')+daily+'</span>'
    plot.setAttribute('aria-valuenow',i)
    plot.setAttribute('aria-valuetext',long.format(rows[i].ms)+', '+names[code]+' '+main+', '+daily+
      (other?', '+names[other]+' '+signed(comparison[i])+' pts':''))
    $('trendCursor').innerHTML='<path d="M'+x(i)+' 7V'+(zero+23)+'" stroke="#78869c" stroke-dasharray="3 3"/>'+
      '<circle cx="'+x(i)+'" cy="'+y(line[i])+'" r="5" fill="var(--blue)" stroke="white" stroke-width="2"/>'+
      (other?'<circle cx="'+x(i)+'" cy="'+y(comparison[i])+'" r="5" fill="#99400e" stroke="white" stroke-width="2"/>':'')
  }
  inspect(position??last)
}

function select(sync=true){
  if(!historyDays) return
  if(peer.value===team.value) peer.value=''
  for(const opt of peer.options) opt.disabled=opt.value===team.value
  for(const b of periods) b.setAttribute('aria-pressed',b.dataset.period===period)
  const image=$('trendLogo')
  if(image.src!==logoURL(team.value)){
    image.hidden=false
    image.src=logoURL(team.value)
  }
  if(sync){
    const url=new URL(location.href)
    url.searchParams.set('team',team.value)
    url.searchParams.set('range',period)
    if(peer.value) url.searchParams.set('peer',peer.value)
    else url.searchParams.delete('peer')
    history.replaceState(history.state,'',url)
  }
  position=undefined
  showForecast()
  draw()
}

async function load(){
  requested=true
  const status=$('trendStatus')
  status.textContent='Loading team history…'
  try {
    const response=await fetch('trend.json',{cache:'no-cache'})
    if(!response.ok) throw new Error('Unavailable trend')
    const rows=parse(await response.json())
    if(![forecast.through,forecast.lastRegularGame].includes(rows.at(-1).date)) throw new Error('Mismatched issue dates')
    historyDays=rows
  } catch {
    status.innerHTML='We couldn’t load all the dates for this chart. <button>Retry history</button>'
    status.querySelector('button').onclick=load
    return
  }
  team.value=teams.includes(params.get('team'))?params.get('team'):
    forecast.teams.reduce((a,b)=>a[horizon].estimate>b[horizon].estimate?a:b).code
  if(teams.includes(params.get('peer'))) peer.value=params.get('peer')
  status.hidden=true
  $('trendBoard').hidden=false
  for(const b of periods) b.disabled=Number(b.dataset.period)>=historyDays.length
  if(periods.some(b=>b.disabled && b.dataset.period===period)) period='season'
  document.querySelectorAll('[data-trend-team]').forEach(b=>b.disabled=false)
  select(false)
}

document.addEventListener('courtline:forecast',({detail})=>{
  forecast=detail.daily
  horizon=detail.days
  $('trend').hidden=!forecast
  if(!forecast) return
  if(!requested) load()
  else if(historyDays) showForecast()
})
document.addEventListener('click',e=>{
  const b=e.target.closest('[data-trend-team]')
  if(!b||!historyDays) return
  team.value=b.dataset.trendTeam
  select()
  team.focus({preventScroll:true})
  $('trend').scrollIntoView({block:'start'})
})
peer.onchange=team.onchange=()=>select()
for(const b of periods) b.onclick=()=>{period=b.dataset.period; select()}
plot.onpointerdown=plot.onpointermove=e=>{
  if(!inspect||(!e.buttons&&e.pointerType==='touch')) return
  const i=nearest(e.offsetX)
  if(i!==position) inspect(i)
}
plot.onpointerleave=e=>{
  if(e.pointerType==='mouse' && document.activeElement!==plot) inspect?.(last)
}
plot.onkeydown=e=>{
  const actions={ArrowLeft:position-1,ArrowDown:position-1,ArrowRight:position+1,ArrowUp:position+1,
    PageDown:position-7,PageUp:position+7,Home:0,End:last,Escape:last}
  if(!inspect || !Object.hasOwn(actions,e.key)) return
  e.preventDefault()
  inspect(actions[e.key])
}
new ResizeObserver(([entry])=>{
  size=entry.contentRect
  draw()
}).observe(plot)
