import {isDemoPhone,modelStockMatch,findCommonStock} from './inventory-common-stock.js?v=20261228-common1';
export {isDemoPhone} from './inventory-common-stock.js?v=20261228-common1';
import {staffSort} from './sales-sync/sales-view.js?v=20261103-labels8';
const clean=v=>String(v??'').toLowerCase().replace(/[\s_-]/g,'');
export function capacity(model){const m=String(model||'').toUpperCase().match(/(?:^|[^0-9])(1TB|1T|512GB?|256GB?|128GB?|64GB?)(?![0-9])/);return m?m[1].replace('GB','G').replace('TB','T'):'기본용량'}
export function inventoryMatch(item,query){const q=clean(query);if(!q)return true;return (q.length>=2&&clean(item.location).includes(q))||(q.length>=3&&(clean(item.modelName).includes(q)||(/^\d+$/.test(q)&&String(item.modelName).replace(/\D/g,'').includes(q))))||(q.length>=4&&clean(item.serialNo).includes(q))}
const selected=(values,value)=>!values?.length||values.includes(value);
export function filterInventory(rows,f,except=''){return rows.filter(r=>!isDemoPhone(r)&&inventoryMatch(r,f.search)&&['manager','region','capacity','color'].every(key=>key===except||selected(f[key],r[key])))}
export function ageBand(date,now=new Date()){if(!/^\d{4}-\d{2}-\d{2}$/.test(date||''))return 0;const days=Math.floor((now-new Date(date+'T00:00:00+09:00'))/86400000);return days>=180?180:days>=90?90:0}
export function mountInventory(root,{db,dbApi,user,access,owner}){
 const el=(tag,text)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;return n};
 if(!user||(!owner&&(!access?.active||access.permissions?.inventory!==true))){root.append(el('p','재고 조회 권한을 확인해주세요.'));return ()=>{}}
 let rows=[],page=1,dead=false,dialog=null,updatedAt=0,loading=true,error='',extras=[],combined=null;
 const f={search:'',manager:[],region:[],capacity:[],color:[],sort:'DEFAULT'},buttons={};
 const tools=el('div');tools.className='stocktools';
 const search=el('input');search.type='search';search.placeholder='보유처 2자 · 모델 3자 · 일련번호 4자';search.setAttribute('aria-label','재고 검색');search.oninput=()=>{f.search=search.value;combined=null;page=1;refreshFilters();paint()};tools.append(search);
 const filters=el('div');filters.className='stockfilters';
 function values(key){return [...new Set(filterInventory(rows,f,key).map(r=>r[key]).filter(Boolean))].sort((a,b)=>key==='manager'?staffSort(a,b):a.localeCompare(b,'ko',{numeric:true}))}
 function daeguRegions(){return [...new Set([...rows.map(r=>r.region),...f.region].filter(v=>/^A/i.test(String(v||'').trim())))]}
 function summary(key){const v=f[key],daegu=key==='region'?daeguRegions():[];if(daegu.length&&v.length===daegu.length&&daegu.every(region=>v.includes(region))){buttons[key].textContent='대구 전체';return}buttons[key].textContent=v.length===0?{manager:'담당',region:'지역',capacity:'용량',color:'색상'}[key]:v.length===1?v[0]:v[0]+' 외 '+(v.length-1)}
 function refreshFilters(){for(const key of Object.keys(buttons))summary(key)}
 function openFilter(key,label){
  dialog?.remove();const d=el('dialog');dialog=d;d.className='salesfilterdialog';d.append(el('h2',label+' 선택'));
  const choiceSearch=['manager','region'].includes(key)?el('input'):null;
  if(choiceSearch){choiceSearch.type='search';choiceSearch.className='stockfiltersearch';choiceSearch.placeholder=key==='region'?'지역 검색 (예: 구미)':'담당자 이름 검색';choiceSearch.setAttribute('aria-label',label+' 항목 검색');choiceSearch.autocomplete='off';choiceSearch.maxLength=80;choiceSearch.oninput=()=>{draw();list.scrollTop=0};d.append(choiceSearch)}
  const list=el('div');list.className='salesfilterlist';d.append(list);
  function draw(){
   list.replaceChildren();
   const options=[...new Set([...values(key),...f[key]])].sort((a,b)=>key==='manager'?staffSort(a,b):a.localeCompare(b,'ko',{numeric:true}));
   const query=clean(choiceSearch?.value);
   const matches=value=>!query||clean(value).includes(query)||(key==='region'&&/^A/i.test(value.trim())&&(query===clean('대구 전체')||clean(value.replace(/^A\s*/i,'대구 ')).includes(query)));
   function changed(){combined=null;page=1;refreshFilters();paint();draw()}
   for(const v of ['',...options]){
    if(v&&!matches(v))continue;
    const l=el('label'),c=el('input');c.type='checkbox';c.checked=v?f[key].includes(v):!f[key].length;
    c.onchange=()=>{f[key]=!v?[]:c.checked?[...new Set([...f[key],v])]:f[key].filter(x=>x!==v);changed()};
    l.append(c,document.createTextNode(v||'전체'));list.append(l);
    if(!v&&key==='region'&&(!query||clean('대구 전체').includes(query)||options.some(value=>/^A/i.test(value.trim())&&matches(value)))){
     const daegu=daeguRegions(),group=el('label'),toggle=el('input');toggle.type='checkbox';
     const count=daegu.filter(region=>f.region.includes(region)).length;
     toggle.checked=daegu.length>0&&count===daegu.length;toggle.indeterminate=count>0&&count<daegu.length;toggle.disabled=!daegu.length;
     toggle.onchange=()=>{f.region=toggle.checked?[...new Set([...f.region,...daegu])]:f.region.filter(region=>!daegu.includes(region));changed()};
     group.append(toggle,document.createTextNode('대구 전체'));list.append(group);
    }
   }
   if(query&&!options.some(matches)){const empty=el('p','일치하는 '+label+' 항목이 없습니다.');empty.className='stockfilterempty';list.append(empty)}
  }
  draw();const done=el('button','선택 완료');done.className='quiet';done.onclick=()=>d.close();d.append(done);d.onclose=()=>{d.remove();if(dialog===d)dialog=null};document.body.append(d);d.showModal();
 }
 for(const [key,label] of [['manager','담당'],['region','지역'],['capacity','용량'],['color','색상']]){const l=el('label'),b=el('button',label);b.className='salesselect';b.type='button';b.setAttribute('aria-label',label+' 다중 선택');b.onclick=()=>openFilter(key,label);l.append(b);filters.append(l);buttons[key]=b}
 const actions=el('div');actions.className='stockactions';const sort=el('button','담당·지역·보유처순');sort.type='button';sort.className='stocksorttext';sort.setAttribute('aria-label','정렬 기준 변경');sort.title='누르면 지역순, 색상순, 기본순으로 바뀝니다.';sort.onclick=()=>{const modes=extras.length?['DEFAULT','REGION']:['DEFAULT','REGION','COLOR'];f.sort=modes[(modes.indexOf(f.sort)+1)%modes.length];sort.textContent={DEFAULT:'담당·지역·보유처순',REGION:'지역순',COLOR:'색상순'}[f.sort];page=1;paint()};
 const reset=el('button','필터 초기화');reset.className='quiet';reset.onclick=()=>{extras=[];combined=null;renderExtras();f.search='';search.value='';for(const key of Object.keys(buttons))f[key]=[];f.sort='DEFAULT';sort.textContent='담당·지역·보유처순';page=1;refreshFilters();paint()};actions.append(search,reset);
 const extraRows=el('div');extraRows.className='stockextrarows';
 const bundleActions=el('div');bundleActions.className='stockbundleactions';
 const addStock=el('button','＋ 추가재고');addStock.className='quiet';addStock.type='button';
 const runStock=el('button','재고검색');runStock.className='stockbundlesearch';runStock.type='button';bundleActions.append(addStock,runStock);
 const bundleHint=el('p','첫 재고: 기존 검색창·상단 색상/용량 · 추가재고: 아래 모델/색상. 담당·지역은 모든 조건에 적용됩니다.');bundleHint.className='stockbundlehint';bundleHint.hidden=true;
 function refreshExtraColors(){
  for(const extra of extras){
   const chosen=extra.color,available=[...new Set([...rows.filter(r=>!isDemoPhone(r)&&(!extra.search||modelStockMatch(r,extra.search))).map(r=>r.color).filter(Boolean),...(chosen?[chosen]:[])])].sort((a,b)=>a.localeCompare(b,'ko'));
   extra.select.replaceChildren();const all=el('option','색상 전체');all.value='';extra.select.append(all);
   for(const color of available){const option=el('option',color);option.value=color;extra.select.append(option)}extra.select.value=chosen;
  }
 }
 function renderExtras(){
  extraRows.replaceChildren();bundleHint.hidden=!extras.length;addStock.disabled=extras.length>=4;search.placeholder=extras.length?'첫 재고 모델명 3자 이상 (예: A185)':'보유처 2자 · 모델 3자 · 일련번호 4자';
  extras.forEach((extra,index)=>{
   const row=el('div');row.className='stockextrarow';
   const heading=el('div');heading.className='stockextrahead';heading.append(el('strong','추가재고 '+(index+2)));
   const remove=el('button','삭제');remove.className='quiet';remove.type='button';remove.setAttribute('aria-label','추가재고 '+(index+2)+' 삭제');
   remove.onclick=()=>{extras=extras.filter(item=>item!==extra);combined=null;page=1;renderExtras();paint()};heading.append(remove);
   const fields=el('div');fields.className='stockextrafields';const model=el('input');model.type='search';model.placeholder='모델명 3자 이상 (예: M176)';model.value=extra.search;model.setAttribute('aria-label','추가재고 '+(index+2)+' 모델명');
   extra.select=el('select');extra.select.setAttribute('aria-label','추가재고 '+(index+2)+' 색상');
   model.oninput=()=>{extra.search=model.value;combined=null;page=1;refreshExtraColors();paint()};
   model.onkeydown=event=>{if(event.key==='Enter'){event.preventDefault();runStock.click()}};
   extra.select.onchange=()=>{extra.color=extra.select.value;combined=null;page=1;paint()};
   fields.append(model,extra.select);row.append(heading,fields);extraRows.append(row);
  });refreshExtraColors();
 }
 addStock.onclick=()=>{if(extras.length>=4)return;if(f.sort==='COLOR'){f.sort='DEFAULT';sort.textContent='담당·지역·보유처순'}extras.push({search:'',color:f.color.length===1?f.color[0]:''});combined=null;page=1;renderExtras();paint();extras.at(-1).select.previousElementSibling.focus()};
 runStock.onclick=()=>{
  if(!extras.length){page=1;paint();return}
  const criteria=[{search:f.search,color:[...f.color],capacity:[...f.capacity]},...extras.map(extra=>({search:extra.search,color:extra.color?[extra.color]:[],capacity:[]}))];
  if(criteria.some(c=>clean(c.search).length<3)){combined=null;paint();status.textContent='첫 재고와 추가재고의 모델명을 각각 3자 이상 입력해주세요.';return}
  combined={criteria,scope:{manager:[...f.manager],region:[...f.region]}};page=1;paint();
 };
 function paintCommon(){
  if(!combined){status.textContent='모델·색상을 입력한 뒤 재고검색을 눌러주세요.';list.append(el('p','모든 조건의 재고를 함께 보유한 매장만 표시합니다.'));return}
  const stores=findCommonStock(rows,combined.criteria,combined.scope);
  if(f.sort==='DEFAULT')stores.sort((a,b)=>staffSort(a.managers[0]||'',b.managers[0]||'')||a.region.localeCompare(b.region,'ko')||a.location.localeCompare(b.location,'ko'));
  const pages=Math.max(1,Math.ceil(stores.length/10));page=Math.min(page,pages);
  status.textContent='동시 보유 '+stores.length.toLocaleString()+'곳'+(updatedAt?' · 반영 '+new Date(updatedAt).toLocaleString('ko-KR',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}):'');
  if(!stores.length){list.append(el('p','입력한 재고를 모두 보유한 매장이 없습니다. 모델·색상·담당·지역 조건을 확인해주세요.'));return}
  for(const store of stores.slice((page-1)*10,page*10)){
   const card=el('article');card.className='stockcommoncard';card.append(el('h3',store.location),el('p',store.region+' · 담당 '+(store.managers.join(' · ')||'-')));
   store.matches.forEach((items,index)=>{
    const criterion=combined.criteria[index],block=el('div');block.className='stockcommoncondition';const head=el('div');head.className='stockcommonhead';
    head.append(el('strong',(index+1)+'. '+criterion.search+' · '+(criterion.color.length?criterion.color.join(' / '):'색상 전체')+(criterion.capacity.length?' · '+criterion.capacity.join(' / '):'')),el('span',items.length+'대'));block.append(head);
    const details=el('details'),summary=el('summary','상세 재고 보기');details.append(summary);let drawn=false;
    details.ontoggle=()=>{if(!details.open||drawn)return;drawn=true;const units=el('div');units.className='stockcommonunits';let shown=0;
     function more(){const next=items.slice(shown,shown+20);shown+=next.length;for(const item of next){const unit=el('div');unit.append(el('strong',item.modelName+' · '+(item.color||'색상 미등록')),el('p','S/N '+(item.serialNo||'-')+' · 입고 '+(item.moveDate||'-')));if(item.note)unit.append(el('p','비고 '+item.note));units.append(unit)}load.hidden=shown>=items.length}
     const load=el('button','20대 더 보기');load.className='quiet';load.type='button';load.onclick=more;more();details.append(units,load);
    };block.append(details);card.append(block);
   });list.append(card);
  }
  if(pages>1){for(const [label,step] of [['← 이전',-1],['다음 →',1]]){const button=el('button',label);button.className='quiet';button.disabled=step<0?page===1:page===pages;button.onclick=()=>{page+=step;paint();list.scrollIntoView({block:'start'})};pager.append(button);if(step<0)pager.append(el('span',page+' / '+pages))}}
 }
 const status=el('p');status.className='stockstatus';status.setAttribute('role','status');const list=el('div');list.className='stocklist';const pager=el('div');pager.className='stockpager';const summarybar=el('div');summarybar.className='stocksummarybar';summarybar.append(status,sort);const pinned=el('div');pinned.className='stockpinned';pinned.append(filters,actions,extraRows,bundleActions,bundleHint);root.append(pinned,summarybar,list,pager);
 const stickyTargets=['header','.mobilepagebar','.workspacehead'].map(s=>document.querySelector(s)).filter(Boolean);
 const positionPinned=()=>{const header=stickyTargets.find(n=>n.tagName==='HEADER');const nav=stickyTargets.find(n=>n!==header&&n.getClientRects().length>0);pinned.style.top=((header?.offsetHeight||0)+(nav?.offsetHeight||0))+'px'};
 const stickyObserver=new ResizeObserver(positionPinned);stickyTargets.forEach(n=>stickyObserver.observe(n));positionPinned();
 function paint(){
  if(dead)return;list.replaceChildren();pager.replaceChildren();if(error){status.textContent=error;return}if(loading){status.textContent='재고 자료를 불러오는 중…';return}
  if(extras.length){paintCommon();return}
  const found=filterInventory(rows,f),searchingLocation=clean(f.search).length>=2&&found.some(r=>clean(r.location).includes(clean(f.search)));found.sort((a,b)=>{if(f.sort==='COLOR')return a.color.localeCompare(b.color,'ko');if(f.sort==='REGION')return a.region.localeCompare(b.region,'ko')||a.color.localeCompare(b.color,'ko');if(searchingLocation)return a.modelName.localeCompare(b.modelName,'ko')||a.color.localeCompare(b.color,'ko');return staffSort(a.manager,b.manager)||a.region.localeCompare(b.region,'ko')||a.location.localeCompare(b.location,'ko')});
  const filtered=clean(f.search).length>0||['manager','region','capacity','color'].some(k=>f[k].length>0),pageSize=filtered?50:30;const pages=Math.max(1,Math.ceil(found.length/pageSize));page=Math.min(page,pages);status.textContent='조회 '+found.length.toLocaleString()+'건'+(updatedAt?' · 반영 '+new Date(updatedAt).toLocaleString('ko-KR',{month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit'}):'');
  if(!found.length){list.append(el('p',clean(f.search).length===1?'검색어를 2자 이상 입력해주세요.':'조회된 재고가 없습니다.'));return}
  for(const item of found.slice(filtered?(page-1)*pageSize:0,filtered?page*pageSize:30)){const age=ageBand(item.moveDate),card=el('article');card.className='stockcard'+(age?' stockage'+age:'');const top=el('div');top.className='stockcardtop';const model=el('strong',item.modelName),color=el('span',item.color||'기본색상');color.className='stockcolor';top.append(model,color);card.append(top);const sn=el('p','S/N '+(item.serialNo||'-'));sn.className='stocksn';card.append(sn);const location=el('p');location.append(document.createTextNode('보유처 '),el('strong',item.location||'-'));card.append(location);const info=el('div');info.className='stockinfo';info.append(el('span','입고일 '+(item.moveDate||'-')),el('span','담당 '+(item.manager||'-')+(item.region?' · '+item.region:'')));card.append(info);if(age){const badge=el('span',age===180?'6개월 이상':'3개월 이상');badge.className='stockagebadge';card.append(badge)}if(item.note){const note=el('p','비고 '+item.note);note.className='stocknote';card.append(note)}list.append(card)}
  if(!filtered){if(found.length>30){const hint=el('p','처음 30건만 표시합니다. 검색·필터로 전체 자료를 조회하세요.');hint.className='initialhint';pager.append(hint)}return}
  for(const [label,step] of [['← 이전',-1],['다음 →',1]]){const b=el('button',label);b.className='quiet';b.disabled=step<0?page===1:page===pages;b.onclick=()=>{page+=step;paint();list.scrollIntoView({block:'start'})};pager.append(b);if(step<0)pager.append(el('span',page+' / '+pages))}
 }
 paint();if(!db||!dbApi){error='데이터 연결 준비 중입니다. 잠시 후 재고 메뉴를 다시 열어주세요.';paint();return ()=>{dead=true;stickyObserver.disconnect();dialog?.remove()}}
 const stop=dbApi.onValue(dbApi.ref(db,'inventory'),snap=>{if(dead)return;const data=snap.val();rows=Object.values(data?.rows||{}).filter(r=>!isDemoPhone(r)).map(r=>({...r,capacity:capacity(r.modelName)}));updatedAt=data?.updatedAt||0;loading=false;error='';refreshExtraColors();refreshFilters();paint()},()=>{if(dead)return;rows=[];loading=false;error='재고를 읽지 못했습니다. 재고 권한과 Firebase 재고 규칙을 확인해주세요.';paint()});
 return ()=>{dead=true;stickyObserver.disconnect();rows=[];stop();dialog?.remove();list.replaceChildren()};
}
