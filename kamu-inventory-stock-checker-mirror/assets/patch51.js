/* Version 3.43 — Fast login bootstrap */
(()=>{
  const origin='https://jbagitudrjpentdneiju.supabase.co';
  function link(rel,href,cross=false){
    if(document.querySelector(`link[rel="${rel}"][href="${href}"]`))return;
    const l=document.createElement('link');l.rel=rel;l.href=href;
    if(cross)l.crossOrigin='anonymous';
    document.head.prepend(l);
  }
  link('preconnect',origin,true);
  link('dns-prefetch',origin);

  const v=document.querySelector('.version');
  if(v){const fresh=v.cloneNode(false);fresh.textContent='Version 3.43 • Public Multi‑User Cloud';v.replaceWith(fresh)}
})();