import {loadGame} from '../engine/load.mjs'
import {simulate} from './index.mjs'

const ids=process.argv.slice(2)
if(!ids.length)throw Error('Usage: npm run simulate -- mars fortress')
for(const id of ids){
  const {game}=await loadGame(id)
  const {turns,result,seed}=simulate(game,process.env.SEED===undefined?undefined:Number(process.env.SEED))
  console.log(JSON.stringify({id,seed,turns:turns.length,...result},null,2))
}
