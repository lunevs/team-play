import {mkdirSync,writeFileSync} from 'node:fs'

// 26 px при 1080p — минимум для телевизора из Xbox Accessibility Guideline 101.
// При наибольшем числе команд пять карточек или десять строк делят один экран, там порог 19 px.
export const tvText=26
export const tvTextCrowded=19

// Собирает геометрию видимых текстов и элементов управления верхнего слоя страницы.
export function layout(page){
  return page.evaluate(()=>{
    const root=[...document.querySelectorAll('dialog[open]')].at(-1)??document.body
    const issues=[]
    const add=(type,where,detail)=>issues.push({type,where,detail})
    const path=el=>{
      const own=e=>e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+[...e.classList].slice(0,2).map(c=>'.'+c).join('')
      return (el.parentElement&&!el.id?own(el.parentElement)+'>':'')+own(el)
    }
    const visible=el=>el.checkVisibility({opacityProperty:true,visibilityProperty:true})
    // В Марсе события разной длины не должны сдвигать кнопки соседних команд.
    if(innerWidth>=960)for(const selector of ['#bases .row','#bases .grid']){
      const tops=[...root.querySelectorAll(selector)].filter(visible).map(el=>el.getBoundingClientRect().top)
      if(tops.length>1&&Math.max(...tops)-Math.min(...tops)>1)add('misaligned',selector,tops.join(', '))
    }
    const texts=[]
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT)
    while(walker.nextNode()){
      const node=walker.currentNode,el=node.parentElement
      if(!node.data.trim()||el.closest('script,style,option,title,[hidden]')||!visible(el))continue
      // Приросты ресурсов показываются поверх карточки меньше трёх секунд.
      if(el.closest('.delta'))continue
      const range=document.createRange()
      range.selectNodeContents(node)
      for(const r of range.getClientRects())if(r.width>1&&r.height>1)texts.push({el,text:node.data.trim().slice(0,60),r})
    }
    for(const el of root.querySelectorAll('[hidden]'))
      if(visible(el)&&el.getBoundingClientRect().height>1)add('hidden-but-visible',path(el),el.innerText.slice(0,60))
    for(const {el,text} of texts){
      const size=parseFloat(getComputedStyle(el).fontSize)*(el.currentCSSZoom??1)
      if(size<11&&/[\p{L}\p{N}]/u.test(text))add('tiny-text',path(el),Math.round(size*10)/10+' px: '+text)
    }
    const doc=document.scrollingElement
    if(doc.scrollWidth>innerWidth+1)add('horizontal-scroll','page',doc.scrollWidth-innerWidth+' px')
    if(root===document.body&&document.querySelector('#party-setup')&&doc.scrollHeight>innerHeight+1)add('vertical-scroll','page',doc.scrollHeight-innerHeight+' px')
    if(root!==document.body&&root.scrollHeight>root.clientHeight+1)add('dialog-scroll',path(root),root.scrollHeight-root.clientHeight+' px')
    for(const {el,text,r} of texts){
      for(let box=el;box&&box!==document.body;box=box.parentElement){
        const s=getComputedStyle(box),b=box.getBoundingClientRect()
        const out=Math.max(r.right-b.right,b.left-r.left),down=Math.max(r.bottom-b.bottom,b.top-r.top)
        if(/hidden|clip/.test(s.overflowX+s.overflowY)){
          if(out>2||down>5){add('text-clipped',path(el),text);break}
        }
        if(/auto|scroll/.test(s.overflowX+s.overflowY))break
        if(parseFloat(s.borderTopWidth)>0||s.backgroundImage!=='none'){
          if(out>3||down>6)add('text-outside-box',path(el)+' in '+path(box),text)
          break
        }
      }
    }
    for(const input of root.querySelectorAll('input:not([type=checkbox],[type=radio])'))
      if(visible(input)&&input.scrollWidth>input.clientWidth+1)
        add('input-truncated',path(input),input.value+' ('+input.clientWidth+' of '+input.scrollWidth+' px)')
    for(let i=0;i<texts.length;i++)for(let j=i+1;j<texts.length;j++){
      const a=texts[i],b=texts[j]
      if(a.el===b.el)continue
      const x=Math.min(a.r.right,b.r.right)-Math.max(a.r.left,b.r.left)
      const y=Math.min(a.r.bottom,b.r.bottom)-Math.max(a.r.top,b.r.top)
      if(x>4&&y>Math.min(a.r.height,b.r.height)*.35)add('text-overlap',path(a.el)+' / '+path(b.el),a.text+' / '+b.text)
    }
    for(const el of root.querySelectorAll('button,select,input,a[href]')){
      if(!visible(el)||el.disabled)continue
      const r=el.getBoundingClientRect(),x=r.left+r.width/2,y=r.top+r.height/2
      if(!r.width||x<0||y<0||x>innerWidth||y>innerHeight)continue
      const hit=document.elementFromPoint(x,y)
      if(hit&&!el.contains(hit)&&!hit.contains(el))add('control-covered',path(el),(el.innerText||el.ariaLabel||'').slice(0,40)+' by '+path(hit))
    }
    return issues
  })
}

