import { price, calendar, spreadPrice } from './pricing.mjs'
import { names, logoURL } from './logos.mjs'
import { mountScanner } from './scan-view.mjs'

// Names stay in the accessibility tree even when a narrow table shows only logos.
document.addEventListener('error',event=>{
  if(event.target.matches?.('img.teamLogo')) event.target.hidden=true
},true)
function club(code) {
  if (!Object.hasOwn(names,code)) return 'Unknown team'
  return '<span class="club" title="'+names[code]+'" translate="no">'+
    '<img class="teamLogo" alt="" width="32" height="32" loading="lazy" decoding="async" referrerpolicy="no-referrer" src="'+logoURL(code)+'">'+
    '<span class="fullName">'+names[code]+'</span></span>'
}
function trendButton(code) {
  const board=$('#trendBoard')
  if (!board) return club(code)
  const unavailable=board.hidden?' disabled':''
  return '<button type="button" data-trend-team="'+code+'" aria-label="Chart '+names[code]+'"'+unavailable+'>'+club(code)+'</button>'
}
const $ = s => document.querySelector(s)
const $$ = s => [...document.querySelectorAll(s)]
const number = (n, digits=1) => n.toLocaleString('en-US', {maximumFractionDigits: digits})
const signed = (n, digits=1) => n.toLocaleString('en-US', {maximumFractionDigits: digits, signDisplay:'exceptZero'}).replace('-', '−')
const usd = n => n.toLocaleString('en-US',{style:'currency', currency:'USD',
  maximumFractionDigits: Math.abs(n) < 0.0001 ? 7 : 4})
const pct = n => number(n * 100) + '%'
const sign = n => n < 0 ? 'neg' : n > 0 ? 'pos' : ''
const day = text => Date.parse(text + 'T00:00:00Z') / 86400000
const label = (n, long=false) => new Date(n * 86400000).toLocaleDateString('en-US',
  {timeZone:'UTC', month:'short', day:'numeric', year:long ? 'numeric' : undefined})
const paper = $('#scenario')
const form = $('#quote')
const search = $('.search input')
let data, issued, daily, comparisons, team, sort = 'estimate', direction = -1, panel = 'games'
let rotation, depth, playerIssue, forwardScores, marketHistory, blendHistory, matchupHistory, optimizedHistory
let days = new URLSearchParams(location.search).get('forecast')==='28'?28:7
let lastScenario
let compareDaily=false
const onPages=location.hostname.endsWith('.pages.dev')
let automation='Checking cloud schedule…'
async function loadStatus(){
  if(!onPages)return
  try{
    const s=await snapshot('status.json')
    if(!s||typeof s.ok!=='boolean'||!Number.isFinite(Date.parse(s.at)))throw new Error()
    if(s.ok && s.forwardRmse){
      forwardScores=s.forwardRmse
      if($('#forwardResult'))showForwardScore()
    }
    const time=date=>new Date(date).toLocaleString('en-US',{month:'short',day:'numeric',
      hour:'numeric',minute:'2-digit',timeZone:'America/New_York',timeZoneName:'short'})
    const latest=(s.ok?'Last cloud run ':'Cloud run failed ')+time(s.at)+'. '
    automation=latest+(s.nextUtc===null?'Schedule ended.':
      Date.parse(s.nextUtc)<Date.now()-300000?'Next run overdue.':'Next run '+time(s.nextUtc)+'.')
  }catch{automation='Cloud schedule unavailable. Reload to check again.'}
  if($('#automation'))$('#automation').textContent=automation
}
const points = path => {
  let total = 0
  return path.map(row => ({x:day(row.date), y:total += row.move}))
}
const line = (p, x, y) => p.map((d,i) => (i ? 'L':'M')+x(d.x).toFixed(2)+' '+y(d.y).toFixed(2)).join(' ')

function spark(t) {
  const values = points(t.path)
  const low = Math.min(0,...values.map(p => p.y))
  const high = Math.max(0,...values.map(p => p.y))
  const first = values[0].x
  const x = n => 1 + 77*(n-first)/(day(data.through)-first || 1)
  const y = n => 24 - 22*(n-low)/(high-low || 1)
  return '<svg aria-hidden="true" width="80" height="26"><path d="M0 '+y(0)+'h80" stroke="#d1d7e3" stroke-dasharray="2 2"/>'+
    '<path d="'+line(values,x,y)+'" fill="none" stroke="#5273cd" stroke-width="1.6" stroke-linejoin="round"/></svg>'
}

function board() {
  const q = search.value.trim().toLowerCase()
  const filtered = data.teams.filter(t => (names[t.code]+' '+t.code).toLowerCase().includes(q))
  filtered.sort((a,b) => direction * (sort === 'name' ? names[a.code].localeCompare(names[b.code])
    : a[days].estimate - b[days].estimate))
  $('#count').textContent = filtered.length
  $('#empty').hidden = filtered.length > 0
  for (const b of $$('[data-sort]')) {
    b.parentNode.removeAttribute('aria-sort')
    if (b.dataset.sort === sort) b.parentNode.setAttribute('aria-sort', direction === 1 ? 'ascending':'descending')
  }
  $('#ranking').innerHTML = filtered.map(t => {
    const active = t === team
    return '<tr class="'+(active?'chosen':'')+'"><td><button data-team="'+t.code+'" aria-pressed="'+active+'">'+
      club(t.code)+'</button></td><td class="tiny">'+spark(t)+'</td>'+
      '<td class="'+sign(t[days].estimate)+'">'+signed(t[days].estimate)+'</td></tr>'
  }).join('')
}

function graph() {
  if (!data || $('#outlook').hidden) return
  const forecast = team[days]
  const width = $('#chart').clientWidth
  if (width < 120) return
  const height = width < 460 ? 213:250
  const left=52, right=width-14, floor=height-35
  const past = points(team.path), now = day(data.through), end = now + days
  let total = team.total
  const future = [{x:now,y:total}, ...forecast.fixtures.map(r=>({x:day(r.date),y:total+=r.change}))]
  if (future.at(-1).x < end) future.push({x:end,y:total})
  const lower = team.total + forecast.low, upper = team.total + forecast.high
  const curve = [...past,...future].map(p => p.y)
  const min = Math.min(0,...curve,lower), max = Math.max(0,...curve,upper)
  const step = [25,50,100,200,250,400,500,750,1000,1500,2000,3000].find(s=>(max-min)/s<=4.4) || 5000
  const low = Math.floor(min/step)*step, high = Math.ceil(max/step)*step || (low===0 ? step:0)
  const x = n => left + (right-left)*(n-past[0].x)/(end-past[0].x)
  const y = n => 13 + (floor-13)*(high-n)/(high-low)
  let svg = '<svg role="img" aria-label="Cumulative game points through '+label(now)+' and estimated path to '+
    signed(total)+' by '+label(end)+'. Exact values in History and Schedule." viewBox="0 0 '+width+' '+height+'">'
  for(let n=low;n<=high;n+=step) {
    svg += '<path d="M'+left+' '+y(n)+'H'+right+'" stroke="'+(n===0?'#acb6c7':'#e4e8f0')+'"/>'+
      '<text x="'+(left-9)+'" y="'+(y(n)+4)+'" text-anchor="end">'+number(n)+'</text>'
  }
  const ticks=width<420?3:5
  for(let i=0;i<ticks;i++) {
    const n = Math.round(past[0].x+(end-past[0].x)*i/(ticks-1))
    svg+='<text x="'+x(n)+'" y="'+(height-9)+'" text-anchor="'+(i===ticks-1?'end':i===0?'start':'middle')+'">'+label(n)+'</text>'
  }
  svg += '<path d="M'+x(now)+' 10V'+floor+'" stroke="#8494ac" stroke-dasharray="3 4"/>'+
    '<path d="M'+right+' '+y(upper)+'V'+y(lower)+'m-6 0h12M'+(right-6)+' '+y(upper)+'h12" stroke="#7189c8" stroke-width="2" fill="none"/>'+
    '<g stroke="#234ede" stroke-width="2.6" fill="none" stroke-linecap="round" stroke-linejoin="round">'+
    '<path d="'+line([...past,future[0]],x,y)+'"/><path d="'+line(future,x,y)+'" stroke-dasharray="5 5"/></g>'+
    '<circle cx="'+x(now)+'" cy="'+y(team.total)+'" r="4.5" stroke="#fff" stroke-width="2" fill="#234ede"/>'+
    '<circle cx="'+right+'" cy="'+y(total)+'" r="4" stroke="#234ede" stroke-width="2" fill="white"/></svg>'
  $('#chart').innerHTML = svg
}

function table(headers,rows) {
  return '<table><thead><tr>'+headers.map(h=>'<th scope="col">'+h+'</th>').join('')+
    '</tr></thead><tbody>'+rows.map(row=>'<tr>'+row.map(cell=>'<td>'+cell+'</td>').join('')+'</tr>').join('')+'</tbody></table>'
}
function inspect() {
  for(const b of $$('[data-panel]')) b.setAttribute('aria-pressed',b.dataset.panel===panel)
  const p = team[days], report=data.reports[days]
  let body, info
  if(panel==='games') {
    body = p.fixtures.length ? table(['Date','Opponent','Site','Change'],
      p.fixtures.map(g=>[label(day(g.date)), club(g.opp), ['Away','Neutral','Home'][g.venue+1],signed(g.change)]))
      : '<p class="noGames">No scheduled games in this window.</p>'
    info = 'Projected game points, rounded separately. The vertical bar indicates the estimated range for the end of the window.'
  } else if(panel==='drivers') {
    body = table(['Component','Per game','Season pts'],Object.entries(team.drivers)
      .map(([k,v])=>[k,signed(v/team.path.length),signed(v)]))
    info = 'Regular-season contributions over '+team.path.length+' games. Scoring reflects twice the final margin. <a href="/research.html">Read about volatility</a>'
  } else if(panel==='history') {
    const path=points(team.path)
    body = table(['Date','Opponent','Change','Total'],team.path.map((g,i)=>
      [label(day(g.date)),club(g.opp),signed(g.move),signed(path[i].y)]).reverse())
    info = 'Season sum begins at zero. Per-game standard deviation is '+number(team.sd)+' points.'
  } else {
    body = table(['Model','Change','Test RMSE'],report.models.map(m=>[
      m.name+(m.name===report.selected?' · selected':''),signed(p.models[m.name]),number(m.rmse)]))
    info = 'Test RMSE measures league-wide error in points. For '+names[team.code]+', mean absolute error was '+number(p.mae)+' across '+report.blocks+' blocks. <a href="#backtest">View backtest</a>'
  }
  $('#panel').innerHTML = body+'<p class="note">'+info+'</p>'
}

function detail(){
  const p=team[days]
  $('#teamName').innerHTML=club(team.code)
  $('#meta').textContent=p.fixtures.length+' games  ·  '+label(day(data.start))+' – '+label(day(data.through)+days,true)
  $('#stats').innerHTML='<div><small>Projected change</small><strong class="'+sign(p.estimate)+'">'+signed(p.estimate)+' <span>pts</span></strong></div>'+
    '<div><small>Estimated 80% range</small><strong>'+signed(p.low,0)+' to '+signed(p.high,0)+'</strong></div>'+
    '<div><small>Season to date</small><strong>'+signed(team.total)+'</strong></div>'
  graph()
  inspect()
}

