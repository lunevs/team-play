import {useEffect,useState} from 'react'
import Head from 'next/head'
import {ArrowLeft,ArrowRight,ChevronDown,Clock3,Dices,Sun,Moon,Globe2,Heart,LayoutGrid,Play,Repeat2,UsersRound} from 'lucide-react'
import {LanguageSwitcher} from '@party/ui'
import {detect,languageKey,messages,type Locale} from '@party/i18n'
import type {Game} from './lib/catalog'

const themeKey='rollio.catalog.theme'
const favoritesKey='party-games.favorites'
function read(key:string){
  try{return localStorage.getItem(key)}catch{return null}
}
function write(key:string,value:string){
  try{localStorage.setItem(key,value)}catch{}
}

export default function Site({games,detail=false}:{games:Game[],detail?:boolean}){
  const [light,setLight]=useState(false)
  function applyTheme(enabled:boolean){
    document.documentElement.dataset.theme=enabled?'light':'dark'
    setLight(enabled)
  }
  const [lang,setLang]=useState<Locale>('ru')
  const [favorites,setFavorites]=useState<string[]>([])
  const [onlySaved,setOnlySaved]=useState(false)
  useEffect(()=>{
    function restore(){
      applyTheme(read(themeKey)==='light')
      setLang(detect(read(languageKey),navigator.languages))
      setOnlySaved(!detail&&location.hash==='#favorites')
      try{
        const ids=JSON.parse(read(favoritesKey)??'[]')
        if(Array.isArray(ids)) setFavorites(ids)
      }catch{setFavorites([])}
    }
    restore()
    window.addEventListener('hashchange',restore)
    window.addEventListener('pageshow',restore)
    return ()=>{
      window.removeEventListener('hashchange',restore)
      window.removeEventListener('pageshow',restore)
    }
  },[detail])
  useEffect(()=>{document.documentElement.lang=lang},[lang])
  const t=messages[lang]
  const themeLabel=light?t.darkTheme:t.lightTheme
  const visible=games.filter(g=>!onlySaved||favorites.includes(g.id))
  const heading=detail?games[0].translations[lang].title:onlySaved?t.favorites:t.heading
  function toggle(id:string){
    const next=favorites.includes(id)?favorites.filter(x=>x!==id):[...favorites,id]
    setFavorites(next)
    write(favoritesKey,JSON.stringify(next))
  }
  return <>
    <Head><title>{heading + ' · Team Play'}</title></Head>
    <header><div className="bar">
      <a className="logo" href="/"><Dices size={37} strokeWidth={2.5}/>Team Play</a>
      <nav>
        <a href="/" className={!onlySaved?'active':''}><LayoutGrid/>{t.catalog}</a>
        <a href="/#favorites" className={onlySaved?'active':''}><Heart/>{t.favorites}</a>
      </nav>
      <div className="preferences">
        <button type="button" className="theme-toggle" aria-label={themeLabel} title={themeLabel}
          onClick={()=>{
            applyTheme(!light)
            write(themeKey,light?'dark':'light')
          }}>
          {light?<Moon/>:<Sun/>}
        </button>
        {!detail&&!onlySaved&&<div className="lang"><Globe2/><LanguageSwitcher label={t.language} locale={lang}
        onChange={code=>{setLang(code);write(languageKey,code)}}/><ChevronDown/></div>}
      </div>
    </div></header>
    <main className={detail?'detail':''}>
      {detail?<a className="back" href="/"><ArrowLeft/>{t.back}</a>:
        <div className="intro"><h1>{heading}</h1>{onlySaved&&!visible.length&&<p>{t.empty}</p>}</div>}
      <section>
        {visible.map(g=>{
          const c=g.translations[lang],saved=favorites.includes(g.id)
          const artwork=detail && g.banner ? g.banner : g.cover
          return <article key={g.id}>
            <div className="art" data-game={g.id}>
              <img src={'/generated/'+g.id+'/'+artwork} alt="" loading="lazy"/>
              <span className="genre">{c.category}</span>
              <button className="save" aria-label={(saved?t.remove:t.add)+' · '+c.title} aria-pressed={saved}
                onClick={()=>toggle(g.id)}><Heart fill={saved?'currentColor':'none'}/></button>
            </div>
            <div className="body">
              {detail?<h1>{c.title}</h1>:<h2>{c.title}</h2>}
              <div className="meta">
                <span><UsersRound/>{g.limits.teams.min}–{g.limits.teams.max} {t.teams}</span>
                <span><Clock3/>~{g.minutes} {t.min}</span>
                <span><Repeat2/>{g.limits.rounds.min===g.limits.rounds.max?g.rounds:g.limits.rounds.min+'–'+g.limits.rounds.max} {t.rounds}</span>
                <span aria-label={t.age}>{g.age}+</span>
              </div>
              <p>{c.description}</p>
              {detail?<><h3>{t.how}</h3><p>{c.instructions}</p><p>{c.goal}</p>
                <a className="cta" href={'/generated/'+g.id+'/play.html#setup'}><Play fill="currentColor"/>{t.play}</a></>:
                <a className="cta" href={'/games/'+g.id+'/'} aria-label={t.details+' · '+c.title}>{t.details}<ArrowRight/></a>}
            </div>
          </article>
        })}
      </section>
    </main>
  </>
}
