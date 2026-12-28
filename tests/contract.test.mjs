import test from 'node:test'
import assert from 'node:assert/strict'
import {runInNewContext} from 'node:vm'
import {loadGame} from '../packages/engine/load.mjs'
import {simulate} from '../packages/simulator/index.mjs'
import {manifest} from '../packages/engine/manifest.ts'

for(const id of ['mars','fortress']){
  const {game,browserSource}=await loadGame(id)
  test(id+' checks settings, team IDs and commands before a roll',()=>{
    const s=game.create()
    assert.throws(()=>game.create({...s.settings,teams:6}))
    assert.throws(()=>game.create({...s.settings,rounds:0}))
    assert.throws(()=>manifest.parse({...game.manifest,teams:99}))
    const bad=structuredClone(s.position)
    bad.teams[1].id=bad.teams[0].id
    assert.throws(()=>game.session(bad))
    const commands=s.position.teams.map(t=>game.actions(s,t.id)[0])
    const before=structuredClone(s)
    assert.equal(game.validate(s,commands.slice(1)),'incomplete')
    commands[0]=commands[1]
    assert.equal(game.validate(s,commands),'invalid-action')
    assert.throws(()=>game.advance(s,commands,()=>assert.fail('unexpected roll')),/invalid-action/)
    assert.deepEqual(s,before)
    assert.throws(()=>game.results({...s,version:'wrong'}))
    assert.throws(()=>game.results({...s,settings:{...s.settings,rounds:99}}))
  })

  test(id+' simulator and web module agree on every turn without a DOM',()=>{
    const {web,createMatch}=runInNewContext(browserSource+';({web:gameModule,createMatch})',{structuredClone})
    const {turns,session,result}=simulate(game,704)
    assert.ok(result.finished)
    const match=createMatch(web,{seed:704})
    let current=match.data.session, reference=game.create(undefined,match.sample)
    for(const commands of turns){
      const snapshot=JSON.stringify(current)
      reference=game.advance(reference,commands,match.sample)
      current=match.commit([...commands].reverse())
      assert.equal(current.turn,JSON.parse(snapshot).turn+1)
      assert.equal(JSON.stringify(current),JSON.stringify(reference))
    }
    assert.deepEqual(JSON.parse(JSON.stringify(current)),JSON.parse(JSON.stringify(session)))
    assert.deepEqual(JSON.parse(JSON.stringify(web.results(current))),result)
    assert.equal(game.validate(session,[]),'finished')
    assert.deepEqual(game.actions(session,0),[])
  })
}

test('a fallen fortress cannot act or win',async()=>{
  const {game}=await loadGame('fortress')
  const s=game.create()
  s.position.teams[0].fallen=true
  const command=game.actions(s,1)[0]
  assert.deepEqual(game.actions(s,0),[])
  assert.equal(game.validate(s,[command]),null)
  assert.equal(game.results(s).scores[0].eligible,false)
})

test('Mars requires an existing or newly purchased building for upgrades',async()=>{
  const {game}=await loadGame('mars')
  const {position}=game.create()
  position.schedule.ids.splice(1,7,'aid','signal','rover','subsidy','research','ash','rescue')
  position.day=8
  const menu=game.actions(game.session(position),0).map(c=>c.action)
  assert.ok(menu.includes('1/solar/solar'))
  assert.ok(!menu.includes('1/solar/water'))
  assert.ok(!menu.includes('1/solar'))
})
