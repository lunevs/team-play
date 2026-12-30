import {simulate} from '../packages/simulator/index.mjs'
import {IDBFactory} from 'fake-indexeddb'
import {loadGame} from '../packages/engine/load.mjs'
const modules={mars:await loadGame('mars'),fortress:await loadGame('fortress')}
import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createContext,runInContext} from 'node:vm'
import {languages,detect,languageKey,locales} from '../packages/i18n/languages.ts'
import {installLanguage} from '../packages/i18n/play.mjs'

function openGame(id,storage,legacy=false,indexedDB,console){
  const elements={},listeners={}
  const element=id=>elements[id]??={style:{},classList:{toggle(){}},add(){},setAttribute(){},showModal(){},append(...nodes){(this.children??=[]).push(...nodes)}}
  const context=createContext({
    indexedDB,console,clearInterval(){},setInterval(){},navigator:{languages:['es-MX']},innerWidth:640,addEventListener(type,fn){(listeners[type]??=[]).push(fn)},
    localStorage:{removeItem:k=>storage.delete(k),getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v)},
    NodeFilter:{},Option:class {},structuredClone,
    document:{documentElement:{},body:{classList:{toggle(){}}},
      createTreeWalker:()=>({nextNode:()=>false}),createElement:()=>({}),getElementById:element,querySelector:id=>id==='#party-setup'?null:element(id)}
  })
  context.window=context
  const run=code=>runInContext(code,context)
  run('Math.random=()=>0.94')
  const folder='games/'+id
  const file=legacy?'backup/'+(id==='mars'?'mars':'defence')+'-kids.html':folder+'/play.html'
  const html=readFileSync(file,'utf8')
  if(!legacy){
    run(modules[id].browserSource)
    const messages={}
    for(const lang of locales){
      const read=path=>JSON.parse(readFileSync(path,'utf8'))
      messages[lang]={...read('packages/i18n/locales/'+lang+'/common.json'),...read(folder+'/locales/'+lang+'/play.json')}
      for(const [,key] of (html+modules[id].browserSource).matchAll(/@@(\w+)@@/g))assert.ok(messages[lang][key],lang+'/'+key)
    }
    context.messages=messages
    run(`const languages=${JSON.stringify(languages)};(${installLanguage})(languages,${detect},'${languageKey}',messages)`)
  }
  let ready
  for(const [,code] of html.matchAll(/<script>([\s\S]*?)<\/script>/g))ready=run(code)
  if(!legacy)assert.doesNotMatch(html,/game-language/)
  return {run,element,ready,get lang(){return context.document.documentElement.lang},
    change(lang,event='pageshow'){
      storage.set(languageKey,lang)
      for(const fn of listeners[event])fn({key:languageKey})
    }}
}