function robustness(report) {
  const rows = comparisons?.filter(r=>r.days===days)
  if (rows?.length!==4 || !rows.every(r=>['Flat','Form','Adjusted','Drift'].includes(r.baseline) &&
    r.blocks===report.blocks && [r.rmse,r.wins,r.minGain,r.maxGain].every(Number.isFinite))) return ''
  const detail=rows.find(r=>r.baseline==='Adjusted')?.influence
  let sensitivity=''
  if (detail?.dates?.length===report.blocks && detail.teams?.length===30 &&
      detail.teams.every(t=>Object.hasOwn(names,t.code)&&Number.isFinite(t.difference)) &&
      detail.dates.every(t=>Number.isFinite(day(t.start))&&[t.gainWithout,t.difference].every(Number.isFinite)) &&
      Number.isFinite(detail.medianMse) && detail.resampled?.length===2 && detail.resampled.every(Number.isFinite)) {
    const [lo,hi]=detail.resampled
    const strongest=detail.dates.reduce((a,b)=>Math.abs(a.difference)>Math.abs(b.difference)?a:b)
    sensitivity='<details id="influence"><summary>Which dates and teams drive the result?</summary>'+
      '<p>We square each miss so big mistakes count more. MSE is the average of those squared misses. Subtract Paired’s MSE from Adjusted’s. A positive gap means Paired did better. The middle block when we sort by gap has a difference of '+
      signed(detail.medianMse,0)+' points². The largest absolute gap starts '+label(day(strongest.start),true)+'.</p>'+
      '<p>We repeatedly drew pairs of neighboring blocks, allowing repeats. The middle 95% of the average gaps ran from '+signed(lo,0)+' to '+signed(hi,0)+
      ' points². Either model could come out ahead. We only have one season to draw from.</p>'+
      '<p>The last column compares the remaining blocks in ordinary points. A negative value favors Adjusted.</p>'+
      table(['Block start','MSE gap','RMSE gain if omitted'],detail.dates.map(r=>[
        label(day(r.start),true),signed(r.difference,0),signed(r.gainWithout,2)]))+
      '<p>Average squared error gap for each team across all '+report.blocks+' blocks, largest absolute differences first.</p>'+
      table(['Team','MSE gap (pts²)'],[...detail.teams].sort((a,b)=>Math.abs(b.difference)-Math.abs(a.difference))
      .map(t=>[club(t.code),signed(t.difference,0)]))+'</details>'
  }
  return '<div><h3>What if we compare with a different model?</h3>'+
    '<p>Drift starts with the league average per game, giving recent games more weight. It multiplies that by the number of games each team plays. Paired gets a win each time it makes smaller errors across all 30 teams for a whole block.</p></div>'+
    '<div class="scroll" tabindex="0" role="region" aria-label="Paired compared with alternative forecasts">'+
    table(['Baseline','Test RMSE','Paired wins','Gain omitting one block'],
      rows.map(r=>[r.baseline,number(r.rmse,2),r.wins+' / '+r.blocks,signed(r.minGain,2)+' to '+signed(r.maxGain,2)]))+
    '</div><div><p>Gain is baseline RMSE minus Paired RMSE in points. The range shows what happens when each block is left out in turn. '+
    (days===28?'<strong>Leave out the 28 days starting March 10, 2026 and Adjusted wins by 2.43 points.</strong> ':'')+
    'We tried this after the original test. The range only describes what happened that season.</p></div>'+sensitivity
}

function depthPanel(report) {
  const r=depth?.[days], m=r?.models, minutes=r?.minutes
  const labels={Rotation:'Original Rotation',Depth:'Depth',Roster:'Roster change only',
    NoMoves:'Without roster updates',NoHealth:'Without reports',Blend:'Selected mix'}
  const validRows=(rows,n)=>Array.isArray(rows)&&rows.length===n&&rows.every(p=>
    [p?.Depth,p?.Rotation,p?.Paired,p?.minutes?.missOld,p?.minutes?.missNew,day(p?.start),day(p?.end)].every(Number.isFinite))
  if(r?.n!==report.n || r.blocks!==report.blocks || !validRows(r.phases,3)||!validRows(r.periods,6)||
    !Object.keys(labels).every(k=>[m?.[k]?.validation,m?.[k]?.rmse,m?.[k]?.mae].every(Number.isFinite))||
    ![minutes?.missOld,minutes?.missNew,minutes?.overOld,minutes?.overNew,r.depthWeight,r.wins,
      r.trade?.n,r.trade?.Depth,r.trade?.Rotation].every(Number.isFinite))
    return '<div class="paper wide"><div><h2>Roster test unavailable</h2><p>The earlier comparisons are below.</p></div></div>'
  const gains=r.periods.map(p=>p.Rotation-p.Depth)
  const scale=Math.max(...gains.map(Math.abs),1)
  const gain=m.Rotation.rmse-m.Depth.rmse
  const chart=r.periods.map((p,i)=>{
    const width=100*Math.abs(gains[i])/scale
    return '<tr><td>'+label(day(p.start))+'</td><td><svg width="100%" height="16" viewBox="0 0 200 16" preserveAspectRatio="none" aria-hidden="true">'+
      '<rect x="'+(gains[i]>=0?100:100-width)+'" y="2" width="'+width+'" height="12" rx="2" fill="'+(gains[i]>=0?'var(--blue)':'#a75126')+'"/>'+
      '<path d="M100 0V16" stroke="#707e96"/></svg></td><td>'+signed(gains[i],2)+'</td></tr>'
  }).join('')
  return '<div class="paper" id="depth"><div><h2>Who gets the minutes?</h2>'+
    '<p>Depth updates Rotation with opening rosters, trades and signings. It uses past lineups and injury reports to estimate who plays and how many minutes they get.</p>'+
    '<p><strong>Misplaced minutes went from '+number(minutes.missOld)+' to '+number(minutes.missNew)+' per team per game.</strong> If we gave one player 10 minutes that a teammate actually played, that counts as 10 misplaced minutes.</p>'+
    '<p>Compared with Rotation in 2025–26, '+days+'-day forecast error '+(gain>0?'fell by ':gain<0?'rose by ':'changed by ')+
    pct(Math.abs(gain)/m.Rotation.rmse)+'. Lower RMSE means smaller misses in index points.</p></div>'+
    '<div class="scroll" id="depthModels">'+table(['Model','Validation RMSE','Test RMSE','Test MAE'],
      Object.entries(labels).map(([k,title])=>[title,number(m[k].validation,2),number(m[k].rmse,2),number(m[k].mae,2)]))+'</div>'+
    '<details><summary>How did we compare these forecasts?</summary>'+
    '<p>The roster row keeps Rotation’s minutes rule and carries roles to a new club. The next two rows retrain Depth while leaving out one source. The 2024–25 season picked '+(r.depthWeight===1?'Depth alone':pct(r.depthWeight)+' Depth and '+pct(1-r.depthWeight)+' Rotation')+'.</p>'+
    '<p>Minutes assigned to players who never appeared went from '+number(minutes.overOld)+' to '+number(minutes.overNew)+'. We already knew the test season when we built Depth. The scanner still uses Paired.</p></details></div>'+
    '<div class="paper" id="depthCheck"><div><h2>Did it work all season?</h2>'+
    '<p>Depth beat Rotation in '+r.wins+' of '+r.blocks+' forecast periods. Each bar covers four weeks. Right means Depth missed by fewer points. Left means Rotation did better.</p>'+
    '<table aria-label="Reduction in RMSE versus Rotation in each 28-day span"><thead><tr><th>Start</th><th>Change</th><th>Points saved</th></tr></thead><tbody>'+chart+'</tbody></table>'+
    '<p>Depth had lower error than both Rotation and Paired in <strong>'+r.phases.filter(p=>p.Depth<Math.min(p.Rotation,p.Paired)).length+
    ' of 3</strong> eight-week stretches. Trading returns remain unknown.</p></div>'+
    '<details><summary>When did the minutes improve?</summary>'+
    '<p>Depth misplaced fewer minutes in '+r.periods.filter(p=>p.minutes.missNew<p.minutes.missOld).length+
    ' of 6 stretches. The biggest improvement came in the opening four weeks. <a href="/research.html#depthStudy">Read about the test</a>.</p>'+
    table(['Start','Rotation','Depth'],r.periods.map(p=>[label(day(p.start)),number(p.minutes.missOld,2),number(p.minutes.missNew,2)]))+'</details>'+
    '<details><summary>Index errors by phase and after trades</summary>'+table(['Phase','Paired','Rotation','Depth'],
      r.phases.map((p,i)=>[['Early','Middle','Late'][i],number(p.Paired,2),number(p.Rotation,2),number(p.Depth,2)]))+
    '<p>In '+r.trade.n+' team forecasts, the team had traded a player in or out in the previous 28 days. RMSE was '+
    number(r.trade.Rotation,2)+' for Rotation and '+number(r.trade.Depth,2)+' for Depth. Most of these forecasts came just after the trade deadline.</p></details></div>'
}

function rotationPanel(report) {
  const r=rotation?.[days], s=r?.sensitivity, m=r?.models
  const labels={Paired:'Paired',Adjusted:'Adjusted',Rotation:'Rotation',
    Half:'Half Paired, half Rotation',NoReports:'Without reports',NoMatchup:'Without matchup terms'}
  const teams=Object.keys(names)
  const unavailable='<div class="paper wide"><div><h2>Player model</h2><p>The comparison is unavailable. <a href="/research.html#rotation">Read the results</a>.</p></div></div>'
  if(r?.n!==report.n || r.blocks!==report.blocks || r.weights?.Rotation!==1 ||
     !Object.keys(labels).every(k=>[m?.[k]?.validation,m?.[k]?.rmse,m?.[k]?.mae].every(Number.isFinite)) ||
     ![r.wins,r.coverage?.games,r.coverage?.changed,s?.finalShare,s?.earlierRmse?.[0],s?.earlierRmse?.[1],
       s?.pairAccuracy?.Rotation,s?.pairAccuracy?.Paired].every(Number.isFinite) ||
     !teams.every(k=>[s?.teams?.[k]?.[0],s?.teams?.[k]?.[1]].every(Number.isFinite)))return unavailable
  const improved=teams.filter(k=>s.teams[k][1]<s.teams[k][0]).length
  return '<div class="paper"><div id="rotation"><h2>Did player data improve the forecast?</h2>'+
    '<p><strong>Rotation cut '+days+'-day RMSE by '+pct(1-m.Rotation.rmse/m.Paired.rmse)+'.</strong> It beat Paired in '+r.wins+' of '+r.blocks+' periods in 2025–26. We’d already seen that season when we designed this test.</p>'+
    '<p>Rotation estimates minutes from past lineups, checks injury reports and compares the players on each side. We tried 15 ways to combine the three models. The 2024–25 results picked Rotation alone.</p>'+
    '<p>Read down the Test RMSE column. Smaller numbers mean fewer points missed, with extra weight on big misses.</p></div>'+
    '<div class="scroll" id="rotationModels" tabindex="0" role="region" aria-label="Player model comparison">'+
    table(['Forecast','Validation RMSE','Test RMSE','Test MAE'],Object.entries(labels).map(([k,name])=>
      [name,number(m[k].validation,2),number(m[k].rmse,2),number(m[k].mae,2)]))+'</div>'+
    '<p><a href="/research.html#persistence">Should we mix the models?</a> Giving Rotation more weight when the models disagreed twice in a row missed our target at both horizons.</p>'+
    '<details id="rotationTeams"><summary>Rotation made smaller errors for '+improved+' of 30 teams</summary>'+
    '<p>Compare RMSE in index points. Each team has only '+r.blocks+' results, so a single big miss can change the order.</p>'+
    '<div class="scroll" role="region" tabindex="0" aria-label="Test error by team">'+
    table(['Team','Paired','Rotation'],teams.sort((a,b)=>names[a].localeCompare(names[b])).map(code=>
      [club(code),number(s.teams[code][0],2),number(s.teams[code][1],2)]))+'</div></details></div>'+
    '<div class="paper"><div><h2>One stretch made a big difference</h2>'+
    '<p>March 10 through April 6 accounted for '+pct(s.finalShare)+' of the drop in squared error. Leave out those four weeks and the RMSE advantage falls to '+pct(1-s.earlierRmse[1]/s.earlierRmse[0]) +'.</p>'+
    '<p><strong>Injury reports</strong> changed the minutes we expected in '+number(r.coverage.changed,0)+' of '+number(r.coverage.games,0)+' team appearances. We counted each side of a game separately. The last two rows show how Rotation did when retrained without reports or matchup terms. <a href="/research.html#availability">See what happened when we skipped just the morning report.</a></p>'+
    '<p><strong>Which team gained more points?</strong> We compared every pair of teams and skipped ties in the results. Rotation got the order right '+pct(s.pairAccuracy.Rotation)+' of the time. Paired got '+pct(s.pairAccuracy.Paired)+'. Neither score tells us what a contract cost.</p>'+
    '<p>Paired still powers the scanner. <a href="#forward">Compare both models on new games</a>.</p></div></div>'
}

