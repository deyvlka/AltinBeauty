// Keep the first-paint shell until the existing authenticated startup settles.
(function(){
 const complete=()=>window.finishProStartup?.();
 const original=switchMainTab;
 let initial=true;
 switchMainTab=async function(tab){
   if(!initial)return original(tab);
   initial=false;
   try{return await original(tab);}
   finally{complete();}
 };
 // DB initialization can fail before switchMainTab is called.
 const connection=document.getElementById('pro-connection');
 const observer=new MutationObserver(()=>{
   if(connection.dataset.i18n==='pro.connectionError'){complete();observer.disconnect();}
   else if(document.documentElement.dataset.proBoot!=='pending')observer.disconnect();
 });
 observer.observe(connection,{attributes:true,attributeFilter:['data-i18n']});
})();