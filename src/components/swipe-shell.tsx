import { createContext, useContext, useState, type ReactNode } from 'react';
import { Link, useRouter } from '@tanstack/react-router';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import type { User } from '@supabase/supabase-js';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { ArrowLeftRight, ArrowUpRight, Bell, Home, LogOut, Plus, ShieldCheck, Utensils, UserRound } from 'lucide-react';
export const AuthContext = createContext<{user:User|null;ready:boolean}>({user:null,ready:false});
export const useStudent = () => useContext(AuthContext);
export function Brand(){return <Link to="/" className="brand"><span className="brand-mark"><Utensils size={20}/></span>Swipe Drop<span className="brand-dot">.</span></Link>}
export function Shell({children}:{children:ReactNode}){
 const {user}=useStudent();
 const {data:roles}=useQuery({queryKey:['roles',user?.id],enabled:!!user,queryFn:async()=>{const {data}=await supabase.from('user_roles').select('role');return data??[];}});
 const admin=roles?.some(r=>r.role==='admin');
 return <div className="app-shell"><header className="topbar"><div className="topbar-inner"><Brand/><nav className="desktop-nav"><Link to="/" activeOptions={{exact:true}} activeProps={{className:'nav-active'}}><Home size={17}/>Feed</Link><Link to="/sell" activeProps={{className:'nav-active'}}><Plus size={19}/>Sell a meal</Link><Link to="/handoffs" activeProps={{className:'nav-active'}}><ArrowLeftRight size={17}/>Handoffs</Link>{admin&&<Link to="/admin"><ShieldCheck size={17}/>Admin</Link>}</nav><div className="topbar-right"><span className="campus-label"><span/>University of Arkansas</span>{user?<Button asChild variant="secondary" size="icon" aria-label="My account"><Link to="/account"><UserRound/></Link></Button>:<Button asChild variant="outline"><Link to="/auth">Sign in<ArrowUpRight/></Link></Button>}</div></div></header><main className="page-content">{children}</main><footer className="site-footer"><Brand/><span>Student to student. Meal to meal.</span><span>Fayetteville, Arkansas</span></footer><nav className="mobile-nav"><Link to="/" activeOptions={{exact:true}} activeProps={{className:'nav-active'}}><Home/>Feed</Link><Link to="/sell" activeProps={{className:'nav-active'}}><Plus/>Sell</Link><Link to="/handoffs" activeProps={{className:'nav-active'}}><ArrowLeftRight/>Handoffs</Link><Link to="/account" activeProps={{className:'nav-active'}}><UserRound/>Me</Link></nav></div>
}
export function SignInPrompt({action}:{action:string}){return <div className="empty-state"><span className="empty-icon"><UserRound/></span><h2>Sign in to {action}</h2><p>Your next campus meal starts here.</p><Button asChild><Link to="/auth">Sign in<ArrowUpRight/></Link></Button></div>}
export function PageTitle({title,subtitle}:{title:string;subtitle:string}){return <div className="page-title"><span className="eyebrow">SWIPE DROP / CAMPUS COMMUNITY</span><h1>{title}</h1><p>{subtitle}</p></div>}
export function BackLink(){return <Link className="back-link" to="/">← Back to offers</Link>}
export function Notice({children}:{children:ReactNode}){return <div className="notice"><ShieldCheck size={19}/><div>{children}</div></div>}
export function useSignOut(){const qc=useQueryClient();const router=useRouter();return async()=>{await qc.cancelQueries();qc.clear();await supabase.auth.signOut();await router.navigate({to:'/auth',replace:true});};}
export function SignOutButton(){const signOut=useSignOut();return <Button variant="outline" onClick={signOut}><LogOut/>Sign out</Button>}
export function useAction(){const [error,setError]=useState('');const [busy,setBusy]=useState(false);return {error,setError,busy,setBusy};}
