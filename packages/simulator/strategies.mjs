// Playing strategies for the simulator. Each one receives the current menu and
// returns it ordered from best to worst. They read the rules through the public
// game contract and game.view, never by changing them.

const mean=list=>list.reduce((a,b)=>a+b,0)/list.length
const best=(menu,value)=>menu.map(c=>[value(c),c]).sort((a,b)=>b[0]-a[0]).map(([,c])=>c)

function shuffle(menu,random){
  return best(menu,c=>random('order:'+c.action))
}
// People do not always play the plan. With this chance the turn is random.
export const withMistakes=(strategy,chance)=>context=>
  context.random('mistake')<chance ? shuffle(context.menu,context.random) : strategy(context)

// Mars and the fortress have dice, so a decision is tried on a two-team copy of
// the position: the team itself and a partner. Quiet events keep noise out.
// Returns one result per die face, or null when the partner makes it illegal.
function tryAction(game,session,teamId,action,partner,ranges){
  const me=session.position.teams.find(t=>t.id===teamId)
  const settings={...session.settings,teams:2}
  const position={...session.position,teams:[me,{...me,id:teamId+100}]}
  const sandbox=game.session(position,settings)
  const commands=[{teamId,action},{teamId:teamId+100,action:partner}]
  if(game.validate(sandbox,commands))return null
  const roll=face=>game.advance(sandbox,commands,channel=>channel==='die'?(face-.5)/6:.99).position.teams[0]
  // Faces of one range share an outcome. An order without a die needs one try.
  if(!ranges)return [roll(6)]
  return ranges.flatMap(range=>{
    const [from,to=from]=range.split('–').map(Number)
    return Array(to-from+1).fill(roll(from))
  })
}

// ---------- Mars ----------
function marsValue(view,team){
  const output=view.prod(team)
  let value=view.score(team)
  for(const key of view.keys){
    const net=output[key]-view.consumption(team,key)
    // Three days of stock avoid a shortage, which costs ten people a day.
    value-=6*Math.max(0,-3*net-team[key])
    value+=10*Math.min(output[key],80)
  }
  return value
}
// attitude folds six equally likely die faces into one number.
const attitudes={
  expected:mean,
  careful:values=>Math.min(...values),
  bold:values=>Math.max(...values)
}
function marsDecision({game,session,teamId,menu},attitude,building){
  const {view}=game
  const seen=new Map()
  for(const {action} of menu){
    const [choice,b]=action.split('/')
    if(b!==building)continue
    const index=view.scene(session.position)
    const ranges=Number(choice)===view.risk[index]?view.ranges[index]:null
    const outcomes=tryAction(game,session,teamId,action,action,ranges)
    // On the last day a base that is not autonomous cannot win.
    const last=session.turn===session.settings.rounds-1
    seen.set(action,attitudes[attitude](outcomes.map(t=>
      marsValue(view,t)-(last && !view.ready(t)?5000:0))))
  }
  return best(menu,c=>seen.get(c.action)??-Infinity)
}
// The building that closes the largest gap in life support, or null.
// spare counts producers above the bare minimum, against a last-day meteor.
const producers={solar:'e',water:'w',farm:'f'}
function gap(view,team,spare=0){
  const output=view.prod(team)
  const gaps=Object.entries(producers).map(([building,key])=>
    [output[key]-view.consumption(team,key)-25*spare,building])
  gaps.sort((a,b)=>a[0]-b[0])
  return gaps[0][0]<0 ? gaps[0][1] : null
}
// Growth raises consumption. Near the end it must not break life support.
function grow(view,team,left,building){
  const after={...team,b:[...team.b,building],p:team.p+(building==='house'?25:0)}
  const next=gap(view,after)
  if(left>2 || !next)return building
  if(left===2)return next
  return team.b.includes('shield')?'solar':'shield'
}
function marsPlan(attitude,pick){
  return context=>{
    const {game:{view},session,teamId,menu}=context
    const team=session.position.teams.find(t=>t.id===teamId)
    const {rounds}=session.settings
    const building=pick({view,team,left:rounds-session.turn,rounds,random:context.random})
    return marsDecision(context,attitude,building)
  }
}
const mines=team=>team.b.filter(b=>b==='mine').length
const mars={
  // Close every gap, then grow the population.
  settler:marsPlan('expected',({view,team,left})=>gap(view,team)??grow(view,team,left,'house')),
  // The three mines that pay first, life support next, then houses.
  miner:marsPlan('expected',({view,team,left,rounds})=>{
    if(left>Math.max(6,rounds/2) && mines(team)<Math.min(3,rounds/4))return 'mine'
    return gap(view,team)??grow(view,team,left,left>4&&mines(team)<3?'mine':'house')
  }),
  // A shield, then growth, then one spare building of each kind.
  careful:marsPlan('careful',({view,team,left})=>{
    const need=gap(view,team)
    if(need)return need
    if(!team.b.includes('shield'))return 'shield'
    return (left<4?gap(view,team,1):null)??grow(view,team,left,'house')
  }),
  // Takes the boldest decision, builds the same base as the settler.
  gambler:marsPlan('bold',({view,team,left})=>gap(view,team)??grow(view,team,left,'house')),
  // Typical first game: houses and mines, then a late rush for life support.
  latecomer:marsPlan('expected',({view,team,left,random})=>{
    if(left>4)return random('build')<.5?'house':'mine'
    return gap(view,team)??'house'
  })
}