for(const id of ['mars','fortress']){
  const mars=id==='mars'
  const turn=mars?`game.mute=true;game.s.picks.forEach(p=>Object.assign(p,{b:'mine',c:risk[game.s.day]}));advance()`
    :`state.teams.forEach(t=>t.choice=RISKS[state.turnIndex][0]);resolveTurn()`
  const log=mars?'page':'notes'
  const history=app=>{
    if(mars)app.run('book(0)')
    return app.element(log).innerHTML
  }
  test(id+' switches during play and restores the language and choices',()=>{
    const storage=new Map(),app=openGame(id,storage)
    assert.equal(app.lang,'es')
    app.run(turn)
    app.run(mars?'game.s.picks[0].c=1;render()':"state.teams[0].choice='B';render()")
    const key='rollio.pending.'+id,before=storage.get(key)
    assert.match(history(app),/🎲/)
    for(const lang of ['ru','en','es','en']){
      app.change(lang)
      assert.equal(storage.get(key),before)
      const text=history(app)+app.element('mission').innerHTML
      assert.doesNotMatch(text,/@@|undefined/)
      if(lang!=='ru')assert.doesNotMatch(text,/[а-яё]/i)
    }
    assert.equal(openGame(id,storage).lang,'en')
    assert.equal(storage.get(key),before)
  })
  test(id+' produces identical results after ten turns in every language',()=>{
    const results=locales.map(lang=>{
      const storage=new Map([[languageKey,lang]])
      const app=openGame(id,storage)
      const {turns}=simulate(modules[id].game,704)
      app.run('match.data.seed=704')
      for(let i=0;i<10;i++){
        if(mars)assert.doesNotMatch(app.element('mission').innerHTML,/<aside\b/)
        app.run(mars?turn.replace('risk[game.s.day]','risk[scene(game.s)]'):
          `state.teams.forEach(t=>t.choice=${JSON.stringify(turns[i])}.find(c=>c.teamId===t.id)?.action??null);resolveTurn()`)
        const text=history(app)+app.element('mission').innerHTML+app.element(mars?'bases':'teams').innerHTML
        assert.doesNotMatch(text,/@@|undefined/)
        if(lang!=='ru')assert.doesNotMatch(text,/[а-яё]/i)
      }
      assert.equal(app.run(mars?'game.s.day':'state.turnIndex'),10)
      return storage.get('rollio.pending.'+id)
    })
    assert.equal(new Set(results).size,1)
  })
  test(id+' restores partial decisions from IndexedDB and replays the same outcome',async()=>{
    const storage=new Map(),db=new IDBFactory()
    const open=async()=>{
      const app=openGame(id,storage,false,db)
      await app.ready
      return app
    }
    const first=await open()
    first.run(mars?"pick(0,'b','mine')":"selectChoice(0,'B')")
    const snapshot=first.run('JSON.stringify(match.data)')
    const save=mars?'save()':'saveGame()'
    await first.run(save)
    assert.equal(storage.has('rollio.pending.'+id),false)
    const next=await open()
    assert.equal(next.run('JSON.stringify(match.data)'),snapshot)
    next.run(turn)
    await next.run(save)
    const after=next.run('JSON.stringify(match.data.session)')
    const last=await open()
    last.run(mars?'undo();advance()':'undoTurn();resolveTurn()')
    assert.equal(last.run('JSON.stringify(match.data.session)'),after)
    assert.equal(last.run('match.data.journal.length'),1)
  })
  test(id+' translates prototype history and preserves custom names',()=>{
    const storage=new Map(),old=openGame(id,storage,true)
    old.run((mars?'game.s':'state')+".teams[1].name='Звёзды'")
    old.run(turn)
    const app=openGame(id,storage)
    app.change('en')
    assert.match(history(app),/🎲/)
    const rolls=()=>history(app).match(/🎲 [1-6]/g)
    const original=rolls()
    app.run('Math.random=()=>0.01')
    app.run(mars?'undo();advance()':'undoTurn();resolveTurn()')
    assert.deepEqual(rolls(),original)
    assert.doesNotMatch(history(app).replaceAll('Звёзды',''),/[а-яё]|@@|undefined/i)
    assert.match(app.element(mars?'bases':'teams').innerHTML,/Звёзды/)
  })
}

for(const id of ['mars','fortress']){
  test(id+' renders 20 turns for five teams with custom names and badges',()=>{
    const mars=id==='mars'
    const app=openGame(id,new Map())
    const {turns}=simulate(modules[id].game,153,{teams:5,rounds:20})
    app.run(`match=party.configure(match,{teams:5,rounds:20},
      Array.from({length:5},(_,i)=>({name:'Club '+i,customName:true,color:i,badge:7})),true,true)
      match.data.seed=153
      ${mars?'':'bindPosition()'}
      render()`)
    for(let i=0;i<20;i++){
      app.change(locales[i%3])
      const field=app.element(mars?'bases':'teams').innerHTML
      assert.equal(field.match(/<article/g).length,5)
      assert.match(field,/Club 4/)
      assert.match(field,/♞/)
      assert.doesNotMatch(field+app.element('mission').innerHTML,/undefined|NaN|@@/)
      app.run(mars
        ? "game.s.picks.forEach(p=>Object.assign(p,{b:'mine',c:0}));advance()"
        : `state.teams.forEach(t=>t.choice=${JSON.stringify(turns[i])}.find(c=>c.teamId===t.id)?.action??null);resolveTurn()`)
      assert.equal(app.run('match.data.session.turn'),i+1)
    }
    assert.equal(app.run('match.phase()'),'finished')
    if(mars){
      app.run('book(2)')
      assert.doesNotMatch(app.element('page').innerHTML,/\{days\}|\{aid\}/)
      app.run('book(0)')
    }
    assert.doesNotMatch(app.element(mars?'page':'notes').innerHTML,/undefined|NaN|@@/)
  })
}