const marketModels=['Paired','Market','DARKO','Mix']
const morningModels=[...marketModels,'Rotation','Persistence']
const replayModels=[...morningModels,'Flat','Form','Adjusted','Drift','NoReports','NoMatchup','Team',
  'Selected','Half','Depth','NoMoves','NoHealth','Roster','Blend','RotationSilent','PersistenceSilent']
const playerModels=['Rotation','Depth','NoMoves']
const combos=playerModels.flatMap(m=>[m+'Half',m+'Splice'])
const inputs=['Market',...playerModels]
const additions=['Matchup','Fixed','EqualSplice']
const blendModels=['Market','Paired','Persistence',...playerModels,...combos,...additions]
const priorModels=[...replayModels,...combos]
const modelLabel=m=>({WalkForward:'Walk-forward',Fixed:'Fixed 75%',EqualSplice:'Equal splice'}[m]??
  (combos.includes(m)?m.replace('Half',' 50/50').replace('Splice',' splice'):m))
const blendGuide='<strong>50/50</strong> averages the two full forecasts. <strong>Splice</strong> uses Market for the first game and a player model for the rest.'
const matchupGuide='Matchup gives Market more say when the odds favor one team strongly. The player models closest to Market get more of what’s left. For later games, all three player models get an equal say.'
const count=v=>Number.isSafeInteger(v)&&v>=0
function validScores(scores,required=marketModels){
  return Object.keys(scores??{}).length===required.length && required.every(m=>
    [scores[m]?.rmse,scores[m]?.mae].every(v=>Number.isFinite(v)&&v>=0))
}

function validWeights(w){
  return inputs.every(m=>Number.isFinite(w?.[m]) && w[m]>=0 && w[m]<=1) &&
    w.Market>=.5 && Math.abs(inputs.reduce((sum,m)=>sum+w[m],0)-1)<1e-8
}

function rank(scores,m){
  return 1+Object.values(scores).filter(s=>s.rmse<scores[m].rmse).length
}

function rankedScores(scores,showRank=false){
  return table([...(showRank?['Rank']:[]),'Model','RMSE','MAE'],Object.entries(scores).sort((a,b)=>a[1].rmse-b[1].rmse)
    .map(([m,s])=>[...(showRank?[rank(scores,m)]:[]),m==='WalkForward'?'<strong class="matchLabel">Walk-forward</strong>':modelLabel(m),
      s.rmse.toFixed(2),s.mae.toFixed(2)]))
}

// A partial publication must not mix ranks from different samples.
function matchedReplay(s,ref,required){
  return count(s?.games) && count(s.dates) && s.dates>0 && s.dates<=s.games &&
    count(s.eligible) && s.games<=s.eligible && validScores(s.models,required) &&
    (!ref || (s.games===ref.games && s.eligible===ref.eligible && s.dates===ref.dates &&
      Object.keys(ref.models).every(m=>['rmse','mae'].every(k=>Math.abs(s.models[m][k]-ref.models[m][k])<1e-6))))
}

function verifiedStudy(study,ref,required){
  const s=study?.[days]
  if(!ref || !matchedReplay(s,ref,required))return
  if(days===7 && (!matchedReplay(s.december,ref.december,required) ||
     !matchedReplay(s.november,ref.november,required) || s.november.dates+s.december.dates>s.dates ||
     s.november.games+s.december.games>s.games))return
  return s
}

function bestModel(s,models){
  return models.reduce((a,b)=>s.models[a].rmse<=s.models[b].rmse?a:b)
}

function weightExample(example){
  if(!validWeights(example?.weights) || !Array.isArray(example.teams) || example.teams.length!==2 ||
    !example.teams.every(t=>Object.hasOwn(names,t)) || example.teams[0]===example.teams[1] ||
    !Number.isFinite(day(example.start)) || !Array.isArray(example.estimates) ||
    example.estimates.length!==2 || !example.estimates.every(Number.isFinite))return '<p>Example unavailable.</p>'
  const {weights,teams,estimates,start}=example
  const bars=inputs.map((m,i)=>'<rect x="0" y="'+(i*10)+'" width="'+(100*weights[m])+'" height="6" rx="1"/>')
  return '<section id="matchupWeights"><h3>First-game weights <span>'+label(day(start),true)+'</span></h3>'+
    '<div class="weightTeams">'+teams.map((t,i)=>'<div>'+club(t)+'<b>'+signed(estimates[i])+'</b></div>').join('')+'</div>'+
    '<p>Forecast change over '+days+' days in index points. Both teams get the same first-game weights, shown rounded.</p>'+
    '<div class="weights"><div>'+inputs.map(m=>'<span>'+m+'</span>').join('')+'</div>'+
    '<svg aria-hidden="true" viewBox="0 -2 100 40" preserveAspectRatio="none">'+bars.join('')+'</svg>'+
    '<div>'+inputs.map(m=>'<b>'+pct(weights[m])+'</b>').join('')+'</div></div></section>'
}

function matchupSummary(s){
  const leader=bestModel(s,priorModels),m=s.models
  const ordered=Object.keys(m).sort((a,b)=>m[a].rmse-m[b].rmse)
  return '<section id="matchupSummary" aria-live="polite"><p class="kicker">'+days+' days · Exploratory replay</p>'+
    '<h2>'+modelLabel(ordered[0])+' led. Matchup ranked '+rank(m,'Matchup')+' of '+ordered.length+'.</h2>'+
    '<p>RMSE in index points · Lower is better</p>'+
    '<dl class="scoreLine">'+[leader,'Matchup','Fixed'].map(k=>'<div><dt>'+modelLabel(k)+'</dt><dd>'+
      m[k].rmse.toFixed(2)+'</dd></div>').join('')+'</dl>'+
    '<p><strong>'+modelLabel(ordered[1])+'</strong> came second at '+m[ordered[1]].rmse.toFixed(2)+'. '+
    'Matchup changes the weight of the odds for each opening game. Fixed 75% keeps it at three quarters.</p></section>'
}

const tailModels=[...playerModels.map(p=>p+'Splice'),'EqualSplice']
const optimizedAlias=()=>days===7?'RotationSplice':'NoMovesSplice'
function validFit(f){
  return [f?.rmse,f?.mae].every(v=>Number.isFinite(v)&&v>=0) &&
    playerModels.every(p=>Number.isFinite(f.weights?.[p]) && f.weights[p]>=0) &&
    Math.abs(playerModels.reduce((sum,p)=>sum+f.weights[p],0)-1)<1e-9
}

function optimizedStudy(ref){
  const s=verifiedStudy(optimizedHistory,ref,[...priorModels,...additions,'WalkForward'])
  if(!s || !validFit(s.fit) || !count(s.trainedGames) || s.trainedGames>s.games)return
  const {alias,weights,rmse,mae}=s.fit
  if(alias!==optimizedAlias() || !playerModels.every(p=>weights[p]===Number(p+'Splice'===alias)) ||
     rmse!==s.models[alias].rmse || mae!==s.models[alias].mae ||
     (days===7 && !validFit(s.december.locked)))return
  return s
}

function cutoffHistory(a){
  const t=a?.tuesday?.all,c=a?.calendar
  if(a?.frozen!==optimizedAlias() || !validScores(t?.scores,['Uncut','Frozen','EqualSplice','Paired','Flat']) ||
      !validScores(c?.fallback,['Paired',...tailModels]) ||
      ![t.flips,t.eligible,c.starts,c.games,c.eligible].every(count) || t.flips>2*t.eligible || c.games>c.eligible)
    return '<p>Calendar comparison unavailable.</p>'
  return '<section id="cutHistory"><h3>What if the contract ends Tuesday?</h3>'+
    '<p>We grade both guesses against games before the '+(days===7?'first':'fourth')+' Tuesday. '+
    'Cutting out later games reversed '+t.flips+' of '+2*t.eligible+' team forecasts.</p>'+
    '<dl class="scoreLine">'+[['Uncut','Full window'],['Frozen','Cut to Tuesday'],['EqualSplice','Equal, cut']].map(([k,label])=>
      '<div><dt>'+label+'</dt><dd>'+t.scores[k].rmse.toFixed(2)+'</dd></div>').join('')+'</dl>'+
    '<p>Lower RMSE is better. These starts overlap. If pregame inputs were missing, both sides used Paired. '+
    'The dates are examples. We can’t verify a listing or final price.</p>'+
    '<h3>What if we only start every '+days+' days?</h3><p>'+c.games+' of '+c.eligible+' games had all inputs across '+
    c.starts+(c.starts===1?' start. One start can’t show consistency.':' starts.')+
    ' For the full window, including Paired for gaps, '+modelLabel(a.frozen)+' scored '+c.fallback[a.frozen].rmse.toFixed(2)+
    ' against '+c.fallback.EqualSplice.rmse.toFixed(2)+' for equal shares. All past outcomes have been seen.</p></section>'
}

function calendarView(a,daily){
  const t=a?.tuesday,g=a?.gaps,c=a?.concentration
  const valid=x=>Number.isFinite(x)&&x>=0
  if(!t || !g || a.alias!==optimizedAlias() || ![a.origins,a.emptyDays,a.missedDays,a.scheduled,a.matched,
      a.missed,a.pending,a.blocks,a.blocked,a.scored,a.fallback,g.noCheck,g.noPair,g.incomplete,
      t.rows,t.matched,t.flips,t.blocked].every(count) || a.emptyDays+a.missedDays+a.blocks+a.blocked>a.origins ||
      a.matched+a.missed+a.pending!==a.scheduled || g.noCheck+g.noPair+g.incomplete!==a.missed ||
      a.scored>a.matched || a.fallback>a.missed || t.flips>t.rows || t.rows%2 || t.rows>2*(a.scored+a.fallback) ||
      (t.rows?!['rolling','aligned','paired','equal','flat'].every(k=>valid(t.rmse?.[k])):t.rmse!==null) ||
      (a.scored+a.fallback?!validScores(a.full,['Paired',...tailModels]) ||
        !valid(a.full[a.alias].worst):a.full!==null))
    return '<p class="ahead">Calendar totals unavailable. Check again after the next issue.</p>'
  const m=t.rmse,details=c && count(c.checks) && count(c.robust) && c.robust<=c.checks?
    '<p>After removing one team’s opening games at a time, the frozen rule beat equal shares in '+
    c.robust+' of '+c.checks+' checks on matched games.'+
    (count(c.dates)&&count(c.robustDates)?' Removing one start at a time, it won '+c.robustDates+' of '+c.dates+'.':'')+'</p>':''
  return '<section class="ahead"><h3>'+(daily?'All starts · overlapping games':'Fixed Monday starts · every '+days+' days')+'</h3>'+
    '<p><strong>'+a.matched+' of '+a.scheduled+' games</strong> had both forecasts. '+a.pending+' awaiting checks. '+
    'Missing inputs leave both teams on Paired. '+g.noCheck+' missed checks · '+g.noPair+' missing odds pairs · '+g.incomplete+' incomplete model sets.</p>'+
    '<p>'+a.origins+' dates · '+a.emptyDays+' without games · '+a.missedDays+' missed mornings with unknown schedules · '+
    a.blocked+' overdue · '+a.blocks+' graded.</p>'+
    (a.full?'<p>Graded '+a.scored+' matched games and '+a.fallback+' with Paired filling gaps. '+
      'Full-window RMSE was '+a.full[a.alias].rmse.toFixed(2)+' for '+modelLabel(a.alias)+', '+
      a.full.EqualSplice.rmse.toFixed(2)+' for equal shares and '+a.full.Paired.rmse.toFixed(2)+' for Paired. '+
      'The frozen rule’s biggest miss was '+a.full[a.alias].worst.toFixed(2)+' points.</p>': '<p>Waiting for full windows to close.</p>')+
    details+'<p><strong>Tuesday scenario</strong> '+(t.rows?
      'Trimming to the '+(days===7?'first':'fourth')+' Tuesday changed direction in '+t.flips+' of '+t.rows+' team forecasts. '+
      'RMSE went from '+m.rolling.toFixed(2)+' to '+m.aligned.toFixed(2)+'. Equal shares scored '+m.equal.toFixed(2)+
      ', Paired '+m.paired.toFixed(2)+' and zero change '+m.flat.toFixed(2)+'.':'No scores yet.')+
    (!daily && days===7?' Only Monday’s opener counts here, so the player weights can’t change this result.':'')+
    (t.blocked?' '+t.blocked+' dates lack cutoff evidence.':'')+'</p></section>'
}