// ---------- Fortress ----------
const reserve=team=>{
  // A resource close to zero blocks orders and can end the siege for a team.
  const low=['walls','supplies','energy'].reduce((sum,k)=>sum+Math.max(0,4-team[k])**2,0)
  return low+Math.max(0,3-team.spirit)**2
}
function fortressPlan({attitude='expected',trust=.5,caution=.5,risk=0}){
  return ({game,session,teamId,menu,random})=>{
    const {TURNS,RISKS,scene}=game.view
    const index=scene(session.position)
    const {joint}=TURNS[index]
    const value=team=>team.fallen?-20:game.view.score(team)-caution*reserve(team)
    const lone=session.position.teams.filter(t=>!t.fallen).length<2
    return best(menu,({action})=>{
      const rate=partner=>{
        const ranges=action===RISKS[index][0]?TURNS[index].ranges:null
        const outcomes=tryAction(game,session,teamId,action,partner,ranges)
        return outcomes && attitudes[attitude](outcomes.map(value))
      }
      const bonus=action===RISKS[index][0]?risk:0
      const noise=random('tie:'+action)*.01
      if(action!==joint)return (rate(action)??-50)+bonus+noise
      const allied=lone?null:rate(action)
      const alone=menu.filter(c=>c.action!==joint).map(c=>rate(c.action)).find(v=>v!==null)
      if(allied===null)return (alone??-50)+noise
      return trust*allied+(1-trust)*(alone??allied-4)+noise
    })
  }
}
const fortress={
  // Average result of each order, half trust in allies.
  calculator:fortressPlan({}),
  // Prefers the order with the best worst case.
  careful:fortressPlan({attitude:'careful',caution:1}),
  // Rolls the die whenever the order is available.
  gambler:fortressPlan({risk:100,caution:0}),
  // Joins every alliance.
  ally:fortressPlan({trust:1}),
  // Never counts on others.
  loner:fortressPlan({trust:0})
}

// ---------- Business ----------
const plan=pick=>({game,session,teamId,menu,random,turns})=>{
  const {turn,settings}=session
  const id=pick({turn,left:settings.rounds-turn,rounds:settings.rounds,random,
    rivals:(turns.at(-1)??[]).filter(c=>c.teamId!==teamId).map(c=>c.action),
    game,session,teamId})
  return best(menu,c=>(c.action===id?2:0)+random('tie:'+c.action))
}
const sell=random=>random('market')<.5?'1':'2'
const business={
  // Sells every month and never invests.
  seller:plan(({random})=>sell(random)),
  // Invests for the first half, then sells.
  investor:plan(({turn,rounds,random})=>turn<rounds/2?'3':sell(random)),
  // Invests until the last three months.
  tycoon:plan(({left,random})=>left>3?'3':sell(random)),
  // Advertises for the first half, then sells.
  advertiser:plan(({turn,rounds,random})=>turn<rounds/2?'4':sell(random)),
  // Spies every month.
  spy:plan(()=>'6'),
  // Pays taxes in answer to spying, otherwise grows and sells.
  inspector:plan(({turn,rounds,random,rivals})=>
    rivals.includes('6')?'5':turn<rounds/2?'3':sell(random)),
  // Expects rivals to repeat last month and takes the best immediate price.
  reactive:({game,session,teamId,menu,random,turns})=>{
    const last=turns.at(-1)
    return best(menu,({action})=>{
      const commands=session.position.teams.map(t=>({teamId:t.id,
        action:t.id===teamId?action:last?.find(c=>c.teamId===t.id).action??'3'}))
      const next=game.advance(session,commands).position.teams.find(t=>t.id===teamId)
      // Income keeps paying for the remaining months, about ten per month.
      const left=session.settings.rounds-session.turn-1
      return game.view.score(next)+game.view.income(next)*left/10+random('tie:'+action)*.01
    })
  }
}

