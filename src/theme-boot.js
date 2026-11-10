/* Runs in <head> before first paint so a saved theme and accent never flash. Kept external because the CSP forbids inline scripts. */
try{var t=localStorage.getItem('wt-theme');if(t==='light'||t==='dark')document.documentElement.dataset.theme=t;
var h=+localStorage.getItem('wt-hue');if(h>=0&&h<360&&localStorage.getItem('wt-hue')!==null)document.documentElement.style.setProperty('--h',h)}catch(e){}