function optimizedSummary(s){
  const {fit,models,trainedGames,games}=s
  const metric=m=>models[m].rmse.toFixed(2)
  const locked=s.december?.locked
  return '<section id="optimizedSummary" aria-live="polite"><p class="kicker">'+days+' days · Historical fit</p>'+
    '<h2>Market for game one. '+fit.alias.replace('Splice','')+' for the rest.</h2>'+
    '<p>Mixing the player models didn’t beat '+modelLabel(fit.alias)+'. The best fit repeated it exactly.</p>'+
    '<dl class="scoreLine">'+playerModels.map(p=>'<div><dt>'+p+'</dt><dd>'+pct(fit.weights[p])+'</dd></div>').join('')+'</dl>'+
    '<h3>Could we have picked those weights earlier?</h3>'+
    '<p>Walk-forward uses only finished windows to choose the weights. Until one closes, it gives the three player models equal shares.</p>'+
    '<p><strong>RMSE · Lower is better</strong> in index points</p>'+
    '<dl class="scoreLine">'+[fit.alias,'WalkForward','EqualSplice'].map(k=>'<div><dt>'+modelLabel(k)+'</dt><dd>'+metric(k)+'</dd></div>').join('')+'</dl>'+
    (locked?'<p>Earlier results were available for '+trainedGames+' of '+games+' games. The first '+(games-trainedGames)+' used equal weights.</p>'+
      '<p>After windows starting through November 24 closed, the fitted shares were '+playerModels.map(p=>pct(locked.weights[p])+' '+p).join(', ')+
      '. On December starts they scored '+locked.rmse.toFixed(2)+' versus '+s.december.models.EqualSplice.rmse.toFixed(2)+' for equal shares.</p>':
      '<p><strong>No earlier window had closed.</strong> Walk-forward used equal shares every time. Only new games can test the fitted weights.</p>')+
    cutoffHistory(s.audit)+'<p><a href="/audit.html">Can these forecasts make money?</a></p></section>'
}

function optimizedForward(w){
  const o=w.optimized,all=w.blends
  if(!o || o.alias!==optimizedAlias() || !count(o.scored) || o.scored%2 || o.scored>all.scored ||
     !count(o.reserved) || !count(o.blocked) || o.blocks+o.blocked>o.reserved ||
     !count(o.blocks) || o.blocks*2>o.scored || Boolean(o.blocks)!==Boolean(o.scored) ||
     typeof o.selected!=='boolean' || (o.scored?!validScores(o.results,tailModels):o.results!==null))
    return '<p class="ahead">Separate window check unavailable. Reload to check again.</p>'
  return '<section id="optimizedForward"><div class="ahead"><h3>Frozen weights · '+days+' days</h3>'+
    '<p>Market covers game one. '+o.alias.replace('Splice','')+' covers every later game. Follow the <strong>'+
      modelLabel(o.alias)+'</strong> row in the full comparison below.</p>'+
    '<p>We also set aside windows at least '+days+' days apart so the same games can’t count twice. '+
    (o.selected?'This start is included. ':'This start hasn’t been selected. ')+
    '</p><p>'+o.reserved+' reserved · '+o.blocks+' scored · '+o.blocked+' blocked · '+o.scored+' team forecasts scored.</p>'+
    (o.scored?'<p>Errors for these windows only, in index points. Lower is better.</p>':
      '<p>Waiting for the first complete window.</p>')+'</div>'+
    (o.scored?rankedScores(o.results,true):'')+'</section>'
}

function marketPanel(){
  const r=marketHistory?.[days]
  if(!matchedReplay(r,null,replayModels) || (days===7 && (!matchedReplay(r.december,null,replayModels) ||
     r.december.games>r.games || r.december.dates>r.dates)) || (days===28 && r.december!==null))
    return '<div class="paper wide"><div><h2>Market replay unavailable</h2><p><a href="/research.html#market">How the comparison works</a></p></div></div>'
  const b=verifiedStudy(blendHistory,r,priorModels)
  const result=verifiedStudy(matchupHistory,b,[...priorModels,...additions])
  const optimized=optimizedStudy(result)
  const report=optimized??result??b??r,dec=report.december
  const subset=(title,s)=>'<details class="wide period"><summary>'+title+' · '+2*s.games+' team forecasts</summary>'+
    '<p>'+s.games+' of '+s.eligible+' games across '+s.dates+' start dates.</p>'+rankedScores(s.models,true)+'</details>'
  const check=result?.leaveWeekOut
  const sensitivity=count(check?.checks) && check.checks>0 && [check.beatLeader,check.beatFixed].every(v=>count(v)&&v<=check.checks)?
    '<p>We left out seven consecutive start dates at a time. Matchup beat '+modelLabel(bestModel(result,priorModels))+
    ' in '+check.beatLeader+' of '+check.checks+' checks and Fixed 75% in '+check.beatFixed+'. These checks overlap.</p>':''
  return '<div class="paper wide" id="marketReplay"><div class="comparison">'+
    (optimized?optimizedSummary(optimized):result?'<p>Weight comparison unavailable. Showing the previous replay.</p>'+matchupSummary(result):'<h2>'+(b?'Matchup replay unavailable':'Combined replay unavailable')+'</h2><p>Showing the last verified comparison.</p>')+
    '<p><strong>'+r.games+' of '+r.eligible+' games</strong> had saved odds and a DARKO forecast. Both teams count. The '+r.dates+' start dates have overlapping windows.</p>'+
    '<p>'+(dec?'On December starts, '+modelLabel(bestModel(dec,Object.keys(dec.models)))+' led'+
      (result?' and Matchup scored '+dec.models.Matchup.rmse.toFixed(2)+' RMSE':'')+'.':
      'No full 28-day window starting in December had closed. All starts fell in November, the month used to set Market’s scale.')+'</p>'+
    '<p><a href="#forward">Follow new games</a> · <a href="/research.html#market">How the replay works</a></p>'+
    '</div>'+
    '<div class="scroll" id="marketRanks" role="region" tabindex="0" aria-label="All matched forecasts, lowest RMSE first">'+
    '<h3>Forecast errors <span>Scroll for all '+Object.keys(report.models).length+' rows</span></h3>'+
    rankedScores(report.models,true)+'</div>'+
    '<details class="wide"><summary>How the models work and how stable the results were</summary>'+
    '<p>RMSE gives big misses more weight. MAE is the average absolute miss. Both use index points.</p>'+
    (result?'<p>'+matchupGuide+' Equal splice gives Market the entire opener and averages the player models for later games.</p>':'')+
    '<p>'+blendGuide+' Market uses DraftKings win chances, DARKO uses player projections and Mix averages the two chances.</p>'+
    '<p>Market sees later information. November results helped set its scale. We saw the outcomes before choosing these rules. Some rows repeat forecasts. Daily and Scanner still use Paired.</p>'+
    sensitivity+'</details>'+
    (result?'<details class="wide"><summary>Earlier test · Matchup weights for game one</summary>'+
      (optimized?matchupSummary(result):'')+weightExample(result.example)+'</details>':'')+
    (dec?subset('December starts only',dec):'')+
    (b && days===7?subset('Starts through November 24',report.november):'')+'</div>'
}

let backtestRequest
async function backtest() {
  const section=$('#backtest')
  if(!backtestRequest){
    section.textContent='Loading forecast comparisons…'
    backtestRequest=Promise.all(['comparisons.json','rotation.json','depth.json','market.json',
      'blends.json','matchup.json','optimized.json'].map(snapshot)).then(values=>{
      const [rows,history,rosters,market,blends,matchups,optimized]=values
      rotation=history
      depth=rosters
      marketHistory=market
      blendHistory=blends
      matchupHistory=matchups
      optimizedHistory=optimized
      if(Array.isArray(rows) && rows.every(r=>r && typeof r==='object')) comparisons=rows
    })
  }
  await backtestRequest
  if(section.hidden)return
  try { renderBacktest() }
  catch {
    section.textContent='Forecast comparisons unavailable. Reload to retry.'
    delete section.dataset.window
    backtestRequest=undefined
  }
}
function renderBacktest() {
  // Keep the reader’s position in the rankings and open comparisons on return.
  if($('#backtest').dataset.window===String(days))return
  const r=data.reports[days]
  const selected=r.models.find(m=>m.name===r.selected),flat=r.models.find(m=>m.name==='Flat')
  $('#backtest').innerHTML=marketPanel()+depthPanel(r)+rotationPanel(r)+'<div class="paper" id="originalModels"><div><h2>Original forecast errors in points</h2>'+
    '<p>Selected by lowest 2024–25 validation error. The 2025–26 test covers '+r.n+' team forecasts in '+r.blocks+' complete '+days+'-day blocks.</p></div>'+
    '<div class="scroll" tabindex="0" role="region" aria-label="Model comparison, scroll horizontally for all columns">'+
    table(['Model','Validation RMSE','Test RMSE','Test MAE','Bias'],r.models.map(m=>[m.name,number(m.validation,2),number(m.rmse,2),number(m.mae,2),signed(m.bias,2)]))+
    '</div><div><h3>'+r.selected+' reduced test RMSE by '+pct(1-selected.rmse/flat.rmse)+' versus no change</h3>'+
    '<p>RMSE gives larger misses more weight. MAE is the average absolute miss. Positive bias indicates overestimation. Lower error is better.</p>'+
    '<p>Flat assumes zero change. Form uses the previous 20 games. Adjusted estimates separate team and opponent effects. Paired uses their strength difference. Both models account for home court and rest.</p></div>'+
    robustness(r)+'<details><summary>Error by starting date</summary>'+table(['Start',r.selected,'Flat'],r.byStart.map(o=>[label(day(o.start),true),number(o.selected),number(o.flat)]))+'</details></div>'+
    '<div class="paper"><div><h2>'+pct(r.coverage)+' within the 80% range</h2><p>Active teams only · '+pct(r.activeCoverage)+' across '+r.byCount.filter(x=>x.games>0).reduce((sum,x)=>sum+x.n,0)+' forecasts.</p><p>Ranges use the middle 80% of validation errors, scaled by game count. Opponents share games and teams recur across blocks.</p></div>'+
    '<details><summary>Coverage by game count</summary>'+table(['Games','Forecasts','Within range'],r.byCount.map(o=>[o.games,o.n,pct(o.coverage)]))+'</details>'+
    '<div><h3>Trading returns unavailable</h3><p>We couldn’t match any prices we’re allowed to use with final settlement values. Without both, we can’t calculate trading returns.</p>'+
    '<p>We used corrected game stats and the schedule as it actually played out. Cup matchups and postponements may have been unknown at the time. Game forecasts exclude playoffs and title awards.</p>'+
    '<p><a href="/research.html">Read the evidence and limits</a></p></div></div>'
  $('#originalModels tbody').rows[r.models.indexOf(selected)].className='highlight'
  $('#backtest').dataset.window=String(days)
}

