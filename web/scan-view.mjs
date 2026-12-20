import { names } from './logos.mjs'
import { project, scan } from './scanner.mjs'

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
  let book, rows=[], projection=[], selected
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
    const times=ranked.flatMap(r=>Object.values(book.quotes[r.code].times)).sort((a,b)=>a-b)
    $('scanAge').textContent=label(day(date.value),true)+' · '+product.selectedOptions[0].text+' · '+
      (times.length?'Entered '+stamp(times[0])+(stamp(times[0])!==stamp(times.at(-1))?' – '+stamp(times.at(-1)):'')+
      ' ET. These are typing times. Prices may already have changed.':'Estimates use games scheduled before the fixing. Select a team to see them.')
    const net=(r,key)=>r.rank?'<strong class="'+sign(r[key])+'">'+usd(r[key])+'</strong>':'—'
    results.innerHTML=rows.map(r=>{
      const status=r.error || ''
      $('err-'+r.code).textContent=status
      for(const key of ['bid','ask']) field(r.code,key).setAttribute('aria-invalid',String(!!status))
      const side=r.rank?{long:'Long',short:'Short',pass:'Pass'}[r.side]:status?'Check':'—'
      return '<tr><td>'+(r.rank??'—')+'</td><td><button data-inspect="'+r.code+'" aria-pressed="'+(selected===r.code)+
        '" aria-label="Review '+names[r.code]+(r.games?'':' · No games')+'">'+club(r.code)+
        (r.games?'':'<small>No games</small>')+'</button></td><td>'+number(r.fair,2)+'</td>'+
        '<td>'+net(r,'long')+'</td><td>'+net(r,'short')+'</td><td>'+side+'</td></tr>'
    }).join('')
    if(selected) showDetail()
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
    const math=r.rank?'<p>Bid '+number(Number(q.bid))+' · Ask '+number(Number(q.ask))+' · Spread '+number(q.ask-q.bid)+' pts. '+
      'Each point is worth '+usd(multiplier)+'. Fees and slippage total '+usd(netCost)+'.</p>'+
      '<p>Long breaks even at a final score of '+number(Number(q.ask)+netCost/multiplier,6)+'. Short breaks even at '+
      number(Number(q.bid)-netCost/multiplier,6)+'.</p>'+
      '<p><strong>What could change?</strong> '+test+' '+(supporting?'That’s one what-if. A worse outcome is possible.':'')+'</p>'+
      (edge?'<p>The advantage disappears if the final level is '+number(r.best/multiplier,6)+
        ' points '+(r.side==='long'?'below':'above')+' our estimate. An error in the starting score alone could do that.</p>':'')+
      (linked.length?'<p>These games also affect '+linked.map(f=>names[f.opp]+' ('+label(day(f.date))+')').join(', ')+'. Count those shared games when you compare risks.</p>':''):
      '<p>We need both prices and all costs to compare sides.</p>'
    detail.innerHTML='<div><h2 id="detailHead">'+club(r.code)+'</h2>'+
      '<p>Rebuilt close '+number(r.base)+' · Projected change '+signed(r.change,6)+' · Estimated fixing '+number(r.fair,6)+' pts on '+
      label(day(date.value),true)+'.</p>'+math+'<button type="button" id="backRank">Back to rankings ↑</button></div>'+
      '<div>'+(r.games?'<table><thead><tr><th>Game</th><th>Opponent</th><th>Est. pts</th></tr></thead><tbody>'+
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
