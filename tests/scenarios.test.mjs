import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {loadGame} from '../packages/engine/load.mjs'
import {createDeck} from '../packages/engine/scenarios/deck.mjs'
import {validatePack,jsonSchema} from '../packages/engine/scenarios/schema.mjs'
import {createMatch} from '../packages/engine/session/match.mjs'
import {locales} from '../packages/i18n/languages.ts'

const json=path=>JSON.parse(readFileSync(path,'utf8'))
test('editor schema matches the runtime schema',()=>{
  assert.deepEqual(json('packages/engine/scenarios/pack.schema.json'),jsonSchema())
})
for(const id of ['mars','fortress']){
  const dir='games/'+id
  const {game}=await loadGame(id)
  const {registry}=await import('../'+dir+'/rules.mjs')
  const pack=json(dir+'/scenarios.json')
  const messages=Object.fromEntries(locales.map(lang=>[lang,{
    ...json('packages/i18n/locales/'+lang+'/common.json'),
    ...json(dir+'/locales/'+lang+'/play.json')
  }]))
  const deck=createDeck(pack,registry)
  const first=Object.keys(pack.templates)[0]
  const roll=p=>p.templates[first].choices.find(c=>c.roll).roll
  const corruptions=[
    ['duplicate scenario ID',p=>p.scenarios.push(p.scenarios[0])],
    ['unknown template',p=>p.scenarios[1].template='missing'],
    ['unknown illustration',p=>p.templates[first].illustration='missing'],
    ['unknown rule',p=>p.templates[first].rule='missing'],
    ['unknown building',p=>p.scenarios[1].requires={building:'missing'}],
    ['invalid resource filter',p=>p.scenarios[1].requires={resource:'missing',min:1}],
    ['die faces',p=>roll(p)[0].faces.shift()],
    ['die faces',p=>roll(p)[1].faces.push(6)],
    ['unknown message',p=>p.scenarios[1].title='@@unknownTitle@@'],
    ['missing or unsafe translation',(_,d)=>delete d.es.extra1],
    ['translation parameters differ',(_,d)=>d.en.extra2+=' {count}'],
    ['insufficient unconditional scenarios',p=>p.scenarios=p.scenarios.filter(s=>s.phase!=='reserve')]
  ]
  for(const [reason,change] of corruptions)test(id+' rejects '+reason,()=>{
    const p=structuredClone(pack),d=structuredClone(messages)
    change(p,d)
    assert.throws(()=>validatePack(p,registry,d,20),new RegExp(reason))
  })

  test(id+' always has enough reserves at zero resources with one survivor',()=>{
    const state=game.create({teams:5,rounds:20}).position
    state.teams.forEach((team,i)=>{
      team.fallen=i!==0
      for(const key of registry.resources)team[key]=0
    })
    for(let n=1;n<20;n++){
      deck.select(state,n,[],()=>0.5)
      const scenario=deck.entries[deck.index(state,n)]
      assert.ok(!scenario.requires)
      assert.ok(scenario.phase==='reserve'||scenario.phase===deck.phase(n,20))
      deck.validate(state,n,20)
    }
    assert.equal(new Set(state.schedule.ids).size,20)
    assert.equal(state.schedule.ids.filter((_,i)=>deck.entries[deck.index(state,i)].phase==='reserve').length,4)
  })

  test(id+' chooses online from the same seed, preserves IDs across reordering and rejects version drift',()=>{
    const orders=new Set()
    for(let seed=0;seed<24;seed++){
      const match=createMatch(game,{seed})
      const s=match.data.session
      assert.equal(s.position.schedule.ids[1],null)
      const commands=s.position.teams.map(t=>game.actions(s,t.id)[0])
      const next=match.commit(commands)
      orders.add(next.position.schedule.ids[1])
      const restored=createMatch(game,{saved:structuredClone(match.data)})
      assert.ok(restored.undo())
      assert.deepEqual(restored.commit(commands),next)
      const reordered=createDeck({...pack,scenarios:[...pack.scenarios].reverse()},registry)
      assert.equal(reordered.entries[reordered.index(next.position,1)].id,next.position.schedule.ids[1])
      const bad=structuredClone(match.data)
      bad.session.position.schedule.version++
      assert.throws(()=>createMatch(game,{saved:bad}),/Incompatible scenario/)
    }
    assert.ok(orders.size>1)
  })

  test(id+' preserves old ten-turn and extended numeric routes',()=>{
    for(const length of [10,20]){
      const settings={teams:game.manifest.teams,rounds:length}
      const {position}=game.create(settings)
      delete position.schedule
      if(length===20)position.route=[0,1,10,2,11,12,3,13,14,4,15,5,16,6,17,18,7,19,8,9]
      const previous=game.session(position,settings)
      const next=game.advance(previous,position.teams.map(t=>game.actions(previous,t.id)[0]),()=>0.4)
      assert.equal(next.position.schedule,undefined)
      assert.equal(game.view.scene(next.position),1)
      assert.deepEqual(next.position.route,position.route)
    }
  })

  test(id+' follows configured roll boundaries for both display and resolution',async()=>{
    const changed=structuredClone(pack)
    const outcomes=roll(changed)
    outcomes[0].faces=[1]
    outcomes[1].faces=[2,3,4,5]
    const custom=createDeck(validatePack(changed,registry,messages,20),registry)
    const {createRules}=await import('../'+dir+'/rules.mjs')
    const rules=createRules(custom)
    const s=rules.initial({teams:2,rounds:10})
    s.schedule=custom.initial(10,()=>0)
    const a=custom.entries[0]
    const commands=s.teams.map(t=>({teamId:t.id,action:id==='mars'?a.risk+'/mine':a.choices[a.risk].id}))
    const result=rules.resolve(s,commands,()=>0.2)
    assert.deepEqual(a.ranges,['1','2–5','6'])
    if(id==='mars')assert.equal(result.teams[0].outcome,outcomes[1].label)
    else assert.ok(result.teams[0].steps[0].note.includes(outcomes[1].label))
  })
}

