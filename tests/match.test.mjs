import test from 'node:test'
import assert from 'node:assert/strict'
import {IDBFactory} from 'fake-indexeddb'
import {matchStore} from '../packages/storage/matches.mjs'
import {createMatch} from '../packages/engine/session/match.mjs'
import {loadGame} from '../packages/engine/load.mjs'
import {simulate} from '../packages/simulator/index.mjs'

function browser(){
  const values=new Map()
  return {indexedDB:new IDBFactory(),values,localStorage:{
    getItem:key=>values.get(key)??null,
    setItem:(key,value)=>values.set(key,value),
    removeItem:key=>values.delete(key)
  }}
}

for(const id of ['fortress','mars']){
  const {game}=await loadGame(id)
  test(id+' rejects incomplete turns without consuming the roll or adding history',()=>{
    const match=createMatch(game,{seed:13})
    const before=structuredClone(match.data)
    assert.equal(match.phase(),'choosing')
    assert.throws(()=>match.commit())
    assert.deepEqual(match.data,before)
    assert.equal(match.phase(),'choosing')
    assert.equal(match.undo(),false)
    const draw=match.sample('die',1)
    assert.notEqual(draw,match.sample('die',0))
    assert.notEqual(draw,match.sample('event',1))
    assert.equal(draw,match.sample('die',1))
  })
  test(id+' replays all turns from seed and survives a reload before undo',()=>{
    const simulation=simulate(game,153)
    assert.deepEqual(simulation,simulate(game,153))
    const match=createMatch(game,{seed:153})
    for(const commands of simulation.turns)match.commit(commands)
    assert.equal(match.phase(),'finished')
    assert.throws(()=>match.commit([]),/finished/)
    const restored=createMatch(game,{saved:JSON.parse(JSON.stringify(match.data))})
    for(let i=simulation.turns.length-1;i>=0;i--){
      assert.ok(restored.undo())
      assert.equal(restored.data.session.turn,i)
    }
    for(const commands of simulation.turns)restored.commit(commands)
    assert.deepEqual(restored.data,match.data)
  })
}

test('one fortress changing its decision cannot shift the other die',async()=>{
  const {game}=await loadGame('fortress')
  const match=createMatch(game,{seed:97})
  const risk=game.view.RISKS[0][0]
  const teams=match.data.session.position.teams
  teams.forEach(t=>t.choice=risk)
  assert.equal(match.phase(),'ready')
  const result=match.commit().position.teams[1]
  assert.ok(match.undo())
  assert.equal(match.phase(),'ready')
  match.data.session.position.teams[0].choice=['A','B','C'].find(c=>c!==risk)
  assert.deepEqual(match.commit().position.teams[1],result)
})

test('IndexedDB keeps games separate, commits in order and recovers pending input',async()=>{
  const host=browser()
  const load=id=>matchStore(id,host).load(x=>x)
  const mars=matchStore('mars',host),fort=matchStore('fortress',host)
  await Promise.all([mars.load(()=>{}),fort.load(()=>{})])
  await Promise.all([mars.save({day:1}),fort.save({turn:3}),mars.save({day:2})])
  assert.equal(host.values.size,0)
  assert.deepEqual(await load('mars'),{day:2})
  assert.deepEqual(await load('fortress'),{turn:3})
  host.values.set('rollio.pending.mars',JSON.stringify({day:3}))
  assert.deepEqual(await load('mars'),{day:3})
  const blocked=matchStore('mars',{...host,indexedDB:{open(){throw Error('denied')}}})
  assert.deepEqual(await blocked.load(x=>x),{day:3})
  assert.equal(await blocked.save({day:4}),true)
  assert.deepEqual(await load('mars'),{day:4})
})

test('turn nine: a fortress cannot depend on a volley its ally cannot afford',async()=>{
  const {game}=await loadGame('fortress')
  const {position}=game.create()
  position.schedule.ids.splice(1,9,'skirmish','rain','caravan','beacon','siege','ford','sabotage','volley','dawn')
  position.turnIndex=8
  Object.assign(position.teams[0],{walls:1,energy:2,supplies:1})
  Object.assign(position.teams[1],{walls:1,energy:3,supplies:0})
  game.view.updateFallenTeams(position)
  assert.ok(position.teams[0].fallen)
  assert.deepEqual(game.actions(game.session(position),1),[{teamId:1,action:'C'}])
  assert.equal(game.advance(game.session(position),[{teamId:1,action:'C'}]).turn,9)
})