// ---------- Island ----------
// Best cargo a lone ship can still bring home, looking a few days ahead.
function voyage(routes,chests,site,left,depth,ready=()=>1){
  const memo=new Map()
  // Days to the camp.
  const home=routes.map((_,i)=>i===0?0:i<4?1:2)
  function walk(at,day,empty){
    if(left-day<home[at])return -Infinity
    if(day===left||day===depth)return 0
    const key=at+'|'+day+'|'+empty
    if(memo.has(key))return memo.get(key)
    let top=-Infinity
    for(const next of routes[at]){
      const chest=chests[next]
      const taken=empty[next]
      const free=next && (taken<0 ? (chest.value?0:chest.wait) : taken+4)<=day
      // Between equal routes the earlier prize wins.
      const prize=free?(1-day/200)*ready(next,day)*(next>3?240:60):0
      const after=free?empty.map((d,i)=>i===next?day:d):empty
      top=Math.max(top,prize+walk(next,day+1,after))
    }
    memo.set(key,top)
    return top
  }
  return {walk,home}
}
function sailor({duel,crowd=false,depth=5,hoard=Infinity}){
  return ({game,session,teamId,menu,random})=>{
    const {routes}=game.view
    const {position,turn,settings}=session
    const me=position.teams.find(t=>t.id===teamId)
    const left=settings.rounds-turn
    // A full chest within one step of a rival will probably be shared.
    const share=(site,day)=>{
      if(!crowd||day)return 1
      return 1/(1+.5*position.teams.filter(t=>t.id!==teamId&&routes[t.site].includes(site)).length)
    }
    const {walk}=voyage(routes,position.chests,me.site,left,Math.min(depth,left),share)
    return best(menu,({action})=>{
      const [target,mode]=action.split('/')
      const next=Number(target),chest=position.chests[next]
      const fight=(mode==='duel')===duel?.1:0
      const noise=random('tie:'+next)*.05
      if(me.cargo>=hoard && me.site)return (next===0?1000:routes[next].includes(0)?500:0)+fight+noise
      const prize=next && chest.value?share(next,0)*chest.value:0
      const empty=routes.map((_,i)=>i===next&&chest.value?0:-1)
      return prize+walk(next,1,empty)+fight+noise
    })
  }
}
const island={
  // Plans five days ahead and returns once, at the end.
  navigator:sailor({duel:false}),
  // The same route, always asks for a duel.
  pirate:sailor({duel:true}),
  // Also avoids chests that rivals can reach.
  loner:sailor({duel:false,crowd:true}),
  // Brings home every 240 coins or more.
  trader:sailor({duel:false,hoard:240}),
  // Only sees the next two days.
  shortsighted:sailor({duel:false,depth:2})
}

export const strategies={mars,fortress,business,island}

// ---------- Easter quiz ----------
// The host decides who answered, so answers are a model, not a measurement:
// 90% correct for 10 points, 50% for 50. On a miss a rival may take the points.
const chances=points=>1-points/100
function quizPlan(rate,steal=.3){
  return ({game,session,teamId,menu,random})=>{
    const {questions}=game.view
    const open=questions.filter(q=>menu.some(c=>Number(c.action.split('/')[0])===q.id))
    const picked=open.map(q=>[rate(q)+random('pick:'+q.id)*.5,q]).sort((a,b)=>b[0]-a[0])[0][1]
    const rivals=session.position.teams.filter(t=>t.id!==teamId)
    let recipient='skip'
    // On the shared question either team may be the first to answer.
    const first=game.view.shared(session.position)&&random('first')<.5?rivals[0].id:teamId
    if(random('answer')<chances(picked.points))recipient=first
    else if(random('steal')<steal){
      const others=session.position.teams.filter(t=>t.id!==first)
      recipient=others[Math.floor(random('rival')*others.length)].id
    }
    return best(menu,c=>c.action===picked.id+'/'+recipient?1:0)
  }
}
strategies.easter={
  // Opens the most expensive question left.
  expensive:quizPlan(q=>q.points),
  // Opens the cheapest question left.
  cheap:quizPlan(q=>-q.points),
  // Opens any question.
  anyone:quizPlan(()=>0)
}
