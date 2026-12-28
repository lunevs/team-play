import {catalog,type Game} from '../../lib/catalog'
import Site from '../../site'
export function getStaticPaths(){
  return {paths:catalog().map(({id})=>({params:{id}})),fallback:false}
}
export function getStaticProps({params}:{params:{id:string}}){
  const game=catalog().find(g=>g.id===params.id)
  return game?{props:{game}}:{notFound:true}
}
export default function Detail({game}:{game:Game}){
  return <Site games={[game]} detail/>
}