test('Mars shows only committed dice and saves before the reveal',()=>{
  const storage=new Map(),app=openGame('mars',storage)
  app.run(`
    window.matchMedia=()=>({matches:false})
    window.setTimeout=fn=>window.finishRoll=fn
    game.mute=true
    game.s.picks.forEach((p,i)=>Object.assign(p,{b:'mine',c:(risk[scene(game.s)]+(i===0?1:0))%3}))
    advance()
  `)
  const stage=app.element('dice-stage')
  assert.equal(stage.hidden,false)
  assert.equal(app.element('main').inert,true)
  const rolls=app.run('game.s.teams.map(t=>t.roll).filter(Boolean).join()')
  assert.ok(rolls)
  assert.equal([...stage.innerHTML.matchAll(/<strong>(\d)<\/strong>/g)].map(m=>m[1]).join(),rolls)
  assert.doesNotMatch(stage.innerHTML,/@@|undefined/)
  const restored=openGame('mars',storage)
  assert.equal(restored.run('game.s.teams.map(t=>t.roll).filter(Boolean).join()'),rolls)
  app.run('finishRoll()')
  assert.equal(stage.hidden,true)
  assert.equal(app.element('main').inert,false)
  assert.equal(app.run('game.s.day'),1)
})

test('Fortress dice match the saved battle log before reveal',()=>{
  const storage=new Map(),app=openGame('fortress',storage)
  app.run(`
    window.matchMedia=()=>({matches:false})
    window.clearTimeout=()=>{}
    window.setTimeout=fn=>window.finishRoll=fn
    document.querySelectorAll=()=>[]
    state.muted=true
    state.teams.forEach(t=>t.choice=RISKS[scene(state)][0])
    applyTurn()
    applyTurn()
  `)
  const stage=app.element('dice-stage')
  assert.equal(stage.hidden,false)
  const saved=openGame('fortress',storage)
  const rolls=saved.run('state.teams.map(t=>t.steps.at(-1).note.match(/🎲 ([1-6])/)[1]).join()')
  assert.equal([...stage.innerHTML.matchAll(/<strong>(\d)<\/strong>/g)].map(m=>m[1]).join(),rolls)
  assert.doesNotMatch(stage.innerHTML,/@@|undefined/)
  app.run('finishRoll()')
  assert.equal(stage.hidden,true)
  assert.equal(app.element('main').inert,false)
  assert.equal(app.run('state.turnIndex'),1)
})

test('business saves visible decisions, translates history and undoes a month',async()=>{
  modules.business=await loadGame('business')
  const storage=new Map(),app=openGame('business',storage)
  app.element('popup').close=()=>{}
  app.change('ru')
  app.run("pick(0,'6');pick(1,'5');pick(2,'1');pick(3,'2')")
  assert.match(app.element('board').innerHTML,/Шпионаж/)
  const next=openGame('business',storage)
  next.run('finish()')
  assert.match(next.element('board').innerHTML,/Шпион пойман/)
  assert.match(next.element('board').innerHTML,/polyline points=/)
  next.change('en','storage')
  next.run('showLog()')
  assert.match(next.element('content').innerHTML,/Spy caught/)
  assert.equal(next.run('match.undo();render();match.phase()'),'ready')
  assert.doesNotMatch(next.element('board').innerHTML,/polyline points=/)
})

test('Mars separates daily production from stocks and population in the resource table',()=>{
  const app=openGame('mars',new Map([[languageKey,'ru']]))
  app.run("Object.assign(game.s.teams[0],{m:850,p:115,e:75,w:60,f:120,b:['mine','farm','house'],site:3});render();book(0)")
  const field=app.element('bases').innerHTML
  assert.doesNotMatch(field,/class="check"/)
  const rows=html=>Array.from(html.matchAll(/<tr[^>]*>(.*?)<\/tr>/gs),row=>
    Array.from(row[1].matchAll(/<t[hd][^>]*>(.*?)<\/t[hd]>/gs),cell=>cell[1].replace(/<[^>]+>/g,'').trim()))
  const table=field.match(/<table class="resources">.*?<\/table>/s)[0]
  assert.deepEqual(rows(table),[
    ['Ресурс','За день','Сейчас'],
    ['Деньги','+250','850'],['Население','—','115'],['Энергия','−30','75'],
    ['Вода','−25','60'],['Еда','+15','120']
  ])
  assert.match(app.element('page').innerHTML,/<th>Население<\/th>/)
  const end=app.run('resourceTable(game.s.teams[0],game.s,null,true)')
  assert.deepEqual(rows(end).slice(1).map(row=>row[1]),Array(5).fill('—'))
})

