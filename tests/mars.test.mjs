import test from 'node:test'
import assert from 'node:assert/strict'
import {loadGame} from '../packages/engine/load.mjs'
import {createMatch} from '../packages/engine/session/match.mjs'

const {game}=await loadGame('mars')
const {prod,demand,ready,score,income}=game.view
function day(index,teams=2){
  const s=game.create({teams,rounds:10})
  s.position.schedule.ids.splice(1,7,'aid','signal','rover','storm','research','ash','rescue')
  s.turn=s.position.day=index
  return s
}
function play(s,actions,draws={}){
  const commands=s.position.teams.map((t,i)=>({teamId:t.id,action:actions[i]??actions[0]}))
  return game.advance(s,commands.reverse(),channel=>draws[channel]??0.99)
}

test('rescue splits all expenses and rewards exactly for every participating subset',()=>{
  for(let n=2;n<=5;n++)for(let mask=1;mask<2**n;mask++){
    const s=day(7,n)
    const choices=s.position.teams.map(t=>mask&(1<<t.id)?'1/solar':'2/solar')
    const teams=play(s,choices).position.teams
    const group=teams.filter(t=>t.rescue)
    assert.equal(group.length,choices.filter(a=>a==='1/solar').length)
    for(const [key,sum] of Object.entries({cost:400,reward:600,resources:40})){
      const shares=group.map(t=>t.rescue[key])
      assert.equal(shares.reduce((a,b)=>a+b),sum)
      assert.ok(Math.max(...shares)-Math.min(...shares)<=1)
    }
    for(const t of teams){
      const used=t.rescue?.resources??0
      assert.deepEqual([t.e,t.w,t.f],[105-used,80-used,80-used])
      assert.equal(t.m,850+(t.rescue?t.rescue.reward-t.rescue.cost:0))
    }
  }
})

test('insufficient opening stock cancels the entire group, not an independent rescue',()=>{
  const s=day(7,3)
  s.position.teams[0].e=19
  const [a,b,c]=play(s,['1/solar','1/solar','0/solar']).position.teams
  for(const t of [a,b]){
    assert.equal(t.outcome,'@@rescueCanceledDueToLow@@')
    assert.equal(t.m,850)
    assert.equal(t.w,80)
  }
  assert.equal(c.m,1650)
  assert.equal(c.w,40)
  assert.equal(c.roll,6)
})

test('aid expires for the last two days of every length while population revenue continues',()=>{
  for(let rounds=10;rounds<=20;rounds++){
    const match=createMatch(game,{settings:{teams:2,rounds},seed:rounds})
    for(let day=0;day<rounds;day++){
      const s=match.data.session.position
      const t=s.teams[0]
      t.p=126
      assert.equal(income(t,s),day<rounds-2?200:100)
      match.commit(s.teams.map(t=>({teamId:t.id,action:'0/solar'})))
    }
  }
  for(const i of [7,8,9]){
    const s=day(i)
    s.position.teams[0].p=125
    const [t]=play(s,[i===9?'1/solar':'2/solar']).position.teams
    assert.equal(t.m,i===7?900:800)
  }
})

test('mines pay a fixed daily amount immediately, including after a legacy save',()=>{
  const start=day(0)
  const s=game.advance(start,[{teamId:0,action:'0/mine'},{teamId:1,action:'2/mine'}],channel=>{
    assert.notEqual(channel,'market')
    return .99
  })
  assert.deepEqual(s.position.teams.map(t=>t.m),[850,1275])
  assert.equal('market' in s.position,false)
  Object.assign(s.position,{market:6,price:300})
  const next=play(s,['0/mine'])
  assert.deepEqual(next.position.teams.map(t=>t.m),[1100,1575])
  assert.equal('price' in next.position,false)
  assert.equal('market' in next.position,false)
  assert.equal(prod({...next.position.teams[1],upgrade:'mine'}).m,375)
  const [t]=play(day(4),['2/mine']).position.teams
  assert.equal(t.m,750)
})

test('only the first three mines pay, but every mine uses power',()=>{
  const t=day(0).position.teams[0]
  for(const [site,coins] of [[0,100],[2,125]])for(let mines=0;mines<=5;mines++){
    const base={...t,site,b:Array(mines).fill('mine')}
    assert.equal(prod(base).m,coins*Math.min(mines,3))
    assert.equal(game.view.consumption(base,'e'),20+5*mines)
    assert.equal(prod({...base,upgrade:'mine'}).m,coins*Math.min(mines+1,3))
  }
})

test('dome blocks storms and meteors, reduces repair risk and cannot be duplicated',()=>{
  const next=play(day(4),['0/shield','0/house'],{die:0,event:.6,target:0})
  const [a,b]=next.position.teams
  assert.deepEqual([a.m,a.p,a.e,a.b],[850,100,80,['shield']])
  // The house consumes five extra energy before the meteor hits.
  assert.deepEqual([b.m,b.p,b.e,b.b],[700,90,0,[]])
  assert.ok(game.actions(next,0).every(c=>!c.action.includes('shield')))
  for(const guard of [.49,.5]){
    const [t]=play(day(0),['0/shield'],{event:.36,guard}).position.teams
    assert.equal(t.m,guard<.5?850:700)
  }
})