const stamp=at=>typeof at==='string' && Number.isFinite(Date.parse(at))?
  new Date(at).toLocaleTimeString('en-US',{hour:'numeric',minute:'2-digit',timeZone:'America/New_York'})+' ET':'—'

function blendPanel(w,rows){
  const b=w.blends,teams=rows.filter(([,r])=>r.blends!=null)
  const intro='<div class="ahead"><h3>Does weighting each matchup help?</h3><p>'+matchupGuide+'</p>'
  if(!count(b?.scored) || b.scored%2 || b.scored>w.matched ||
     (b.scored?!validScores(b.results,blendModels):b.results!==null) ||
     !teams.every(([,r])=>validWeights(r.weights) && inputs.every(k=>r.weights[k]===w.teams[r.opp].weights?.[k]) &&
       w.teams[r.opp].blends && r.blends.Market===r.Market && r.blends.Paired===r.Paired &&
       blendModels.every(m=>Number.isFinite(r.blends[m]))))
    return intro+'<p>Combined comparison unavailable. Reload to check again.</p></div>'
  const pairs=teams.filter(([code,r])=>code<r.opp)
  const live=pairs.length?'<div class="ahead"><h3>Today’s first-game weights</h3>'+
    '<p>Both teams share the same split. The last two columns show the '+days+'-day Matchup forecasts in index points. Scroll across for both estimates.</p></div>'+
    '<div id="liveWeights" class="scroll" role="region" tabindex="0" aria-label="Matchup weights and team forecasts">'+
    table(['Team A','Team B',...inputs,'A · pts','B · pts'],pairs.map(([code,r])=>
      [club(code),club(r.opp),...inputs.map(m=>pct(r.weights[m])),signed(r.blends.Matchup),signed(w.teams[r.opp].blends.Matchup)]))+'</div>':''
  return intro+'<p>'+b.scored+' matched team forecasts scored. '+
    (b.scored?'Compare errors within this table.':'Waiting for verified results.')+
    ' We need both teams and all models. Pregame odds arrive later than the morning forecasts. Overlapping windows share games.</p></div>'+
    optimizedForward(w)+live+(b.scored?'<div id="blendScores">'+rankedScores(b.results,true)+'</div>':'')+
    (teams.length?'<details id="blendTeams"><summary>Today’s combined forecasts · '+teams.length+' teams</summary>'+
      '<p class="ahead">'+blendGuide+'</p><div class="scroll" role="region" tabindex="0" aria-label="Combined forecasts in index points">'+
      table(['Team','Player model','Player alone','Market','50/50','Splice'],teams.flatMap(([code,r])=>
        playerModels.map(m=>[club(code),m,...[m,'Market',m+'Half',m+'Splice'].map(k=>signed(r.blends[k]))])))+
      '</div></details>':'<p class="ahead">No combined forecasts for this start date.</p>')
}

function pregamePanel(trial){
  const m=trial?.market,w=m?.windows?.[days]
  const intro='<div class="ahead"><h2>Market · '+days+' days</h2>'+
    '<p>About 45 minutes before tipoff, we check for DraftKings odds and a DARKO player forecast saved 50–60 minutes before the game. '+
    'Only today’s game changes. Mix averages the two win chances. <a href="/research.html#market">How we get index points</a></p>'
  if(trial?.pending===true)return '<div class="ahead"><p class="kicker">Matchup · '+days+' days</p><h2>Waiting for the first pregame check</h2>'+
    '<p>We’ll test Market for the opener and '+optimizedAlias().replace('Splice','')+' for later games. A separate check will use windows that don’t overlap.</p>'+
    '<p>We check for saved odds about 45 minutes before tipoff. When both teams have complete forecasts, their weights will appear here.</p>'+
    '<p>We’ll also count every scheduled opener, even when pregame data is missing. We’ll compare full windows with Tuesday cutoffs. <a href="/audit.html#retest">See the audit</a></p>'+
    '<p>Scoring starts after the full '+days+' days and verified results. <a href="#backtest">See how Matchup did on past games</a></p></div>'
  const rows=Object.entries(w?.teams??{})
  const valid=([code,r])=>Object.hasOwn(names,code) && Object.hasOwn(names,r?.opp) && code!==r.opp &&
    w.teams[r.opp]?.opp===code && w.teams[r.opp].at===r.at && stamp(r.at)!=='—' && eastern.format(new Date(r.at))===trial.start &&
    count(r.games) && r.games>0 && marketModels.every(k=>Number.isFinite(r[k]))
  if(!w || !w.teams || typeof w.teams!=='object' || Array.isArray(w.teams) || !Number.isFinite(day(trial.start)) ||
     ![m.scheduled,m.checked,w.pending,w.blocked,w.scored,w.matched].every(count) ||
     m.checked>m.scheduled || rows.length>2*m.checked || !rows.every(valid) || w.matched>w.scored ||
     [w.pending,w.matched,w.scored].some(n=>n%2) || rows.length>w.pending ||
     (w.due===null?rows.length:day(w.due)!==day(trial.start)+days) ||
     (w.scored && !validScores(w.results)) || (w.matched && !validScores(w.common,morningModels)))
    return intro+'<p>Pregame comparison unavailable. Reload to check again.</p></div>'
  const today=rows.length?'<div id="pregameRows" class="scroll" role="region" tabindex="0" aria-label="Pregame forecasts in index points">'+
    table(['Team','Opponent','Saved',...marketModels],rows.map(([code,r])=>
      [club(code),club(r.opp),stamp(r.at),...marketModels.map(k=>signed(r[k]))]))+'</div>':''
  return intro+'<p>'+label(day(trial.start),true)+' · '+m.checked+' of '+m.scheduled+' games processed, including failed checks and late attempts. '+
    (w.due?rows.length/2+' with a saved pair. '+(rows.length?'First check for results on '+label(day(w.due),true)+'.':
      'No matched forecasts yet.'):'No full '+days+'-day window left this season.')+'</p></div>'+today+
    '<section id="calendarTrial">'+calendarView(w.audit,false)+
    '<details><summary>Compare every day, including overlapping starts</summary>'+calendarView(w.daily,true)+'</details>'+
    '<p class="ahead">Errors use reconstructed points. Lower is better. Tuesday is a timing check only. <a href="/audit.html#retest">Read the profit audit</a></p></section>'+
    '<div class="ahead"><h3>Errors on the same team forecasts</h3>'+
    '<p>'+w.scored+' scored · '+w.pending+' pending · '+w.blocked+' dates blocked. '+
    (w.scored?'Lower is better. RMSE gives big misses more weight. MAE is the average absolute miss.':
      'We need the full window of verified results before we can score it.')+'</p></div>'+
    (w.scored?rankedScores(w.results):'')+
    (w.matched?'<details><summary>Compare with morning models · '+w.matched+' matched forecasts</summary>'+
      rankedScores(w.common)+'</details>':'')+blendPanel(w,rows)
}

let trialRequest
async function showTrial(){
  const panel=$('#trial')
  const newsGuide='<p>We score the morning forecasts. Pregame previews show how later lineup news could change the numbers. '+
    '<a href="/research.html#availability">How we use Sleeper and NBA.com</a></p>'
  trialRequest??=snapshot('trial.json')
  const trial=await trialRequest
  $('#marketTrial').innerHTML=pregamePanel(trial)
  if(trial?.pending===true && Number.isFinite(day(trial.start))){
    panel.innerHTML='<div class="ahead"><h2>Daily comparison · '+days+' days</h2><p>First run scheduled for '+
      label(day(trial.start),true)+'. No matched forecasts yet.</p>'+newsGuide+'</div>'
    return
  }
  const w=trial?.windows?.[days]
  const models=['Paired','Rotation','Persistence']
  const codes=Object.keys(names).sort((a,b)=>names[a].localeCompare(names[b]))
  const valid=row=>count(row?.games)&&models.every(m=>Number.isFinite(row[m]))
  const errors=row=>['rmse','mae'].every(key=>models.every(m=>{
    const v=row?.[key]?.[m]
    return Number.isFinite(v)&&v>=0
  }))
  if(!w || !Number.isFinite(day(trial.start)) || ![w.pending,w.blocked,w.scored].every(count) ||
     (w.teams && (day(w.due)!==day(trial.start)+days || !codes.every(c=>valid(w.teams[c])))) ||
     (w.scored && (!errors(w) || !(day(w.latest?.start)+days<=day(trial.start)) ||
       !codes.every(c=>errors(w.byTeam?.[c])&&valid(w.latest.teams?.[c])&&Number.isSafeInteger(w.latest.teams[c].actual))))){
    panel.innerHTML='<p class="ahead">Daily comparison unavailable. <a href="">Reload to check again</a>.</p>'
    return
  }
  const options=[]
  if(w.teams)options.push(['forecast','Forecasts'])
  const matched=w.scored && models.every(m=>Number.isFinite(w.controlRmse?.[m])&&w.controlRmse[m]>=0)
  const news=trial.availability
  if(w.teams && news?.teams)options.push(['news','Morning team news'],['preview','Pregame preview'])
  if(w.scored)options.push(['latest','Last scored'],['mae','Average miss'],['rmse','RMSE'])
  const status=w.teams?'Forecasts start '+label(day(trial.start),true)+'. First check '+label(day(w.due),true)+'.':
    w.due?'No complete set of three forecasts for this date.':'No full '+days+'-day window left this season.'
  panel.innerHTML='<div class="ahead"><h2>Daily comparison · '+days+' days</h2>'+
    '<p>As of '+label(day(trial.start),true)+' · Forecast dates scored '+w.scored+' · Pending '+w.pending+
    ' · Blocked '+w.blocked+'</p><p>'+status+' We score a date only when all 30 teams match the original schedule. Overlapping dates reuse games.</p>'+
    '<p>Rotation uses a fixed Dec 18, 2026 fit and daily player updates. '+
    (Number.isFinite(day(trial.playerThrough))?'Player box scores through '+label(day(trial.playerThrough),true)+'. ':'')+
    (news?.teams?'Sleeper morning check '+stamp(news.at)+(news.sleeper?' received.':' unavailable.'):'No morning news snapshot.')+
    '</p>'+newsGuide+
    (w.scored?'<p>Lower is better. Average miss counts every point equally. RMSE gives more weight to big misses.</p>':
      '<p>No completed comparisons yet. We’ll show errors here once a full window checks out.</p>')+'</div>'+
    (w.scored?table(['Model','Average miss','RMSE'],models.map(m=>[m,number(w.mae[m],2),number(w.rmse[m],2)])):'')+
    (matched?'<p>Compare morning RMSE on the same dates. Did the news help?</p>'+
      table(['Model','With news','Without news'],models.map(m=>[m,number(w.rmse[m],2),number(w.controlRmse[m],2)])):'')+
    (options.length?'<div class="toolbar"><h3>Team results</h3><label>Show <select>'+
      options.map(([key,text])=>'<option value="'+key+'">'+text+'</option>').join('')+'</select></label></div>'+
      '<div class="scroll" tabindex="0" role="region" aria-label="Thirty teams, in index points"></div>':'')
  const choice=panel.querySelector('select')
  if(!choice)return
  choice.onchange=()=>{
    const key=choice.value, latest=key==='latest', metric=key==='mae'||key==='rmse'
    if(key==='news'||key==='preview'){
      const preview=key==='preview'
      panel.querySelector('h3').textContent=preview?'Pregame · Unscored index points':'Morning · Players adjusted'
      const rows=codes.map(c=>{
        const r=preview?w.preview?.[c]:news.teams[c]
        const valid=count(r?.applied)&&count(r.inactive)&&['confirmed','expected','missing'].includes(r.lineup)&&
          (!preview||(stamp(r.at)!=='—'&&Number.isFinite(r.Rotation)&&Number.isFinite(r.Persistence)))
        if(!valid)return [club(c),...Array(preview?6:3).fill('—')]
        const lineup=r.fallback?'Original minutes':r.lineup==='confirmed'?(r.usedFive?'Confirmed · used':'Confirmed · five unused'):
          r.lineup==='expected'?'Expected · ignored':'Missing'
        return [club(c),...(preview?[stamp(r.at),signed(r.Rotation),signed(r.Persistence)]:[]),lineup,r.applied,r.inactive]
      })
      panel.querySelector('.scroll').innerHTML='<p>Counts show how many players we adjusted directly. A zero doesn’t mean everyone is healthy. A dash means no check is shown.</p>'+
        table(['Team',...(preview?['Checked','Rotation','Persistence']:[]),'Starting five','Sleeper','NBA inactive'],rows)
      return
    }
    const heading=metric?choice.selectedOptions[0].text:label(day(latest?w.latest.start:trial.start),true)
    panel.querySelector('h3').textContent=heading+' · Index points'
    const headers=metric?['Team']:['Team','Games']
    if(latest)headers.push('Actual')
    panel.querySelector('.scroll').innerHTML=table([...headers,...models],codes.map(c=>{
      if(metric)return [club(c),...models.map(m=>number(w.byTeam[c][key][m],2))]
      const row=(latest?w.latest:w).teams[c]
      return [club(c),row.games,...(latest?[signed(row.actual)]:[]),...models.map(m=>signed(row[m]))]
    }))
  }
  choice.onchange()
}

