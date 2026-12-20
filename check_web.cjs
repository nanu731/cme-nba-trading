// Browser smoke test, run with Playwright available and an isolated headless Chrome.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const study = require('./web/study.json')
const url = process.argv[2] || 'http://127.0.0.1:8739/'

async function run() {
  const {names,logoURL}=await import('./web/logos.mjs')
  const browser = await chromium.launch({channel:'chrome'})
  try {
    const page = await browser.newPage({viewport:{width:1390,height:950}})
    page.setDefaultTimeout(3500)
    const errors = []
    page.on('pageerror',e => errors.push(e.message))
    let faviconAborts=0,logoAborts=0
    const decodedLogos=new Set()
    page.on('requestfailed',r => {
      // Chrome requests the favicon again on hash changes and can cancel it on
      // the next navigation. Check the actual logo image on both pages below.
      if (r.resourceType()==='other' && new URL(r.url()).pathname==='/mark.svg' &&
          r.failure()?.errorText==='net::ERR_ABORTED') faviconAborts++
      // Playwright routing disables cache. Count only repeat requests canceled
      // after this exact team image was verified and decoded in this browser.
      else if (r.resourceType()==='image' && decodedLogos.has(r.url()) &&
          r.failure()?.errorText==='net::ERR_ABORTED') logoAborts++
      else errors.push([r.url(),r.resourceType(),r.failure()?.errorText])
    })
    page.on('response',r => { if (r.status() >= 400) errors.push(r.url()) })
    const snapshot = page.waitForResponse('**/daily.json')
    const coverage = page.waitForResponse('**/checks.json')
    await page.goto(url)
    const daily = await (await snapshot).json()
    const find = selector=>page.locator(selector)
    await find('.logo img').evaluate(img=>img.decode())
    await find('#daily tbody').waitFor()
    const logos=await find('#daily tbody .teamLogo').evaluateAll(async images=>{
      // Explicitly exercise lazy images in rows beyond the initial viewport.
      images.forEach(img=>img.loading='eager')
      await Promise.all(images.map(img=>img.decode()))
      return images.map(img=>[img.closest('button').dataset.trendTeam,img.src,img.naturalWidth,img.alt])
    })
    assert.equal(new Set(logos.map(row=>row[1])).size,30)
    for (const [code,src,width,alt] of logos) {
      assert.equal(src,logoURL(code))
      assert(width>=64)
      assert.equal(alt,'')
      decodedLogos.add(src)
      assert.equal(await find('[data-trend-team="'+code+'"]').getAttribute('aria-label'),'Chart '+names[code])
    }
    if (daily.paper.reason==='no_entitlement') {
      assert.match(await find('#daily').innerText(),/30 missing quotes/)
      assert.match(await find('#daily').innerText(),/0 fills/)
      assert.match(await find('#daily').innerText(),/Net result unknown/)
    }
    for(const horizon of [28,7]) {
      await find('[data-days="'+horizon+'"]').press('Enter')
      const rows=await find('#daily tbody tr').evaluateAll(rows=>rows.map(tr=>
        Array.from(tr.cells,td=>td.textContent)))
      assert.equal(rows.length,30)
      const ranked=[...daily.teams].sort((a,b)=>b[horizon].estimate-a[horizon].estimate)
      rows.forEach(([name,games,change,range],index)=>{
        const t=ranked[index], p=t[horizon]
        assert.equal(name,names[t.code])
        assert.equal(+games,p.games)
        assert(Math.abs(parseFloat(change.replace('−','-').replace(',',''))-p.estimate)<0.051)
        assert.deepEqual(range.split(' to ').map(v=>Number(v.replace('−','-').replace(',',''))),
          [p.low,p.high].map(v=>Number(v.toFixed(0))))
      })
    }
    for (const horizon of [7,28]) {
      await find('[data-days="'+horizon+'"]').click()
      await find('#compare').click()
      const differences=await find('.comparing tbody tr').evaluateAll(rows=>rows.map(tr=>Array.from(tr.cells,c=>c.textContent)))
      assert.equal(differences.length,30)
      let previous=Infinity
      for (const [name,paired,adjusted,gap,form,drift] of differences) {
        const p=daily.teams.find(t=>names[t.code]===name)[horizon]
        const expected=p.estimate-p.benchmarks.Adjusted
        assert(Math.abs(expected)<=previous)
        previous=Math.abs(expected)
        const actual=[paired,adjusted,gap,form,drift].map(s=>Number(s.replace('−','-').replace(',','')))
        const values=[p.estimate,p.benchmarks.Adjusted,expected,p.benchmarks.Form,p.benchmarks.Drift]
        assert(actual.every((a,i)=>Math.abs(a-values[i])<.051))
      }
      await find('#compare').click()
    }
    await find('#daily a[href="#checks"]').click()
    await find('#checkRows').waitFor()
    assert(await find('.switch').isHidden())
    const checks=await (await coverage).json()
    const latest=checks.days.filter(d=>Date.parse(d.dueUtc)<=Date.parse(checks.checkedUtc)).at(-1)
    assert.equal(await find('#checkDate').inputValue(),(latest??checks.days[0]).date)
    assert.equal(await find('#checkDate option').count(),checks.days.length)
    const labels={no_license:'No license',pending_publication:'Pending',missing:'Missing',invalid:'Invalid',private:'Private'}
    for (const d of checks.days) {
      await find('#checkDate').selectOption(d.date)
      assert.equal(await find('#checkRisk').isVisible(),d.methodReview)
      const rows=await find('#checkRows tr').evaluateAll(rows=>rows.map(tr=>Array.from(tr.cells,c=>c.textContent)))
      assert.equal(rows.length,30)
      const expected=[...d.rows].sort((a,b)=>b.estimate-a.estimate||a.code.localeCompare(b.code))
      rows.forEach(([team,base,regular,cup,estimate,status],i)=>{
        const r=expected[i]
        assert.deepEqual(Object.keys(r).sort(),['code','cup','estimate','regular','status'])
        assert.equal(team,names[r.code])
        assert.equal(status,labels[r.status])
        assert.deepEqual([base,regular,cup,estimate].map(s=>Number(s.replace('−','-').replaceAll(',',''))),
          [7500,r.regular,r.cup,7500+r.regular+r.cup])
      })
      if(d.rows.every(r=>r.status==='no_license')){
        assert.match(await find('#checkCoverage').innerText(),/30 of 30 official values unavailable/)
        assert.match(await find('#checkReason').innerText(),/cannot be checked/)
      }
      if(d.rows.every(r=>r.status==='pending_publication'))
        assert.match(await find('#checkCoverage').innerText(),/Awaiting publication/)
    }
    await find('[data-check-sort=code]').press('Enter')
    assert.equal(await find('#checkRows .fullName').first().innerText(),names.ATL)
    await find('[data-check-sort=code]').click()
    assert.equal(await find('#checkRows .fullName').first().innerText(),names.WAS)
    await find('nav a[href="#calendar"]').click()
    if (Date.parse(daily.lastRegularGame)-Date.parse(daily.start)>=2*86400000) {
      await find('#calBoard tbody').waitFor()
      assert.equal(await find('#calBoard tbody tr').count(),30)
      await find('#calTeam').selectOption('BOS')
      if(daily.start==='2026-12-20'){
        assert.equal(await find('#near').inputValue(),'2026-12-22')
        assert.equal(await find('#far').inputValue(),'2027-01-12')
        assert.match(await find('#counts').innerText(),/18 teams/)
        assert.match(await find('#delta').innerText(),/13\.6/)
        assert(await find('#methodRisk').isVisible())
      }
      await find('#calc summary').click()
      for (const [k,v] of Object.entries({nearBid:7350,nearAsk:7352,farBid:7387,farAsk:7390,fee:1,slip:1,other:0}))
        await find('#pair [name='+k+']').fill(String(v))
      await find('#pair button').click()
      assert.match(await find('#pairResult').innerText(),/35.*40/)
      await find('#calTeam').selectOption('IND')
      assert.equal(await find('#pairResult').innerText(),'')
      assert.equal(await find('#pair [name=nearBid]').inputValue(),'')
      await find('#near').selectOption({index:0})
      await find('#far').selectOption({index:0})
      assert((await find('#near').inputValue())<(await find('#far').inputValue()))
      if (daily.start==='2026-12-20') assert(await find('#methodRisk').isHidden())
    } else await find('#noCalendar').waitFor()
    await find('nav a[href="#outlook"]').click()
    await find('#teamName').waitFor()
    assert.equal(await find('[data-team]').count(),30)
    for (const horizon of [7,28]) {
      await find('[data-days="'+horizon+'"]').click()
      for(const team of study.teams) {
        await find('[data-team="'+team.code+'"]').click()
        const projection=team[horizon]
        assert.equal(await find('#teamName').innerText(),names[team.code])
        assert.equal(await find('#panel tbody tr').count(),projection.fixtures.length)
        const shown=await find('#stats strong').first().innerText()
        assert(Math.abs(parseFloat(shown.replace('−','-').replace(',',''))-projection.estimate)<0.051)
      }
    }
    await find('[data-sort=name]').click()
    assert.equal(await find('[data-team]').first().getAttribute('data-team'),'ATL')
    const search=find('input[type=search]')
    await search.fill('nobody')
    assert(await find('#empty').isVisible())
    await find('#empty button').click()
    await search.fill('Boston')
    await page.keyboard.press('Tab')
    await find('[data-team=BOS]').press('Enter')
    await find('[data-panel=drivers]').click()
    assert.equal(await find('#panel tbody tr').count(),7)
    await find('[data-panel=history]').click()
    assert.equal(await find('#panel tbody tr').count(),study.teams.find(t=>t.code==='BOS').path.length)
    await find('[data-panel=models]').click()
    assert.equal(await find('#panel tbody tr').count(),4)
    await find('#check').press('Enter')
    await find('#scenario summary').press('Enter')
    assert.match(await find('#scenario details').innerText(),/15 × \$0.10/)
    await find('#scenario summary').press('Space')
    await find('[name=mode]').selectOption('own')
    for(const [key,value] of Object.entries({anchor:'7515',ask:'7500',bid:'7498',fee:'0.30',slip:'2'}))
      await find('#quote [name='+key+']').fill(value)
    await find('#quote button').click()
    assert.match(await find('#result').innerText(),/\$1\.00/)
    assert.match(await find('#result').innerText(),/Only the long estimate/)
    await find('[name=anchor]').fill('7505')
    await find('#quote button').click()
    assert.match(await find('#result').innerText(),/Neither estimate clears costs/)
    await find('[name=bid]').fill('7500')
    await find('#quote button').click()
    assert.match(await find('#result').innerText(),/bid below ask/)
    await page.keyboard.press('Escape')
    assert.equal(await page.evaluate(()=>document.activeElement.id),'check')
    await search.fill('NOP')
    await find('[data-team=NOP]').click()
    await find('[data-days="7"]').click()
    await find('#check').click()
    await find('[name=size]').selectOption('standard')
    for(const [key,value] of Object.entries({anchor:'7500',ask:'7332',bid:'7331',fee:'19.05',slip:'0'}))
      await find('#quote [name='+key+']').fill(value)
    await find('#quote button').click()
    assert.equal(await find('.outputs b').first().textContent(),'$0.00003')
    await page.keyboard.press('Escape')
    await search.fill('SAS')
    await find('[data-team=SAS]').click()
    await find('#check').click()
    await find('[name=mode]').selectOption('date')
    for(const [key,value] of Object.entries({anchor:'7500',ask:'7500',bid:'7499',fee:'1',slip:'1',fixing:'2026-12-22'}))
      await find('#quote [name='+key+']').fill(value)
    await find('#quote button').click()
    assert.match(await find('#result').innerText(),/7,664\.33 pts from 2 games/)
    await page.keyboard.press('Escape')
    await find('nav a[href="#forward"]').click()
    await find('#forward tbody').waitFor()
    assert.equal(await find('#forward tbody tr').count(),30)
    await find('nav a[href="#backtest"]').click()
    await find('#backtest h2').first().waitFor()
    for (const n of [7,28]) {
      await find('[data-days="'+n+'"]').click()
      assert.match(await find('#backtest').innerText(), n===7?/13 \/ 24/:/Adjusted wins by 2.43/)
      await find('#influence summary').click()
      assert.equal(await find('#influence table').first().locator('tbody tr').count(),n===7?24:6)
      assert.equal(await find('#influence table').last().locator('tbody tr').count(),30)
    }
    await find('#backtest summary').last().click()
    assert.equal(await find('#backtest .highlight').count(),1)
    for(const width of [320,390,768,1024,1440]){
      await page.setViewportSize({width,height:850})
      for(const hash of ['#daily','#checks','#calendar','#forward','#backtest','#outlook']){
        await find('nav a[href="'+hash+'"]').click()
        await find(hash).waitFor()
        const guide=find('[data-guide]:visible')
        assert.equal(await guide.count(),1)
        assert.equal(await guide.getAttribute('data-guide'),hash)
        await guide.locator('summary').press('Enter')
        assert(await guide.locator('p').first().isVisible())
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+hash)
        await guide.locator('summary').press('Space')
        assert(await guide.locator('p').first().isHidden())
        if(hash==='#daily') assert(await find('#daily .scroll').evaluate(el=>el.scrollWidth<=el.clientWidth))
        if(hash==='#checks') assert(await find('#checks .scroll').evaluate(el=>el.scrollWidth<=el.clientWidth),width+' checks table')
      }
    }
    await page.setViewportSize({width:390,height:845})
    // A failed team mark must reveal the name in compact layouts.
    await find('nav a[href="#daily"]').click()
    const mark=find('[data-trend-team="BOS"]')
    await mark.waitFor()
    await mark.locator('img').dispatchEvent('error')
    assert(await mark.locator('img').isHidden())
    assert.equal(await mark.innerText(),names.BOS)
    assert(await mark.locator('.fullName').evaluate(el=>el.clientWidth>1))
    await find('nav a[href="#outlook"]').click()
    await find('a[href="#board"]').click()
    await find('nav a[href="#backtest"]').click()
    await find('#backtest').waitFor()
    await page.goBack()
    await find('#board').waitFor()
    await find('nav a[href="/research.html"]').click()
    await find('details').first().waitFor()
    await find('.logo img').evaluate(img=>img.decode())
    assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    assert(await find('nav a[href="/#checks"]').isVisible())
    await find('nav a[href="/#outlook"]').click()
    await find('#teamName').waitFor()
    await find('nav a[href="#daily"]').click()
    await find('#daily tbody').waitFor()
    await page.clock.setFixedTime(new Date(daily.start+'T12:00:00Z'))
    await page.waitForLoadState('networkidle')
    await page.reload()
    await find('#daily tbody').waitFor()
    assert(await find('#stale').isHidden())
    // Before Eastern midnight the UTC calendar is already on the issue date.
    await page.clock.setFixedTime(new Date(daily.start+'T03:00:00Z'))
    await page.waitForLoadState('networkidle')
    await page.reload()
    await find('#stale').waitFor()
    const incomplete=structuredClone(daily)
    delete incomplete.teams[0][28].high
    await page.route('**/daily.json',r=>r.fulfill({json:incomplete}))
    await page.waitForLoadState('networkidle')
    await page.reload()
    await find('#daily a').first().waitFor()
    assert.equal(await find('#daily tbody').count(),0)
    const pending=checks.days.find(d=>Date.parse(d.dueUtc)>Date.parse(checks.checkedUtc))
    const cutoff=pending?Date.parse(pending.dueUtc):Date.parse(latest.dueUtc)+25*3600000
    await page.clock.setFixedTime(new Date(pending?cutoff-1000:checks.checkedUtc))
    await find('nav a[href="#checks"]').click()
    await find('#checkRows').waitFor()
    assert(await find('#checkStale').isHidden())
    await page.clock.setFixedTime(new Date(cutoff))
    await page.waitForLoadState('networkidle')
    await page.reload()
    await find('#checkStale').waitFor()
    const badChecks=structuredClone(checks)
    badChecks.days[0].rows[0].estimate++
    await page.route('**/checks.json',r=>r.fulfill({json:badChecks}))
    await page.waitForLoadState('networkidle')
    await page.reload()
    await find('#checkLoad button').waitFor()
    assert.equal(await find('#checkRows tr').count(),0)
    await find('nav a[href="#outlook"]').click()
    await find('#teamName').waitFor()
    assert.deepEqual(errors,[])
    const damaged=structuredClone(study)
    delete damaged.teams[1][7].low
    await page.route('**/study.json',r=>r.fulfill({json:damaged}))
    await page.waitForLoadState('networkidle')
    await page.reload()
    await find('#load a').first().waitFor()
    assert(await find('#desk').isHidden())
    if (faviconAborts) console.log('Chrome canceled favicon reloads during navigation',faviconAborts)
    if (logoAborts) console.log('Chrome canceled repeated logo loads during navigation',logoAborts)
    console.log('OK · 30 team logos and fallback, '+checks.days.length*30+' index estimates, 60 daily and 60 archived projections, benchmarks, influence, calendar, spread costs, paper status, stale dates, filtering, panels, keyboard, prices, 5 widths, navigation, unavailable data')
  } finally { await browser.close() }
}
run().catch(error=>{console.error(error);process.exitCode=1})
