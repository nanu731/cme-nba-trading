// Browser smoke test, run with Playwright available and an isolated headless Chrome.
const { chromium } = require('playwright')
const assert = require('node:assert/strict')
const study = require('../../web/study.json')
const blends = require('../../web/blends.json')
const matchup = require('../../web/matchup.json')
const optimized = require('../../web/optimized.json')
const url = process.argv[2] || 'http://127.0.0.1:8739/'

async function checkRanks(panel,models,count){
  const ranked=Object.entries(models).sort((a,b)=>a[1].rmse-b[1].rmse)
  assert.equal(ranked.length,count)
  assert.deepEqual(await panel.locator('tbody tr').evaluateAll(rows=>rows.map(r=>[...r.cells].map(c=>c.textContent))),
    ranked.map(([name,m])=>[String(1+ranked.findIndex(([,s])=>s.rmse===m.rmse)),
      name==='WalkForward'?'Walk-forward':name==='Fixed'?'Fixed 75%':name.replace(/(.+)Half$/,'$1 50/50').replace(/Splice$/,' splice'),
      m.rmse.toFixed(2),m.mae.toFixed(2)]))
}

async function run() {
  const {names,logoURL}=await import('../../web/logos.mjs')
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
    // Keep the quoted scenarios reproducible even on stale days and after the season.
    const scanner=await browser.newPage()
    scanner.setDefaultTimeout(3500)
    scanner.on('pageerror',e=>errors.push(e.message))
    const scan=selector=>scanner.locator(selector)
    const issue=require('../../web/daily.json'), history=require('../../web/checks.json')
    const close=history.days.find(d=>d.date===issue.through)
    await scanner.route('**/daily.json',r=>r.fulfill({json:issue}))
    await scanner.route('**/checks.json',r=>r.fulfill({json:history}))
    await scanner.clock.setFixedTime(new Date(issue.start+'T12:00:00Z'))
    await scanner.goto(url)
    await scan('#daily a[href="#scanner"]').click()
    await scan('#portfolio summary').click()
    await scan('#equity').fill('100\n130\n90\n110')
    assert.equal(await scan('#curves svg').count(),2)
    assert.equal(await scan('#equityReadout').innerText(),'Paper change $10.00 · Largest drop $40.00')
    await scan('#equity').fill('100\ninvalid')
    assert.equal(await scan('#curves svg').count(),0)
    await scan('#portfolio summary').click()
    await scan('#scanDesk').waitFor()
    assert.equal(await scan('#scanDate').inputValue(),'2026-12-22')
    assert.equal(await scan('#scanInputs tr').count(),30)
    await scan('#bulk summary').press('Enter')
    await scan('#scanPaste').fill('DAL,8037,8039\nATL,8015,8015')
    await scan('#scanAdd').click()
    assert.match(await scan('#pasteMessage').innerText(),/line 2/)
    assert.equal(await scan('#bid-DAL').inputValue(),'')
    // Synthetic quotes put Dallas first for long, Atlanta first for short, all others inside the spread.
    const quotes=close.rows.map(({code,estimate})=>code==='DAL'?'DAL,8037,8039':
      code==='ATL'?'ATL,8013,8015':[code,estimate-200,estimate+200].join(','))
    await scan('#scanPaste').fill(quotes.join('\n'))
    await scan('#scanAdd').click()
    await scanner.keyboard.press('Tab')
    assert.equal(await scanner.evaluate(()=>document.activeElement.id),'viewRanks')
    await scanner.keyboard.press('Enter')
    assert.equal(await scanner.evaluate(()=>document.activeElement.id),'rankHead')
    await scan('#scanFee').fill('0.30')
    assert.equal(await scan('#scanResults strong').count(),0)
    await scan('#scanSlip').fill('2')
    assert.match(await scan('#scanCount').innerText(),/30 of 30 ranked · 2 above zero/)
    const top=scan('#scanResults tr').first()
    for(const [order,team,net,side] of [['best','ATL','$1.5368','Short'],['long','DAL','$1.00','Long'],['short','ATL','$1.5368','Short']]){
      await scan('#scanOrder').selectOption(order)
      assert.equal(await top.locator('button').getAttribute('data-inspect'),team)
      assert.equal(await top.locator('strong.pos').textContent(),net)
      assert.equal(await top.locator('td').last().textContent(),side)
    }
    await top.locator('button').press('Enter')
    assert.equal(await scan('#detailHead').textContent(),names.ATL)
    assert.equal(await scan('#scanDetail tbody tr').count(),1)
    assert.match(await scan('#scanDetail').innerText(),/doubling fees and slippage leaves \$1\.0368.*one-point worse entry at the original costs leaves \$1\.4368/)
    assert.match(await scan('#scanDetail').innerText(),/Fees and slippage total \$0\.50/)
    assert.match(await scan('#scanDetail').innerText(),/Oklahoma City Thunder.*\$1\.5368 to -\$1\.00/)
    assert.deepEqual(await scan('.hurdles b').allTextContents(),['−10','−25.37','+2'])
    assert.match(await scan('.missRange').innerText(),/502 of 630/)
    assert.match(await scan('.missRange .stressResult').innerText(),/high end.*short.*-\$/)
    await scan('#bid-OKC').fill('0')
    await scan('#ask-OKC').fill('1')
    assert.match(await scan('#scanDetail').innerText(),/opposite side for Oklahoma City Thunder/)
    await scan('#bid-OKC').fill('')
    await scan('#ask-OKC').fill('')
    assert(!/opposite side/.test(await scan('#scanDetail').innerText()))
    const okc=close.rows.find(t=>t.code==='OKC').estimate
    await scan('#bid-OKC').fill(String(okc-200))
    await scan('#ask-OKC').fill(String(okc+200))
    await scanner.setViewportSize({width:320,height:850})
    assert(await scanner.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),'320px scanner with rankings and details')
    await scan('#backRank').press('Enter')
    assert.equal(await scanner.evaluate(()=>document.activeElement.dataset.inspect),'ATL')
    await scan('[data-inspect="DAL"]').click()
    assert.equal(await scan('#scanDetail .hurdles, #scanDetail .missRange').count(),0)
    await scan('[data-inspect="ATL"]').click()
    await scan('#bid-ATL').fill('8015')
    assert.match(await scan('#scanCount').innerText(),/29 of 30 ranked.*1 to fix/)
    assert.equal(await scan('#bid-ATL').getAttribute('aria-invalid'),'true')
    assert.equal(await scan('#scanDetail strong').count(),0)
    assert.equal(await scan('#scanDetail .hurdles, #scanDetail .rangeValues span:not(:first-child)').count(),0)
    assert.match(await scan('.missRange').innerText(),/502 of 630/)
    await scan('#scanPeriod').selectOption('far')
    assert.equal(await scan('#bid-ATL').inputValue(),'')
    assert.equal(await scan('#scanFee').inputValue(),'')
    assert(await scan('#scanDetail').isHidden())
    await scan('#bulk summary').click()
    for (const ambiguous of ['BOS 9,053','BOS,9,153']) {
      await scan('#scanPaste').fill(ambiguous)
      await scan('#scanAdd').click()
      assert.match(await scan('#pasteMessage').innerText(),/line 1/)
      assert.equal(await scan('#bid-BOS').inputValue(),'')
      assert.equal(await scan('#ask-BOS').inputValue(),'')
    }
    await scan('#scanProduct').selectOption('micro')
    await scan('#scanDate').selectOption('2027-01-04')
    await scan('#bid-DAL').fill('8037')
    await scan('#ask-DAL').fill('8039')
    await scan('#scanFee').fill('0.50')
    await scan('#scanSlip').fill('1')
    await scanner.clock.setFixedTime(new Date(issue.start+'T12:15:00Z'))
    await scan('#ask-DAL').fill('8040')
    assert.match(await scan('#scanAge').innerText(),/typed over 5 seconds ago/)
    assert.match(await scan('#scanAge').innerText(),/7:00:00 AM.*7:15:00 AM/)
    const level=issue.teams.find(t=>t.code==='DAL')[28].fixtures.filter(f=>f.date<'2027-01-04')
      .reduce((sum,f)=>sum+f.change,close.rows.find(t=>t.code==='DAL').estimate)
    const longNet=async()=>Number((await top.locator('strong').first().textContent()).replace(/[$,]/g,''))
    assert(Math.abs(await longNet()-((level-8040-1)*0.1-0.50))<0.0001)
    await scan('#scanProduct').selectOption('standard')
    await scan('#scanDate').selectOption('2027-01-04')
    assert.equal(await scan('#bid-DAL').inputValue(),'')
    await scan('#bid-DAL').fill('8037')
    await scan('#ask-DAL').fill('8040')
    await scan('#scanFee').fill('1')
    await scan('#scanSlip').fill('1')
    assert.match(await scan('#scanCount').innerText(),/\$7\.00 exchange-only/)
    assert(Math.abs(await longNet()-((level-8040-1)*10-1))<0.0001)
    // A profitable scenario must not look like a tie after rounding.
    await scan('#bid-HOU').fill('9093')
    await scan('#ask-HOU').fill('9095')
    await scan('#scanFee').fill('0.30')
    await scan('#scanSlip').fill('2')
    await scan('[data-inspect="HOU"]').click()
    const [,expected,required]=await scan('.hurdles b').allTextContents()
    assert(Number(expected)>Number(required))
    assert.equal(await scan('.rangeValues div:nth-child(2) b').textContent(),'9,097.051545')
    assert(await scanner.evaluate(()=>document.documentElement.scrollWidth<=innerWidth))
    await scan('#scanProduct').selectOption('micro')
    assert.equal(await scan('#bid-DAL').inputValue(),'8037')
    await scan('#scanProduct').selectOption('weekly')
    await scan('#scanPeriod').selectOption('near')
    assert.equal(await scan('#scanFee').inputValue(),'0.30')
    assert.equal(await scan('#ask-ATL').inputValue(),'8015')
    await scanner.clock.setFixedTime(new Date('2026-12-21T12:00:00Z'))
    await scan('nav a[href="#daily"]').click()
    await scan('nav a[href="#scanner"]').click()
    await scan('#scanNotice').waitFor()
    assert(await scan('#scanDesk').isHidden())
    await scanner.close()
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
    // Pre-launch and missing data must leave the original test readable.
    const waiting=await browser.newPage()
    waiting.setDefaultTimeout(5000)
    await waiting.route('**/trial.json',r=>r.fulfill({json:{start:'2026-12-21',pending:true}}))
    await waiting.goto(new URL('#forward',url).href)
    await waiting.locator('#trial h2').waitFor()
    assert.match(await waiting.locator('#trial').innerText(),/First run scheduled for Dec 21, 2026/)
    assert.match(await waiting.locator('#marketTrial').innerText(),/Waiting for the first pregame check/)
    await waiting.route('**/trial.json',r=>r.fulfill({status:404}))
    await waiting.reload()
    await waiting.locator('#trial a').waitFor()
    assert.match(await waiting.locator('#marketTrial').innerText(),/comparison unavailable/)
    assert.equal(await waiting.locator('#forward tbody tr').count(),30)
    // Simulate a matured daily comparison without altering the original sealed study.
    const clubs=fn=>Object.fromEntries(Object.keys(names).map(code=>[code,fn()]))
    const points={games:3,Paired:8,Rotation:12,Persistence:10}
    const totals={Paired:2,Rotation:2,Persistence:0}
    const metrics={mae:totals,rmse:totals}
    const morning={lineup:'expected',usedFive:false,applied:1,inactive:0,fallback:false}
    const trial={availability:{at:'2027-01-04T15:05:00Z',sleeper:true,teams:clubs(()=>morning)},start:'2027-01-04',playerThrough:'2027-01-02',windows:{
      7:{controlRmse:totals,preview:{ATL:{...morning,lineup:'confirmed',usedFive:true,at:'2027-01-04T23:30:00Z',Rotation:17,Persistence:15}},
        due:'2027-01-11',teams:clubs(()=>points),pending:7,blocked:0,scored:1,...metrics,
        byTeam:clubs(()=>metrics),latest:{start:'2026-12-28',teams:clubs(()=>({...points,actual:10}))}},
      28:{due:'2027-02-01',teams:null,pending:14,blocked:0,scored:0},
    }}
    const marketRow={games:3,at:'2027-01-04T23:15:00Z',Paired:8}
    const pair={ATL:{...marketRow,opp:'BOS',Market:18,DARKO:14,Mix:16},
      BOS:{...marketRow,opp:'ATL',Market:-2,DARKO:2,Mix:0}}
    const score=rmse=>({rmse,mae:rmse})
    const results={Market:score(3),Paired:score(6),DARKO:score(1),Mix:score(2)}
    const estimates=Market=>({Market,Paired:8,Persistence:10,Rotation:12,Depth:4,NoMoves:6,
      RotationHalf:(12+Market)/2,DepthHalf:(4+Market)/2,NoMovesHalf:(6+Market)/2,
      RotationSplice:Market-1,DepthSplice:Market-3,NoMovesSplice:Market-5,
      Matchup:Market-2.6,Fixed:Market-2.8,EqualSplice:Market-3})
    const weights={Market:.70,Rotation:.15,Depth:.10,NoMoves:.05}
    const combined={ATL:{...pair.ATL,blends:estimates(18),weights},
      BOS:{...pair.BOS,blends:estimates(-2),weights:{...weights}}}
    const blendResults={Market:score(3),Paired:score(6),Persistence:score(5),Rotation:score(4),Depth:score(2),NoMoves:score(2),
      RotationHalf:score(3.5),DepthHalf:score(2.5),NoMovesHalf:score(2.5),RotationSplice:score(1),DepthSplice:score(2),NoMovesSplice:score(1.5),
      Matchup:{rmse:1.2,mae:1.1},Fixed:score(1.3),EqualSplice:score(1.4)}
    trial.market={scheduled:3,checked:2,windows:{
      7:{due:'2027-01-11',teams:combined,pending:2,blocked:0,scored:2,matched:2,results,blends:{scored:2,results:blendResults},
        common:{...results,Rotation:score(4),Persistence:score(5)}},
      28:{due:'2027-02-01',teams:pair,pending:2,blocked:0,scored:0,matched:0,results:null,common:null,blends:{scored:0,results:null}}
    }}
    const independent=Object.fromEntries(['RotationSplice','DepthSplice','NoMovesSplice','EqualSplice'].map(k=>[k,blendResults[k]]))
    trial.market.windows[7].optimized={alias:'RotationSplice',first:'2026-12-21',selected:false,reserved:2,blocked:1,blocks:1,scored:2,results:independent}
    trial.market.windows[28].optimized={alias:'NoMovesSplice',first:'2026-12-21',selected:false,reserved:0,blocked:0,blocks:0,scored:0,results:null}
    const auditScores=Object.fromEntries(Object.entries({...independent,Paired:score(4)}).map(([k,v])=>[k,{...v,worst:8}]))
    const audit={alias:'RotationSplice',origins:3,missedDays:0,emptyDays:1,scheduled:4,matched:2,missed:1,pending:1,
      scored:1,fallback:1,blocked:0,blocks:1,full:auditScores,results:auditScores,gaps:{noPair:1,noCheck:0,incomplete:0},
      concentration:{teams:2,wins:1,checks:0,robust:null,dates:1,robustDates:null},tuesday:{flips:1,rows:4,matched:2,blocked:0,
        rmse:{aligned:3,rolling:4,paired:6,equal:3,flat:9}}}
    Object.assign(trial.market.windows[7],{audit,daily:audit})
    const brokenPair=structuredClone(trial)
    delete brokenPair.market.windows[7].teams.BOS
    await waiting.route('**/trial.json',r=>r.fulfill({json:brokenPair}))
    await waiting.reload()
    await waiting.locator('#trial select').waitFor()
    assert.match(await waiting.locator('#marketTrial').innerText(),/comparison unavailable/)
    assert.equal(await waiting.locator('#marketTrial table').count(),0)
    const changedMatchup=structuredClone(matchup)
    changedMatchup[7].models.RotationSplice.rmse++
    await waiting.route('**/matchup.json',r=>r.fulfill({json:changedMatchup}))
    const changedBlend=structuredClone(blends)
    changedBlend[28].models.Market.rmse++
    await waiting.route('**/blends.json',r=>r.fulfill({json:changedBlend}))
    for(const damage of [
      w=>delete w.teams.BOS.blends,
      w=>delete w.teams.BOS.blends.Matchup,
      w=>delete w.blends.results.Fixed,
      w=>delete w.teams.ATL.weights,
      w=>Object.assign(w.teams.BOS.weights,{Rotation:.10,Depth:.15}),
      w=>{for(const team of Object.values(w.teams)) team.weights.Market=.80},
    ]){
      const incomplete=structuredClone(trial)
      damage(incomplete.market.windows[7])
      await waiting.route('**/trial.json',r=>r.fulfill({json:incomplete}))
      await waiting.reload()
      await waiting.locator('#trial select').waitFor()
      assert.match(await waiting.locator('#marketTrial').innerText(),/Combined comparison unavailable/,String(damage))
      assert.equal(await waiting.locator('#marketTrial > table tbody tr').count(),4)
      assert.equal(await waiting.locator('#blendScores, #blendTeams, #liveWeights').count(),0)
    }
    await waiting.locator('nav a[href="#backtest"]').click()
    await waiting.locator('#marketReplay').waitFor()
    assert.match(await waiting.locator('#marketReplay').innerText(),/Matchup replay unavailable/)
    assert.equal(await waiting.locator('#matchupSummary, #matchupWeights').count(),0)
    await checkRanks(waiting.locator('#marketRanks'),blends[7].models,28)
    await waiting.locator('[data-days="28"]').click()
    assert.match(await waiting.locator('#marketReplay').innerText(),/Combined replay unavailable/)
    await checkRanks(waiting.locator('#marketRanks'),require('../../web/market.json')[28].models,22)
    const changed=structuredClone(optimized)
    changed[7].fit.weights.Depth=.2
    await waiting.route('**/optimized.json',r=>r.fulfill({json:changed}))
    await waiting.route('**/matchup.json',r=>r.fulfill({json:matchup}))
    await waiting.reload()
    await waiting.locator('[data-days="7"]').click()
    await checkRanks(waiting.locator('#marketRanks'),matchup[7].models,31)
    assert.match(await waiting.locator('#marketReplay').innerText(),/Weight comparison unavailable/)
    await waiting.close()
    await page.route('**/trial.json',r=>r.fulfill({json:trial}))
    await find('nav a[href="#forward"]').click()
    await find('#forward tbody').waitFor()
    assert.equal(await find('#forward tbody tr').count(),30)
    const players=require('../../web/rotation-forward.json')
    const rotation=require('../../web/rotation.json')
    for(const n of [7,28]){
      await find('[data-days="'+n+'"]').click()
      await find('#pregameRows').waitFor()
      assert.match(await find('#marketTrial').innerText(),/2 of 3 games processed, including failed checks and late attempts. 1 with a saved pair/)
      assert.equal(await find('#pregameRows tbody tr').count(),2)
      assert.deepEqual(await find('#pregameRows tbody tr').first().locator('td').allTextContents().then(r=>r.slice(3)),
        ['+8','+18','+14','+16'])
      if(n===7){
        assert.deepEqual(await find('#marketTrial > table tbody tr').first().locator('td').allTextContents(),['DARKO','1.00','1.00'])
        await find('#marketTrial summary').filter({hasText:'Compare with morning models'}).click()
        await find('#calendarTrial summary').click()
        assert.match(await find('#calendarTrial').innerText(),/All starts · overlapping games/)
        await find('#calendarTrial summary').click()
        assert.equal(await find('#marketTrial details[open] tbody tr').count(),6)
        assert.match(await find('#calendarTrial').innerText(),/2 of 4 games/)
        assert.match(await find('#calendarTrial').innerText(),/1 of 4 team forecasts/)
        await checkRanks(find('#blendScores'),blendResults,15)
        await checkRanks(find('#optimizedForward'),independent,4)
        assert.match(await find('#optimizedForward').innerText(),/2 reserved · 1 scored · 1 blocked/)
        assert.match(await find('#marketTrial').innerText(),/2 matched team forecasts scored/)
        await find('#blendTeams summary').press('Enter')
        assert.equal(await find('#blendTeams tbody tr').count(),6)
        assert.deepEqual(await find('#blendTeams tbody tr').first().locator('td').allTextContents(),
          [names.ATL,'Rotation','+12','+18','+15','+17'])
        assert.deepEqual(await find('#blendTeams tbody tr').last().locator('td').allTextContents(),
          [names.BOS,'NoMoves','+6','−2','+2','−7'])
        assert.equal(await find('#liveWeights tbody tr').count(),1)
        const live=await find('#liveWeights tbody tr td').allTextContents()
        assert.deepEqual(live.slice(-6),['70%','15%','10%','5%','+15.4','−4.6'])
        await find('#trial select').waitFor()
        assert.match(await find('#trial').innerText(),/through Jan 2, 2027/)
        assert.equal(await find('#trial .scroll tbody tr').count(),30)
        assert.match(await find('#trial').innerText(),/Without news/)
        await find('#trial select').selectOption('news')
        assert.match(await find('#trial .scroll').innerText(),/Expected · ignored/)
        await find('#trial select').selectOption('preview')
        assert.match(await find('#trial .scroll').innerText(),/Confirmed · used/)
        assert.equal(await find('#trial .scroll tbody tr').count(),30)
        assert.match(await find('#trial .scroll').innerText(),/\+17/)
        await find('#trial select').selectOption('latest')
        assert.equal(await find('#trial .scroll th').nth(2).innerText(),'Actual')
        for(const metric of ['mae','rmse']){
          await find('#trial select').selectOption(metric)
          assert.deepEqual(await find('#trial .scroll tbody tr').first().locator('td:not(:first-child)').allTextContents(),['2','2','0'])
        }
      }else{
        assert.match(await find('#marketTrial').innerText(),/0 scored/)
        assert.match(await find('#marketTrial').innerText(),/No combined forecasts/)
        assert.match(await find('#optimizedForward').innerText(),/Waiting for the first complete window/)
        assert.equal(await find('#blendScores, #blendTeams, #liveWeights').count(),0)
        assert.equal(await find('#marketTrial > table').count(),0)
        await find('#trial select').waitFor({state:'detached'})
        assert.match(await find('#trial').innerText(),/No complete set/)
        assert.equal(await find('#trial table').count(),0)
      }
      const shown=await find('#forward tbody tr').evaluateAll(rows=>rows.map(row=>
        [row.querySelector('.club').title,row.cells[3].textContent]))
      for(const [code,r] of Object.entries(players.windows[n].teams)){
        const cell=shown.find(([name])=>name===names[code])[1]
        assert.equal(cell,r.estimate.toLocaleString('en-US',{maximumFractionDigits:1,signDisplay:'exceptZero'}).replace('-','−'))
      }
    }
    await find('nav a[href="#backtest"]').click()
    await find('#backtest h2').first().waitFor()
    for (const n of [7,28]) {
      await find('[data-days="'+n+'"]').click()
      assert.match(await find('#backtest').innerText(), n===7?/13 \/ 24/:/Adjusted wins by 2.43/)
      const stats=rotation[n]
      const depth=require('../../web/depth.json')[n]
      assert.equal(await find('#backtest > .paper').count(),7)
      const market=require('../../web/market.json')[n]
      assert.match(await find('#marketReplay').innerText(),new RegExp(market.games+' of '+market.eligible+' games'))
      const replay=matchup[n]
      await checkRanks(find('#marketRanks'),optimized[n].models,32)
      const fitted=await find('#optimizedSummary').innerText()
      assert(fitted.includes(optimized[n].audit.tuesday.all.scores.Frozen.rmse.toFixed(2)))
      assert(fitted.includes(optimized[n].models.WalkForward.rmse.toFixed(2)))
      assert.match(fitted,n===7?/151 of 184/:/No earlier window/)
      await find('#marketReplay details:not(.period) summary').last().press('Enter')
      const summary=await find('#matchupSummary').innerText()
      assert.match(summary,/Matchup/)
      assert.match(summary,/RMSE/)
      assert(summary.includes(replay.models.Matchup.rmse.toFixed(2)))
      assert(summary.includes(Math.min(...Object.values(blends[n].models).map(m=>m.rmse)).toFixed(2)))
      const example=await find('#matchupWeights').textContent()
      for(const code of replay.example.teams) assert(example.includes(names[code]))
      for(const share of Object.values(replay.example.weights))
        assert(example.includes((100*share).toLocaleString('en-US',{maximumFractionDigits:1})+'%'))
      for(const value of replay.example.estimates)
        assert(example.includes(value.toLocaleString('en-US',{maximumFractionDigits:1,signDisplay:'exceptZero'}).replace('-','−')))
      assert.equal(await find('#marketReplay details.period').count(),n===7?2:0)
      if(n===7){
        assert.match(await find('#marketReplay').innerText(),/On December starts/)
        for(const [i,sample] of [optimized[n].december,optimized[n].november].entries()){
          const subset=find('#marketReplay details.period').nth(i)
          await subset.locator('summary').click()
          await checkRanks(subset,sample.models,32)
        }
      }else assert.match(await find('#marketReplay').innerText(),/No full 28-day window/)
      assert.equal(await find('#depthModels tbody tr').nth(1).locator('td').nth(2).innerText(),depth.models.Depth.rmse.toFixed(2))
      assert.equal(await find('#depthCheck svg').count(),6)
      assert.match(await find('#depthCheck').innerText(),new RegExp(depth.wins+' of '+depth.blocks))
      for(const item of await find('#depthCheck details summary').all())await item.click()
      assert.match(await find('#depthCheck').innerText(),new RegExp(depth.trade.n+' team forecasts'))
      assert.equal(await find('#depthCheck details tbody tr').count(),9)
      assert.match(await find('#rotation').innerText(),new RegExp(stats.wins+' of '+stats.blocks))
      const row=find('[aria-label="Player model comparison"] tbody tr').nth(2)
      assert.equal(await row.locator('td').nth(2).innerText(),stats.models.Rotation.rmse.toFixed(2))
      await find('#rotationTeams summary').click()
      assert.equal(await find('#rotationTeams tbody tr').count(),30)
      await find('#influence summary').click()
      assert.equal(await find('#influence table').first().locator('tbody tr').count(),n===7?24:6)
      assert.equal(await find('#influence table').last().locator('tbody tr').count(),30)
    }
    await find('#backtest summary').last().click()
    assert.equal(await find('#backtest .highlight').count(),1)
    for(const width of [320,390,768,1024,1440]){
      await page.setViewportSize({width,height:850})
      for(const hash of ['#daily','#scanner','#checks','#calendar','#forward','#backtest','#outlook']){
        await find('nav a[href="'+hash+'"]').click()
        await find(hash).waitFor()
        const guide=find('[data-guide]:visible')
        assert.equal(await guide.count(),1)
        assert.equal(await guide.getAttribute('data-guide'),hash)
        await guide.locator('summary').press('Enter')
        assert(await guide.locator('p').first().isVisible())
        assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+hash)
        if(hash==='#forward'){
          await find('[data-days="7"]').click()
          await find('#blendTeams summary').press('Enter')
          assert(await find('#blendScores').evaluate(el=>el.scrollWidth<=el.clientWidth),width+' combined scores')
          assert(await find('#blendTeams .scroll').isVisible())
          assert(await find('#liveWeights tbody tr').isVisible())
          await find('#trial select').selectOption('latest')
          assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),width+' daily trial')
        }
        if(hash==='#backtest') assert(await find('#rotationModels').evaluate(el=>el.scrollWidth<=el.clientWidth),width+' player models')
        if(hash==='#backtest') assert(await find('#depthModels').evaluate(el=>el.scrollWidth<=el.clientWidth),width+' roster models')
        if(hash==='#backtest') assert(await find('#marketRanks').evaluate(el=>el.scrollWidth<=el.clientWidth),width+' market models')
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
    await find('nav a[href="#backtest"]').click()
    await find('#optimizedSummary a[href="/audit.html"]').click()
    assert.match(await find('article h1').innerText(),/project a profit/)
    assert.match(await find('#controls').innerText(),/verdict/)
    assert.equal(await find('article table').nth(1).locator('tbody tr').count(),6)
    const cuts=await find('article table').first().locator('tbody tr').allTextContents()
    for(const [i,k] of ['Uncut','Frozen','EqualSplice','Paired','Flat'].entries()){
      for(const n of [7,28])assert(cuts[i].includes(optimized[n].audit.tuesday.all.scores[k].rmse.toFixed(2)))
    }
    assert.equal((await find('#simple ~ p').allTextContents()).join(' ').trim().split(/\s+/).length,400)
    for (const width of [320,768,1280]) {
      await page.setViewportSize({width,height:820})
      assert(await page.evaluate(()=>document.body.scrollWidth<=innerWidth &&
        document.querySelector('article').scrollWidth<=document.querySelector('article').clientWidth))
    }
    await page.setViewportSize({width:390,height:845})
    await find('nav a[href="/research.html"]').click()
    assert.match(await find('#gameCounts').innerText(),/196 of 271/)
    assert.match(await find('#market').innerText(),/each by their sum/)
    assert.match(await find('#persistence').innerText(),/464\.33/)
    assert.match(await find('#investors').innerText(),/−0\.974/)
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
    await page.route('**/rotation-forward.json',r=>r.fulfill({json:{}}))
    await page.route('**/market.json',r=>r.fulfill({json:{7:{games:3,eligible:1},28:{models:{}}}}))
    await page.route('**/trial.json',r=>r.fulfill({json:{windows:{7:{},28:{}}}}))
    await page.route('**/depth.json',r=>r.fulfill({json:{7:{n:720,blocks:24}}}))
    await page.route('**/rotation.json',r=>r.fulfill({json:{7:{n:720,blocks:24}}}))
    await page.waitForLoadState('networkidle')
    await page.reload()
    await find('nav a[href="#forward"]').click()
    await find('#forward tbody').waitFor()
    assert.match(await find('#forwardResult').innerText(),/unavailable/)
    await find('#trial a').waitFor()
    assert.match(await find('#trial').innerText(),/unavailable/)
    assert.equal(await find('#forward tbody tr').count(),30)
    await find('nav a[href="#backtest"]').click()
    await find('#backtest h2').first().waitFor()
    assert.match(await find('#backtest').innerText(),/comparison is unavailable/)
    assert.match(await find('#backtest').innerText(),/Roster test unavailable/)
    assert.match(await find('#backtest').innerText(),/Market replay unavailable/)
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
    console.log('OK · 30 team logos and fallback, '+checks.days.length*30+' index estimates, 60 daily and 60 archived projections, 60 Rotation forecasts, benchmarks, influence, scanner, calendar, spread costs, paper status, stale dates, filtering, panels, keyboard, prices, 5 widths, navigation, unavailable data')
  } finally { await browser.close() }
}
run().catch(error=>{console.error(error);process.exitCode=1})
