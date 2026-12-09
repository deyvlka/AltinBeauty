// Mobile-only fast startup. Never trust cached roles or cache customer records.
(function(){
 const complete=()=>window.finishProStartup?.();
 const original=switchMainTab;
 let initial=true;
 switchMainTab=async function(tab){
   if(!initial)return original(tab);
   initial=false;
   try{
     if(tab!=='admin'||!proReady||DB.mode!=='supabase'){proLock();return;}
     const epoch=adminEpoch;
     // The settings are public; their read can overlap the server-side user verification.
     // Capture the settings error immediately even if the user has no valid session.
     const schedule=Promise.resolve().then(()=>DB.getSettings()).then(value=>({value}),()=>({failed:true}));
     if(!(await DB.isAdmin())||epoch!==adminEpoch){proLock();return;}
     // Start private reads only after the server confirms the administrator role.
     // Overlap remaining settings work and dashboard authorization; never persist private data.
     const initialData=proInitialDashboardRead();
     const result=await schedule;
     if(epoch!==adminEpoch){proLock();return;}
     if(result.failed){proLock();showToast(t('pro.connectionError'),'error');return;}
     settings=result.value;settingsReady=true;
     currentView='admin';
     // Keep the existing startup cover until all four real statistics have been painted.
     // Authentication and the three dashboard queries are still overlapped.
     await renderAdminDashboard({initialData});
     if(epoch!==adminEpoch||currentView!=='admin')return;
     if(!proDashboardLoaded){proLock();return;}
     closeLoginModal();
     const panel=document.getElementById('admin-view');
     panel.hidden=false;panel.classList.remove('hidden');
   }catch(error){proLock();showToast(t('pro.connectionError'),'error');}
   finally{complete();}
 };
 const connection=document.getElementById('pro-connection');
 const observer=new MutationObserver(()=>{
   if(connection.dataset.i18n==='pro.connectionError'){complete();observer.disconnect();}
   else if(document.documentElement.dataset.proBoot!=='pending')observer.disconnect();
 });
 observer.observe(connection,{attributes:true,attributeFilter:['data-i18n']});
})();