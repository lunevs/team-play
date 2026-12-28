import {manifest} from '../../../packages/engine/manifest.ts'
import {existsSync, readFileSync, readdirSync} from 'node:fs'
import {join} from 'node:path'
import {z} from 'zod'
import {locales, type Locale} from '../../../packages/i18n/languages.ts'

const text = z.string().trim().min(1)
const copy=z.object({title:text,category:text,description:text,instructions:text,goal:text})
type Copy=z.infer<typeof copy>
export type Game=z.infer<typeof manifest> & {translations:Record<Locale,Copy>}
const json=(file:string)=>JSON.parse(readFileSync(file,'utf8'))

export function catalog(root=join(process.cwd(),'../..')):Game[]{
  const games:Game[]=[]
  for(const dir of readdirSync(join(root,'games'))){
    const folder=join(root,'games',dir)
    const file=join(folder,'manifest.json')
    if(!existsSync(file))continue
    const game=manifest.parse(json(file))
    if(game.id!==dir) throw Error('ID must match directory: '+dir)
    const translations={} as Record<Locale,Copy>
    for(const lang of locales){
      translations[lang]=copy.parse(json(join(folder,'locales',lang,'catalog.json')))
    }
    const files=[join(folder,'assets',game.cover),join(folder,game.entry),join(folder,game.rules)]
    if(game.banner)files.push(join(folder,'assets',game.banner))
    if(game.scenarios)files.push(join(folder,game.scenarios))
    for(const asset of files){
      if(!existsSync(asset))throw Error('Missing file: '+asset)
    }
    games.push({...game,translations})
  }
  return games.sort((a,b)=>a.order-b.order||a.id.localeCompare(b.id))
}