test('Mars offers the valley only on landing and stores surplus food',()=>{
  const app=openGame('mars',new Map())
  assert.match(app.element('mission').innerHTML,/Valle fértil/)
  app.run("game.mute=true;game.s.picks.forEach((_,i)=>{pick(i,'c',3);pick(i,'b','farm')});advance();book(0)")
  assert.equal(app.run('game.s.day'),1)
  assert.doesNotMatch(app.element('bases').innerHTML,/'c',3/)
  assert.equal(app.run('game.s.teams[0].f'),120)
  assert.doesNotMatch(app.element('page').innerHTML,/Venta/)
})

for(const id of ['mars','fortress','business','island','easter']){
  test(id+' lets players leave or replace a save from another version',async()=>{
    modules[id]??=await loadGame(id)
    const key='rollio.pending.'+id
    for(const lang of locales){
      const storage=new Map([[languageKey,lang]])
      openGame(id,storage)
      const old=JSON.parse(storage.get(key))
      old.session.version='0.9.0'
      old.preferences.muted=true
      const saved=JSON.stringify(old)
      storage.set(key,saved)

      const app=openGame(id,storage,false,undefined,{error(){}})
      const notice=app.element('storage-error')
      const text=name=>app.run(`messages.${lang}.${name}`)
      assert.equal(app.element('main').inert,true)
      assert.equal(notice.hidden,false)
      assert.equal(notice.textContent,text('restoreError'))
      const [menu,restart]=notice.children
      assert.deepEqual([menu.textContent,restart.textContent],['← '+text('mainMenu'),text('restartMatch')])
      app.run("window.location={assign:url=>window.opened=url};window.confirm=question=>{window.asked=question;return false}")
      menu.onclick()
      assert.equal(app.run('opened'),'/')

      restart.onclick()
      assert.equal(app.run('asked'),text('replaceMatch'))
      assert.equal(app.element('main').inert,true)
      assert.equal(storage.get(key),saved)

      app.run('window.confirm=()=>true')
      restart.onclick()
      assert.equal(app.element('main').inert,false)
      assert.equal(notice.hidden,true)
      const next=openGame(id,storage)
      assert.equal(next.element('main').inert,false)
      assert.equal(next.run('match.data.session.version'),modules[id].game.manifest.version)
      assert.equal(next.run('match.data.session.turn'),0)
      assert.equal(next.run('match.data.preferences.muted'),undefined)
    }
  })
}

test('olympiad questions start a clock and close unanswered when it runs out',async()=>{
  modules.easter??=await loadGame('easter')
  const storage=new Map(),app=openGame('easter',storage)
  const wait=(seconds,target=app)=>target.run(`position().open.until-=${seconds*1000};render()`)
  const left=()=>app.run('remaining(position().open)')
  const scores=()=>app.run('position().teams.map(t=>t.score).join()')
  app.run('openQuestion(0)')
  assert.equal(left(),30)
  wait(29)
  assert.equal(app.run('match.data.session.turn'),0)
  app.run('resetClock()')
  assert.equal(left(),30)

  wait(30)
  assert.equal(app.run('JSON.stringify(position().played)'),'[{"id":0,"asked":0,"awarded":null}]')
  assert.equal(scores(),'0,0,0')
  assert.match(app.element('board').innerHTML,/Tiempo agotado/)
  app.run('award(1)')
  assert.equal(scores(),'0,0,0')
  const restored=openGame('easter',storage)
  assert.match(restored.element('board').innerHTML,/Tiempo agotado/)
  assert.equal(restored.run('match.data.session.turn'),1)
  app.run('returnToBoard();undo()')
  assert.equal(app.run('match.data.session.turn+"/"+position().open'),'0/null')

  // A new limit applies to the next question without restarting the match.
  for(const seconds of [45,60]){
    app.run(`match=party.configure(match,match.data.session.settings,position().teams.map((t,i)=>({name:t.name,color:i,badge:i})),true,false,${seconds});openQuestion(1)`)
    assert.equal(left(),seconds)
    app.run('returnToBoard()')
  }
  app.run('openQuestion(1);reveal()')
  wait(600)
  app.run('award(2)')
  assert.equal(scores(),'0,0,20')

  for(let id=0;id<15;id++)if(id!==1){
    app.run(`openQuestion(${id})`)
    wait(60)
    if(id===14)assert.match(app.element('board').innerHTML,/Tiempo agotado/)
    app.run('returnToBoard()')
  }
  assert.equal(app.run('match.phase()'),'finished')
  assert.match(app.element('board').innerHTML,/class="card final"/)
})
