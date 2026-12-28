import {catalog,type Game} from '../lib/catalog'
import Site from '../site'
export function getStaticProps(){
  return {props:{games:catalog()}}
}
export default function Home({games}:{games:Game[]}){
  return <Site games={games}/>
}