function showForwardScore(){
  const r=forwardScores?.[days]
  if(!playerIssue || ![r?.Paired,r?.Rotation].every(v=>Number.isFinite(v)&&v>=0))return
  $('#forwardResult').textContent='Error across 30 teams (RMSE) · Paired '+number(r.Paired,2)+
    ' points · Rotation '+number(r.Rotation,2)+' points. Lower is better. This is one period.'
}

function forwardTest() {
  if (!issued || issued.through !== data.through) {
    $('#forward').innerHTML='<p class="ahead">No matched forward snapshot. <a href="./">Retry</a></p>'
    return
  }
  const window=issued.windows[days]
  const players=playerIssue?.windows[days].teams
  const rows=Object.entries(window.teams).sort((a,b)=>b[1].estimate-a[1].estimate)
  $('#forward').innerHTML='<div class="ahead"><p class="kicker">Original test · Saved Dec 20, 2026 UTC</p><h2>'+label(day(issued.start))+' – '+label(day(window.endExclusive)-1,true)+'</h2>'+
    '<p>Paired looks at teams. Rotation projects who will play and for how long. We saved both forecasts using games through '+
    label(day(issued.through),true)+'. Neither saw the next two days of results or any injury updates for these games. The range belongs to Paired alone.</p>'+
    '<p id="forwardResult">'+(players?'No verified comparison yet. Earliest check · '+label(day(window.endExclusive),true)+
    ' Eastern, once every game is final.':'The matching Rotation forecast is unavailable.')+'</p></div>'+
    '<div class="scroll" tabindex="0" role="region" aria-label="Forward estimates, scroll for all teams">'+
    table(['Team','Games','Paired','Rotation','Paired 80% range'],rows.map(([code,r])=>[
      club(code),r.games,'<strong class="'+sign(r.estimate)+'">'+signed(r.estimate)+'</strong>',
      players?signed(players[code].estimate):'—',
      signed(r.low,0)+' to '+signed(r.high,0)]))+'</div>'
  showForwardScore()
}
const eastern = new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York'})
const central = new Intl.DateTimeFormat('en-CA',{timeZone:'America/Chicago'})
const centralTime = new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',hourCycle:'h23',hour:'2-digit',minute:'2-digit'})
let checks
function checkFreshness(){
  const now=new Date()
  $('#stale').hidden=($('#daily').hidden && $('#calendar').hidden && $('#scanner').hidden)||!daily||eastern.format(now)===daily.start
  refreshScan()
  if (!checks) return
  // At 9 a.m. Chicago time, yesterday replaces the day before as the latest due close.
  const due=day(central.format(now))-(centralTime.format(now)<'09:00'?2:1)
  $('#checkStale').hidden=due<day(checks.days[0].date) ||
    checks.days.some(d=>day(d.date)===due && Date.parse(d.dueUtc)<=Date.parse(checks.checkedUtc))
}
function completeDaily(d) {
  const count = n => Number.isInteger(n) && n>=0
  return d.model==='Paired' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/.test(d.issuedUtc) &&
    eastern.format(new Date(d.issuedUtc))===d.start &&
    d.through===labelISO(day(d.start)-1) && day(d.lastRegularGame)>=day(d.start) &&
    [d.seasonGames,d.paper.skipped,d.paper.decisions,d.paper.scored].every(count) &&
    d.teams.length===30 && new Set(d.teams.map(t=>t.code)).size===30 &&
    d.teams.every(t=>Object.hasOwn(names,t.code) && [7,28].every(n=>{
      const p=t[n]
      return count(p.games) && p.games<=n && [p.estimate,p.low,p.high].every(Number.isFinite) &&
        p.low<=p.estimate && p.estimate<=p.high
    }))
}

function dailyForecast(){
  document.dispatchEvent(new CustomEvent('courtline:forecast',{detail:{daily,days}}))
  if (!daily) {
    $('#daily').innerHTML='<p class="paper ahead">Daily forecasts unavailable. <a href="./">Retry</a>, <a href="#checks">view index checks</a> or <a href="#outlook">open the archive</a>.</p>'
    return
  }
  const {start,through,issuedUtc,seasonGames,lastRegularGame,paper:log}=daily
  const end=Math.min(day(start)+days-1,day(lastRegularGame))
  $('#caption').textContent=label(day(start),true)+' – '+label(end,true)+' Eastern · Regular season only'
  const rows=[...daily.teams].sort((a,b)=>b[days].estimate-a[days].estimate)
  const ready=rows.every(t=>['Adjusted','Form','Drift'].every(k=>Number.isFinite(t[days].benchmarks?.[k])))
  const comparing=ready && compareDaily
  const gap=t=>t[days].estimate-t[days].benchmarks.Adjusted
  const scale=Math.max(1,...rows.map(t=>Math.max(-t[days].low,t[days].high)))
  const x=n=>(86+82*n/scale).toFixed(1)
  const comparison=comparing?table(['Team','Paired','Adjusted','Gap','Form','Drift'],
    rows.sort((a,b)=>Math.abs(gap(b))-Math.abs(gap(a))).map(t=>{
      const {estimate,benchmarks:b}=t[days]
      return [trendButton(t.code),signed(estimate),signed(b.Adjusted),
        '<strong>'+signed(gap(t))+'</strong>',signed(b.Form),signed(b.Drift)]
    })):table(['Team','Games','Change','80% range','Change relative to zero'],rows.map(t=>{
    const p=t[days]
    return [trendButton(t.code),p.games,
      '<strong class="'+sign(p.estimate)+'">'+signed(p.estimate)+'</strong>',signed(p.low,0)+' to '+signed(p.high,0),
      '<svg aria-hidden="true" width="172" height="18"><path d="M86 0v18" stroke="#8494ac"/>'+
      '<path d="M'+x(p.low)+' 9H'+x(p.high)+'" stroke="#adc0f5" stroke-width="5" stroke-linecap="round"/>'+
      '<circle cx="'+x(p.estimate)+'" cy="9" r="4" fill="#234cd9"/></svg>']
  }))
  const missing=log.reason==='no_entitlement' && log.decisions===0
  const issuedLater=typeof daily.comparedUtc==='string' && daily.comparedUtc!==issuedUtc
  const notes=comparing?'Gap is Paired minus Adjusted. Form uses the last 20 games. Drift uses the league average weighted toward recent games. All use the same schedule. '+
    (issuedLater?'We added the other models at '+new Date(daily.comparedUtc).toISOString().slice(11,16)+' UTC, after we saved this forecast. We won’t count their results for this one.':'We saved all the forecasts at the same time.'):
    'We use past mistakes to estimate the 80% range. We leave out bonuses, playoffs and the Cup Final.'
  $('#daily').innerHTML='<div class="paper'+(comparing?' comparing':'')+'"><div class="ahead"><h2 id="dailyTitle">'+
    (comparing?'Where models disagree':'Projected change in game points')+'</h2>'+
    '<p>'+(comparing?'Largest absolute gaps first · All values in points':'Paired model · '+number(seasonGames)+' games this season through '+label(day(through),true))+'</p>'+
    '<p class="note">'+(comparing?
      'Paired compares the two teams directly. Adjusted estimates their effects separately. A big gap means the answer depends on the model.':
      'Select a team to chart it. The dot is our best estimate. The line shows the 80% range, and the center mark means no change.')+'</p>'+
    (ready?'<button id="compare">'+(comparing?'Show forecast ranges':'Compare forecast models')+'</button>':'')+'</div>'+
    '<div class="scroll" tabindex="0" role="region" aria-labelledby="dailyTitle">'+comparison+'</div>'+
    '<p class="footnote">'+notes+' <a href="/research.html">How scoring works</a></p></div>'+
    '<aside class="paper"><div class="ahead"><h2>Paper trading</h2>'+
    '<p><strong>'+(missing?log.skipped+' missing quotes':log.skipped+' skipped')+' · '+log.decisions+' decisions'+(missing?' · 0 fills':'')+'</strong></p>'+
    (missing?'<p><strong>Why we skipped these trades.</strong> We don’t have permission to record live prices. Without them, we can’t tell whether a trade would cover its costs.</p>':'')+
    '<p>'+log.scored+' decisions scored to date. '+(log.scored===0?'Net result unknown.':'')+'</p>'+
    (missing?'<details class="readiness"><summary>Portfolio &amp; risk</summary>'+
      '<p>Forecasts for '+rows.length+' teams. No live quote feed or broker connection. The next step is to match permitted prices and sizes to each expiry.</p>'+
      '<dl><dt>Net profit or loss</dt><dd>Unknown</dd><dt>Open exposure</dt><dd>Unavailable</dd><dt>Worst drawdown</dt><dd>Unknown</dd></dl>'+
      '<p>Drawdown measures the drop from a portfolio high. We need a history of valued positions to measure it. No result here means we can’t tell, even if a scanner estimate looks profitable.</p></details>':'')+
    '<p><a href="#scanner">Rank teams with your own prices →</a></p>'+
    '<p><a href="#checks">View index checks →</a></p>'+
    '<p><a href="#calendar">Compare two fixing dates →</a></p></div>'+
    (onPages?'<p class="footnote" id="automation" role="status">'+automation+'</p>':'')+
    '<p class="footnote">Issued '+label(day(issuedUtc.slice(0,10)),true)+' at '+issuedUtc.slice(11,16)+' UTC. Game forecasts exclude futures prices and official index levels.</p></aside>'
  if(ready) $('#compare').onclick=()=>{
    compareDaily=!compareDaily
    dailyForecast()
    $('#compare').focus({preventScroll:true})
  }
}

