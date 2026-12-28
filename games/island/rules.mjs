export function createRules(){
  const names=['@@crew1@@','@@crew2@@','@@crew3@@','@@crew4@@','@@crew5@@']
  // Adjacent coastal sites form a triangle. Each outer site has one approach.
  const routes=[[1,2,3],[0,2,3,4],[0,1,3,5],[0,1,2,6],[1],[2],[3]]
  const values=[0,60,60,60,240,240,240]

  function initial({teams}){
    return {
      day:0,
      chests:values.map(value=>({value,wait:0})),
      teams:names.slice(0,teams).map((name,id)=>({
        id,name,site:0,choice:null,bank:0,cargo:0,roll:0,gain:0,delivered:0
      }))
    }
  }

  function actions(position,i){
    const {site}=position.teams[i]
    const options=routes[site].map(String)
    // A vote for a duel matters only if another ship arrives at this chest.
    for(const target of routes[site]){
      if(position.chests[target].value)options.push(target+'/duel')
    }
    return options
  }

  function resolve(position,commands,random){
    const {teams,chests}=position
    const arrivals=routes.map(()=>[])
    for(const team of teams){
      const action=commands.find(c=>c.teamId===team.id).action
      const [site,mode]=action.split('/')
      team.site=Number(site)
      team.choice=null
      team.roll=team.gain=team.delivered=0
      if(!team.site){
        team.delivered=team.cargo
        team.bank+=team.cargo
        team.cargo=0
      }else{
        arrivals[team.site].push({team,duel:mode==='duel'})
      }
    }

    for(let site=1;site<chests.length;site++){
      const chest=chests[site]
      const group=arrivals[site]
      if(chest.wait){
        if(--chest.wait===0)chest.value=values[site]
        continue
      }
      if(!group.length)continue
      let winners=group
      if(group.length>1 && group.some(entry=>entry.duel)){
        for(const {team} of group)team.roll=1+Math.floor(random('duel',team.id)*6)
        const high=Math.max(...group.map(({team})=>team.roll))
        winners=group.filter(({team})=>team.roll===high)
      }
      // All prizes are multiples of 60, divisible by every possible crew count.
      for(const {team} of winners){
        team.gain=chest.value/winners.length
        team.cargo+=team.gain
      }
      chest.value=0
      chest.wait=3
    }
    position.day++
    return position
  }

  return {
    initial,actions,resolve,
    turn:p=>p.day,
    commands:p=>p.teams.map(t=>({teamId:t.id,action:t.choice})),
    active:()=>true,eligible:()=>true,finished:()=>false,conflict:()=>null,
    score:t=>t.bank,
    view:{names,routes}
  }
}
