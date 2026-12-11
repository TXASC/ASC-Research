/* ASC Site Brief. No network or form writes. Drawn from the current screen. */
(function(root,factory){const api=factory();if(typeof module==='object'&&module.exports) module.exports=api;else root.SiteBrief=api;})(globalThis,function(){
  'use strict';
  const fraction=x=>typeof x==='number'&&Number.isFinite(x)&&x>=0&&x<=1?x:null;
  const portion=x=>x>0&&x<.01?'under 1%':Math.round(x*100)+'%';
  const e=x=>String(x??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
  const row=(label,state,value,next,source,score)=>({label,state,value,next,source,score});
  const status=(x)=>!x||x.status==='wait'?'Checking':x.status==='ok'?'Read':x.status==='none'?'Not mapped':'Not checked';
  const sources={
    'Flood':'https://msc.fema.gov/portal/search',
    'Road access':'https://services.arcgis.com/KTcxiTD9dsQw4r7Z/arcgis/rest/services/TxDOT_Roadways/FeatureServer/0',
    'Wetlands':'https://www.fws.gov/program/national-wetlands-inventory/wetlands-mapper',
    'Water and sewer':'https://www.puc.texas.gov/industry/water/utilities/map.aspx',
    'District':'https://services2.arcgis.com/LYMgRMwHfrWWEg3s/arcgis/rest/services/TCEQ_Water_Districts/FeatureServer/0',
    'Who governs':'https://feature.geographic.texas.gov/arcgis/rest/services/City_Boundaries/Texas_City_Boundaries/MapServer/0',
    'Terrain':'https://www.usgs.gov/3d-elevation-program',
  };
  const allowed=['Map finding','Estimate','Not mapped','Not checked','Checking'];
  function needsMatch(s){
    if(!s||s.sample||s.sketch)return false;
    if(s._restorePending||s._restoreMiss||s._showPicks||s.pin)return true;
    if(s.confirm==='part')return true;
    if(s.confirm==='more')return (s.parcels?.length||0)<2;
    const g=s.geo||{};
    const house=str=>String(str||'').trim().match(/^([0-9]+[A-Z]?)\b/i)?.[1]?.toUpperCase();
    const mismatch=s.kind==='Address'&&house(s.input)&&house(s.situs)&&house(s.input)!==house(s.situs);
    return Boolean((s.snapFt!=null||g.cityMismatch||mismatch)&&s.confirm!=='whole');
  }
  function floodRead(f){
    const st=status(f);
    if(st==='Not mapped')return 'No digital FEMA study returned. Flood status is not established.';
    if(st==='Checking')return 'Reading the mapped floodplain…';
    if(st!=='Read')return 'FEMA floodplain could not be checked.';
    const cover=fraction(f.cover), hit=fraction(f.shareSFHA), way=fraction(f.shareFloodway);
    const out=[];
    const same=way>0&&hit>0&&Math.abs(way-hit)<.005;
    if(way!=null&&way>0)out.push('About '+portion(way)+' in mapped floodway'+(same?', within the 1% floodplain.':'.'));
    if(f.sfhaStrip&&!(hit>.005)) out.push('A narrow mapped 1% floodplain strip touches the tract.');
    else if(hit>0&&!same)out.push('About '+portion(hit)+' in the mapped 1% floodplain.');
    else if(hit===0&&cover!==null&&cover>0)out.push('No mapped 1% floodplain found in the part studied.');
    if(cover!==null&&hit!==null&&hit>0&&cover-hit>=.01)out.push('About '+portion(cover-hit)+' mapped outside the 1% floodplain.');
    if(cover===null)out.push('Map coverage not confirmed.');
    else if(cover<.999)out.push('About '+portion(1-cover)+' without digital FEMA coverage.');
    if(!out.length)out.push('A parcel-wide percentage is not available.');
    return out.join(' ').replaceAll('About under 1%', 'Under 1%');
  }
  function roadRead(r){
    const st=status(r);
    if(st==='Checking')return 'Reading mapped road lines…';
    if(st==='Not checked')return 'The road map could not be checked. Legal access is not verified.';
    return ((st==='Read'&&r.touches)?'A mapped road centerline is within about 100 ft.':'No road centerline was found within about 100 ft.')+' Frontage and legal access are not verified.';
  }
  function findings(s){
    const L=s.layers||{}, x=s._checks||{}, f=L.flood,r=L.road,w=x.water,j=L.juris,t=L.terrain,wet=L.wet;
    const fs=status(f),rs=status(r),ws=status(w),js=status(j),ts=status(t);
    const o=[];
    o.push(row('Flood',fs==='Read'?'Map finding':fs,floodRead(f),'Ask the local floodplain office what applies to your planned work.',
      'FEMA NFHL'+(f?.firm?.no?' · '+f.firm.no:'')+(f?.firm?.eff?' · effective '+f.firm.eff:''), f?.shareFloodway>0||f?.sfhaStrip||f?.shareSFHA>0?100:fs!=='Read'||f?.cover==null||f.cover<.999?87:39));
    o.push(row('Road access',rs==='Read'?(r.touches?'Map finding':'Not mapped'):rs,roadRead(r),'Check recorded access and ask the road authority about a driveway.',
      r?.src?'Mapped roads · '+r.src:'Mapped roadway inventory',rs==='Read'&&!r.touches?90:rs==='Not checked'?86:58));
    if(wet?.status==='ok'&&wet.share>.002)o.push(row('Wetlands','Map finding','A mapped wetland or water feature intersects the outline.','Confirm limits with an environmental consultant before using the map for layout.','USFWS National Wetlands Inventory',85));
    const wm=Array.isArray(w?.water),sm=Array.isArray(w?.sewer);
    const wording=(name,read,list)=>!read?name+': source not checked.':list.length ? name+': '+list.slice(0,2).join('; ')+' mapped at the lookup point.' : name+': no service area mapped at the lookup point.';
    const value=ws==='Read'?(wm&&sm&&!w.water.length&&!w.sewer.length?'No water or sewer service area was mapped at the lookup point.':[wording('Water',wm,w.water),wording('Sewer',sm,w.sewer)].join(' '))+' Connections not confirmed.':w?.status==='scope'?'Water and sewer coverage is not verified across this outline. Check each parcel or proposed connection.':ws==='Checking'?'Reading water and sewer service maps…':'Water and sewer service maps could not be checked.';
    const district=ws==='Read' ? (w.districts||[]).find(d=>/\b(MUD|WCID|SUD|FWSD|MUNICIPAL UTILITY|WATER CONTROL|SPECIAL UTILITY|FRESH WATER SUPPLY)\b/i.test(d)&&!/DRAINAGE|REGIONAL|RIVER AUTHORITY/i.test(d))?.split(',')[0] : '';
    const uu=ws==='Read'?(wm&&sm?(w.water.length||w.sewer.length?'Map finding':'Not mapped'):'Not checked'):ws;
    o.push(row('Water and sewer',district&&uu==='Not mapped'?'Map finding':uu,
      value+(district?' Active district at this point: '+district+'. District coverage alone does not establish who serves the parcel.':''),
      district?'Ask the district operator who provides service here and whether a connection is available.':'Ask the provider or local utility office about a connection and capacity.',
      'PUCT service area maps · point lookup',district?80:ws!=='Read'||!wm||!sm||!w.water.length||!w.sewer.length?74:61));
    if(district)o[o.length-1].district=true;
    o.push(row('Who governs',js==='Read'?(j.name?'Map finding':'Not mapped'):js,js==='Read'?(j.name?'At the lookup point, mapped city: '+j.name+'. Confirm coverage for the full parcel.':'No city boundary mapped at the lookup point. ETJ not verified.'):j?.status==='scope'?'This outline may span jurisdictions. Confirm each parcel with the city and county.':js==='Checking'?'Reading city limits…':'City limits could not be checked.',
      j?.name?'Ask city planning what rules apply.':'Verify ETJ and permit authority with the city or county.', 'TxGIO city boundaries',js==='Not checked'?70:js==='Read'&&!j?.name?63:52));
    const slope=t?.meanSlope, relief=t?.relief;const valid=ts==='Read'&&Number.isFinite(relief)&&Number.isFinite(slope);
    o.push(row('Terrain',valid?'Estimate':ts==='Read'?'Not checked':ts,valid?'About '+Math.round(relief)+' ft of relief; average slope about '+slope.toFixed(1)+'%. Not a pad or earthwork design.':ts==='Checking'?'Reading public elevation data…':'A terrain estimate is not available.',
      'Use a defined pad and verify field elevations before estimating quantities.','USGS 3DEP public elevation data',valid&&relief>=25?65:46));
    return o.sort((a,b)=>b.score-a.score);
  }
  function outline(s){
    const rr=(s.rings||[]).filter(r=>r.length>2).map(r=>r.filter(p=>Array.isArray(p)&&Number.isFinite(p[0])&&Number.isFinite(p[1]))).filter(r=>r.length>2);
    const ps=rr.flat();if(!ps.length||s.pin)return '';
    let a=Infinity,b=Infinity,c=-Infinity,d=-Infinity;
    for(const [x,y] of ps){a=Math.min(a,x);b=Math.min(b,y);c=Math.max(c,x);d=Math.max(d,y);}
    const w=c-a,h=d-b,k=Math.min(200/Math.max(w,1),116/Math.max(h,1));if(!Number.isFinite(k)||k<=0)return '';
    const ring=rr.map(r=>r.filter((_,i)=>i%Math.max(1,Math.ceil(r.length/160))===0)).filter(r=>r.length>=3);
    const paths=ring.map(r=>'M'+r.map(([x,y])=>[(120+(x-(a+c)/2)*k).toFixed(2),(76-(y-(b+d)/2)*k).toFixed(2)].join(' ')).join('L')+'Z').join('');
    return paths?'<svg class="sb-outline" viewBox="0 0 240 152" role="img" aria-label="Approximate screened outline, not a survey"><defs><pattern id="sbgrid" width="16" height="16" patternUnits="userSpaceOnUse"><path d="M16 0H0V16" fill="none" stroke="#77634a" stroke-width=".5"/></pattern></defs><rect width="240" height="152" rx="10" fill="#201811"/><rect width="240" height="152" rx="10" fill="url(#sbgrid)"/><path d="'+paths+'" fill="#b4854244" stroke="#e6b767" stroke-width="2" fill-rule="evenodd"/><path d="M220 33v-14l-4 7" stroke="#e6b767" fill="none"/><text x="218" y="15" font-size="8" fill="#eddbbc">N</text></svg>':'';
  }
  function briefName(s){return s.sample?s.title+' (sample)':s.pin?'Pin area, no parcel':s.sketch?s.title||'Drawn outline':s.parcels?.length>1?s.title:(s.situs||s.title||'Appraisal parcel');}
  const area=s=>!s.pin&&Number.isFinite(s.acres)?'Approx. '+s.acres.toLocaleString('en-US',{maximumFractionDigits:2})+' mapped acres':'';
  function snapshot(s, opt={}){
    const rows=findings(s),name=briefName(s),meta=[s.county?s.county+' County':'',s.propId?'Appraisal ID '+s.propId:'',area(s)].filter(Boolean);
    const entered=!s.sample&&!s.sketch&&s.input&&s.input!==name?'<p class="sb-meta">You entered: '+e(s.input)+'</p>':'';
    const header='<div class="sb-id"><div><p class="sb-kicker">SITE BRIEF '+(s.sample?'· ILLUSTRATIVE SAMPLE':'· PUBLIC RECORDS')+'</p><h2 id="sbTitle">'+e(name)+'</h2><p class="sb-meta">'+e(meta.join(' · '))+'</p>'+entered+'</div>'+outline(s)+'</div>';
    function rowHTML(item){
      const valid=allowed.includes(item.state)?item.state:'Not checked';
      const cited=!s.sample&&sources[item.label] ? '<a href="'+e(sources[item.label])+'" target="_blank" rel="noopener">'+e(item.source)+'</a>' : e(item.source);
      const district=item.district&&!s.sample ? ' · <a href="'+e(sources.District)+'" target="_blank" rel="noopener">TCEQ district map</a>' : '';
      return '<article class="sb-row"><div><h3>'+e(item.label)+'</h3><span class="sb-badge" data-state="'+e(valid)+'">'+e(valid)+'</span></div><p>'+e(item.value)+'</p><p class="sb-next"><b>Verify next:</b> '+e(item.next)+'</p><p class="sb-source">'+cited+district+'</p></article>';
    }
    const statusMsg=s._restorePending?"Restoring the saved parcel group. Verify the full outline before sharing.":s.pin?'No parcel matched. Pick one or draw the tract to share a parcel brief.':s._restoreMiss?'This saved outline is incomplete. Reload or select the missing parcels before export.':s.confirm==='part'?'Draw the part you mean on the sheet before sharing it.':s.confirm==='more'&&(s.parcels?.length||0)<2?'Add the rest of the parcels before sharing.':needsMatch(s)?(s.snapFt!=null?'Your pin fell outside this parcel. This is a nearby match, not the pinned location.':'Check the appraisal match before sharing this result.'):'';
    const foot=s.sample?'Illustrative only. No record lookup was performed.':'Public maps and estimates only. Not a survey or verification of site suitability, legal access or utility availability.';
    if(opt.print){
      const reopen=typeof opt.reopen==='string'&&/^https?:\/\//i.test(opt.reopen)?'<p class="sb-foot"><a href="'+e(opt.reopen)+'">Reopen this screen</a> · Public records may have changed. Confirm that the matched outline is still the site you mean.</p>':'';
      return header+'<p class="sb-meta">'+e(opt.date?'Brief prepared '+opt.date:'Preliminary site screen')+'</p><div class="sb-all">'+rows.map(rowHTML).join('')+'</div><p class="sb-foot">'+foot+'</p>'+reopen;
    }
    const canConfirm=!s.pin&&!s._restorePending&&!s._restoreMiss&&!s._showPicks&&!s.confirm&&s.parcels?.length!==0;
    const msg=statusMsg?'<div class="sb-warn"><p role="status">'+e(statusMsg)+'</p><div><a href="#matchBox">Review the match</a>'+ (canConfirm?' <button type="button" class="btn btn-line" data-sb="confirm">This is my parcel</button>':'')+'</div></div>':'';
    return header+msg+'<div class="sb-brief-top"><h3>What to check first</h3><span>Sources and next steps</span></div><div class="sb-priority">'+rows.slice(0,3).map(rowHTML).join('')+'</div><details class="sb-details"><summary>Other findings</summary><div class="sb-all">'+rows.slice(3).map(rowHTML).join('')+'</div></details><div class="sb-actions"><button type="button" class="btn btn-line" data-sb="print" '+(statusMsg?'disabled':'')+'>Print or save brief</button><a class="btn btn-line" href="#sheetStage">Explore the sheet</a><button type="button" class="btn btn-red" data-sb="quote" '+(statusMsg?'disabled':'')+'>Ask ASC about this site</button></div><p class="sb-foot">'+foot+'</p>';
  }
  function quote(s){return findings(s).filter(x=>x.state!=='Checking').slice(0,3).map(({label,value})=>label+': '+value);}
  return {needsMatch,findings,floodRead,roadRead,snapshot,quote};
});
