(() => {
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const save = navigator.connection?.saveData;
  const phone=matchMedia('(max-width: 980px)');
  const films = {
    left: [
      ['parcel',0,2.9,'See the parcel on the aerial. The dashed section extends beyond the image.'],
      ['soils',4,6.3,'See where mapped soil units change across the tract. Field conditions can vary.'],
      ['water',8.1,11.5,'See the mapped stream path. It is separate from wetlands and flood zones.'],
      ['wet',12.7,15.4,'See mapped wetland areas. Field verification may be needed.'],
      ['flood',17.15,21.4,'See the mapped floodplain. It can overlap wetlands.']
    ],
    right: [
      ['terrain',0,4.6,'See the shape of the ground from public lidar.'],
      ['road',5,9.6,'See mapped roads beside the property. This does not confirm legal access.'],
      ['juris',12,15.1,'See the mapped city limits near the tract. Confirm permitting with the local authority.'],
      ['util',16,19.3,'See which provider to ask about water and sewer. Mapped areas don’t show pipes or confirm service.'],
      ['power',22.15,25.3,'See mapped transmission lines. Confirm service availability with the utility.']
    ]
  };
  const legend={
    soils:[['soil-a','Soil unit A'],['soil-b','Soil unit B']],
    util:[['water','Water area'],['sewer','Sewer area']]
  };
  const plates = new Map([...document.querySelectorAll('#shCols > [data-k]')].map(el => [el.dataset.k,el]));
  for (const [side,cues] of Object.entries(films)){
    const root = document.querySelector('[data-fp="'+side+'"]');
    const media = document.querySelector('[data-fm="'+side+'"]');
    const v = media.querySelector('video'), still=media.querySelector('img');
    const cap=root.querySelector('h3'), src=root.querySelector('.fp-source'), detail=root.querySelector('.fp-detail');
    const play=root.querySelector('.fp-play');
    const keys=document.createElement('span');keys.className='fp-legend';
    src.after(keys);
    let selected=-1, pending=null, started=false, showMotion=false, visible=false, userPaused=false, chapter=null, holding=false;
    const poster = i => {
      const variant=phone.matches ? '-mobile' : '';
      if(side==='left' && i===0)return 'media/films/parcel-closed'+variant+'.jpg?v=6';
      if(side==='left' && i===1)return 'media/films/soils-field.jpg?v=6';
      if(side==='right' && i===3)return 'media/films/utility-areas.jpg?v=6';
      if(side==='right' && i===4)return 'media/films/right-5'+variant+'.jpg?v=5';
      return 'media/films/'+side+'-'+(i+1)+'.jpg';
    };
    const buttons=cues.map(([key],i)=>{
      const plate=plates.get(key), old=plate.querySelector('.pl');
      const b=document.createElement('button');
      b.type='button';b.className='pl fp-card';b.dataset.beatKey=key;
      b.setAttribute('aria-controls',root.id);
      b.append(...old.childNodes);old.replaceWith(b);
      b.addEventListener('click',event=>{
        paint(i);
        if(phone.matches && event.detail>0 && !visible){
          media.parentElement.scrollIntoView({block:'start',behavior:'instant'});
        }
        if(!phone.matches && ['parcel','soils','util','power'].includes(key)){
          const scene=media.getBoundingClientRect();
          const below=scene.top+scene.height*.76+16-innerHeight;
          if(below>12)window.scrollBy({top:below,behavior:'instant'});
        }
        if(phone.matches || userPaused || motion.matches || save){pending=null;chapter=null;v.pause();hideMotion();return;}
        chapter=i;holding=false;pending=i;hideMotion();begin(true);
      });
      return b;
    });
    function hideMotion(){showMotion=false;media.classList.remove('fp-motion');}
    function held(){
      holding=true;v.pause();hideMotion();play.textContent='Play';
      play.setAttribute('aria-label','Play '+side+' film');
    }
    function paint(i){
      if(selected===i)return; selected=i; root.dataset.beat=cues[i][0]; media.dataset.beat=cues[i][0];
      const plate=plates.get(cues[i][0]);
      cap.textContent=plate.querySelector('b').textContent;src.textContent=plate.querySelector('small').textContent;
      detail.textContent=cues[i][3];still.src=poster(i);
      keys.replaceChildren(...(legend[cues[i][0]]??[]).map(([kind,label])=>{
        const item=document.createElement('span');item.className='fp-key';
        item.dataset.key=kind;item.textContent=label;return item;
      }));
      keys.hidden=keys.childElementCount===0;
      cues.forEach(([key],j)=>{plates.get(key).classList.toggle('lit',j===i);buttons[j].setAttribute('aria-pressed',String(j===i));});
    }
    function goSeek(){
      if (pending===null || v.readyState<1)return;
      const i=pending;pending=null;
      v.currentTime=Math.min(v.duration-.08,cues[i][1]+.05);
    }
    function sync(){
      if(!showMotion || pending!==null||v.seeking)return;
      if(chapter!==null){
        const end=cues[chapter+1]?.[1] ?? Math.min(v.duration-.35,cues[chapter][2]+1.5);
        if(v.currentTime>=end-.20 || v.currentTime<cues[chapter][1]-.20) held();
        return;
      }
      let active=0;for(let i=1;i<cues.length;i++)if(v.currentTime>=cues[i][1]) active=i;
      paint(active);
    }
    function begin(manual=false){
      if(!manual&&(phone.matches||motion.matches||save||userPaused||holding||!visible||document.hidden)) return;
      if(!started){started=true;v.src=phone.matches?v.dataset.srcMobile:v.dataset.src;}
      if(!showMotion && pending===null)pending=selected;
      goSeek();
      showMotion=true;v.play().catch(()=>{showMotion=false;media.classList.remove('fp-motion');});
    }
    paint(0);
    v.addEventListener('loadedmetadata',goSeek);
    v.addEventListener('timeupdate',sync);v.addEventListener('seeked',sync);
    v.addEventListener('seeked',()=>{if(showMotion && !v.paused && chapter===selected)media.classList.add('fp-motion');});
    v.addEventListener('playing',()=>{if(!showMotion)return;if(!v.seeking)media.classList.add('fp-motion');play.textContent='Pause';play.setAttribute('aria-label','Pause '+side+' film');});
    v.addEventListener('pause',()=>{play.textContent='Play';play.setAttribute('aria-label','Play '+side+' film');});
    v.addEventListener('error',()=>{media.classList.remove('fp-motion');showMotion=false;play.textContent='Video unavailable';play.disabled=true;});
    play.addEventListener('click',()=>{if(v.paused){userPaused=false;holding=false;chapter=null;begin(true);}else {userPaused=true;v.pause();}});
    document.addEventListener('hero-motion',event=>{
      if(event.detail.paused){userPaused=true;v.pause();}
      else {userPaused=false;holding=false;chapter=null;begin();}
    });
    const changed=()=>{if(document.hidden || motion.matches){v.pause();if(motion.matches){media.classList.remove('fp-motion');showMotion=false;}}else begin();};
    document.addEventListener('visibilitychange',changed);motion.addEventListener?.('change',changed);
    phone.addEventListener?.('change',()=>{
      still.src=poster(selected);
      if(!started)return;
      const wasPlaying=!v.paused;v.pause();hideMotion();
      started=false;pending=null;v.removeAttribute('src');v.load();
      if(wasPlaying && !phone.matches)begin();
    });
    if('IntersectionObserver' in window)new IntersectionObserver(([entry])=>{visible=entry.isIntersecting;if(visible)begin();else v.pause();},{threshold:.15}).observe(media);
    else {visible=true;begin();}
  }
})();
