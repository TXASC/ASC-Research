/* txasc.com only: keep --site-h at the height of the site's fixed header, so the map and the report start right under it. */
(function(){
  "use strict";
  var h=document.querySelector("[data-v2-header],.v2-header"),root=document.documentElement;if(!h)return;
  function fit(){var b=h.getBoundingClientRect().height;root.style.setProperty("--site-h",Math.round(b)+"px")}
  fit();if(window.ResizeObserver)new ResizeObserver(fit).observe(h);else addEventListener("resize",fit);
})();
