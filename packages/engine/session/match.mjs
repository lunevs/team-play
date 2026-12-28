// Each event has its own address. Looking up a different event never consumes a draw.
export function createMatch(game, {seed = Math.floor(Math.random()*2**32), settings, saved, legacy} = {}) {
  function draw(seed,turn,channel,teamId) {
    const key = JSON.stringify([seed,game.manifest.id,turn,channel,teamId])
    let h = 2166136261
    for (let i=0;i<key.length;i++) h = Math.imul(h ^ key.charCodeAt(i),16777619)
    h = Math.imul(h ^ h>>>16, 0x7feb352d)
    h = Math.imul(h ^ h>>>15, 0x846ca68b)
    return ((h ^ h>>>16)>>>0) / 2**32
  }

  function sample(channel, teamId) {
    return draw(data.seed,data.session.turn,channel,teamId)
  }
  const data = saved ?? {
    format:1, seed, session:game.create(settings,(channel,id)=>draw(seed,0,channel,id)), journal:[], preferences:{}, overrides:{}
  }
  if (!saved && legacy) {
    const {position,history,preferences,overrides} = legacy
    data.session = game.session(position)
    data.preferences = preferences
    data.overrides = overrides
    data.journal = history.map(before=>({before,commands:game.commands(before)}))
  }
  if (data.format!==1 || !Number.isSafeInteger(data.seed) || data.journal.length!==data.session.turn)
    throw Error('Invalid match snapshot')
  game.results(data.session)
  for(const [index,entry] of data.journal.entries()){
    if(game.session(entry.before,data.session.settings).turn!==index)throw Error('Invalid journal')
  }

  let resolving = false
  function phase(){
    if(resolving)return 'resolving'
    if(game.results(data.session).finished)return 'finished'
    return game.validate(data.session,game.commands(data.session.position)) ? 'choosing' : 'ready'
  }
  function commit(commands=game.commands(data.session.position)){
    if(resolving)throw Error('Already resolving')
    resolving=true
    try {
      const current=data.session
      const override=data.overrides[current.turn]
      const random=(channel,id)=>override?.draws?.[channel+':'+id] ?? sample(channel,id)
      const input=override?.forecast
        ? {...current,position:{...current.position,forecast:override.forecast}} : current
      const next=game.advance(input,commands,random)
      data.journal.push(structuredClone({before:current.position,commands}))
      data.session=next
      return next
    } finally {
      resolving=false
    }
  }
  function undo(){
    if(resolving || !data.journal.length)return false
    data.session=game.session(data.journal.pop().before,data.session.settings)
    return true
  }
  return {data,phase,commit,undo,sample}
}
