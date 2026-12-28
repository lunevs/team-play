import test from 'node:test'
import assert from 'node:assert/strict'
import {loadGame} from '../packages/engine/load.mjs'
import {createMatch} from '../packages/engine/session/match.mjs'
import {simulate} from '../packages/simulator/index.mjs'

const {game}=await loadGame('island')
const start=teams=>game.create({teams,rounds:10})
const commands=(...moves)=>moves.map((action,teamId)=>({teamId,action}))
const play=(s,...moves)=>game.advance(s,commands(...moves))

test('ships follow the chart and only unloading at port scores gold',()=>{
  const s=start(2)
  assert.equal(game.validate(s,commands('4','1')),'invalid-action')
  const near=play(s,'1','2')
  const distant=play(near,'4','0')
  assert.equal(game.validate(distant,commands('0','2')),'invalid-action')
  assert.deepEqual(game.results(distant).scores.map(t=>t.score),[0,60])
  assert.equal(distant.position.teams[0].cargo,300)
  const returned=play(play(distant,'1','3'),'0','0')
  assert.equal(returned.position.teams[0].bank,300)
  assert.equal(returned.position.teams[0].cargo,0)
  assert.equal(returned.position.chests[1].value,60)
  assert.equal(play(returned,'1','2').position.teams[0].cargo,60)
})

test('a unanimous split pays equal shares and an empty chest cannot pay twice',()=>{
  const s=play(start(5),'1','1','1','1','1')
  assert.deepEqual(s.position.teams.map(t=>t.cargo),[12,12,12,12,12])
  const next=play(play(s,'0','0','0','0','0'),'1','1','1','1','1')
  assert.ok(next.position.teams.every(t=>t.cargo===0 && t.bank===12))
  assert.equal(next.position.chests[1].wait,1)
})

test('one challenge triggers a duel, tied high rolls split the prize and other crews keep their share',()=>{
  const next=game.advance(start(5),commands('1/duel','1','1','2','2').reverse(),(channel,id)=>{
    assert.equal(channel,'duel')
    assert.ok(id<3)
    return [.99,.1,.95][id]
  })
  assert.deepEqual(next.position.teams.map(t=>t.roll),[6,1,6,0,0])
  assert.deepEqual(next.position.teams.map(t=>t.cargo),[30,0,30,30,30])
})

test('a last-turn treasure at sea loses to a smaller delivery at port',()=>{
  let s=start(2)
  for(let i=0;i<4;i++)s=play(play(s,'1','1'),'0','0')
  s=play(play(s,'1','2'),'4','0')
  assert.equal(s.position.teams[0].cargo,300)
  assert.deepEqual(game.results(s).winners,[1])
})

test('all 44 settings complete and restore without changing scores or rolls',()=>{
  for(let teams=2;teams<=5;teams++)for(let rounds=10;rounds<=20;rounds++){
    const settings={teams,rounds}
    const {seed,session,turns}=simulate(game,teams*100+rounds,settings)
    const match=createMatch(game,{seed,settings})
    for(const move of turns)match.commit(move)
    const restored=createMatch(game,{saved:structuredClone(match.data)})
    assert.deepEqual(restored.data.session,session)
    assert.ok(restored.undo())
    assert.deepEqual(restored.commit(turns.at(-1)),session)
  }
})