const inputLabels={no_license:'No license',pending_publication:'Pending',missing:'Missing',invalid:'Invalid',private:'Private'}
function completeChecks(snapshot) {
  const utc=s=>typeof s==='string' && /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(\.\d+)?Z$/.test(s) && Number.isFinite(Date.parse(s))
  return utc(snapshot.checkedUtc) && Array.isArray(snapshot.days) && snapshot.days.length &&
    snapshot.days.every((d,i)=>{
      const due=new Date(d.dueUtc)
      return utc(d.dueUtc) && labelISO(day(d.date))===d.date && (!i || d.date>snapshot.days[i-1].date) &&
        central.format(due)===labelISO(day(d.date)+1) && centralTime.format(due)==='09:00' && due.getTime()%60000===0 &&
        typeof d.methodReview==='boolean' && d.rows.length===30 && new Set(d.rows.map(r=>r.code)).size===30 &&
        d.rows.every(r=>typeof r.code==='string' && Object.hasOwn(names,r.code) &&
          [r.regular,r.cup,r.estimate].every(Number.isSafeInteger) && r.estimate===7500+r.regular+r.cup &&
          typeof r.status==='string' && Object.hasOwn(inputLabels,r.status) &&
          (r.status==='pending_publication')===(due.getTime()>Date.parse(snapshot.checkedUtc)))
    })
}

async function loadChecks(){
  const notice=$('#checkLoad')
  try {
    const data=await snapshot('checks.json')
    if (!data || !completeChecks(data)) throw new Error('Incomplete checks')
    checks=data
  } catch {
    notice.innerHTML='Index checks unavailable. <button>Retry</button>'
    notice.querySelector('button').onclick=()=>location.reload()
    return
  }
  const select=$('#checkDate'), checked=new Date(checks.checkedUtc)
  const dates=[...checks.days].reverse()
  const due=d=>Date.parse(d.dueUtc)<=checked.getTime()
  select.replaceChildren(...dates.map(d=>new Option(label(day(d.date),true)+(due(d)?'':' · Pending'),d.date)))
  select.value=(dates.find(due)??dates.at(-1)).date
  let key='estimate', order=-1
  function render(){
    const {date,rows,methodReview}=dates.find(d=>d.date===select.value)
    const count=status=>rows.filter(r=>r.status===status).length
    const unavailable=rows.length-count('private')
    $('#checkCoverage').textContent=count('pending_publication')?'Awaiting publication for 30 teams':
      unavailable?unavailable+' of 30 official values unavailable':'All 30 official values available'
    $('#checkReason').textContent=count('no_license')===30?'No licensed source is connected. Differences cannot be checked.':
      count('pending_publication')?'The last run was before the scheduled publication.':
      !unavailable?'The comparison results stay private.':
      Object.entries(inputLabels).filter(([k])=>count(k)).map(([k,v])=>count(k)+' '+v.toLowerCase()).join(' · ')
    $('#checkTime').textContent='Publication due '+label(day(date)+1,true)+' at 9 a.m. CT · Last run '+
      label(day(central.format(checked)),true)+' at '+centralTime.format(checked)+' CT'
    $('#checkRisk').hidden=!methodReview
    $('#qualificationRisk').hidden=date!=='2027-04-11'
    const value=r=>key==='status'?inputLabels[r.status]:key==='code'?names[r.code]:r[key]
    const sorted=[...rows].sort((a,b)=>order*(typeof value(a)==='string'?
      value(a).localeCompare(value(b)):value(a)-value(b)) || a.code.localeCompare(b.code))
    for (const b of $$('[data-check-sort]')) {
      b.parentNode.removeAttribute('aria-sort')
      if (b.dataset.checkSort===key) b.parentNode.setAttribute('aria-sort',order===1?'ascending':'descending')
    }
    $('#checkRows').innerHTML=sorted.map(r=>
      '<tr><td>'+club(r.code)+'</td>'+
      '<td>7,500</td><td>'+signed(r.regular)+'</td><td>'+signed(r.cup)+'</td>'+
      '<td><strong>'+number(r.estimate)+'</strong></td><td data-status="'+r.status+'">'+inputLabels[r.status]+'</td></tr>'
    ).join('')
    $('#checks .scroll').scrollTop=0
  }
  select.onchange=render
  for (const b of $$('[data-check-sort]')) b.onclick=()=>{
    const next=b.dataset.checkSort
    order=next===key?-order:['code','status'].includes(next)?1:-1
    key=next
    render()
  }
  $('#checkStale button').onclick=()=>location.reload()
  render()
  checkFreshness()
  notice.hidden=true
  $('#checkView').hidden=false
}

function showCalendar() {
  const near=$('#near'), far=$('#far'), choice=$('#calTeam'), pair=$('#pair'), result=$('#pairResult')
  const show = ok=>{ $('#noCalendar').hidden=ok; $('#calendarView').hidden=!ok }
  if (!daily || day(daily.lastRegularGame)-day(daily.start)<2) return show(false)
  const start=day(daily.start), end=Math.min(start+28,day(daily.lastRegularGame))
  const dates=Array.from({length:end-start},(_,i)=>start+1+i)
  const tuesday=n=>new Date(n*86400000).getUTCDay()===2
  const setDates=(select,available,initial)=>{
    select.replaceChildren(...available.map(d=>new Option(
      (tuesday(d)?'Tue · ':'')+label(d,true),labelISO(d))))
    select.value=labelISO(initial)
  }
  if (!near.options.length) {
    const first=dates.slice(0,-1)
    setDates(near,first,first.find(tuesday)??first[0])
    choice.replaceChildren(...Object.keys(names).map(c=>new Option(names[c],c)))
  }
  let rows
  function selectTeam(){
    const r=rows.find(t=>t.code===choice.value)
    pair.reset()
    result.textContent=''
    for(const b of $$('[data-club]')) b.setAttribute('aria-pressed',b.dataset.club===r.code)
    const stat=(label,n,count)=>'<div><small>'+label+'</small><strong class="'+sign(n)+'">'+
      signed(n,2)+'</strong><small>'+count+(count===1?' game':' games')+'</small></div>'
    $('#delta').innerHTML=stat('Earlier',r.first,r.early.length)+stat('Later',r.last,r.early.length+r.later.length)+
      stat('Added',r.extra,r.later.length)
    const fixtures=[...r.early,...r.later]
    $('#calGames').innerHTML=fixtures.length?table(['Game','Opponent','Window','Points'],fixtures.map(f=>[
      label(day(f.date)),['at ','neutral · ','vs '][f.venue+1]+club(f.opp),
      f.date<near.value?'Both':'Later only',signed(f.change,2)])):
      '<p class="footnote">No games scheduled before either date.</p>'
    pair.onsubmit=e=>{
      e.preventDefault()
      const values=Object.fromEntries([...new FormData(pair)].map(([k,v])=>[k,Number(v)]))
      const fair=r.extra+values.other
      try {
        const p=spreadPrice({...values,size:'micro',fair})
        result.textContent='Spread bid '+signed(p.bid)+' / ask '+signed(p.ask)+' points. Assumed fixing difference '+
          signed(fair,2)+' points. Buying the later contract and selling the earlier one would leave you with '+usd(p.long)+
          ' net. Doing the reverse would leave you with '+usd(p.short)+' net. This example assumes you can trade both at once. Delays or a request for more margin could change the result.'
      } catch (error) { result.textContent=error.message }
    }
  }
  function render(){
    try { rows=calendar(daily,near.value,far.value).sort((a,b)=>b.extra-a.extra) }
    catch { return show(false) }
    show(true)
    $('#methodRisk').hidden=$('#pairWarning').hidden=far.value<'2026-12-31'
    const count=n=>rows.filter(r=>r.early.length===n).length
    const subject=n=>n+(n===1?' team has':' teams have')
    $('#counts').textContent=subject(count(1))+' one game before the earlier fixing. '+
      subject(count(0))+' none. Select a team to inspect its games.'
    $('#calBoard').innerHTML=table(['Team','Earlier','Later','Added'],rows.map(r=>[
      '<button data-club="'+r.code+'">'+club(r.code)+'</button>',signed(r.first),signed(r.last),
      '<strong class="'+sign(r.extra)+'">'+signed(r.extra)+'</strong>']))
    $('#calBoard').scrollTop=0
    selectTeam()
  }
  function laterDates(){
    const later=dates.filter(n=>n>day(near.value))
    setDates(far,later,later.includes(day(far.value))?day(far.value):later.filter(tuesday).at(-1)??end)
    render()
  }
  $('#calBoard').onclick=e=>{
    const button=e.target.closest('[data-club]')
    if (!button) return
    choice.value=button.dataset.club
    selectTeam()
    if (matchMedia('(max-width:950px)').matches) choice.focus()
  }
  near.onchange=laterDates
  far.onchange=render
  choice.onchange=selectTeam
  pair.oninput=()=>{ result.textContent='' }
  laterDates()
}

let refreshScan=()=>{}
function refresh(){
  const view=location.hash==='#board'?'#outlook':
    ['#outlook','#backtest','#forward','#calendar','#checks','#scanner'].includes(location.hash)?location.hash:'#daily'
  if (paper.open) paper.close()
  for (const id of ['#daily','#outlook','#forward','#backtest','#calendar','#checks','#scanner']) $(id).hidden=id!==view
  $('#trial').hidden=view!=='#forward'
  $('#marketTrial').hidden=view!=='#forward'
  for (const guide of $$('[data-guide]')) guide.hidden=guide.dataset.guide!==view
  $('.switch').hidden=view==='#calendar'||view==='#checks'||view==='#scanner'
  checkFreshness()
  $('#title').textContent={'#daily':'Daily forecasts','#backtest':'Forecast backtest','#forward':'Forward test','#outlook':'Team outlook','#calendar':'Fixing calendar','#checks':'Index checks','#scanner':'Market scanner'}[view]
  $('#caption').textContent={'#daily':'','#backtest':'Basketball forecast accuracy · No trading returns',
    '#checks':'FSPI · Independent estimates for 30 NBA teams',
    '#scanner':'Compare one contract held to the end. Prices stay in this tab. No orders or paper fills.',
    '#forward':'30 teams · Regular-season index points · No trading returns',
    '#calendar':daily?'Forecast for '+label(day(daily.start),true)+' · Game dates in Eastern time · Schedule scenarios only':'Daily issue unavailable',
    '#outlook':'Retrospective snapshot through '+label(day(data.through),true)+'  ·  No live prices'}[view]
  for (const a of $$('nav a')) {
    if(a.hash===view) a.setAttribute('aria-current','page')
    else a.removeAttribute('aria-current')
  }
  for(const b of $$('[data-days]')) b.setAttribute('aria-pressed',+b.dataset.days===days)
  if(view==='#daily') dailyForecast()
  else if(view==='#checks'||view==='#scanner') return
  else if(view==='#calendar') showCalendar()
  else if(view==='#backtest') backtest()
  else if(view==='#forward') {forwardTest();showTrial()}
  else {board(); detail()}
}

