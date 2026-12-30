// Plays many matches with rotating strategies and prints one JSON report.
// npm run balance -- mars island --matches 1000 --mistakes 0.15 --teams 2,5 --rounds 10,20
import {isMainThread,parentPort,workerData,Worker} from 'node:worker_threads'
import {availableParallelism} from 'node:os'
import {loadGame} from '../engine/load.mjs'
import {simulate} from './index.mjs'
import {strategies,withMistakes} from './strategies.mjs'

const range=({min,max})=>Array.from({length:max-min+1},(_,i)=>min+i)

// Mixed tables deal the strategies to the seats at random. With --mix same, all
// teams of a match share one strategy; --mix random plays random moves.
function lineup(names,teams,seed,mix){
  if(mix==='random')return Array(teams).fill('random')
  if(mix==='same')return Array(teams).fill(names[seed%names.length])
  if(names.includes(mix))return Array(teams).fill(mix)
  // A seeded shuffle, so every strategy meets every other one from every seat.
  const order=[...names]
  let h=Math.imul(seed+1,2654435761)>>>0
  for(let i=order.length-1;i>0;i--){
    h=Math.imul(h^h>>>15,2246822519)+i>>>0
    const j=Math.floor(h/2**32*(i+1))
    ;[order[i],order[j]]=[order[j],order[i]]
  }
  return Array.from({length:teams},(_,i)=>order[i%order.length])
}

export function empty(){
  return {matches:0,noWinner:0,draws:0,turns:0,early:0,minTurns:Infinity,maxTurns:0,
    seats:{},strategies:{},fallen:0,teams:0}
}
function row(){return {played:0,wins:0,share:0,expected:0,score:0,eligible:0}}
export function record(total,{result,turns,settings,players}){
  const {winners,scores}=result
  total.matches++
  total.noWinner+=!winners.length
  total.draws+=winners.length>1
  total.turns+=turns.length
  total.early+=turns.length<settings.rounds
  total.minTurns=Math.min(total.minTurns,turns.length)
  total.maxTurns=Math.max(total.maxTurns,turns.length)
  for(const [i,{teamId,score,eligible}] of scores.entries()){
    const won=winners.includes(teamId)
    total.teams++
    total.fallen+=!eligible
    for(const cell of [total.seats[i]??=row(),total.strategies[players[i]]??=row()]){
      cell.played++
      cell.wins+=won
      // A shared victory is split, so equal chances give exactly 1/teams.
      cell.share+=won?1/winners.length:0
      cell.expected+=winners.length?1/scores.length:0
      cell.score+=score
      cell.eligible+=eligible
    }
  }
}
export function merge(into,part){
  for(const [key,value] of Object.entries(part)){
    if(key==='minTurns')into[key]=Math.min(into[key],value)
    else if(key==='maxTurns')into[key]=Math.max(into[key],value)
    else if(typeof value==='object')for(const [name,cell] of Object.entries(value)){
      const target=(into[key]??={})[name]??=row()
      for(const field in cell)target[field]+=cell[field]
    }else into[key]=(into[key]??0)+value
  }
  return into
}

export async function run({id,mix,mistakes,matches,teams,rounds,part=0,parts=1}){
  const {game}=await loadGame(id)
  const table=strategies[id],names=Object.keys(table)
  const groups={}
  for(const t of teams)for(const r of rounds){
    const total=groups[t+'x'+r]=empty()
    for(let seed=part;seed<matches;seed+=parts){
      const players=lineup(names,t,seed,mix)
      const settings={teams:t,rounds:r}
      const moves=players.map(name=>table[name] && (mistakes?withMistakes(table[name],mistakes):table[name]))
      const {turns,result}=simulate(game,seed,settings,moves)
      record(total,{result,turns,settings,players})
    }
  }
  return groups
}

const percent=(a,b)=>b?Math.round(a/b*1000)/10:0
export function summary(total){
  const cells=rows=>Object.fromEntries(Object.entries(rows).map(([name,c])=>[name,{
    played:c.played,winRate:percent(c.wins,c.played),
    // 1 means exactly the average chance among matches that had a winner.
    strength:c.expected?Math.round(c.share/c.expected*100)/100:0,
    score:Math.round(c.score/c.played*10)/10,eligible:percent(c.eligible,c.played)
  }]))
  return {matches:total.matches,noWinner:percent(total.noWinner,total.matches),noWinnerCount:total.noWinner,
    draws:percent(total.draws,total.matches),early:percent(total.early,total.matches),
    turns:Math.round(total.turns/total.matches*10)/10,minTurns:total.minTurns,maxTurns:total.maxTurns,
    ineligible:percent(total.fallen,total.teams),seats:cells(total.seats),strategies:cells(total.strategies)}
}
// Collapses the configurations by the number of teams or by the length.
export function by(groups,index){
  const out={}
  for(const [key,part] of Object.entries(groups))merge(out[key.split('x')[index]]??=empty(),structuredClone(part))
  return Object.fromEntries(Object.entries(out).map(([key,total])=>[key,summary(total)]))
}

async function parallel(options){
  const parts=Math.min(availableParallelism(),options.matches)
  const results=await Promise.all(Array.from({length:parts},(_,part)=>new Promise((resolve,reject)=>{
    const worker=new Worker(new URL(import.meta.url),{workerData:{...options,part,parts}})
    worker.once('message',resolve)
    worker.once('error',reject)
  })))
  const groups={}
  for(const result of results)for(const [key,total] of Object.entries(result))merge(groups[key]??=empty(),total)
  return groups
}

if(!isMainThread){
  parentPort.postMessage(await run(workerData))
}else if(process.argv[1]===new URL(import.meta.url).pathname){
  const args=process.argv.slice(2),flags={},ids=[]
  while(args.length){
    const arg=args.shift()
    if(arg.startsWith('--'))flags[arg.slice(2)]=args.shift()
    else ids.push(arg)
  }
  if(!ids.length)throw Error('Usage: npm run balance -- mars [--matches 200] [--mistakes 0.15] [--mix rotate|same|random|<strategy>] [--teams 2,3] [--rounds 10,20]')
  const list=text=>text?.split(',').map(Number)
  for(const id of ids){
    if(!strategies[id])throw Error('No strategies for '+id)
    const {game}=await loadGame(id)
    const {limits}=game.manifest
    const options={id,mix:flags.mix??'rotate',mistakes:Number(flags.mistakes??0),matches:Number(flags.matches??200),
      teams:list(flags.teams)??range(limits.teams),rounds:list(flags.rounds)??range(limits.rounds)}
    const groups=await parallel(options)
    const total=merge(empty(),{})
    for(const part of Object.values(groups))merge(total,structuredClone(part))
    console.log(JSON.stringify({id,version:game.manifest.version,...options,seeds:[0,options.matches-1],
      total:summary(total),byTeams:by(groups,0),byRounds:by(groups,1)},null,1))
  }
}
