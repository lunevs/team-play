export function createRules(){
  const names=Array.from({length:3},(_,i)=>'@@teamLabel@@ '+(i+1))
  const themes=['@@old@@','@@meaning@@','@@new@@']
  const cards=[
    ['@@q1@@','@@a1@@','@@r1@@'],['@@q2@@','@@a2@@','@@r2@@'],
    ['@@q3@@','@@a3@@','@@r3@@'],['@@q4@@','@@a4@@','@@r4@@'],
    ['@@q5@@','@@a5@@',''],['@@q6@@','@@a6@@','@@r6@@'],
    ['@@q7@@','@@a7@@','@@r7@@'],['@@q8@@','@@a8@@','@@r8@@'],
    ['@@q9@@','@@a9@@','@@r9@@'],['@@q10@@','@@a10@@','@@r10@@'],
    ['@@q11@@','@@a11@@','@@r11@@'],['@@q12@@','@@a12@@','@@r12@@'],
    ['@@q13@@','@@a13@@','@@r13@@'],['@@q14@@','@@a14@@','@@r14@@'],
    ['@@q15@@','@@a15@@','@@r15@@']
  ]
  const questions=cards.map(([question,answer,reference],id)=>({
    id,theme:Math.floor(id/5),points:(id%5+1)*10,
    question,answer,reference,
    suggested:id===9
  }))

  function initial({teams}){
    return {
      teams:names.slice(0,teams).map((name,id)=>({name,id,score:0,active:id===0})),
      played:[],open:null
    }
  }

  // Fifteen questions cannot be split between two teams, so both may answer the last one.
  const shared=({teams,played})=>teams.length===2 && played.length===questions.length-1

  function actions(position){
    const available=position.open===null?questions.map(q=>q.id):[position.open.id]
    const recipients=['skip',...position.teams.map(t=>t.id)]
    return available.filter(id=>!position.played.some(row=>row.id===id))
      .flatMap(id=>recipients.map(recipient=>id+'/'+recipient))
  }

  function resolve(position,[command]){
    const [id,recipient]=command.action.split('/')
    const question=questions[Number(id)]
    const awarded=recipient==='skip'?null:Number(recipient)
    if(awarded!==null)position.teams[awarded].score+=question.points
    position.played.push({id:question.id,asked:command.teamId,awarded})
    const next=(command.teamId+1)%position.teams.length
    for(const team of position.teams)team.active=team.id===next
    position.open=null
    return position
  }

  return {
    initial,actions,resolve,
    turn:p=>p.played.length,
    commands:p=>p.open?.decision?[{teamId:p.teams.find(t=>t.active).id,action:p.open.decision}]:[],
    active:t=>t.active,eligible:()=>true,finished:()=>false,conflict:()=>null,
    score:t=>t.score,
    view:{names,themes,questions,timers:[30,45,60],shared}
  }
}