function describeScenario(){
  const mode=form.elements.mode.value
  const model=mode!=='own'
  $('#dateInput').hidden=mode!=='date'
  const fixing=form.elements.fixing
  fixing.disabled=mode!=='date'
  fixing.required=!fixing.disabled
  fixing.min=labelISO(day(data.start)+1)
  fixing.max=labelISO(day(data.start)+days)
  const warning = 'Assume every scheduled game before the fixing enters on time. Use the index level through '+label(day(data.through),true)+'. Check that the contract exists and the scoring rules still apply.'
  $('#target').textContent=names[team.code]+' · '+(mode==='date'?warning:model?
    'Apply '+signed(team[days].estimate)+' game points to the level through '+label(day(data.through),true)+'. This retrospective '+days+'-day window has no corresponding listed expiry.' :
    'Enter where you think the index will finish, plus the bid and ask for that contract. We’ll leave out the game forecast.')
  $('#anchor').textContent=model?'Starting level (pts)':'Expected fixing (pts)'
  $('#result').textContent=''
}
const labelISO = n => new Date(n * 86400000).toISOString().slice(0,10)
function priceTest(event) {
  event.preventDefault()
  const values=new FormData(form)
  const model=values.get('mode')==='model'
  const p=team[days], base=Number(values.get('anchor'))
  const dated=values.get('mode')==='date'
  const games=dated?p.fixtures.filter(g=>g.date<values.get('fixing')):p.fixtures
  const change=dated?games.reduce((n,g)=>n+g.change,0):model?p.estimate:0
  try {
    const calc = delta => price({size:values.get('size'),fair:base+delta,
      bid:Number(values.get('bid')),ask:Number(values.get('ask')),
      fee:Number(values.get('fee')),slip:Number(values.get('slip'))})
    const mid=calc(change)
    const low=model?calc(p.low):null,high=model?calc(p.high):null
    const side = (key,title) => '<div><small>'+title+'</small><b class="'+sign(mid[key])+'">'+usd(mid[key])+'</b>'+
      (model?'<br>'+usd(Math.min(low[key],high[key]))+' to '+usd(Math.max(low[key],high[key])):'')+'</div>'
    const best=mid.long>0?'long':mid.short>0?'short':null
    $('#result').innerHTML='<p>Estimated level · '+number(base+change,2)+' pts'+
      (dated?' from '+games.length+' games ('+signed(change)+' pts)':'')+'</p>'+
      '<div class="outputs">'+side('long','Buy at ask · net')+side('short','Sell at bid · net')+'</div>'+
      (best?'Only the '+best+' estimate clears costs if the index finishes here. ':
        'Neither estimate clears costs. Both sides break even or lose money here. ')+
      (best&&model&&Math.min(low[best],high[best])<0?'The forecast range also includes a loss on that side. ':'')+
      'For a gain after costs, you’d need to buy at '+number(Math.ceil(mid.buyBelow)-1,0)+
      ' points or less, or sell at '+number(Math.floor(mid.sellAbove)+1,0)+' points or more.'+
      (dated?' We haven’t tested a range for these dates.':model?' The range covers uncertainty about games only. No listed contract ends on this date.':' This calculation uses your estimate alone.')
  } catch(error) { $('#result').textContent=error.message }
}
function watchDesk(){
  const team=$('#watchTeam'), toggle=$('#watchToggle'), pins=$('#pins')
  const levels=$('#levels'), summary=$('#bookSummary'), chart=$('#ladder')
  const watched=new Set()
  for(const code of Object.keys(names).sort((a,b)=>names[a].localeCompare(names[b]))){
    team.add(new Option(names[code],code))
  }
  function draw(){
    chart.replaceChildren()
    const raw=levels.value.trim()
    if(!raw){
      summary.textContent='No levels entered for '+names[team.value]+'.'
      return
    }
    const rows=raw.split(/\n/).map(line=>line.trim().split(/\s+/))
    let largest=0
    for(const [i,row] of rows.entries()){
      if(row.length!==4 || row.some(x=>! /^-?\d+$/.test(x) || !Number.isSafeInteger(Number(x)))){
        summary.textContent='Use four whole numbers on row '+(i+1)+'.'
        return
      }
      const [bid,buy,ask,sell]=row.map(Number)
      if(buy<=0 || sell<=0 || bid>=ask || !Number.isSafeInteger(ask-bid) ||
        (i && (bid>=Number(rows[i-1][0]) || ask<=Number(rows[i-1][2])))){
        summary.textContent='Check row '+(i+1)+'. Sizes must be positive. Bids must fall and asks rise, with bid below ask.'
        return
      }
      largest=Math.max(largest,buy,sell)
    }
    summary.textContent=names[team.value]+' · '+number(rows[0][2]-rows[0][0])+' pt spread'
    chart.innerHTML=table(['Bid size','Bid','Ask','Ask size'],rows.map(row=>{
      const [bid,buy,ask,sell]=row.map(Number)
      const bar=n=>number(n)+'<meter aria-hidden="true" max="'+largest+'" value="'+n+'"></meter>'
      return [bar(buy),number(bid),number(ask),bar(sell)]
    }))
  }
  function reset(){
    levels.value=''
    draw()
    toggle.textContent=watched.has(team.value)?'Unpin team':'Pin team'
    for(const pin of pins.children) pin.disabled=!$('#scanDate').value
    levels.disabled=!$('#scanDate').value
    if(levels.disabled) summary.textContent='Choose a fixing date first.'
  }
  toggle.onclick=()=>{
    const code=team.value
    if(watched.has(code)) watched.delete(code)
    else watched.add(code)
    pins.replaceChildren()
    for(const key of watched){
      const pin=document.createElement('button')
      pin.type='button'
      pin.innerHTML=club(key)
      pin.disabled=!$('#scanDate').value
      pin.onclick=()=>{
        if(team.value!==key){team.value=key;reset()}
        $('#bid-'+key).focus()
      }
      pins.append(pin)
    }
    toggle.textContent=watched.has(code)?'Unpin team':'Pin team'
  }
  levels.oninput=draw
  for(const el of [team,$('#scanDate'),$('#scanPeriod'),$('#scanProduct')]) el.addEventListener('change',reset)
  reset()
}

function listen(){
  setInterval(checkFreshness,60000)
  document.addEventListener('visibilitychange',checkFreshness)
  $('.skip').onclick=event=>{event.preventDefault();$('#title').focus()}
  $('#check').onclick=()=>{
    const key=team.code+days
    if(lastScenario!==key) {form.reset();lastScenario=key}
    describeScenario()
    paper.showModal()
  }
  $('#close').onclick=()=>paper.close()
  form.onsubmit=priceTest
  form.oninput=()=>{$('#result').textContent=''}
  form.elements.mode.onchange=()=>{
    for(const name of ['anchor','ask','bid']) form.elements[name].value=''
    describeScenario()
  }
  form.elements.size.onchange=()=>{form.elements.fee.value=''}
  for (const b of $$('[data-days]')) b.onclick=()=>{
    days=+b.dataset.days
    const url=new URL(location.href)
    url.searchParams.set('forecast',String(days))
    history.replaceState(history.state,'',url)
    refresh()
    if(!$('#outlook').hidden) $('.scroll').scrollTop=0
  }
  for (const b of $$('[data-panel]')) b.onclick=()=>{panel=b.dataset.panel;inspect()}
  for (const b of $$('[data-sort]')) b.onclick=()=>{
    const key=b.dataset.sort
    direction=sort===key?-direction:key==='name'?1:-1
    sort=key
    board()
    $('.scroll').scrollTop=0
  }
  search.oninput=()=>{board();$('.scroll').scrollTop=0}
  $('#empty button').onclick=()=>{search.value='';board();search.focus()}
  $('#ranking').onclick=e=>{
    const b=e.target.closest('[data-team]')
    if(!b) return
    team=data.teams.find(t=>t.code===b.dataset.team)
    for(const button of $$('[data-team]')) {
      button.setAttribute('aria-pressed',button===b)
      button.closest('tr').classList.toggle('chosen',button===b)
    }
    detail()
    if(window.matchMedia('(max-width:820px)').matches){
      $('#teamName').focus({preventScroll:true})
      $('.detail').scrollIntoView()
    }
  }
  window.onhashchange=()=>{
    if(location.hash==='#board') {
      if($('#outlook').hidden) refresh()
      $('#board').scrollIntoView()
      return
    }
    refresh()
    $('#title').focus({preventScroll:true})
    window.scrollTo(0,0)
  }
  new ResizeObserver(graph).observe($('#chart'))
}

async function snapshot(name){
  try{
    const response=await fetch(name,{cache:'no-cache',signal:AbortSignal.timeout(12000)})
    if(response.ok)return await response.json()
  }catch{ /* The caller shows the missing state for this snapshot. */ }
}

async function load(){
  try {
    loadStatus()
    const [study,issue,forward,players]=await Promise.all(
      ['study.json','daily.json','issued.json','rotation-forward.json'].map(snapshot))
    data=study
    try {
      if(completeDaily(issue)) daily=issue
    } catch { /* A missing daily issue must not hide the frozen studies. */ }
    try {
      if ([7,28].every(n=>data.teams.every(t=>{
        const r=forward.windows[n].teams[t.code]
        return [r.games,r.estimate,r.low,r.high].every(Number.isFinite)
      }))) issued=forward
      if(issued && players?.model==='Rotation' && players.start===issued.start &&
        players.through===issued.through && Date.parse(players.issuedUtc)<Date.parse(issued.start+'T00:00:00-05:00') &&
        [7,28].every(n=>players.windows[n].endExclusive===issued.windows[n].endExclusive &&
          Object.keys(players.windows[n].teams).length===30 && data.teams.every(t=>{
            const r=players.windows[n].teams[t.code]
            return r.games===issued.windows[n].teams[t.code].games && Number.isFinite(r.estimate)
          })))playerIssue=players
    } catch { /* Forward forecasts have a separate unavailable state. */ }
    if (data.teams.length!==30 || new Set(data.teams.map(t=>t.code)).size!==30 ||
        data.teams.some(t=>!Object.hasOwn(names,t.code) || !t.path.length ||
          ![7,28].every(n=>[t[n].estimate,t[n].low,t[n].high].every(Number.isFinite) &&
            t[n].low<=t[n].high && Array.isArray(t[n].fixtures)))) throw new Error('Incomplete study')
    team=data.teams.reduce((best,t)=>t[days].estimate>best[days].estimate?t:best)
    $('#desk').hidden=false
    refresh()
    // Section hashes identify whole views. Direct entries need the shared window switch too.
    if(['#backtest','#forward'].includes(location.hash) && performance.getEntriesByType('navigation')[0]?.type==='navigate'){
      const top=()=>requestAnimationFrame(()=>window.scrollTo(0,0))
      if(document.readyState==='complete')top()
      else window.addEventListener('load',top,{once:true})
    }
    listen()
    loadChecks().then(()=>{
      refreshScan=mountScanner(daily,checks,{club,day,label,labelISO,number,signed,usd,sign,eastern})
      watchDesk()
    })
    $('#load').hidden=true
  } catch {
    $('#desk').hidden=true
    $('#load').innerHTML='Could not load the complete study. <a href="">Retry</a> or <a href="/research.html">open the written results</a>.'
  }
}
load()

function plotPortfolio(){
  const chart=$('#curves'), summary=$('#equityReadout')
  chart.replaceChildren()
  const input=$('#equity').value.trim()
  if(!input){summary.textContent='No paper values entered.';return}
  const rows=input.split('\n').map(v=>v.trim())
  if(rows.length<2 || rows.some(v=>! /^-?\d{1,10}(\.\d{1,2})?$/.test(v))){
    summary.textContent='Enter at least two dollar amounts, one per line, without currency symbols.'
    return
  }
  const equity=rows.map(v=>Math.round(Number(v)*100))
  let peak=equity[0]
  const dips=equity.map(v=>v-(peak=Math.max(peak,v)))
  const money=cents=>(cents/100).toLocaleString('en-US',{style:'currency',currency:'USD'})
  summary.textContent='Paper change '+money(equity.at(-1)-equity[0])+' · Largest drop '+money(-Math.min(...dips))
  for(const [series,title,color] of [[equity,'Account value','#2457bc'],[dips,'Below peak','#af3643']]){
    const min=Math.min(...series), max=Math.max(...series)
    const points=series.map((v,i)=>[4+392*i/(series.length-1),max===min?40:74-68*(v-min)/(max-min)])
    const panel=document.createElement('figure')
    panel.innerHTML='<figcaption>'+title+' · '+money(min)+' to '+money(max)+'</figcaption>'+
      '<svg aria-hidden="true" viewBox="0 0 400 80"><polyline fill="none" stroke="'+color+'" stroke-width="2" points="'+points.join(' ')+'"/></svg>'
    chart.append(panel)
  }
}
$('#equity').addEventListener('input',plotPortfolio)
