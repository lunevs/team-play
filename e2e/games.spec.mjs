import {test,expect} from '@playwright/test'
import {fixSeed,games,languages,labels,mouse,openGame,sizes,start,state} from './lib/games.mjs'
import {layout,readability,report,shots,tvText,tvTextCrowded} from './lib/inspect.mjs'

const unique=list=>[...new Map(list.map(x=>[JSON.stringify(x),x])).values()]

function watch(page){
  const errors=[]
  page.on('pageerror',e=>errors.push('pageerror: '+e.message))
  page.on('console',m=>{if(m.type()==='error')errors.push('console: '+m.text()+' '+(m.location().url??''))})
  page.on('response',r=>{if(r.status()>=400)errors.push(r.status()+' '+r.url())})
  return errors
}

// Видимый текст не содержит ключей перевода, служебных значений и русских букв в en и es.
async function checkLanguage(page,lang,where){
  await expect(page.locator('html')).toHaveAttribute('lang',lang)
  const text=await page.evaluate(()=>document.title+'\n'+[...document.querySelectorAll('dialog[open],main')].map(e=>e.innerText).join('\n'))
  expect.soft(text.match(/@@\w*|\bundefined\b|\bNaN\b|\[object/g)??[],'Служебный текст: '+where).toEqual([])
  if(lang!=='ru')expect.soft(text.match(/.*[А-Яа-яЁё].*/g)??[],'Русский текст: '+where).toEqual([])
}

const finalText={
  mars:'#mission h2',fortress:'#mission h2',business:'#month',island:'#day',easter:'#board .final h2'
}
async function checkFinal(page,id){
  expect((await state(page)).finished).toBe(true)
  const winners=await page.evaluate(()=>gameModule.results(match.data.session).winners.map(w=>{
    const t=match.data.session.position.teams.find(t=>t.id===w)
    return localize(t.name)
  }))
  const heading=page.locator(finalText[id])
  await expect(heading).toBeVisible()
  for(const name of winners)await expect(heading).toContainText(name,{ignoreCase:true})
  await expect(page.locator('#go,.go')).toHaveCount(id==='easter'?0:1)
  if(id!=='easter')await expect(page.locator('#go,.go')).toBeHidden()
}

for(const [id,game] of Object.entries(games))for(const lang of languages){
  test.describe(`${id} · ${labels[lang]}`,()=>{
    test('партия от каталога до финала',async({page})=>{
      const errors=watch(page)
      await fixSeed(page)
      await openGame(page,id,lang)
      await checkLanguage(page,lang,'настройки')
      await start(page)
      const press=mouse(page)
      const {rounds}=await state(page)
      for(let turn=0;turn<rounds&&!(await state(page)).finished;turn++){
        // Два хода идут с настоящей анимацией кубиков, остальные без неё.
        if(turn===2)await page.emulateMedia({reducedMotion:'reduce'})
        await checkLanguage(page,lang,'ход '+(turn+1))
        await game.turn(page,press)
        await expect(page.locator('#dice-stage')).toBeHidden({timeout:5000})
        await expect.poll(async()=>(await state(page)).turn).toBe(turn+1)
        await expect(page.locator('main')).not.toHaveJSProperty('inert',true)
      }
      await checkFinal(page,id)
      await checkLanguage(page,lang,'финал')
      expect(errors).toEqual([])
    })

    for(const teams of game.teams)test(`вёрстка и читаемость, команд: ${teams}`,async({page},info)=>{
      const found=[],texts=[]
      const limit=teams<4?tvText:tvTextCrowded
      await page.emulateMedia({reducedMotion:'reduce'})
      await fixSeed(page)
      const probe=async(stage,shoot=false)=>{
        // Убираем указатель, чтобы не измерять состояние наведения.
        await page.mouse.move(0,0)
        for(const size of sizes){
          await page.setViewportSize(size)
          await page.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))))
          const at=size.width+'x'+size.height
          for(const issue of await layout(page))found.push({stage,at,...issue})
          if(shoot)await page.screenshot({path:shots([id,lang,teams,stage,at].join('-'))})
        }
        await page.setViewportSize(sizes[0])
      }
      const read=async stage=>{for(const t of await readability(page))texts.push({stage,...t})}
      if(teams===game.teams[0]){
        await page.goto('/')
        await page.getByRole('combobox').selectOption(lang)
        await probe('catalog',true);await read('catalog')
        await page.goto(`/games/${id}/`)
        await probe('detail',true);await read('detail')
      }
      await openGame(page,id,lang,{teams})
      await probe('setup',true);await read('setup')
      await start(page)
      const press=mouse(page)
      for(let turn=0;!(await state(page)).finished;turn++){
        await probe('turn'+(turn+1),turn<2)
        if(turn<2)await read('turn'+(turn+1))
        if(id==='easter'&&!turn){
          await press('#board .category:first-child button:first-of-type')
          // Останавливаем таймер, чтобы время не вышло во время измерений.
          await press('#seconds + button')
          await probe('question',true);await read('question')
          await press('#board .primary')
          await probe('answer',true);await read('answer')
          await press('#board .line button')
          await press('#board .category:first-child button:first-of-type')
          await page.evaluate(()=>{position().open.until=1})
          await expect(page.locator('#board [role=status]')).toBeVisible()
          await probe('expired',true);await read('expired')
          await press('#board .primary')
          await press('#undo')
        }
        if(turn===1){
          const theme=await page.locator('html').getAttribute('data-theme')
          const other=theme==='dark'?'light':'dark'
          const flip=v=>page.evaluate(v=>document.documentElement.setAttribute('data-theme',v),v)
          await flip(other);await read('turn2-'+other)
          await page.screenshot({path:shots([id,lang,teams,'turn2-'+other].join('-'))})
          await flip(theme)
        }
        await game.turn(page,press)
      }
      await probe('final',true);await read('final')

      const small=unique(texts.filter(t=>t.size<limit&&/[\p{L}\p{N}]/u.test(t.text)).map(({stage,where,size,text})=>({stage,where,size,text})))
      const pale=unique(texts.filter(t=>t.contrast!==null&&t.contrast<t.need).map(({stage,where,text,contrast,need,size})=>({stage,where,text,contrast,need,size})))
      await report(info,[id,lang,teams].join('-'),{layout:unique(found),small,pale,total:texts.length})
      const show=(list,f)=>[...new Set(list.map(f))]
      expect.soft(show(found.filter(x=>x.type!=='dialog-scroll'),x=>`${x.type} @ ${x.at} ${x.where}`),'Вёрстка').toEqual([])
      expect.soft(show(small,x=>`${x.size}px ${x.where}`),`Текст мельче ${limit}px на экране 1920×1080`).toEqual([])
      expect.soft(show(pale,x=>`${x.contrast}:1 < ${x.need}:1 ${x.where}`),'Контраст').toEqual([])
    })

    test('партия с клавиатуры',async({page},info)=>{
      const log=[],lost=[],noRing=[],selectLost=[]
      await page.emulateMedia({reducedMotion:'reduce'})
      await fixSeed(page)
      const active=()=>page.evaluate(()=>{
        const e=document.activeElement
        if(!e||e===document.body)return null
        const s=getComputedStyle(e)
        return {label:e.tagName.toLowerCase()+' '+(e.ariaLabel||e.innerText||e.name||'').trim().slice(0,40).replace(/\s+/g,' '),
          ring:s.outlineStyle!=='none'&&parseFloat(s.outlineWidth)>0}
      })
      // Только Tab, стрелки и Enter: мышь в этой проверке не используется.
      const press=async(selector,{value}={})=>{
        const target=page.locator(selector)
        await expect(target).toBeEnabled()
        let tabs=0
        const reach=async()=>{
          while(!await target.evaluate(e=>e===document.activeElement)){
            if(++tabs>150)throw Error('Tab не доходит до '+selector)
            await page.keyboard.press('Tab')
          }
        }
        await reach()
        const now=await active()
        if(!now.ring)noRing.push(now.label)
        if(value===undefined)await page.keyboard.press('Enter')
        else for(let i=0;i<8&&await target.inputValue()!==value;i++){
          // Поле перерисовывается после каждой стрелки, поэтому к нему приходится возвращаться.
          if(i&&!await active())selectLost.push(selector)
          await reach()
          await page.keyboard.press('ArrowDown')
        }
        if(value!==undefined)await expect(target).toHaveValue(value)
        log.push({selector,tabs})
      }
      await page.goto('/')
      const lister=page.getByRole('combobox')
      while(!await lister.evaluate(e=>e===document.activeElement))await page.keyboard.press('Tab')
      for(let i=0;i<4&&await lister.inputValue()!==lang;i++)await page.keyboard.press('ArrowDown')
      await expect(lister).toHaveValue(lang)
      await press(`article:has([data-game="${id}"]) a.cta`)
      await page.waitForURL(`**/games/${id}/`)
      await press('a.cta')
      await expect(page.locator('#party-setup')).toBeVisible()
      await press('#party-setup .accept')
      await expect(page.locator('#party-setup')).toBeHidden()
      log.length=0
      const {rounds}=await state(page)
      const step=async(...args)=>{
        await press(...args)
        if(!await active())lost.push(args[0])
      }
      while(!(await state(page)).finished)await game.turn(page,step)
      await checkFinal(page,id)
      // Escape закрывает настройки и возвращает фокус на кнопку.
      await press('#setup-open')
      await page.keyboard.press('Escape')
      await expect(page.locator('#party-setup')).toBeHidden()
      const back=await page.locator('#setup-open').evaluate(e=>e===document.activeElement)
      const total=log.reduce((s,x)=>s+x.tabs,0)
      await report(info,[id,lang,'keyboard'].join('-'),{actions:log.length,tabs:total,rounds,worst:Math.max(...log.map(x=>x.tabs)),lost:lost.length,example:[...new Set(lost)].slice(0,5),noRing:unique(noRing),selectLost:selectLost.length,back})
      expect.soft(back,'Фокус возвращается после Escape').toBe(true)
      expect.soft(unique(noRing),'Элементы без рамки фокуса').toEqual([])
      expect.soft(selectLost.length,'Список сбрасывает фокус при выборе стрелками').toBe(0)
      expect.soft(lost.length,`Потеря фокуса после нажатия (${lost.length} из ${log.length} действий, Tab нажат ${total} раз)`).toBe(0)
    })
  })
}

