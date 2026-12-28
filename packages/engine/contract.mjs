// The same adapter runs in a browser and in Node. Positions contain only JSON data.
export function defineGame(manifest, rules, deck) {
  const {id, version, teams, rounds, limits} = manifest
  function session(position, settings = {teams, rounds}, random = Math.random) {
    for (const key of ['teams','rounds']) {
      const n = settings[key]
      if (!Number.isInteger(n) || n < limits[key].min || n > limits[key].max)
        throw new RangeError('Unsupported setting: '+key)
    }
    if (!position) {
      position = rules.initial(settings)
      if(deck)position.schedule=deck.initial(settings.rounds,random)
    }
    deck?.validate(position,rules.turn(position),settings.rounds)
    const ids = position.teams.map(t=>t.id)
    const turn = rules.turn(position)
    if (ids.length !== settings.teams || new Set(ids).size !== ids.length ||
        !ids.every(Number.isSafeInteger) || !Number.isInteger(turn) || turn < 0 || turn > settings.rounds)
      throw new Error('Invalid position')
    return {gameId:id,version,settings:{...settings},turn,position}
  }
  function check(s) {
    if (s.gameId !== id || s.version !== version || !s.settings || s.turn !== session(s.position,s.settings).turn)
      throw new Error('Incompatible session')
  }
  function finished(s) {
    check(s)
    return s.turn >= s.settings.rounds || rules.finished(s.position)
  }
  function actions(s, teamId) {
    if (finished(s)) return []
    const i = s.position.teams.findIndex(t=>t.id===teamId)
    if (i < 0 || !rules.active(s.position.teams[i])) return []
    return rules.actions(s.position,i).map(action=>({teamId,action}))
  }
  function validate(s, commands) {
    if (finished(s)) return 'finished'
    const active = s.position.teams.filter(rules.active)
    if (!Array.isArray(commands) || commands.length !== active.length) return 'incomplete'
    for (const {id} of active) {
      const command = commands.find(c=>c?.teamId===id)
      if (!command || !actions(s,id).some(c=>c.action===command.action)) return 'invalid-action'
    }
    return rules.conflict(s.position,commands)
  }
  function advance(s,commands,random=Math.random) {
    const error = validate(s,commands)
    if (error) throw new Error(error)
    const position = rules.resolve(structuredClone(s.position),commands,random)
    deck?.select(position,rules.turn(position),commands,random)
    rules.settle?.(position)
    const next = session(position,s.settings)
    if (next.turn !== s.turn+1 || s.position.teams.some((t,i)=>position.teams[i].id !== t.id))
      throw new Error('Invalid turn transition')
    return next
  }
  function results(s) {
    const end = finished(s)
    const scores = s.position.teams.map(t=>({teamId:t.id,score:rules.score(t),eligible:rules.eligible(t)}))
    const best = Math.max(...scores.filter(t=>t.eligible).map(t=>t.score))
    const winners = end ? scores.filter(t=>t.eligible && t.score===best).map(t=>t.teamId) : []
    return {finished:end,scores,winners}
  }
  return {manifest, create:(settings,random)=>session(undefined,settings,random), session, actions, validate, advance, results, commands:rules.commands, view:rules.view}
}