test('three shortages cannot kill more residents than the colony has',()=>{
  const s=day(7)
  for(const t of s.position.teams)Object.assign(t,{e:0,w:0,f:0})
  s.position.teams[0].p=12
  const [a,b]=play(s,['2/mine']).position.teams
  assert.deepEqual([a.p,a.e,a.w,a.f],[0,0,0,0])
  assert.match(a.event,/−12 /)
  assert.equal(b.p,70)
})

test('production bonuses, single building upgrade and loss of the last upgraded building',()=>{
  const s=day(8)
  const t=s.position.teams[0]
  Object.assign(t,{b:['water','farm','solar'],site:1,tech:1})
  const next=play(s,['1/water/water','2/mine'])
  const upgraded=next.position.teams[0]
  assert.deepEqual(prod(upgraded),{e:45,w:120,f:25,m:0})
  assert.equal(upgraded.w,200)
  assert.equal(upgraded.m,550)
  const [damaged]=play(s,['1/mine/solar','2/mine'],{event:.61,target:.6}).position.teams
  assert.equal(damaged.upgrade,'')
  assert.equal(prod(damaged).e,20)
})

test('only autonomous colonies qualify, including ties, debt and the 50 resident threshold',()=>{
  const s=day(10,5)
  const [a,b,c,d,e]=s.position.teams
  for(const t of s.position.teams)Object.assign(t,{m:-100,p:50,b:['solar','water','farm']})
  Object.assign(b,{m:-1100,p:100})
  Object.assign(c,{m:9000,p:49})
  Object.assign(d,{m:9000,p:126})
  Object.assign(e,{m:9000,b:['water','farm']})
  assert.equal(demand(d),30)
  assert.equal(score(a),900)
  assert.deepEqual([a,b,c,d,e].map(ready),[true,true,false,false,false])
  assert.deepEqual(game.results(s).winners,[0,1])
  a.p=b.p=49
  assert.deepEqual(game.results(s).winners,[])
})

test('incident thresholds apply to each colony after production',()=>{
  for(const [event,expected] of [
    [0,[1350,100,120,80,80]],[5,[1150,100,120,80,80]],
    [11,[850,100,150,110,110]],[17,[850,115,120,80,80]],
    [23,[850,100,120,80,130]],[29,[850,100,170,80,80]],
    [35,[700,100,120,80,80]],[41,[850,100,120,40,80]],
    [47,[850,100,70,80,80]],[53,[850,100,120,80,40]],
    [65,[850,100,120,80,80]]
  ]){
    const [t]=play(day(0),['0/solar'],{event:(event+.1)/100}).position.teams
    assert.deepEqual([t.m,t.p,t.e,t.w,t.f],expected)
  }
})

test('a rescue with exactly enough supplies proceeds and is recorded only for that day',()=>{
  const s=day(7,3)
  for(const t of s.position.teams)t.e=t.id===0?14:13
  const next=play(s,['1/solar'])
  assert.deepEqual(next.position.teams.map(t=>t.e),[5,5,5])
  assert.deepEqual(next.position.teams.map(t=>t.rescue.cost),[134,133,133])
  assert.ok(play(next,['2/mine']).position.teams.every(t=>!t.rescue))
})

test('each landing supports solar, ice, valley and highland specializations',()=>{
  for(const id of ['landing','aurora','delta','twins','meridian']){
    const s=day(0,4)
    s.position.schedule.ids[0]=id
    const {teams}=play(s,['0/solar','1/water','2/mine','3/farm']).position
    assert.deepEqual(teams.map(t=>t.site),[0,1,2,3])
    assert.equal(prod(teams[0]).e,40)
    assert.equal(prod(teams[1]).w,40)
    assert.equal(prod(teams[3]).f,40)
    assert.equal(prod(teams[2]).m,125)
  }
})

test('all five Mars endings finish the expedition and prevent further actions',()=>{
  for(const id of ['meteors','debris','hail','comet','fragments']){
    const s=day(9)
    s.position.schedule.ids[9]=id
    s.position.teams[0].b=['water','farm']
    const end=play(s,['0/solar'])
    assert.equal(game.results(end).finished,true)
    assert.deepEqual(game.results(end).winners,[0])
    assert.deepEqual(game.actions(end,0),[])
  }
})

test('all four landing sites are available and all surplus goes into storage',()=>{
  const teams=play(day(0,4),['0/solar','1/water','2/mine','3/farm']).position.teams
  assert.deepEqual(teams.map(t=>t.site),[0,1,2,3])
  assert.equal(teams[2].e,75)
  assert.ok(teams.every(t=>!("sale" in t)))
  for(const [i,resource] of [[0,'e'],[1,'w'],[3,'f']]){
    const t=teams[i]
    assert.equal(t[resource],120)
    assert.equal(t.m,850)
  }
  const t={...teams[2],b:['solar','water','farm','mine'],upgrade:'mine'}
  assert.equal(ready(t),true)
  t.b.push('mine')
  assert.equal(ready(t),false)
})
