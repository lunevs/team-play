import {createMatch} from '../engine/session/match.mjs'

// Backtrack only when a game rejects a joint decision (e.g. a failed alliance).
function choose(game, session, menus, commands = []) {
  if (commands.length === menus.length)
    return game.validate(session,commands) ? null : commands
  for (const command of menus[commands.length]) {
    const valid = choose(game,session,menus,[...commands,command])
    if (valid) return valid
  }
  return null
}

// players: one strategy per team index (see strategies.mjs). A strategy orders
// the menu from best to worst. A team without a strategy plays at random.
export function simulate(game, seed, settings, players = []) {
  const match=createMatch(game,{seed,settings})
  let session=match.data.session
  const turns=[]
  while (!game.results(session).finished) {
    const menus=session.position.teams.map(t=>game.actions(session,t.id)).filter(options=>options.length)
    for(const [i,menu] of menus.entries()){
      const {teamId}=menu[0]
      const strategy=players[session.position.teams.findIndex(t=>t.id===teamId)]
      if(strategy){
        const random=channel=>match.sample('strategy-'+channel,teamId)
        menus[i]=strategy({game,session,teamId,menu,random,turns})
        continue
      }
      const index=Math.floor(match.sample('strategy',teamId)*menu.length)
      ;[menu[0],menu[index]]=[menu[index],menu[0]]
    }
    const commands=choose(game,session,menus)
    if(!commands) throw Error('No compatible decisions on turn '+(session.turn+1))
    const next=match.commit(commands)
    if(next.turn!==session.turn+1)throw Error('Expected one completed turn')
    turns.push(commands)
    session=next
  }
  return {session,turns,seed:match.data.seed,result:game.results(session)}
}
