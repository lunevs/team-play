import test from 'node:test'
import assert from 'node:assert/strict'
import {loadGame} from '../packages/engine/load.mjs'
import {simulate} from '../packages/simulator/index.mjs'
import {strategies,withMistakes} from '../packages/simulator/strategies.mjs'
import {empty,merge,record,run,summary} from '../packages/simulator/balance.mjs'

for(const [id,table] of Object.entries(strategies)){
  const {game}=await loadGame(id)
  const {teams,rounds}=game.manifest.limits
  test(id+' strategies play legal and repeatable matches at every extreme',()=>{
    for(const [name,strategy] of Object.entries(table))
      for(const settings of [{teams:teams.min,rounds:rounds.min},{teams:teams.max,rounds:rounds.max}])
        for(const move of [strategy,withMistakes(strategy,.3)]){
          const players=Array(settings.teams).fill(move)
          const match=simulate(game,7,settings,players)
          assert.ok(match.result.finished,name)
          assert.deepEqual(match,simulate(game,7,settings,players))
        }
  })
}

test('strategies leave the position untouched and keep every order in the menu',async()=>{
  for(const [id,table] of Object.entries(strategies)){
    const {game}=await loadGame(id)
    const session=game.create(undefined,()=>.5)
    const teamId=session.position.teams.find(t=>game.actions(session,t.id).length).id
    const menu=game.actions(session,teamId)
    const before=structuredClone(session)
    for(const strategy of Object.values(table)){
      const order=strategy({game,session,teamId,menu,random:()=>.5,turns:[]})
      assert.deepEqual(order.map(c=>c.action).sort(),menu.map(c=>c.action).sort())
    }
    assert.deepEqual(session,before)
  }
})

test('the report counts shared victories, defeats and shortened matches',()=>{
  const total=empty(),settings={teams:2,rounds:10},players=['a','b']
  const scores=[{teamId:0,score:4,eligible:true},{teamId:1,score:4,eligible:true}]
  record(total,{result:{winners:[0,1],scores},turns:Array(10),settings,players})
  record(total,{result:{winners:[0],scores},turns:Array(10),settings,players})
  record(total,{result:{winners:[],scores:scores.map(s=>({...s,eligible:false}))},turns:Array(6),settings,players})
  const report=summary(merge(empty(),total))
  assert.deepEqual([report.matches,report.noWinnerCount,report.noWinner,report.draws,report.early],[3,1,33.3,33.3,33.3])
  assert.deepEqual([report.minTurns,report.maxTurns,report.ineligible],[6,10,33.3])
  assert.equal(report.strategies.a.winRate,66.7)
  assert.equal(report.strategies.a.strength,1.5)
  assert.equal(report.strategies.b.strength,.5)
})

test('splitting matches between workers does not change the report',async()=>{
  const options={id:'island',mix:'rotate',mistakes:.1,matches:9,teams:[3],rounds:[10]}
  const whole=await run(options)
  const split={}
  for(const part of [0,1])for(const [key,total] of Object.entries(await run({...options,part,parts:2})))
    merge(split[key]??=empty(),total)
  assert.deepEqual(summary(split['3x10']),summary(whole['3x10']))
})