// Возвращает размер каждого видимого текста с учётом zoom и его контраст с реальным фоном.
export async function readability(page){
  await page.evaluate(()=>{
    const style=document.createElement('style')
    style.id='e2e-no-text'
    style.textContent='*,*::before,*::after{color:transparent!important;-webkit-text-stroke:0!important;text-shadow:none!important;transition:none!important;caret-color:transparent!important}'
    window.e2eColors=new Map([...document.querySelectorAll('body *')].map(el=>[el,getComputedStyle(el).color]))
    document.head.append(style)
  })
  const shot=(await page.screenshot({animations:'disabled'})).toString('base64')
  return page.evaluate(async shot=>{
    document.getElementById('e2e-no-text').remove()
    const colors=window.e2eColors
    // У букв с обводкой контраст даёт обводка, поэтому цвет заливки не сравниваем.
    const outlined=new Set([...document.querySelectorAll('body *')].filter(el=>parseFloat(getComputedStyle(el).webkitTextStrokeWidth)>=2))
    delete window.e2eColors
    const image=new Image()
    image.src='data:image/png;base64,'+shot
    await image.decode()
    const canvas=new OffscreenCanvas(image.width,image.height),ctx=canvas.getContext('2d',{willReadFrequently:true})
    ctx.drawImage(image,0,0)
    const dot=new OffscreenCanvas(1,1).getContext('2d',{willReadFrequently:true})
    const lum=([r,g,b])=>[r,g,b].map(v=>(v/=255)<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0)
    const root=[...document.querySelectorAll('dialog[open]')].at(-1)??document.body
    const seen=[]
    function measure(el,text,r,style=getComputedStyle(el),background=true){
      const size=parseFloat(style.fontSize)*(el.currentCSSZoom??1)
      if(size<1)return
      let contrast=null
      const x=Math.max(0,r.left),y=Math.max(0,r.top),w=Math.min(innerWidth,r.right)-x,h=Math.min(innerHeight,r.bottom)-y
      if(background&&w>=2&&h>=2&&/[\p{L}\p{N}]/u.test(text)&&!el.closest(':disabled,[aria-hidden=true]')&&!outlined.has(el)){
        const {data}=ctx.getImageData(x,y,w,h)
        const mean=[0,1,2].map(c=>{let s=0;for(let i=c;i<data.length;i+=4)s+=data[i];return s/(data.length/4)})
        let alpha=1
        for(let e=el;e;e=e.parentElement)alpha*=Number(getComputedStyle(e).opacity)
        dot.globalAlpha=1
        dot.fillStyle=`rgb(${mean.join(' ')})`
        dot.fillRect(0,0,1,1)
        dot.globalAlpha=alpha
        dot.fillStyle=colors.get(el)
        dot.fillRect(0,0,1,1)
        const [a,b]=[lum(mean),lum(dot.getImageData(0,0,1,1).data)].sort((a,b)=>b-a)
        contrast=Math.round((a+.05)/(b+.05)*100)/100
      }
      const own=e=>e.tagName.toLowerCase()+(e.id?'#'+e.id:'')+[...e.classList].slice(0,2).map(c=>'.'+c).join('')
      const large=size>=24||size>=18.66&&Number(style.fontWeight)>=700
      seen.push({where:(el.parentElement&&!el.id?own(el.parentElement)+'>':'')+own(el),text:text.slice(0,60),size:Math.round(size*10)/10,contrast,need:large?3:4.5})
    }
    const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT)
    while(walker.nextNode()){
      const node=walker.currentNode,el=node.parentElement
      if(!node.data.trim()||el.closest('script,style,option,title,[hidden]')||!el.checkVisibility({opacityProperty:true,visibilityProperty:true}))continue
      const range=document.createRange()
      range.selectNodeContents(node)
      measure(el,node.data.trim(),range.getBoundingClientRect())
    }
    for(const el of root.querySelectorAll('*')){
      if(!el.checkVisibility())continue
      if(el.matches('input:not([type=checkbox],[type=radio]),select'))measure(el,el.value,el.getBoundingClientRect())
      const after=getComputedStyle(el,'::after')
      // Учитываем и подписи, которые добавляет CSS через content.
      if(/[\p{L}]{2}/u.test(after.content)&&after.content!=='none'&&after.content!=='normal')
        measure(el,after.content.replaceAll('"',''),el.getBoundingClientRect(),after,false)
    }
    return seen
  },shot)
}

export function report(info,name,data){
  mkdirSync('results/findings',{recursive:true})
  writeFileSync(`results/findings/${name}.json`,JSON.stringify(data,null,1))
  return info.attach(name,{body:JSON.stringify(data,null,1),contentType:'application/json'})
}
export function shots(name){
  mkdirSync('results/screens',{recursive:true})
  return `results/screens/${name}.png`
}
