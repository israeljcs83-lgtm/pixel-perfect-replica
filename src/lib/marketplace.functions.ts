import { createServerFn } from '@tanstack/react-start';
import { z } from 'zod';
import { requireSupabaseAuth } from '@/integrations/supabase/auth-middleware';
import { meetingSpots, validSwipeWindow } from './marketplace';
export const createOffer = createServerFn({method:'POST'}).middleware([requireSupabaseAuth]).inputValidator((input:unknown)=>z.object({location:z.string().max(100),meeting_spot:z.enum(meetingSpots),starts_at:z.iso.datetime({offset:true}),ends_at:z.iso.datetime({offset:true}),price_cents:z.number().int().min(100).max(5000)}).parse(input)).handler(async({data,context})=>{
 if(!validSwipeWindow(data.location,new Date(data.starts_at),new Date(data.ends_at)))throw new Error("This location doesn't take swipes at that time.");
 // Seller name comes from the signed-in user's profile (the validate_offer trigger enforces the same value).
 const {data:profile,error:profileError}=await context.supabase.from('profiles').select('display_name').eq('id',context.userId).single();
 if(profileError||!profile)throw new Error('Could not load your profile. Please sign in again.');
 const {data:offer,error}=await context.supabase.from('offers').insert({...data,seller_id:context.userId,seller_name:profile.display_name}).select().single();
 if(error)throw new Error(error.message); return offer;
});
