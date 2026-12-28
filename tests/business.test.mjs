import test from 'node:test'
import assert from 'node:assert/strict'
import {loadGame} from '../packages/engine/load.mjs'
import {simulate} from '../packages/simulator/index.mjs'
const {game}=await loadGame('business')
function month(ids){
 const s=game.create({teams:ids.length,rounds:12})
 assert.equal(game.view.score(s.position.teams[0]),28)
 const commands=[...ids].map((action,teamId)=>({teamId,action}))
 return game.advance(s,commands.reverse()).position.teams.map(t=>[t.cash/10,t.tech,t.staff,t.rep])
}
test('workbook monthly amounts and exclusive markets',()=>{
 assert.deepEqual(month('123456'),[[65,1,10,2],[66,1,13,1],[43,3,14,1],[45,1,18,2],[47,1,10,4],[50,1,7,0]])
 assert.deepEqual(month('1122').map(t=>t[0]),[60,60,61,61])
 assert.deepEqual(month('336')[2],[55,6,10,1])
 assert.deepEqual(month('555566')[5],[50,1,0,-3])
 assert.deepEqual(month('55')[0],[47,1,10,2])
})
test('business completes all company counts and durations',()=>{
 for(let teams=2;teams<=10;teams++)for(let rounds=10;rounds<=20;rounds++){
  const {session,result}=simulate(game,teams*100+rounds,{teams,rounds})
  assert.equal(session.turn,rounds)
  assert.ok(result.winners.length)
 }
})
