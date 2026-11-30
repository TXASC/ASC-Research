(function(){var d=document,f=d.getElementById('quote-form')||d.querySelector('[data-v2-quote]');if(!f)return;
function g(k){try{return JSON.parse(sessionStorage.getItem(k))}catch(e){return null}}
function q(n){return f.querySelector('[name="'+n+'"]')}
var qs=new URLSearchParams(location.search),h=g('asc_screen'),c=g('asc_contact'),loc=q('Project-Location');
if(h&&h.loc&&qs.get('loc')===h.loc){var v=[h.no,h.title,h.county?h.county+' County':'',h.acres!=null?h.acres+' ac':'',h.flood?'Flood zones '+h.flood:''].filter(Boolean).join(' | ')+(h.link?' | '+h.link:'');
var i=d.createElement('input');i.type='hidden';i.name='Site-Screen';i.setAttribute('data-name','Site-Screen');i.value=v;f.appendChild(i);
if(loc){var n=d.createElement('p');n.className='v2-parse ok';n.style.marginTop='8px';n.textContent='Your Site Screen of '+(h.title||h.loc)+(h.acres!=null?' ('+h.acres+' ac)':'')+' is attached to this request.';loc.parentNode.appendChild(n)}}
else if(loc){var a=d.createElement('a');a.href='/site-screen';a.textContent='Not sure yet? Screen the site free first';a.style.cssText='display:inline-block;margin-top:8px;font-size:14px;color:#eef2f5;text-decoration:underline;text-underline-offset:3px';
a.addEventListener('click',function(){var x=loc.value.trim();if(x)a.href='/site-screen?loc='+encodeURIComponent(x)});loc.parentNode.appendChild(a)}
if(c){[['Name',c.name],['Email',c.email],['Phone',c.phone],['Company',c.company]].forEach(function(p){var e=q(p[0]);if(e&&!e.value&&p[1])e.value=p[1]})}
})();
