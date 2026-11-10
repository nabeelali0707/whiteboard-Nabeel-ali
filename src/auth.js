/* Optional accounts + lesson sync through Supabase. Without SUPABASE_URL / SUPABASE_PUBLISHABLE_KEY in .env the app stays local-only.
 * The table and its row-level security live in supabase/001_wt_lessons.sql: a signed-in user can only ever touch their own rows. */
const cloud={db:null,user:null,listeners:[],err:null,
  on(f){this.listeners.push(f)},emit(){this.listeners.forEach(f=>{try{f()}catch(e){console.error(e)}})},
  async signIn(email){const{error}=await this.db.auth.signInWithOtp({email,options:{emailRedirectTo:location.origin+'/'}});if(error)throw error},
  async signOut(){await this.db.auth.signOut()},
  async pull(){const{data,error}=await this.db.from('wt_lessons').select('id,q,title,lang,scenes,created_at').order('created_at',{ascending:false}).limit(30);if(error)throw error;return data},
  async push(l){if(!this.user)return false;const{error}=await this.db.from('wt_lessons').upsert({id:l.id,q:l.q,title:l.title,lang:l.lang,scenes:l.scenes,created_at:new Date(l.ts).toISOString()},{onConflict:'id'});if(error){this.fail(error);return false}return true},
  async remove(ids){if(!this.user||!ids.length)return;const{error}=await this.db.from('wt_lessons').delete().in('id',ids);if(error)this.fail(error)},
  async clear(){if(!this.user)return;const{error}=await this.db.from('wt_lessons').delete().not('id','is',null);if(error)this.fail(error)},
  fail(e){console.warn('[sync]',e);this.err=e.message||'Sync failed';this.emit()}};
(async()=>{const c=(await CONFIG).supabase;if(!c||!window.supabase)return;
  cloud.db=window.supabase.createClient(c.url,c.key,{auth:{flowType:'pkce',persistSession:true,detectSessionInUrl:true,autoRefreshToken:true}});
  cloud.db.auth.onAuthStateChange((ev,session)=>{const u=session&&session.user||null;if(ev==='SIGNED_IN'&&cloud.user&&u&&cloud.user.id===u.id)return;   // token refreshes: nothing to redo
    cloud.user=u;cloud.err=null;cloud.emit()});
  cloud.emit()})();