test('олимпиада: таймер идёт сам и закрывает вопрос без ответа',async({page})=>{
  const errors=watch(page)
  await page.clock.install()
  await openGame(page,'easter','ru',{teams:2})
  const timer=page.locator('#party-setup [name=timer]')
  await expect(timer).toHaveValue('30')
  await start(page)
  const tile=n=>page.locator('#board .category:first-child button').nth(n)
  const seconds=page.locator('#seconds')
  const over=page.locator('#board [role=status]')
  await tile(0).click()
  await expect(seconds).toHaveText('30')
  await expect(page.locator('#board')).not.toContainText('Запустить таймер')
  await page.clock.runFor(10_000)
  await expect(seconds).toHaveText('20')
  await page.locator('#seconds + button').click()
  await page.clock.runFor(60_000)
  await expect(seconds).toHaveText('20')
  await page.locator('#seconds + button').click()
  await page.clock.runFor(21_000)
  await expect(over).toHaveText('Время вышло. Вопрос остался без ответа')
  expect((await state(page)).turn).toBe(1)
  await page.locator('#board .primary').click()
  await expect(tile(0)).toBeDisabled()

  await page.locator('#setup-open').click()
  await timer.selectOption('60')
  await page.locator('#party-setup .accept').click()
  expect((await state(page)).turn).toBe(1)
  await tile(1).click()
  await page.clock.runFor(59_000)
  await expect(over).toBeHidden()
  // Показ ответа останавливает отсчёт, ведущий спокойно начисляет баллы.
  await page.locator('#board .primary').click()
  await page.clock.runFor(60_000)
  await page.locator('#board .answer ~ .controls button').first().click()
  expect(await page.evaluate(()=>match.data.session.position.teams.map(t=>t.score))).toEqual([20,0])
  expect(errors).toEqual([])
})
