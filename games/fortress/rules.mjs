const rules=['scouting','skirmish','caravan','rain','beacon','siege','provisions','sabotage','volley','dawn']
export const registry={
  rules:[...rules,'guard'],art:rules,risks:'BCBABABCAAB',resources:['walls','supplies','energy','spirit'],
  anchors:{opening:0,penultimate:8,final:9},low:[['walls',5],['energy',3],['supplies',3]],
  chance:false,deltas:true,joint:{caravan:'A',beacon:'A',volley:'C'}
}
export function createRules(deck) {
  const OPENING = { walls: 5, supplies: 5, energy: 5, spirit: 4 };
  // Matches saved before the start was stored began with these values.
  const START = { walls: 10, supplies: 10, energy: 10, spirit: 5 };
  const LETTERS = { A: '@@choiceA@@', B: '@@choiceB@@', C: '@@choiceC@@' };

  const RESOURCE_NAMES = { walls: '@@walls@@', supplies: '@@supplies@@', energy: '@@fuel@@', spirit: '@@morale@@' };
  const describeEffect = fx => Object.entries(fx).map(([key, value]) => `${value > 0 ? '+' : '−'}${Math.abs(value)} ${RESOURCE_NAMES[key]}`).join(', ');
  function option(c){
    return {title:c.label,effect:c.effect,apply(team){
      for(const [key,value] of Object.entries(c.delta??{}))team[key]+=value
    }}
  }
  const TURNS=deck.entries.map(s=>({
    rule:s.ruleName,joint:s.joint,illustration:s.illustration,title:s.title,desc:s.description,ranges:s.ranges,
    options:Object.fromEntries(s.choices.map(c=>[c.id,option(c)]))
  }))
  const RISKS=deck.entries.map(s=>[s.choices[s.risk].id,...s.roll.flatMap(o=>[o.label,o.delta])])
  const scene=state=>deck.index(state,state.turnIndex)
  const names=['@@northernBastion@@','@@southernCitadel@@','@@teamThree@@','@@teamFour@@','@@teamFive@@']
  const freshTeams=(count=2,start=START)=>names.slice(0,count).map((name,id)=>({id,name,...start,choice:null,steps:[]}))

  const score = (t) => t.walls + t.supplies + t.energy + t.spirit * 2;

  // Each participant gets the same outcome, regardless of alliance size.
  const alliances={
    caravan:[
      [{supplies:2,spirit:-2},'@@goingAloneAngeredTheGarrison@@ (−2 @@morale@@).'],
      [{supplies:3,spirit:1,energy:2},'@@allianceSuccessfulCargoSharedFairly@@.']
    ],
    beacon:[
      [{energy:-2,spirit:2},'@@litTheFlankButGot@@.'],
      [{energy:-2,spirit:2,walls:1},'@@sharedBeacon1WallsFor@@.']
    ],
    volley:[
      [{energy:-3,walls:-1},'@@firedAloneAndTookReturn@@.'],
      [{energy:-2,supplies:-1,walls:4,spirit:2},'@@jointVolleyHitTheSiege@@.']
    ]
  }
  function applyBaseTurn(index,teams){
    const {joint,rule,options}=TURNS[index]
    const allied=joint && teams.filter(t=>!t.fallen && t.choice===joint).length>=2
    return teams.map(t=>{
      if(t.fallen)return ''
      if(joint && t.choice===joint){
        const [delta,note]=alliances[rule][Number(allied)]
        for(const [key,value] of Object.entries(delta))t[key]+=value
        return note
      }
      const option=options[t.choice]
      option.apply(t)
      return option.title+'.'
    })
  }

  function applyGroupTurn(index, teams, preview = false, random = Math.random, dice = []) {
    const before = teams.map(t => ({ ...t }));
    const notes = applyBaseTurn(index, teams);
    const risk = RISKS[index];
    teams.forEach((t, i) => {
      if (t.fallen) { Object.assign(t, before[i]); notes[i] = ''; return; }
      if (t.choice !== risk[0]) return;
      const roll = preview ? 1 : 1 + Math.floor(random('die',t.id) * 6);
      const outcome = 1 + 2*deck.entries[index].roll.findIndex(o=>o.faces.includes(roll));
      dice[i]={roll,outcome:risk[outcome],tier:(outcome-1)/2}
      const fx = risk[outcome + 1];
      Object.keys(RESOURCE_NAMES).forEach(key => { t[key] = before[i][key] + (fx[key] || 0); });
      notes[i] = `${TURNS[index].options[t.choice].title}. 🎲 ${roll}: ${risk[outcome]} — ${describeEffect(fx)}.`;
    });
    return notes;
  }

  // Only one option per situation can depend on support. Compare its solo
  // and allied costs once per team instead of enumerating all 3^N choices.
  function menus(state) {
    const {joint}=TURNS[scene(state)]
    const affordable=(t,choice,partner=false)=>{
      const trial={...t,choice}
      applyGroupTurn(scene(state),partner?[trial,{...trial}]:[trial],true)
      return Object.keys(RESOURCE_NAMES).every(key=>trial[key]>=0)
    }
    const solo=state.teams.map(t=>t.fallen?[]:Object.keys(LETTERS).filter(c=>affordable(t,c)))
    if(!joint)return solo
    const supporters=state.teams.map(t=>!t.fallen && affordable(t,joint,true))
    // A lone participant pays the solo cost. Two or more all pay the
    // allied cost. A team with no other option must be accounted for.
    const nonJoint=solo.map(options=>options.filter(c=>c!==joint))
    const mandatory=solo.map((options,i)=>!nonJoint[i].length && (options.length>0 || supporters[i]))
    const forced=mandatory.filter(Boolean).length
    const enough=supporters.filter(Boolean).length>=2
    const group=enough && mandatory.every((must,i)=>!must || supporters[i])
    const single=forced<=1 && mandatory.every((must,i)=>!must || solo[i].includes(joint))
    if(!group && !single){
      // Remove orders that require an impossible alliance, then the
      // elimination loop rechecks the remaining fortresses.
      const soloRequired=solo.filter((options,i)=>mandatory[i] && options.includes(joint)).length
      if(soloRequired<=1)return solo
      return solo.map((options,i)=>mandatory[i] && !supporters[i]?[]:options)
    }
    return solo.map((options,i)=>{
      const canJoin=(group && supporters[i]) ||
        (single && (!forced || mandatory[i]) && options.includes(joint))
      const canStay=single || supporters.filter((yes,j)=>yes && j!==i).length>=2
      const available=canStay?[...nonJoint[i]]:[]
      if(canJoin)available.push(joint)
      return available.sort()
    })
  }
  function availableChoices(state,index){
    if(state.turnIndex >= (state.schedule?.ids.length??state.route?.length??10))return []
    return menus(state)[index]
  }

  function updateFallenTeams(state) {
    if (state.turnIndex >= (state.schedule?.ids.length??state.route?.length??10)) return;
    let changed;
    do {
      const options=menus(state)
      const fallen = state.teams.map((t,i)=>!t.fallen && options[i].length===0);
      changed = fallen.some(Boolean);
      fallen.forEach((falls, i) => {
        if (falls) { state.teams[i].fallen = true; state.teams[i].choice = null; }
      });
    } while (changed);
  }


  function choose(state,commands){
   for(const team of state.teams)
    team.choice=commands.find(c=>c.teamId===team.id)?.action ?? null
  }
  function conflict(position,commands){
   const state=structuredClone(position)
   choose(state,commands)
   const teams=state.teams
   applyGroupTurn(scene(state),teams,true)
   const bad=[]
   for(const t of teams){
    const deficit=Object.keys(RESOURCE_NAMES).filter(k=>t[k]<0).map(k=>RESOURCE_NAMES[k]+' '+t[k])
    if(deficit.length)bad.push(t.name+': '+deficit.join(', '))
   }
   return bad.length?'@@notEnoughResourcesForThe@@ ('+bad.join('; ')+').':null
  }
  function resolve(state,commands,random){
   choose(state,commands)
   const turnData = TURNS[scene(state)];
   const nextTeams = structuredClone(state.teams);
   const before = nextTeams.map(t => ({ walls: t.walls, supplies: t.supplies, energy: t.energy, spirit: t.spirit, score: score(t) }));
   const dice=[]
   const notes=applyGroupTurn(scene(state),nextTeams,false,random,dice)
   nextTeams.forEach((t, i) => {
     if (t.fallen) return;
     const b = before[i];
     t.steps.push({
       turn: state.turnIndex+1,
       title: turnData.title,
       choice: LETTERS[t.choice],
       dWalls: t.walls - b.walls,
       dSupplies: t.supplies - b.supplies,
       dEnergy: t.energy - b.energy,
       dSpirit: t.spirit - b.spirit,
       dScore: score(t) - b.score,
       ...dice[i],
       note: notes[i]
     });
     t.choice = null;
   });

   state.teams = nextTeams;
   state.turnIndex++;

   return state
  }
  return {
   initial({teams,rounds=10}){
     const bonus=Math.round((rounds-10)/3)
     const start={...OPENING,supplies:OPENING.supplies+bonus,energy:OPENING.energy+bonus}
     return {turnIndex:0,start,teams:freshTeams(teams,start)}
   },
   turn:s=>s.turnIndex,actions:availableChoices,
   commands:s=>s.teams.filter(t=>!t.fallen).map(t=>({teamId:t.id,action:t.choice})),
   active:t=>!t.fallen,finished:s=>s.teams.every(t=>t.fallen),
   conflict,resolve,settle:updateFallenTeams,score,eligible:t=>!t.fallen,
   view:{scene,names,START,LETTERS,TURNS,RISKS,RESOURCE_NAMES,describeEffect,freshTeams,score,updateFallenTeams}
  }
}