test('weighted draws respect active teams, buildings, scarcity, recent crises and risky decisions',async()=>{
  const {registry}=await import('../games/mars/rules.mjs')
  const pack=json('games/mars/scenarios.json')
  pack.scenarios=pack.scenarios.filter(s=>s.phase!=='early'||['aid','signal'].includes(s.id))
  const signal=pack.scenarios.find(s=>s.id==='signal')
  Object.assign(signal,{weight:3,difficulty:3,crisis:true,requires:{active:2,resource:'w',min:5,building:'farm'}})
  pack.scenarios.find(s=>s.id==='aid').weight=1
  const {game}=await loadGame('mars')
  const state=game.create(undefined,()=>0).position
  function draw(value,action='0/mine'){
    const trial=structuredClone(state)
    createDeck(pack,registry).select(trial,1,[{teamId:0,action}],()=>value)
    return trial.schedule.ids[1]
  }
  assert.equal(draw(0.99),'aid')
  state.teams[0].b.push('farm')
  assert.equal(draw(0.24),'aid')
  assert.equal(draw(0.26),'signal')
  assert.equal(draw(0.5,'2/mine'),'aid')
  state.teams[0].w=10
  assert.equal(draw(0.5),'aid')
  state.teams[0].w=0
  assert.equal(draw(0.99),'aid')
  state.teams[0].w=100
  pack.scenarios[0].crisis=true
  assert.equal(draw(0.5),'aid')
  state.teams[1].fallen=state.teams[2].fallen=true
  assert.equal(draw(0.99),'aid')
})

test('multiple openings and finales use independent weighted draws',async()=>{
  const {registry}=await import('../games/mars/rules.mjs')
  const pack=json('games/mars/scenarios.json')
  for(const phase of ['opening','final']){
    const original=pack.scenarios.find(s=>s.phase===phase)
    pack.scenarios.push({...original,id:'other-'+phase})
  }
  const deck=createDeck(pack,registry)
  const {ids}=deck.initial(20,(_,anchor)=>anchor==='opening'?0.999:0)
  assert.equal(ids[0],'other-opening')
  assert.equal(ids[19],'meteors')
})

