import {loadGame} from '../../packages/engine/load.mjs'
import {copyFileSync,mkdirSync,rmSync,readFileSync,writeFileSync} from 'node:fs'
import {catalog} from './lib/catalog.ts'
import {languages,locales,detect,languageKey} from '../../packages/i18n/languages.ts'
import {installLanguage} from '../../packages/i18n/play.mjs'

const output='public/generated'
const json=file=>JSON.parse(readFileSync(file,'utf8'))
const games=catalog()
rmSync(output,{recursive:true,force:true})
for(const {id,entry,cover,banner} of games){
  const source='../../games/'+id
  const folder=output+'/'+id
  const html=readFileSync(source+'/'+entry,'utf8')
  const {game,browserSource}=await loadGame(id)
  const keys=new Set([...(html+browserSource).matchAll(/@@(\w+)@@/g)].map(match=>match[1]))
  keys.add('language')
  const messages={}
  for(const code of locales){
    const common=json('../../packages/i18n/locales/'+code+'/common.json')
    const game=json(source+'/locales/'+code+'/play.json')
    messages[code]={}
    for(const key of keys){
      const text=game[key]??common[key]
      if(typeof text!=='string'||!text.trim()||/[<>&"]/.test(text))
        throw Error('Missing or unsafe game message: '+[id,code,key].join('/'))
      messages[code][key]=text
    }
  }
  mkdirSync(folder,{recursive:true})
  const assets=id==='business'?[cover,'city.svg','moves.svg','exchange.css']:[cover]
  if(id==='mars')assets.push('rocket.webp','astronaut.webp','robot.webp','terrain.webp','terrain-wide.webp',...game.view.ids.map(key=>key+'.webp'))
  if(id==='island')assets.push('island.css','chart.svg')
  if(id==='easter')assets.push('quiz.css')
  if(banner)assets.push(banner)
  for(const asset of assets)copyFileSync(source+'/assets/'+asset,folder+'/'+asset)
  if(id==='business'||id==='island'||id==='easter'){
    for(const subset of ['latin','cyrillic']){
      const file='nunito-'+subset+'-wght-normal.woff2'
      copyFileSync(new URL(import.meta.resolve('@fontsource-variable/nunito/files/'+file)),folder+'/'+file)
    }
  }
  writeFileSync(folder+'/settings.css',['settings','dice'].map(file=>readFileSync('../../packages/ui/'+file+'.css','utf8')).join('\n'))
  writeFileSync(folder+'/play.html',html)
  writeFileSync(folder+'/rules.js',browserSource)
  writeFileSync(folder+'/language.js',
    `const languages = ${JSON.stringify(languages)};\n(${installLanguage})(languages, ${detect}, ${JSON.stringify(languageKey)}, ${JSON.stringify(messages)});`)
}
