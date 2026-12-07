// App-only zoom lock. Keep scrolling, taps, text entry and native pickers intact.
(function(){
 if(document.documentElement.dataset.app!=='pro')return;
 const options={capture:true,passive:false};
 const block=e=>{if(e.cancelable)e.preventDefault();};
 const multiTouch=e=>{if(e.touches&&e.touches.length>1)block(e);};
 // WebKit gesture events complement viewport and touch-action restrictions.
 for(const type of ['gesturestart','gesturechange'])document.addEventListener(type,block,options);
 for(const type of ['touchstart','touchmove'])document.addEventListener(type,multiTouch,options);
})();