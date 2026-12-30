import {test} from 'node:test'
import assert from 'node:assert/strict'
import {loadGame} from '../packages/engine/load.mjs'
import {simulate} from '../packages/simulator/index.mjs'
import {createMatch} from '../packages/engine/session/match.mjs'

for(const id of ['mars','fortress']){
  const {game}=await loadGame(id)
  test(id+' runs and restores all 44 configurations',()=>{
    for(let teams=2;teams<=5;teams++)for(let rounds=10;rounds<=20;rounds++){
      const settings={teams,rounds}
      const seed=teams*100+rounds
      const {session,turns,result}=simulate(game,seed,settings)
      assert.equal(session.position.teams.length,teams)
      assert.ok(result.finished)
      if(session.turn<rounds)assert.ok(session.position.teams.every(t=>t.fallen))
      const match=createMatch(game,{seed,settings})
      const route=match.data.session.position.schedule.ids
      assert.equal(route.length,rounds)
      if(id==='mars'){
        const role=day=>game.view.mechanic(game.view.scene(match.data.session.position,day))
        assert.deepEqual([role(0),role(rounds-2),role(rounds-1)],[0,8,9])
      }else{
        assert.ok(['scouting','bells','barge','timber','muster'].includes(route[0]))
        assert.ok(['volley','battery','ridge','convoy','fuses'].includes(route.at(-2)))
        assert.ok(['dawn','sunrise','retreat','truce','winter'].includes(route.at(-1)))
      }
      assert.ok(route.slice(1,-2).every(x=>x===null))
      for(const commands of turns)match.commit(commands)
      const chosen=match.data.session.position.schedule.ids.filter(Boolean)
      assert.equal(new Set(chosen).size,chosen.length)
      const restored=createMatch(game,{saved:structuredClone(match.data)})
      assert.ok(restored.undo())
      assert.deepEqual(restored.commit(turns.at(-1)),session)
    }
  })
}
test('fortress alliance includes only matching active participants',async()=>{
  const {game}=await loadGame('fortress')
  const session=game.create({teams:5,rounds:10})
  const s=session.position
  s.schedule.ids.splice(1,2,'skirmish','caravan')
  s.turnIndex=session.turn=2
  s.teams[4].fallen=true
  const next=game.advance(session,['A','C','A','A'].map((action,teamId)=>({teamId,action})))
  assert.deepEqual(next.position.teams.map(t=>t.supplies),[8,5,8,8,5])
})

test('a group cannot deadlock on two unaffordable joint volleys',async()=>{
  const {game}=await loadGame('fortress')
  const {position}=game.create({teams:3,rounds:10})
  position.schedule.ids.splice(1,9,'skirmish','rain','caravan','beacon','siege','ford','sabotage','volley','dawn')
  position.turnIndex=8
  for(const t of position.teams.slice(0,2))Object.assign(t,{walls:1,energy:3,supplies:0})
  game.view.updateFallenTeams(position)
  assert.deepEqual(position.teams.map(t=>!!t.fallen),[true,true,false])
  assert.equal(game.validate(game.session(position,{teams:3,rounds:10}),[{teamId:2,action:'B'}]),null)
})

test('fortress starting stores scale equally and survive restoration',async()=>{
  const {game}=await loadGame('fortress')
  for(const [rounds,stock] of [[10,5],[15,7],[20,8]]){
    const match=createMatch(game,{seed:4,settings:{teams:5,rounds}})
    const {start,teams}=createMatch(game,{saved:structuredClone(match.data)}).data.session.position
    assert.deepEqual(start,{walls:5,supplies:stock,energy:stock,spirit:4})
    for(const team of teams)for(const key in start)assert.equal(team[key],start[key])
  }
})

test('a fortress match saved before the change keeps its own start',async()=>{
  const {game}=await loadGame('fortress')
  const {data}=createMatch(game,{seed:4,settings:{teams:2,rounds:10}})
  const old={walls:10,supplies:10,energy:10,spirit:5}
  Object.assign(data.session.position,{start:old,teams:data.session.position.teams.map(t=>({...t,...old}))})
  const {position}=createMatch(game,{saved:structuredClone(data)}).data.session
  assert.deepEqual(position.start,old)
  assert.equal(position.teams[0].walls,10)
  // Even older saves have no start field. The log then uses the original values.
  assert.deepEqual(game.view.START,old)
})

test('fall, undo, solo defence, shared victory and total defeat with 2–5 teams',async()=>{
  const {game}=await loadGame('fortress')
  for(let teams=2;teams<=5;teams++){
    for(const survivors of [0,1,2]){
      const match=createMatch(game,{seed:4,settings:{teams,rounds:10}})
      const s=match.data.session
      s.position.schedule.ids.splice(1,9,'skirmish','rain','caravan','beacon','siege','ford','sabotage','volley','dawn')
      s.position.turnIndex=s.turn=7
      const ids=Array.from({length:survivors},(_,i)=>teams-1-i).reverse()
      for(const t of s.position.teams)if(!ids.includes(t.id))
        Object.assign(t,{walls:100,energy:0,supplies:0,spirit:2})
      const defend=()=>match.commit(match.data.session.position.teams.filter(t=>!t.fallen)
        .map(t=>({teamId:t.id,action:'B'})))
      const after=defend()
      assert.deepEqual(after.position.teams.filter(t=>!t.fallen).map(t=>t.id),ids)
      assert.equal(game.results(after).finished,!survivors)
      assert.ok(match.undo())
      assert.ok(match.data.session.position.teams.every(t=>!t.fallen))
      assert.deepEqual(defend(),after)
      if(survivors){
        const volley=match.commit(ids.map(teamId=>({teamId,action:'C'})))
        for(const id of ids)assert.equal(volley.position.teams[id].steps.at(-1).dWalls,survivors===1?-1:4)
        defend()
      }
      assert.equal(match.phase(),'finished')
      assert.deepEqual(game.results(match.data.session).winners,ids)
    }
  }
})