test('fortress has 100 distinct translated situations with playable choices and dice',async()=>{
  const {registry,createRules}=await import('../games/fortress/rules.mjs')
  const deck=createDeck(json('games/fortress/scenarios.json'),registry)
  const rules=createRules(deck)
  assert.equal(deck.entries.length,100)
  for(const lang of locales){
    const dict=json('games/fortress/locales/'+lang+'/play.json')
    for(const key of ['title','description']){
      const texts=deck.entries.map(e=>e[key].replace(/@@(\w+)@@/g,(_,k)=>dict[k]))
      assert.equal(new Set(texts).size,100,lang+' '+key)
    }
  }
  for(const entry of deck.entries){
    const state=rules.initial({teams:5,rounds:20})
    state.schedule={ids:[entry.id]}
    const actions=rules.actions(state,0)
    assert.equal(actions.length,3,entry.id)
    for(const action of actions){
      const commands=state.teams.map(t=>({teamId:t.id,action}))
      assert.equal(rules.conflict(state,commands),null,entry.id)
      if(action!==entry.choices[entry.risk].id)continue
      for(let face=1;face<=6;face++){
        const next=rules.resolve(structuredClone(state),commands,()=>(face-0.5)/6)
        const tier=entry.roll.findIndex(o=>o.faces.includes(face))
        for(const t of next.teams){
          assert.equal(t.steps[0].tier,tier)
          for(const k of registry.resources)
            assert.equal(t[k],state.start[k]+(entry.roll[tier].delta[k]??0),entry.id)
        }
      }
    }
  }
})

test('Mars has 100 unique translated missions and all three phases fit each length',async()=>{
  const {registry}=await import('../games/mars/rules.mjs')
  const deck=createDeck(json('games/mars/scenarios.json'),registry)
  assert.equal(deck.entries.length,100)
  for(const lang of locales){
    const dict=json('games/mars/locales/'+lang+'/play.json')
    for(const field of ['title','description']){
      const texts=deck.entries.map(e=>e[field].replace(/@@(\w+)@@/g,(_,k)=>dict[k]))
      assert.equal(new Set(texts).size,100,lang+' '+field)
    }
  }
  for(let days=10;days<=20;days++){
    const phases=Array.from({length:days},(_,day)=>deck.phase(day,days))
    assert.equal(phases[0],'opening')
    assert.deepEqual(phases.slice(-2),['penultimate','final'])
    const counts=['early','middle','late'].map(p=>phases.filter(f=>p===f).length)
    assert.equal(counts.reduce((a,b)=>a+b),days-3)
    assert.ok(Math.max(...counts)-Math.min(...counts)<=1)
  }
})

test('Mars field choices apply exactly the displayed amounts on every die face',async()=>{
  const {registry,createRules}=await import('../games/mars/rules.mjs')
  const deck=createDeck(json('games/mars/scenarios.json'),registry)
  const rules=createRules(deck)
  const units={m:'coinsPlural',p:'peopleShort',e:'powerLabel',w:'waterLabel',f:'foodLabel'}
  const missions=deck.entries.filter(e=>registry.deltaRules.includes(e.ruleName))
  assert.equal(missions.length,64)
  for(const e of missions){
    for(const [i,choice] of e.choices.entries()){
      for(let face=1;face<=6;face++){
        const state=rules.initial({teams:2})
        state.schedule={ids:[e.id,...Array(9).fill(null)]}
        const commands=state.teams.map(t=>({teamId:t.id,action:i+'/solar'}))
        const item=choice.roll?.find(o=>o.faces.includes(face))??choice
        const [t]=rules.resolve(state,commands,k=>k==='die'?(face-.5)/6:.99).teams
        const expected=Object.entries(item.delta).map(([key,value])=>
          (value<0?'−':'+')+Math.abs(value)+' @@'+units[key]+'@@').join(', ')
        assert.equal(t.outcome,expected,e.id)
        assert.equal(t.roll,choice.roll?face:0)
        const population=100+(item.delta.p??0)
        const demand=rules.view.demand({p:population})
        const initial={p:100,m:850+10*(demand-20),e:125-demand,w:100-demand,f:100-demand}
        for(const key of registry.resources)assert.equal(t[key],initial[key]+(item.delta[key]??0),e.id+'/'+key)
      }
    }
  }
})

test('Mars building events need a surviving building at selection time',async()=>{
  const {registry}=await import('../games/mars/rules.mjs')
  const pack=json('games/mars/scenarios.json')
  const {game}=await loadGame('mars')
  for(const event of pack.scenarios.filter(s=>s.requires?.building)){
    const deck=createDeck({...pack,scenarios:pack.scenarios.filter(s=>s.phase!==event.phase||s===event)},registry)
    const state=game.create().position
    const day=[1,4,6].find(n=>deck.phase(n,10)===event.phase)
    state.schedule.ids.fill('landing',0,day)
    const draw=()=>{
      const s=structuredClone(state)
      deck.select(s,day,[],()=>0)
      return s.schedule.ids[day]
    }
    assert.notEqual(draw(),event.id)
    state.teams[1].b.push(event.requires.building)
    assert.equal(draw(),event.id)
    state.teams[1].b.pop()
    assert.notEqual(draw(),event.id)
  }
})
