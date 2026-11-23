import { createFileRoute,useNavigate } from '@tanstack/react-router';
import { useEffect,useState,type FormEvent } from 'react';
import { supabase } from '@/integrations/supabase/client';
import { Button } from '@/components/ui/button';
import { Shell } from '@/components/swipe-shell';
import { pageHead } from '@/lib/head';
export const Route=createFileRoute('/reset-password')({head:()=>pageHead('Choose a new password','Choose a new password for your Swipe Drop account.'),component:Reset});
function Reset(){const nav=useNavigate();const [ok,setOk]=useState(false),[password,setPassword]=useState(''),[error,setError]=useState('');useEffect(()=>{setOk(window.location.hash.includes('type=recovery'));},[]);async function save(e:FormEvent){e.preventDefault();if(password.length<8||password.length>72){setError('Use 8 to 72 characters.');return;}const {error:x}=await supabase.auth.updateUser({password});if(x)setError(x.message);else await nav({to:'/'});}return <Shell><div className="narrow-page"><div className="page-title"><h1>Choose a new password</h1><p>Use at least 8 characters.</p></div>{ok?<form onSubmit={save}><label className="field">New password<input type="password" autoComplete="new-password" value={password} onChange={e=>setPassword(e.target.value)}/></label><p className="form-error">{error}</p><Button className="full-button">Save password</Button></form>:<p className="form-error">This reset link is invalid or expired.</p>}</div></Shell>}
