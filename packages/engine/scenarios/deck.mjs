// This factory is also embedded in the static game. It has no Node or DOM dependencies.
export function createDeck(pack, registry) {
  const entries=pack.scenarios.map(s=>{
    const template=pack.templates[s.template]
    const risk=template.choices.findIndex(c=>c.roll)
    const roll=template.choices[risk].roll
    return {...s,choices:template.choices,ruleName:template.rule,joint:registry.joint?.[template.rule],rule:registry.rules.indexOf(template.rule),
      illustration:registry.art.indexOf(template.illustration),risk,roll,
      ranges:roll.map(({faces})=>faces.length===1?String(faces[0]):faces[0]+'–'+faces.at(-1))}
  })
  const indices=new Map(entries.map((s,i)=>[s.id,i]))
  const stages=['early','middle','late']
  function phase(turn,length){
    if(turn===0)return 'opening'
    if(turn===length-2)return 'penultimate'
    if(turn===length-1)return 'final'
    return stages[Math.floor((turn-1)*3/(length-3))]
  }
  function draw(pool,weights,value){
    let ticket=value*weights.reduce((a,b)=>a+b,0)
    return pool.find((_,i)=>(ticket-=weights[i])<0)??pool.at(-1)
  }
  function initial(length,random){
    const ids=Array(length).fill(null)
    for(const turn of [0,length-2,length-1]){
      const anchor=phase(turn,length)
      const choices=entries.filter(s=>s.phase===anchor)
      ids[turn]=draw(choices,choices.map(s=>s.weight),random('anchor',anchor)).id
    }
    return {version:pack.version,ids}
  }
  function index(position,turn){
    const id=position.schedule?.ids[turn]
    if(position.schedule)return id==null?null:indices.get(id)
    // Numeric routes in pre-deck saves always refer to the original catalog.
    return indices.get(pack.legacyOrder[position.route?.[turn]??turn])
  }
  function validate(position,turn,length){
    const schedule=position.schedule
    if(!schedule){
      const route=position.route??Array.from({length:10},(_,i)=>i)
      if(!pack.legacyOrder || route.length!==length || route.some(i=>!Number.isInteger(i)||!pack.legacyOrder[i]))
        throw Error('Invalid legacy schedule')
      return
    }
    const {ids,version}=schedule
    if(version!==pack.version || ids.length!==length)throw Error('Incompatible scenario pack')
    const used=new Set()
    for(const [n,id] of ids.entries()){
      if(id===null && n>turn && n<length-2)continue
      const entry=entries[indices.get(id)]
      const expected=phase(n,length)
      if(!entry || used.has(id) || (entry.phase!==expected && !(entry.phase==='reserve' && stages.includes(expected))))
        throw Error('Invalid scenario at turn '+(n+1))
      used.add(id)
    }
  }
  function eligible(s,teams){
    const req=s.requires
    return !req || (teams.length>=(req.active??1) &&
      teams.some(t=>(!req.resource || t[req.resource]>=req.min) &&
        (!req.building || t.b?.includes(req.building))))
  }
  function select(position,turn,commands,random){
    const schedule=position.schedule
    if(!schedule || turn>=schedule.ids.length || schedule.ids[turn]!==null)return
    const ids=schedule.ids
    const active=position.teams.filter(t=>!t.fallen)
    const stage=phase(turn,ids.length)
    const previous=entries[index(position,turn-1)]
    const recent=ids.slice(Math.max(0,turn-2),turn).map(id=>entries[indices.get(id)])
    const risky=commands.filter(c=>c.action===previous.choices[previous.risk].id ||
      c.action.startsWith(previous.risk+'/')).length
    const exhausted=active.some(t=>registry.low.some(([key,min])=>t[key]<min))
    const unused=entries.filter(s=>!ids.includes(s.id) && eligible(s,active))
    let pool=unused.filter(s=>s.phase===stage)
    if(!pool.length)pool=unused.filter(s=>s.phase==='reserve')
    if(!pool.length)throw Error('No eligible scenario for '+stage)
    const weights=pool.map(s=>{
      let weight=s.weight
      if(previous.rule===s.rule)weight*=0.1
      if(s.crisis && recent.some(e=>e.crisis))weight*=0.15
      if(s.difficulty===3 && (exhausted || risky>commands.length/2))weight*=0.25
      if(exhausted && s.difficulty===1)weight*=2
      return weight
    })
    ids[turn]=draw(pool,weights,random('scenario')).id
  }
  return {entries,phase,initial,index,validate,select}
}
