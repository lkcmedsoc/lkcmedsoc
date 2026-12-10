import {event} from './data';
export function Heading({label,title,children}:{label:string,title:string,children?:React.ReactNode}){return <section className="banner"><div className="wrap"><div className="eyebrow">{label}</div><h1>{title}</h1>{children}</div></section>}
export function Details(){return <div className="details"><div><small>DATE</small><strong>{event.date}</strong></div><div><small>TIME (SGT)</small><strong>{event.time}</strong></div><div><small>VENUE</small><strong>{event.venue}</strong></div></div>}
export function Action({url,label}:{url:string,label:string}){return url?<a className="btn" href={url}>{label} ↗</a>:<span className="pending">{label} — link to be announced</span>}
