import {expect} from '@playwright/test'

export const languages=['ru','en','es']
export const labels={ru:'Русский',en:'English',es:'Español'}
export const sizes=[{width:1920,height:1080},{width:1366,height:768},{width:1280,height:640}]

// Math.random задаёт только seed партии, поэтому фиксированное значение делает прогон повторяемым.
export async function fixSeed(page,value=0.153){
  await page.addInitScript(v=>{Math.random=()=>v},value)
}

// Страница и её скрипты делят глобальную область: match и gameModule доступны в evaluate.
const state=page=>page.evaluate(()=>({
  turn:match.data.session.turn,
  rounds:match.data.session.settings.rounds,
  finished:gameModule.results(match.data.session).finished
}))

// Допустимый набор решений берём у движка, а вводим его через настоящий интерфейс.
const plan=page=>page.evaluate(()=>{
  const {session}=match.data
  const active=session.position.teams.map((t,i)=>({t,i})).filter(({t})=>!t.fallen)
  const menus=active.map(({t})=>gameModule.actions(session,t.id).map(c=>c.action))
  for(let n=0;n<400;n++){
    const commands=active.map(({t},k)=>({teamId:t.id,action:menus[k][(session.turn*5+k*3+n*(k+1))%menus[k].length]}))
    if(!gameModule.validate(session,commands))return commands.map((c,k)=>({team:active[k].i,action:c.action}))
  }
  throw Error('No valid orders on turn '+session.turn)
})

// Каждая игра описывает один ход списком нажатий. press выполняет их мышью или клавиатурой.
export const games={
  mars:{
    teams:[2,5],
    async turn(page,press){
      for(const {team,action} of await plan(page)){
        const [c,b,u]=action.split('/')
        const card=`#bases article:nth-child(${team+1})`
        await press(`${card} .row button:nth-child(${Number(c)+1})`)
        await press(`${card} .grid button[onclick*="'${b}'"]`)
        if(u)await press(`${card} .inner select`,{value:u})
      }
      await press('#go')
    }
  },
  fortress:{
    teams:[2,5],
    async turn(page,press){
      for(const {team,action} of await plan(page))
        await press(`#teams article:nth-child(${team+1}) .choice[onclick*="'${action}'"]`)
      await press('.go')
    }
  },
  business:{
    teams:[2,10],
    async turn(page,press){
      for(const {team,action} of await plan(page)){
        await press(`#board tbody tr:nth-child(${team+1}) button`)
        await press(`#popup .moves button[onclick*="'${action}'"]`)
      }
      await press('#go')
    }
  },
  island:{
    teams:[2,5],
    async turn(page,press){
      for(const {team,action} of await plan(page)){
        if(!await page.locator(`#crews article:nth-child(${team+1}) button`).evaluate(b=>b.ariaPressed==='true'))
          await press(`#crews article:nth-child(${team+1}) button`)
        await press(`#map [data-site="${action.split('/')[0]}"]`)
      }
      await press('#go')
      if(await page.locator('#disputes').isVisible())await press('#disputes .primary')
    }
  },
  easter:{
    teams:[2,3],
    async turn(page,press){
      const {turn}=await state(page)
      await press(`#board .category:nth-child(${turn%3+1}) button:nth-of-type(${Math.floor(turn/3)+1})`)
      await press('#board .primary')
      await press(`#board .answer ~ .controls button:nth-child(${turn%2+1})`)
    }
  }
}

export const mouse=page=>async(selector,{value}={})=>{
  const target=page.locator(selector)
  if(value!==undefined)await target.selectOption(value)
  else await target.click()
}

export async function openGame(page,id,lang,{teams,theme}={}){
  await page.goto('/')
  await page.getByRole('combobox').selectOption(lang)
  await expect(page.locator('html')).toHaveAttribute('lang',lang)
  await page.locator(`article:has([data-game="${id}"]) a.cta`).click()
  await expect(page).toHaveURL(new RegExp(`/games/${id}/`))
  await page.locator('a.cta').click()
  await expect(page.locator('#party-setup')).toBeVisible()
  if(teams)await page.locator('#party-setup [name=count]').selectOption(String(teams))
  if(theme)await page.locator(`#party-setup [data-mode=${theme}]`).click()
}
export async function start(page){
  await page.locator('#party-setup .accept').click()
  await expect(page.locator('#party-setup')).toBeHidden()
}
export {state}
