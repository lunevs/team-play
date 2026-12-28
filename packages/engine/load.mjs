import {showDice} from '../ui/dice.mjs'
import {validatePack} from './scenarios/schema.mjs'
import {createDeck} from './scenarios/deck.mjs'
import {locales} from '../i18n/languages.ts'
import {partyControls} from '../ui/settings.mjs'
import {createMatch} from './session/match.mjs'
import {matchStore,mountMatch} from '../storage/matches.mjs'
import {readFileSync} from 'node:fs'
import {manifest} from './manifest.ts'
import {defineGame} from './contract.mjs'

export async function loadGame(id){
  if(!/^[a-z0-9]+(-[a-z0-9]+)*$/.test(id))throw Error('Invalid game ID')
  const folder=new URL('../../games/'+id+'/',import.meta.url)
  const config=manifest.parse(JSON.parse(readFileSync(new URL('manifest.json',folder),'utf8')))
  if(config.id!==id)throw Error('Manifest ID mismatch')
  const {createRules,registry}=await import(new URL(config.rules,folder))
  const read=url=>JSON.parse(readFileSync(url,'utf8'))
  const messages=Object.fromEntries(locales.map(lang=>[lang,{
    ...read(new URL('../i18n/locales/'+lang+'/common.json',import.meta.url)),
    ...read(new URL('locales/'+lang+'/play.json',folder))
  }]))
  const pack=config.scenarios && validatePack(read(new URL(config.scenarios,folder)),registry,messages,config.limits.rounds.max)
  const deck=pack && createDeck(pack,registry)
  const game=defineGame(config,createRules(deck),deck)
  const browserSource=`const party=(${partyControls})();
${createMatch}
${matchStore}
${mountMatch}
${showDice}
const gameModule=(()=>{
  const deck=${pack ? `(${createDeck})(${JSON.stringify(pack)},${JSON.stringify(registry)})` : "null"}
  return (${defineGame})(${JSON.stringify(config)},(${createRules})(deck),deck)
})();`
  return {game,browserSource}
}
