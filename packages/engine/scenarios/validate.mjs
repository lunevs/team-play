import {readdirSync,existsSync} from 'node:fs'
import {loadGame} from '../load.mjs'
import {jsonSchema} from './schema.mjs'

if(process.argv.includes('--schema')){
  console.log(JSON.stringify(jsonSchema(),null,2))
}else{
  const root=new URL('../../../games/',import.meta.url)
  for(const id of readdirSync(root)){
    if(!existsSync(new URL(id+'/manifest.json',root)))continue
    try{
      await loadGame(id)
      console.log(id+' OK')
    }catch(error){
      console.error(id,error.message)
      process.exitCode=1
    }
  }
}
