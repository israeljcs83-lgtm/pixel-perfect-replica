import { useState } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { Clock, MapPin, ArrowUpRight } from 'lucide-react';
import { Button } from './ui/button';
import { Dialog,DialogContent,DialogTitle,DialogDescription } from './ui/dialog';
import { useStudent } from './swipe-shell';
import { Link } from '@tanstack/react-router';
import { supabase } from '@/integrations/supabase/client';
import { formatTime,money,priceTotal,PILOT_NOTICE } from '@/lib/marketplace';
import { usePaymentsMode } from '@/hooks/use-payments-mode';
import type { Database } from '@/integrations/supabase/types';
export type Offer=Database['public']['Tables']['offers']['Row'];
export function OfferCard({offer}:{offer:Offer}){
 const [open,setOpen]=useState(false),[note,setNote]=useState(''),[error,setError]=useState(''),[busy,setBusy]=useState(false); const {user}=useStudent(); const qc=useQueryClient(); const {payAtHandoff,safetyCopy}=usePaymentsMode();
 async function claim(){setBusy(true);const {error:e}=await supabase.rpc('request_claim',{_offer:offer.id,_note:note.trim()});setBusy(false);if(e){setError(e.message);return;}setOpen(false);await qc.invalidateQueries();}
 return <><article className="offer-card"><div className="offer-main"><div><span className="offer-label"><MapPin size={14}/>CAMPUS MEAL</span><h3>{offer.location}</h3><p>{offer.meeting_spot}</p><span className="time-chip"><Clock size={13}/>{formatTime(offer.starts_at)} – {formatTime(offer.ends_at)}</span></div><strong className="offer-price">{money(offer.price_cents)}</strong></div><div className="offer-seller"><span className="avatar">{offer.seller_name.slice(0,1)}</span><span>{offer.seller_name}</span><Button onClick={()=>setOpen(true)} disabled={user?.id===offer.seller_id}>Claim<ArrowUpRight/></Button></div><p className="offer-safety">{safetyCopy}</p></article><Dialog open={open} onOpenChange={setOpen}><DialogContent><DialogTitle>Claim this meal</DialogTitle><DialogDescription>{offer.location} · {formatTime(offer.starts_at)} – {formatTime(offer.ends_at)}</DialogDescription>{user?<><label className="field">Order note<textarea maxLength={300} value={note} onChange={e=>setNote(e.target.value)} placeholder="What would you like?"/></label>{payAtHandoff?<div className="receipt"><p className="receipt-total">Pay the seller at the handoff<strong>{money(offer.price_cents)}</strong></p></div>:<div className="receipt"><p>Meal price<strong>{money(offer.price_cents)}</strong></p><p>Service fee<strong>$0.50</strong></p><p className="receipt-total">Total<strong>{money(priceTotal(offer.price_cents))}</strong></p></div>}<NoticeText payAtHandoff={payAtHandoff}/><p className="form-error">{error}{/phone/i.test(error)&&<> <Link to="/account">Add your phone</Link></>}</p><Button disabled={busy} onClick={claim}>{busy?'Requesting…':'Request claim'}<ArrowUpRight/></Button></>:<Button asChild><Link to="/auth">Sign in to claim</Link></Button>}<p className="fine-print">{safetyCopy}</p></DialogContent></Dialog></>
}
function NoticeText({payAtHandoff}:{payAtHandoff:boolean}){return <p className="fine-print">{payAtHandoff?`Your seller reviews the request first. ${PILOT_NOTICE} Once they accept, you’ll both see each other’s first name and phone number.`:'Your seller reviews the request first. You’ll enter your card only after they accept.'}</p>}
