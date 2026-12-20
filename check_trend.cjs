// Browser checks against the served snapshots so newer daily releases are covered.
const { chromium }=require('playwright')
const assert=require('node:assert/strict')
const base=process.argv[2]||'http://127.0.0.1:8739/'
const url=new URL('?team=MIN&peer=OKC&range=7',base).href
const n=v=>v.toLocaleString('en-US',{maximumFractionDigits:1})
const signed=v=>v.toLocaleString('en-US',{maximumFractionDigits:1,signDisplay:'exceptZero'}).replace('-','−')

async function run(){
  const browser=await chromium.launch({channel:'chrome'})
  try {
    const page=await browser.newPage({viewport:{width:1240,height:900},hasTouch:true})
    const errors=[]
    page.on('pageerror',e=>errors.push(e.message))
    page.setDefaultTimeout(6000)
    const get=s=>page.locator(s)
    const trend=page.waitForResponse('**/trend.json')
    const issue=page.waitForResponse('**/daily.json')
    await page.goto(url)
    await get('#trendPlot svg').waitFor()
    const {days}=await (await trend).json()
    const daily=await (await issue).json()
    const value=(i,code)=>days.at(i).rows.find(r=>r.code===code).estimate
    assert.equal(days.at(-1).date,daily.through)
    assert(days[0].rows.every(r=>r.estimate===7500))
    assert.equal(await get('#trendTeam').inputValue(),'MIN')
    assert.equal(await get('#trendPeer').inputValue(),'OKC')
    assert.match(await get('#trendHelp').innerText(),/Both lines start at zero/)
    assert.equal(await get('#trendPlot').getAttribute('aria-valuemax'),'7')
    assert.equal(await get('#trendPlot circle').count(),2)
    for(const [code,i] of [['MIN',0],['OKC',1]]){
      assert.equal(await get('.trendKey b').nth(i).innerText(),signed(value(-1,code)-value(-8,code))+' pts')
    }
    for(const width of [320,390,768,960,1440]){
      await page.setViewportSize({width,height:850})
      await page.waitForFunction(()=>document.querySelector('#trendPlot svg').clientWidth>0)
      assert(await get('#trend').evaluate(e=>e.scrollWidth<=e.clientWidth))
      assert(await get('#trendTeam').evaluate(e=>e.scrollWidth<=e.clientWidth))
      await get('#trendPlot').tap({position:{x:4,y:60}})
      assert.equal(await get('#trendReadout time').getAttribute('datetime'),days.at(-8).date)
      await get('#trendPlot').press('ArrowRight')
      assert.equal(await get('#trendReadout time').getAttribute('datetime'),days.at(-7).date)
      await get('#trendPlot').press('Escape')
      assert.equal(await get('#trendReadout time').getAttribute('datetime'),days.at(-1).date)
    }
    await get('#trendPeer').selectOption('')
    assert.match(await get('#trendHelp').innerText(),/Bars above zero/)
    await get('[data-period=season]').press('Enter')
    assert.equal(await get('#trendPlot circle').count(),1)
    for(const t of daily.teams){
      await get('#trendTeam').selectOption(t.code)
      const series=days.map(d=>d.rows.find(r=>r.code===t.code).estimate)
      assert.equal(await get('#trendSummary strong').innerText(),n(series.at(-1)))
      assert.equal(await get('#trendSummary b').innerText(),signed(series.at(-1)-series[0])+' pts')
      assert.equal(await get('#trendPlot rect').count(),series.filter((v,i)=>i&&v!==series[i-1]).length)
      assert.equal(await get('#trendForecast strong').innerText(),signed(t[7].estimate))
      if(t[7].low<0 && t[7].high>0)assert.match(await get('#trendMeaning').innerText(),/gain and a loss/)
      assert(!/NaN|Infinity/.test(await get('#trendPlot').innerHTML()))
    }
    await page.setViewportSize({width:320,height:640})
    await get('[data-period="28"]').click()
    await get('[data-days="28"]').click()
    await get('#daily [data-trend-team=BOS]').click()
    const selector=await get('#trendTeam').boundingBox()
    assert(selector.y>=0 && selector.y+selector.height<=640)
    assert.equal(await get('#trendTeam').inputValue(),'BOS')
    assert.match(await get('#trendForecast h2').innerText(),/28-day forecast/)
    assert.equal(await get('#trendForecast strong').innerText(),signed(daily.teams.find(t=>t.code==='BOS')[28].estimate))
    await get('#trendPlot').press('Home')
    for(let i=-29;i<0;i++){
      assert.equal(await get('#trendReadout time').getAttribute('datetime'),days.at(i).date)
      assert.equal(await get('.trendKey b').innerText(),n(value(i,'BOS')))
      await get('#trendPlot').press('ArrowRight')
    }
    await get('nav a[href="#checks"]').click()
    await get('#trend').waitFor({state:'hidden'})
    await get('nav a[href="#daily"]').click()
    await get('#trendPlot svg').waitFor()
    const invalid=structuredClone(days)
    invalid[0].rows.pop()
    await page.route('**/trend.json',r=>r.fulfill({json:{days:invalid}}),{times:1})
    await page.waitForLoadState('networkidle')
    await page.reload()
    await get('#trendStatus button').waitFor()
    assert(await get('#daily tbody').isVisible())
    assert(await get('[data-trend-team]').first().isDisabled())
    await get('#trendStatus button').click()
    await get('#trendPlot svg').waitFor()
    assert(await get('[data-trend-team]').first().isEnabled())
    // An April 12 run updates history without producing another forecast.
    const closed=structuredClone(days)
    while(closed.at(-1).date<daily.lastRegularGame){
      const day=closed.at(-1)
      closed.push({date:new Date(Date.parse(day.date)+86400000).toISOString().slice(0,10),rows:day.rows})
    }
    await page.route('**/trend.json',r=>r.fulfill({json:{days:closed}}),{times:1})
    await page.waitForLoadState('networkidle')
    await page.reload()
    await get('#trendPlot svg').waitFor()
    assert.match(await get('#trendForecast').innerText(),/Regular season complete/)
    assert.equal(await get('#trendForecast strong').count(),0)
    await get('[data-period="7"]').click()
    assert(!/NaN|Infinity/.test(await get('#trendPlot').innerHTML()))
    assert.equal(await get('#trendReadout time').getAttribute('datetime'),daily.lastRegularGame)
    assert.deepEqual(errors,[])
    console.log('OK · '+days.length+' dates, 30 team trends, forecast linkage, comparison, keyboard, touch, retry and five widths')
  } finally {
    await browser.close()
  }
}
run().catch(e=>{console.error(e);process.exitCode=1})
