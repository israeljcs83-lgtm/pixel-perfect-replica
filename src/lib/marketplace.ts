import locationsData from './locations.json';
export const locations = locationsData;
export const meetingSpots = ['Union Food Court', 'Slim Chickens', 'Outside Starbucks (Arkansas Union)'] as const;
export const SERVICE_FEE_CENTS = 50;
export const MAX_OPEN_OFFERS = 2;
export const CARD_DEADLINE_MINUTES = 10;
export const BUYER_SILENCE_HOURS = 2;
export const NO_CONFIRMATION_HOURS = 24;
export const safetyCopy = 'Pay through the app only. Meet in public campus spots. Unofficial student project, not affiliated with the University of Arkansas.';
export function priceTotal(priceCents: number) { return priceCents + SERVICE_FEE_CENTS; }
export function campusParts(date: Date) {
 const parts = new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23',year:'numeric',month:'2-digit',day:'2-digit'}).formatToParts(date);
 const get = (key:string) => parts.find(p=>p.type===key)?.value ?? '';
 return {day:get('weekday'),minutes:Number(get('hour'))*60+Number(get('minute')),date:`${get('year')}-${get('month')}-${get('day')}`};
}
export function hoursFor(location: (typeof locations)[number], day:string) {
 let hours = day==='Fri'?location.fri:day==='Sat'?location.sat:day==='Sun'?location.sun:location.mon_thu;
 if(hours.includes('Mon-Wed')) hours=day==='Thu'?'10:30am-12:00am':'10:30am-10:00pm';
 return hours;
}
function minute(time:string) {
 const m=time.match(/(\d+):(\d+)(am|pm)/); if(!m)return -1;
 return (Number(m[1])%12+(m[3]==='pm'?12:0))*60+Number(m[2]);
}
export function validSwipeWindow(name:string,start:Date,end:Date) {
 const loc=locations.find(l=>l.location===name); if(!loc || !Number.isFinite(start.getTime()) || end<=start)return false;
 const a=campusParts(start),b=campusParts(end);
 const h=hoursFor(loc,a.day); if(h==='closed')return false;
 return h.split(' & ').some(range=>{
  const [s,e]=range.split('-'); if(!s||!e)return false;
  const low=minute(s),high=minute(e)===0?1440:minute(e);
  const midnight=b.minutes===0&&end.getTime()-start.getTime()<86400000;
  return a.minutes>=low && ((a.date===b.date&&b.minutes<=high)||(high===1440&&midnight));
 });
}
export type Confirmation = { sellerCompletedAt: number|null; buyerCompletedAt:number|null; buyerFailedAt:number|null; sellerCancelled:boolean; heldAt:number };
export function releaseDecision(c:Confirmation,now:number):'capture'|'cancel'|'freeze'|'hold' {
 if(c.sellerCancelled)return 'cancel';
 if(c.buyerFailedAt!==null)return c.sellerCompletedAt!==null?'freeze':'cancel';
 if(c.sellerCompletedAt!==null&&c.buyerCompletedAt!==null)return 'capture';
 if(c.sellerCompletedAt!==null&&now-c.sellerCompletedAt>=BUYER_SILENCE_HOURS*3600000)return 'capture';
 if(c.sellerCompletedAt===null&&c.buyerCompletedAt===null&&now-c.heldAt>=NO_CONFIRMATION_HOURS*3600000)return 'cancel';
 return 'hold';
}
export function formatTime(date:string) { return new Intl.DateTimeFormat('en-US',{timeZone:'America/Chicago',hour:'numeric',minute:'2-digit'}).format(new Date(date)); }
export function money(cents:number) { return `$${(cents/100).toFixed(2)}`; }
