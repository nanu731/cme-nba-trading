import { names } from './logos.mjs'
import { concentration, feeWarning, project, scan, staleEntries } from './scanner.mjs'
import { ranges } from './ranges.mjs'

const $ = id => document.getElementById(id)
const codes = Object.keys(names).sort((a,b)=>names[a].localeCompare(names[b]))
const stamp = date => date.toLocaleTimeString('en-US',{timeZone:'America/New_York',hour:'numeric',minute:'2-digit',second:'2-digit'})

// Quotes, drafts and fees never leave this page. A different product or fixing
// gets a different book, even when two contracts happen to end on the same day.
export function mountScanner(issue,checks,{club,day,label,labelISO,number,signed,usd,sign,eastern}) {
  const notice=$('scanNotice'), desk=$('scanDesk'), inputs=$('scanInputs'), results=$('scanResults')
  const period=$('scanPeriod'), product=$('scanProduct'), date=$('scanDate'), order=$('scanOrder')
  const fee=$('scanFee'), slip=$('scanSlip'), paste=$('scanPaste'), message=$('pasteMessage')
  const detail=$('scanDetail'), count=$('scanCount')
  const close=checks?.days.find(d=>d.date===issue?.through)
  function stop(text){
    notice.textContent=text+' '
    const link=document.createElement('a')
    link.href='./#scanner'
    link.textContent='Check again'
    link.onclick=e=>{e.preventDefault();location.reload()}
    notice.append(link)
    notice.hidden=false
    desk.hidden=true
  }
  if(!issue || !close || issue.start>=issue.lastRegularGame) {
    stop('We need a forecast with games ahead and all 30 estimates for the previous close.')
    return ()=>{}
  }
  const start=day(issue.start)
  const end=Math.min(start+28,day(issue.lastRegularGame))
  const books=new Map(), chosenDates=new Map()
  let book, rows=[], projection=[], selected, ageTimer
  const size=()=>product.value==='standard'?'standard':'micro'
  const validDay=()=>eastern.format(new Date())===issue.start && Date.parse(issue.issuedUtc)<=Date.now()
  const field=(code,key)=>$(key+'-'+code)
  const quoteField=(code,key)=>'<td><input name="'+key+'-'+code+'" id="'+key+'-'+code+
    '" data-code="'+code+'" aria-label="'+names[code]+' '+key+'" aria-describedby="err-'+code+
    '" inputmode="numeric" autocomplete="off" spellcheck="false"></td>'
  inputs.innerHTML=codes.map(code=>'<tr><td>'+club(code)+'<span id="err-'+code+'" class="quoteError neg"></span></td>'+
    quoteField(code,'bid')+quoteField(code,'ask')+'</tr>').join('')

  function chooseDates(){
    const near=period.value==='near', weekly=product.value==='weekly'
    const key=period.value+product.value, choices=[]
    for(let n=start+(near?1:8);n<=Math.min(end,start+(near?7:28));n++){
      const d=new Date(n*86400000), weekday=d.getUTCDay()
      // A monthly date must be confirmed by the user. No trading calendar feed.
      if(weekly ? weekday===2 : weekday>0 && weekday<6 && d.getUTCDate()<=7) {
        choices.push(new Option(label(n,true)+' · '+(n-start)+'d',labelISO(n)))
      }
    }
    const empty=!choices.length
    if(empty || !weekly) choices.unshift(new Option(empty?'None in range':'Select date…',''))
    date.replaceChildren(...choices)
    date.disabled=empty
    if(chosenDates.has(key)) date.value=chosenDates.get(key)
    else if(weekly && !near && !empty) date.selectedIndex=choices.length-1
    $('scanDates').textContent=empty ?
      'No matching dates here. Try the other window or contract. We stop before the final regular-season awards.' :
      (weekly?'Weekly Micros end on a Tuesday.':'Monthly contracts end on the next month’s first trading day. Choose that day from the weekday candidates.')+
      ' Confirm the listing and date. We use the '+label(day(issue.through),true)+' rebuilt close and the forecast issued at '+stamp(new Date(issue.issuedUtc))+' ET. We don’t update for games in progress or news.'
    switchBook()
  }

  function switchBook(){
    clearTimeout(ageTimer)
    chosenDates.set(period.value+product.value,date.value)
    $('scanRisk').hidden=date.value<'2026-12-31'
    $('scanBooks').hidden=!date.value
    detail.hidden=true
    selected=null
    const key=product.value+date.value
    if(!books.has(key)) books.set(key,{quotes:{},fee:'',slip:'',paste:''})
    book=books.get(key)
    fee.value=book.fee
    slip.value=book.slip
    fee.disabled=slip.disabled=!date.value
    paste.value=book.paste
    message.textContent=''
    $('bulk').open=!!book.paste
    if(!date.value) return
    try { projection=project(issue,close,date.value) }
    catch { stop('The schedule and the index estimates don’t match. Rankings are unavailable.');return }
    for(const code of codes) for(const key of ['bid','ask']) field(code,key).value=book.quotes[code]?.[key]??''
    inputs.closest('.scroll').scrollTop=0
    results.closest('.scroll').scrollTop=0
    update()
  }

  function update(){
    if(!validDay()) return stop('This forecast is for '+label(start,true)+'. Rankings need today’s forecast.')
    if(!date.value) return
    book.fee=fee.value.trim()
    book.slip=slip.value.trim()
    const settings={size:size(),fee:book.fee,slip:book.slip}
    let problem=''
    try { rows=scan(issue,close,date.value,settings,book.quotes,order.value) }
    catch(error) {
      rows=projection
      problem=error.message
    }
    const ranked=rows.filter(r=>r.rank)
    const invalid=rows.filter(r=>r.error)
    const positives=ranked.filter(r=>r[order.value]>0)
    count.textContent=problem || (ranked.length+' of 30 ranked · '+
      (ranked.length?positives.length+' above zero'+(order.value==='best'?' on either side':' on the '+order.value+' side'):'Enter a bid and ask to start.')+
      (invalid.length?' · '+invalid.length+' to fix':''))
    const example=problem?null:feeWarning(settings)
    if(example) count.textContent+=' · Fees below the '+usd(example)+' exchange-only example for entry plus delivery. Check applicable fees.'
    const risk=concentration(ranked)
    if(risk.games) count.textContent+=' · '+risk.linked+' of '+risk.positive+' positive teams across both sides face each other in '+
      risk.games+(risk.games===1?' game':' games')+'. A single result can hurt both the long and the short.'
    showAge(ranked)
    const net=(r,key)=>r.rank?'<strong class="'+sign(r[key])+'">'+usd(r[key])+'</strong>':'—'
    results.innerHTML=rows.map(r=>{
      const status=r.error || ''
      $('err-'+r.code).textContent=status
      for(const key of ['bid','ask']) field(r.code,key).setAttribute('aria-invalid',String(!!status))
      const side=r.rank?{long:'Long',short:'Short',pass:'Pass'}[r.side]:status?'Check':'—'
      return '<tr><td>'+(r.rank??'—')+'</td><td><button data-inspect="'+r.code+'" aria-pressed="'+(selected===r.code)+
        '" aria-label="Review '+names[r.code]+(r.games?'':' · No games')+'">'+club(r.code)+
        (r.games?'':'<small>No games</small>')+'</button></td><td>'+number(r.fair,2)+
        (r.games?'<small>'+r.games+(r.games===1?' game':' games')+'</small>':'')+'</td>'+
        '<td>'+net(r,'long')+'</td><td>'+net(r,'short')+'</td><td>'+side+'</td></tr>'
    }).join('')
    if(selected) showDetail()
  }

  function showAge(ranked){
    clearTimeout(ageTimer)
    const times=ranked.flatMap(r=>Object.values(book.quotes[r.code].times)).sort((a,b)=>a-b)
    const now=Date.now(), stale=staleEntries(ranked,book.quotes,now)
    $('scanAge').textContent=label(day(date.value),true)+' · '+product.selectedOptions[0].text+' · '+
      (times.length?'Entered '+stamp(times[0])+(stamp(times[0])!==stamp(times.at(-1))?' – '+stamp(times.at(-1)):'')+
      ' ET. These are typing times. Prices may already have changed.':'Estimates use games scheduled before the fixing. Select a team to see them.')+
      (stale?' Recheck '+stale+(stale===1?' team':' teams')+' with a bid or ask typed over 5 seconds ago.':'')
    // Update the warning without replacing the focused ranking button.
    for(const row of ranked){
      const old=staleEntries([row],book.quotes,now)
      $('err-'+row.code).textContent=old?'Recheck price':''
    }
    const next=times.find(time=>now-time<=5000)
    if(next) ageTimer=setTimeout(()=>showAge(ranked),5001-(now-next))
  }

  function hurdles(r){
    if(!r.games) return ''
    const average=(Math.round(r.fair*1e6)/1e6-r.base)/r.games
    let digits=2
    // Resolve near ties without padding routine comparisons with tiny decimals.
    while(r.hurdles && digits<9 && ['short','long'].some(side=>
      r[side]!==0 && signed(average,digits)===signed(r.hurdles[side],digits))) digits++
    const forecast=signed(average,digits)
    if(!r.hurdles) return '<p>We expect '+forecast+' index points per game. Add both prices and costs to see what it takes to break even.</p>'
    return '<section class="hurdles"><h3>What would the team need to average?</h3>'+
      '<p>Index points per game over '+r.games+(r.games===1?' game':' games')+', after your costs. These are rounded thresholds.</p>'+
      '<div><span>Short below<b>'+signed(r.hurdles.short,digits)+'</b></span>'+
      '<span>Our estimate<b>'+forecast+'</b></span>'+
      '<span>Long above<b>'+signed(r.hurdles.long,digits)+'</b></span></div>'+
      '<p>Between those two cutoffs, neither side makes money. A negative number means the team loses index points.</p></section>'
  }

  function scenarios(r){
    if(!r.games) return ''
    const band=ranges[r.games]
    if(!band) return '<p>We don’t have enough comparable forecasts for '+r.games+' games to show a range.</p>'
    const points=[
      ['Low',r.fair+band.low,r.tails?.low],
      ['Forecast',r.fair,r],
      ['High',r.fair+band.high,r.tails?.high],
    ]
    const marker=100*(-band.low)/(band.high-band.low)
    const adverse=r.tails && r.side!=='pass' ? (r.side==='long'?r.tails.low.long:r.tails.high.short) : null
    const caution=adverse===null?'':'<p class="stressResult">At the '+(r.side==='long'?'low':'high')+
      ' end, the '+r.side+' would go from '+usd(r.best)+' to '+usd(adverse)+'.</p>'
    return '<section class="missRange"><h3>What if our forecast misses?</h3>'+
      '<p>We took past misses with the same number of games left and applied them to this estimate. The dot marks our forecast.</p>'+
      '<svg aria-hidden="true" width="100%" height="24"><line x1="1%" x2="99%" y1="12" y2="12" stroke="#a4b7f4" stroke-width="6" stroke-linecap="round"/>'+
      '<circle cx="'+marker+'%" cy="12" r="7" fill="#234cd9" stroke="white" stroke-width="2"/></svg>'+
      '<div class="rangeValues">'+points.map(([label,value,net])=>'<div><span>'+label+'</span><b>'+number(value,6)+'</b>'+
          (r.rank?'<span>Long '+usd(net.long)+'</span><span>Short '+usd(net.short)+'</span>':'')+'</div>').join('')+'</div>'+
      caution+'<p>In 2025–26, '+band.inside+' of '+band.tested+' comparable forecasts ('+number(100*band.inside/band.tested)+
      '%) landed inside. Results can fall outside this range. Games overlap, and this leaves out any error in our starting score. <a href="/research.html#gameCounts" target="_blank" rel="noopener">How we checked (new tab)</a></p></section>'
  }

  function showDetail(){
    const r=rows.find(row=>row.code===selected)
    const q=book.quotes[r.code], multiplier=size()==='micro' ? 0.1 : 10
    const netCost=Number(book.fee)+Number(book.slip)*multiplier
    const supporting=r.driver
    const edge=r.rank && r.side!=='pass'
    const test=supporting?'If the game against the '+names[supporting.opp]+' on '+label(day(supporting.date))+
      ' adds zero instead of '+signed(supporting.change,2)+' points, the '+r.side+' estimate goes from '+usd(r.best)+' to '+usd(r.stress)+'.':
      edge?'No game moves the projection in favor of the '+r.side+' side. Check the starting level and the quote.':
      'Neither side clears costs at these prices.'
    const linked=r.fixtures.filter(f=>rows.some(t=>t.code===f.opp && t.rank))
    const opposite=linked.filter(f=>edge && rows.some(t=>t.code===f.opp && t.side!=='pass' && t.side!==r.side))
    const opponents=games=>games.map(f=>names[f.opp]+' ('+label(day(f.date))+')').join(', ')
    const math=r.rank?'<p>Bid '+number(Number(q.bid))+' · Ask '+number(Number(q.ask))+' · Spread '+number(q.ask-q.bid)+' pts. '+
      'Each point is worth '+usd(multiplier)+'. Fees and slippage total '+usd(netCost)+'.</p>'+
      (edge?'<p>For the '+r.side+', doubling fees and slippage leaves '+usd(r.doubleCosts)+
        '. Separately, a one-point worse entry at the original costs leaves '+usd(r.worsePrice)+'.</p>':'')+
      '<p>Long breaks even at a final score of '+number(Number(q.ask)+netCost/multiplier,6)+'. Short breaks even at '+
      number(Number(q.bid)-netCost/multiplier,6)+'.</p>'+
      '<p><strong>What could change?</strong> '+test+' '+(supporting?'That’s one what-if. A worse outcome is possible.':'')+'</p>'+
      (edge?'<p>The advantage disappears if the final level is '+number(r.best/multiplier,6)+
        ' points '+(r.side==='long'?'below':'above')+' our estimate. An error in the starting score alone could do that.</p>':'')+
      (linked.length?'<p>Shared games with other priced teams include '+opponents(linked)+'.</p>':'')+
      (opposite.length?'<p class="stressResult">Our estimates favor the opposite side for '+opponents(opposite)+
        '. Going long on one team and short on its opponent can make the same surprise hurt twice.</p>':''):
      (r.games?'':'<p>We need both prices and all costs to compare sides.</p>')
    detail.innerHTML='<div><h2 id="detailHead">'+club(r.code)+'</h2>'+
      '<p>Rebuilt close '+number(r.base)+' · Projected change '+signed(r.change,6)+' · Estimated fixing '+number(r.fair,6)+' pts on '+
      label(day(date.value),true)+'.</p>'+hurdles(r)+math+
      '<p>For practice only. We can’t confirm the official close or whether these prices are still available.</p>'+
      '<button type="button" id="backRank">Back to rankings ↑</button></div>'+
      '<div>'+scenarios(r)+(r.games?'<table><thead><tr><th>Game</th><th>Opponent</th><th>Est. pts</th></tr></thead><tbody>'+
        r.fixtures.map(f=>'<tr><td>'+label(day(f.date))+'</td><td>'+names[f.opp]+'</td><td>'+signed(f.change,2)+'</td></tr>').join('')+
        '</tbody></table>':'<p>No scheduled games before this fixing. Our estimate stays at the rebuilt close.</p>')+'</div>'
    detail.hidden=false
    $('backRank').onclick=()=>results.querySelector('[data-inspect="'+selected+'"]').focus()
  }

  function capture(code){
    const quote=book.quotes[code]??={times:{}}
    for(const key of ['bid','ask']){
      const value=field(code,key).value.trim()
      if(value!==quote[key]) quote.times[key]=new Date()
      quote[key]=value
    }
  }
  inputs.oninput=e=>{capture(e.target.dataset.code);update()}
  fee.oninput=slip.oninput=update
  order.onchange=()=>{update();results.closest('.scroll').scrollTop=0}
  results.onclick=e=>{
    const button=e.target.closest('[data-inspect]')
    if(!button) return
    selected=button.dataset.inspect
    for(const b of results.querySelectorAll('button')) b.setAttribute('aria-pressed',String(b===button))
    showDetail()
    detail.focus()
    detail.scrollIntoView({block:'start'})
  }
  $('viewRanks').onclick=e=>{e.preventDefault();$('rankHead').focus()}
  period.onchange=product.onchange=chooseDates
  date.onchange=switchBook
  paste.oninput=()=>{book.paste=paste.value;message.textContent=''}
  $('scanAdd').onclick=()=>{
    const batch=new Map()
    for(const [i,line] of paste.value.trim().split(/\r?\n/).entries()){
      // A single formatted price such as "BOS 9,053" must not split into two.
      const parts=line.trim().split(line.includes(',') ? /\s*,\s*/ : /\s+/)
      const [team,bid,ask]=parts, code=team.toUpperCase()
      if(/^[a-z]{3},\s*[+-]?\d{1,3},\d{3}$/i.test(line.trim())){
        message.textContent='Check line '+(i+1)+'. That looks like one price with a thousands comma. Use spaces between the code, bid and ask. No rows changed.'
        return
      }
      if(parts.length!==3 || !Object.hasOwn(names,code) || batch.has(code) ||
         ![bid,ask].every(v=>/^[+-]?(?:0|[1-9]\d*)$/.test(v) && Number.isSafeInteger(+v)) || +bid>=+ask){
        message.textContent='Check line '+(i+1)+'. Use one separator throughout, one row per team code and whole points with bid below ask. No rows changed.'
        return
      }
      if(book.quotes[code]?.bid || book.quotes[code]?.ask){
        message.textContent='You already entered a price for '+names[code]+'. Edit its row or leave it out of the paste. No rows changed.'
        return
      }
      batch.set(code,{bid,ask})
    }
    for(const [code,q] of batch){
      field(code,'bid').value=q.bid
      field(code,'ask').value=q.ask
      capture(code)
    }
    paste.value=book.paste=''
    message.textContent='Added prices for '+batch.size+(batch.size===1?' team.':' teams.')
    update()
  }
  if(!validDay()) stop('This forecast is for '+label(start,true)+'. Rankings need today’s forecast.')
  else {
    desk.hidden=false
    notice.hidden=true
    chooseDates()
  }
  return ()=>{if(!validDay() && !desk.hidden) stop('A new day has started. Reload for today’s forecast.')}
}
