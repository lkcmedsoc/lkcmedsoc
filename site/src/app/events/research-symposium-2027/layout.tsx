// The symposium's own layout, from the organisers' zip. Its footer is dropped (the site's footer follows), and <main> becomes a <div> because the site layout already has one.
import './symposium.css'; import {Nav} from './nav';
export const metadata={title:'Research Symposium 2027',description:'The 2nd Research Symposium, 24 March 2027.'};
export default function Layout({children}:{children:React.ReactNode}){return <div className="sym"><a className="skip" href="#sym-main">Skip to content</a><Nav/><div id="sym-main">{children}</div></div>}
