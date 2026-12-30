import test from 'node:test'
import assert from 'node:assert/strict'
import {loadGame} from '../packages/engine/load.mjs'
import {createMatch} from '../packages/engine/session/match.mjs'

const {game}=await loadGame('easter')
const play=(session,action)=>game.advance(session,[{
  teamId:session.position.teams.find(t=>t.active).id,action
}])

test('the board has three sets of five questions and supports only two or three teams',()=>{
  assert.throws(()=>game.create({teams:4,rounds:15}))
  assert.throws(()=>game.create({teams:2,rounds:10}))
  for(const teams of [2,3]){
    let s=game.create({teams,rounds:15})
    for(let id=14;id>=0;id--){
      s=play(s,id+'/1')
      assert.equal(s.position.teams[1].score,s.position.played.reduce((sum,r)=>sum+10*(r.id%5+1),0))
    }
    assert.equal(s.position.teams[1].score,450)
    assert.deepEqual(game.results(s).winners,[1])
    assert.equal(game.actions(s,0).length,0)
  }
})

test('the host can transfer points, skip and undo but cannot score a used question twice',()=>{
  const match=createMatch(game)
  const p=match.data.session.position
  p.open={id:9,seconds:23,until:0,hint:true,revealed:true,decision:'9/2'}
  const restored=createMatch(game,{saved:structuredClone(match.data)})
  const next=restored.commit()
  assert.deepEqual(next.position.teams.map(t=>t.score),[0,0,50])
  assert.equal(next.position.teams[1].active,true)
  assert.throws(()=>play(next,'9/1'),/invalid-action/)
  assert.ok(restored.undo())
  assert.deepEqual(restored.data.session.position,p)
  assert.deepEqual(play(restored.data.session,'9/skip').position.teams.map(t=>t.score),[0,0,0])
})

test('only the last question of a two-team match is open to both teams',()=>{
  const {shared}=game.view
  for(const teams of [2,3]){
    let s=game.create({teams,rounds:15})
    for(let id=0;id<15;id++){
      assert.equal(shared(s.position),teams===2&&id===14)
      if(id===14)for(const t of s.position.teams)
        assert.equal(play(s,'14/'+t.id).position.teams[t.id].score,t.score+50)
      s=play(s,id+'/skip')
    }
    assert.equal(shared(s.position),false)
  }
})

test('equal highest scores give all leaders a shared win',()=>{
  let s=game.create()
  for(let id=0;id<15;id++)s=play(s,id+'/'+Math.floor(id/5))
  assert.deepEqual(game.results(s).winners,[0,1,2])
})
