import type {AppProps} from 'next/app'
import '@fontsource-variable/nunito'
import '@fontsource-variable/unbounded'
import '../style.css'
export default function App({Component,pageProps}:AppProps){
  return <Component {...pageProps}/>
}
