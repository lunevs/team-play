export function partyControls(){
  const badges=['✦','☄','◆','♜','★','⚡','☀','♞','♛','⚓','☘','♠']
  const light=['#55caff','#ff887d','#72e690','#c7a1ff','#ffad64','#5ee4db','#ff99da','#ffde61']
  const dark=['#2174cf','#ce3442','#157650','#7944bd','#be541b','#007b84','#b62b79','#936b04']
  function design(data,i){
    const choice=data.preferences.design?.[i]
    const color=choice?.color??(i%light.length)
    return {badge:badges[choice?.badge??i]??badges[i],light:light[color]??light[i],dark:dark[color]??dark[i]}
  }
  function paint(data){
    const {teams,rounds}=data.session.settings
    document.body.classList.toggle('compact',teams>=4)
    document.body.classList.toggle('long-game',rounds>12)
    document.querySelector('main').style.cssText='--count:'+teams
  }
  // Fit the whole field into the window. A TV gets the 1280×720 layout, enlarged.
  // Narrower windows than stackedBelow show a scrolling column instead.
  let stackedBelow=960
  function fit(){
    const main=document.querySelector('main')
    const tv=innerWidth>=1600&&innerHeight>=850
    const scale=tv?Math.min(innerWidth/1280,innerHeight/720):1
    document.body.classList.toggle('tv',tv)
    main.style.zoom=scale
    if(tv)document.body.style.setProperty('--scale',scale)
    if(innerWidth<stackedBelow)return
    const table=main.querySelector('.scroll')
    const fits=()=>main.getBoundingClientRect().height<=innerHeight&&(!table||table.scrollWidth<=table.clientWidth)
    if(fits())return
    // Text rewraps as the zoom changes, so search for the largest size that fits.
    let low=scale*.6,high=scale
    for(let i=0;i<7;i++){
      const middle=(low+high)/2
      main.style.zoom=middle
      if(fits())low=middle
      else high=middle
    }
    main.style.zoom=low
  }

  // Rendering replaces the pressed control. Return keyboard focus to its successor.
  let focused,keyboard=false
  function locate(element){
    const path=[]
    let node=element
    while(node&&!node.id&&node!==document.body){
      path.unshift([...node.parentElement.children].indexOf(node))
      node=node.parentElement
    }
    return {root:node?.id,path,tag:element.tagName,group:element.parentElement.className,
      end:element.matches('#go,.go')}
  }
  function refocus(next=''){
    if(!focused||!keyboard)return
    const {activeElement}=document
    if(!focused.end&&activeElement&&activeElement!==document.body&&!activeElement.disabled)return
    let target=focused.end?null:document.getElementById(focused.root)
    for(const index of focused.path)target=target?.children[index]
    const same=target&&target.tagName===focused.tag&&target.parentElement.className===focused.group&&!target.disabled
    if(!same){
      if(document.querySelector('dialog[open]'))return
      target=[...next.split(','),'main>section button:enabled','main>footer button:enabled']
        .map(selector=>selector&&document.querySelector(selector)).find(Boolean)
    }
    target?.focus({preventScroll:true})
  }
  function settle(next,limit=960){
    stackedBelow=limit
    fit()
    refocus(next)
  }
  function trackFocus(){
    document.addEventListener('keydown',()=>{keyboard=true},true)
    document.addEventListener('pointerdown',()=>{keyboard=false},true)
    document.addEventListener('focusin',event=>{focused=locate(event.target)})
    window.addEventListener('resize',fit)
  }

  function install(read,update,fresh){
    const dialog=document.querySelector('#party-setup')
    if(!dialog)return
    trackFocus()
    const id=gameModule.manifest.id
    const themeKey='rollio.'+id+'.theme'
    const root=document.documentElement
    let theme=id==='fortress'?'light':'dark'
    try {
      const saved=localStorage.getItem(themeKey)
      if(saved==='dark'||saved==='light')theme=saved
    } catch { /* Use the game's default when storage is unavailable. */ }
    root.setAttribute('data-theme',theme)

    function addThemeControl(form) {
      const row=document.createElement('div')
      row.className='setup-row'
      row.innerHTML=localize(`<span id="theme-label">@@gameTheme@@</span>
        <div role="group" aria-labelledby="theme-label" class="theme-switch">
          <button type="button" data-mode="dark">☾ @@darkTheme@@</button>
          <button type="button" data-mode="light">☀ @@lightTheme@@</button>
        </div>`)
      const buttons=row.querySelectorAll('button')
      function highlight(mode) {
        for(const button of buttons)button.setAttribute('aria-pressed',String(button.dataset.mode===mode))
      }
      highlight(root.getAttribute('data-theme')||'dark')
      for(const button of buttons)button.onclick=()=>{
        const mode=button.dataset.mode
        root.setAttribute('data-theme',mode)
        highlight(mode)
        try { localStorage.setItem(themeKey,mode) } catch { /* Keep the session theme. */ }
      }
      form.querySelector('.setup-options').before(row)
    }

    const screen=document.getElementById('screen-mode')
    function screenLabel(){
      screen.textContent=document.fullscreenElement?'↙':'⛶'
      screen.title=localize(document.fullscreenElement?'@@exitScreen@@':'@@fullscreen@@')
      screen.setAttribute('aria-label',screen.title)
    }
    const notice=document.createElement('div')
    notice.className='screen-notice'
    notice.setAttribute('role','status')
    notice.hidden=true
    document.body.append(notice)
    let hideNotice
    screen.hidden=false
    screen.onclick=async()=>{
      try{
        if(document.fullscreenElement)await document.exitFullscreen()
        else await document.documentElement.requestFullscreen()
      }catch{
        notice.textContent=localize('@@screenDenied@@')
        notice.hidden=false
        clearTimeout(hideNotice)
        hideNotice=setTimeout(()=>{notice.hidden=true},5000)
      }
    }
    document.addEventListener('fullscreenchange',screenLabel)
    window.addEventListener('pageshow',screenLabel)
    window.addEventListener('storage',screenLabel)
    screenLabel()
    function open(){
      const {session,preferences}=read()
      const {settings,position}=session
      const started=session.turn>0 || position.open!=null || position.teams.some(t=>t.choice!=null) ||
        position.picks?.some(p=>Object.keys(p).length)
      const limits=gameModule.manifest.limits
      const opts=values=>values.map((value,i)=>'<option value="'+i+'">'+value+'</option>').join('')
      const range=({min,max})=>Array.from({length:max-min+1},(_,i)=>'<option>'+(min+i)+'</option>').join('')
      const labels=localize('@@palette@@').split(',')
      const timers=gameModule.view.timers
      dialog.innerHTML=localize(`
        <form>
          <div class="setup-row"><h2 id="setup-title">@@partySetup@@</h2><button type="button" class="cancel" aria-label="@@close@@">×</button></div>
          <div class="setup-options">
            <label>@@teamCount@@ <select name="count">${range(limits.teams)}</select></label>
            <label>@@roundCount@@ <select name="rounds">${range(limits.rounds)}</select></label>
            <label><input type="checkbox" name="sound"> @@soundLabel@@</label>
            ${timers?`<label>@@answerTime@@ <select name="timer">${timers.map(n=>`<option value="${n}">${n} @@secondsShort@@</option>`).join('')}</select></label>`:''}
          </div>
          <div class="roster">${Array.from({length:limits.teams.max},(_,i)=>`
            <div class="profile">
              <select aria-label="@@badgeLabel@@ ${i+1}">${opts(badges)}</select>
              <input aria-label="@@teamLabel@@ ${i+1}" maxlength="${gameModule.manifest.id==='mars'?23:30}">
              <select aria-label="@@colorLabel@@ ${i+1}">${opts(labels)}</select>
            </div>`).join('')}</div>
          <p class="change-note" hidden>@@changedSize@@</p>
          <div class="setup-actions">
            <button type="button" class="main-menu" onclick="location.assign('/')">← @@mainMenu@@</button>
            <button type="button" class="restart">@@restartMatch@@</button>
            <button class="accept" type="submit">@@beginMatch@@</button>
          </div>
        </form>`)
      const form=dialog.querySelector('form')
      addThemeControl(form)
      const {count,rounds,sound,timer}=form.elements
      count.value=settings.teams
      rounds.value=settings.rounds
      if(limits.rounds.min===limits.rounds.max)rounds.parentElement.hidden=true
      sound.checked=!(preferences.muted??preferences.mute)
      if(timers)timer.value=preferences.answerTime??timers[0]
      const rows=[...form.querySelectorAll('.profile')]
      const defaults=gameModule.view.names
      rows.forEach((row,i)=>{
        const [icon,name,color]=row.children
        const team=position.teams[i]
        icon.value=preferences.design?.[i]?.badge??i
        color.value=preferences.design?.[i]?.color??(i%light.length)
        name.value=team?.customName?team.name:localize(team?.name??defaults[i])
        name.placeholder=localize(defaults[i])
        const repaint=()=>row.style.setProperty('--accent',dark[color.value])
        color.onchange=repaint
        repaint()
      })
      const changed=()=>Number(count.value)!==settings.teams||Number(rounds.value)!==settings.rounds
      const restart=form.querySelector('.restart')
      const refresh=()=>{
        rows.forEach((row,i)=>row.hidden=i>=Number(count.value))
        restart.hidden=!started||changed()
        form.querySelector('.change-note').hidden=!started||!changed()
        form.querySelector('.accept').textContent=localize(changed()||!started?'@@beginMatch@@':'@@applySetup@@')
      }
      function submit(reset){
        const replace=reset||changed()
        if(replace&&started&&!confirm(localize('@@replaceMatch@@')))return
        const profiles=rows.slice(0,Number(count.value)).map((row,i)=>{
          const [icon,input,color]=row.children
          const value=input.value.trim()
          const customName=!!value && (value!==localize(defaults[i]) || !!position.teams[i]?.customName)
          return {name:customName?value:defaults[i],customName,badge:Number(icon.value),color:Number(color.value)}
        })
        update({teams:profiles.length,rounds:Number(rounds.value)},profiles,!sound.checked,replace,timers&&Number(timer.value))
        dialog.close()
      }
      count.onchange=rounds.onchange=refresh
      form.onsubmit=e=>{e.preventDefault();submit(false)}
      restart.onclick=()=>submit(true)
      form.querySelector('.cancel').onclick=()=>dialog.close()
      refresh()
      dialog.showModal()
    }
    document.getElementById('setup-open').onclick=open
    if(location.hash==='#setup'){
      history.replaceState(null,'',location.pathname+location.search)
      if(fresh)open()
    }
  }
  function configure(match,settings,profiles,muted,replace,answerTime){
    if(replace)match=createMatch(gameModule,{settings})
    const {preferences,session,journal}=match.data
    preferences.muted=muted
    if(answerTime)preferences.answerTime=answerTime
    preferences.design=profiles.map(({color,badge})=>({color,badge}))
    for(const pos of [session.position,...journal.map(entry=>entry.before)]){
      pos.teams.forEach((team,i)=>{
        team.name=profiles[i].name
        team.customName=profiles[i].customName
      })
    }
    return match
  }
  return {paint,settle,refocus,install,configure,design}
}
