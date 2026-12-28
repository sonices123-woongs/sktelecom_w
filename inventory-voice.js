import {parseRequest,productAliases,productFamily,inferRegions,recommendStock} from './inventory-voice-core.js?v=20261228-text1';

// Text-only request search. It shares only the inventory already authorized by mountInventory.
export function mountStockRequest(root){
 const el=(tag,text,className)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(className)n.className=className;return n};
 const section=el('details',undefined,'voice-stock'),summary=el('summary','문장으로 재고 찾기');
 summary.append(el('span','구·권역 기준 최대 5곳','voice-subtitle'));section.append(summary);
 const body=el('div',undefined,'voice-body');section.append(body);root.append(section);
 body.append(el('p','예: “상창에 S26 울트라 블랙 2대”','voice-example'));
 const input=el('textarea');input.rows=2;input.maxLength=500;input.placeholder='제품명 · 색상 · 거래처 · 수량을 입력하세요';input.setAttribute('aria-label','재고 요청 문장');
 const parse=el('button','입력 내용 확인','quiet');parse.type='button';
 const action=el('div',undefined,'voice-actions');action.append(parse);body.append(input,action);
 const status=el('p','문장을 입력하면 제품·색상·거래처·수량을 자동으로 채워요.','voice-hint');status.setAttribute('role','status');status.setAttribute('aria-live','polite');body.append(status);
 const form=el('form',undefined,'voice-fields');body.append(form);
 const model=el('select'),color=el('select'),store=el('input'),region=el('select'),quantity=el('input');
 store.type='text';store.maxLength=120;store.placeholder='거래처명 입력';store.autocomplete='off';
 const datalist=el('datalist');datalist.id='stock-request-locations';store.setAttribute('list',datalist.id);
 quantity.type='number';quantity.min='1';quantity.max='999';quantity.step='1';quantity.value='1';quantity.required=true;
 for(const [title,field] of [['제품 / 실제 모델코드',model],['색상',color],['요청 거래처',store],['기준 구·권역 (B열)',region],['요청 수량',quantity]]){
  field.setAttribute('aria-label',title);const label=el('label',undefined,title==='제품 / 실제 모델코드'?'voice-wide':undefined);label.append(el('span',title),field);form.append(label);
 }
 form.append(datalist);const submit=el('button','가까운 권역 재고 추천','voice-submit');submit.type='submit';form.append(submit);
 body.append(el('p','수량 충족 우선 · 같은 구 → 인접 구·군 → 그 외 권역. 같은 순위는 보유 수량순입니다. 실제 이동거리·시간 기준은 아닙니다.','voice-note'));
 const result=el('div',undefined,'voice-results');result.setAttribute('aria-live','polite');body.append(result);
 let rows=[],loading=true,error='',updatedAt=0,dead=false,lastRequest=null,parseTimer=null,modelChoices=new Map(),parsed=false;
 const chosenModels=()=>modelChoices.get(model.value)||[];
 function options(select,values,placeholder,chosen=''){
  select.replaceChildren();const empty=el('option',placeholder);empty.value='';select.append(empty);
  for(const value of values){const option=el('option',value);option.value=value;select.append(option)}
  select.value=values.includes(chosen)?chosen:'';
 }
 function modelOptions(chosen=model.value){
  const codes=[...new Set(rows.map(r=>String(r.modelName||'')).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko',{numeric:true}));
  modelChoices=new Map();model.replaceChildren();const placeholder=el('option','제품 / 모델코드 선택');placeholder.value='';model.append(placeholder);
  const families=new Map();for(const code of codes){const family=productFamily(code);if(!families.has(family))families.set(family,[]);families.get(family).push(code)}
  for(const [family,codes] of families){
   if(codes.length>1){const key='family:'+family;modelChoices.set(key,codes);const option=el('option',family+' · 세부코드 전체 ('+codes.length+'종)');option.value=key;model.append(option)}
   for(const code of codes){modelChoices.set(code,[code]);const label=productAliases(code).find(x=>x!==code);const option=el('option',code+(label?' · '+label:''));option.value=code;model.append(option)}
  }
  model.value=modelChoices.has(chosen)?chosen:'';
 }
 function updateColors(chosen=color.value){const codes=chosenModels();options(color,[...new Set(rows.filter(r=>codes.includes(r.modelName)).map(r=>r.color).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko')),'색상 전체 (선택 가능)',chosen)}
 function invalidate(){lastRequest=null;result.replaceChildren();}
 function cancelPending(){clearTimeout(parseTimer);parseTimer=null;}
 function manualChange(){cancelPending();parsed=true;invalidate();}
 function fillStoreRegion(){
  const matches=rows.some(r=>String(r.location||'')===store.value)?[store.value]:parseRequest(store.value,rows).locations;
  const found=matches.length===1?inferRegions(matches[0],rows):[];
  region.value=found.length===1?found[0]:'';manualChange();
  if(found.length>1)status.textContent='이 거래처명에 여러 권역이 있습니다. 기준 구·권역을 선택해주세요.';
  else if(!found.length&&store.value.trim())status.textContent='거래처의 권역을 확정하지 못했습니다. 기준 구·권역을 직접 선택해주세요.';
 }
 store.oninput=fillStoreRegion;region.onchange=manualChange;quantity.oninput=manualChange;color.onchange=manualChange;
 model.onchange=()=>{updateColors('');manualChange()};
 function parseInput(){
  cancelPending();invalidate();if(loading||error){status.textContent=error||'재고 자료를 불러온 뒤 다시 입력해주세요.';return}
  const text=input.value.trim();if(!text){model.value='';updateColors('');store.value='';region.value='';quantity.value='1';parsed=false;status.textContent='문장을 입력하면 제품·색상·거래처·수량을 자동으로 채워요.';return}
  const p=parseRequest(text,rows);parsed=true;
  const families=[...new Set(p.models.map(productFamily))];
  model.value=p.models.length===1?p.models[0]:p.models.length>1&&families.length===1?'family:'+families[0]:'';
  updateColors(p.colors.length===1?p.colors[0]:'');
  store.value=p.locations.length===1?p.locations[0]:'';
  region.value=p.regions.length===1?p.regions[0]:'';quantity.value=Number.isSafeInteger(p.quantity)?p.quantity:1;
  const notices=[];
  if(p.models.length===1)notices.push('모델 '+p.models[0]);
  else if(p.models.length>1&&families.length===1)notices.push(families[0]+' 인식 · 세부코드 '+p.models.length+'종 전체 검색. 용량·코드가 정해져 있으면 하나를 선택해주세요.');
  else if(p.models.length>1)notices.push('여러 제품과 일치해요. 제품 / 모델코드를 선택해주세요.');
  else notices.push('해당 제품과 일치하는 재고 코드를 찾지 못했어요. 제품 / 모델코드에서 확인해주세요.');
  if(p.colors.length!==1)notices.push(p.colors.length?'색상이 여러 개와 일치해요. 색상을 선택해주세요.':'색상은 현재 전체입니다. 원하는 색상을 확인해주세요.');
  if(!store.value)notices.push(p.locations.length>1?'거래처명이 여러 곳과 일치해요. 거래처를 선택해주세요.':'거래처명을 확인해주세요.');
  if(!region.value)notices.push('거래처의 기준 구·권역을 선택해주세요.');
  if(!p.quantityExplicit)notices.push('수량은 1대로 입력했어요.');
  status.textContent=notices.join(' ');
 }
 parse.onclick=parseInput;
 input.oninput=()=>{parsed=false;invalidate();cancelPending();parseTimer=setTimeout(()=>{if(!dead)parseInput()},250)};
 function showResults(request){
  result.replaceChildren();if(dead)return;
  if(loading||error){result.append(el('p',error||'재고 자료를 불러오는 중입니다.'));return}
  try{
   const data=recommendStock(rows,request);
   result.append(el('h3',request.store+' 기준 재고 추천'));
   result.append(el('p',request.label+' · '+(request.color||'색상 전체')+' · '+request.quantity+'대 · '+request.region,'voice-hint'));
   if(request.models.length>1)result.append(el('p','세부코드·용량 전체: '+request.models.join(' · '),'voice-note'));
   result.append(el('p',(updatedAt?'재고 반영 '+new Date(updatedAt).toLocaleString('ko-KR')+' · ':'')+'총 '+data.totalPlaces+'곳 / '+data.totalUnits+'대','voice-note'));
   if(!data.places.length){result.append(el('p','조건에 맞는 재고 보유처가 없습니다. 모델·색상을 확인해주세요.'));return}
   data.places.forEach((place,i)=>{
    const card=el('article',undefined,'voice-place');const top=el('div',undefined,'voice-place-top');top.append(el('strong',(i+1)+'. '+place.location),el('span',place.count+'대','voice-count'));card.append(top);
    card.append(el('p',place.region+' · '+place.label));card.append(el('p',place.enough?'요청 수량 충족':'요청보다 '+place.shortage+'대 부족',place.enough?'voice-enough':'voice-short'));
    card.append(el('p','색상별 '+place.variants.map(([name,n])=>name+' '+n+'대').join(' · '),'voice-note'));
    if(request.models.length>1)card.append(el('p','실제 코드 '+place.codes.join(' · '),'voice-note'));
    if(place.managers.length)card.append(el('p','담당 '+place.managers.join(' · '),'voice-note'));result.append(card);
   });
   if(data.excluded)result.append(el('p','보유처·모델·색상이 중복 충돌하는 일련번호 '+data.excluded+'개 행은 수량에서 제외했습니다. 원본 시트를 확인해주세요.','voice-note'));
   result.append(el('p','시트 기준 조회 결과이며 예약·이동 확정이 아닙니다. 이동 전 보유처에 확인해주세요.','voice-note'));
  }catch(e){result.append(el('p',e.message));}
 }
 form.onsubmit=e=>{
  e.preventDefault();if(parseTimer){clearTimeout(parseTimer);parseTimer=null;if(!parsed)parseInput()}
  if(!store.value.trim()){status.textContent='요청 거래처명을 입력해주세요.';store.focus();return}
  const models=chosenModels(),label=models.length>1?productFamily(models[0]):models[0];
  const request={models,label,color:color.value,store:store.value.trim(),region:region.value,quantity:Number(quantity.value)};
  if(!models.length||!request.region){status.textContent='제품 / 모델코드와 기준 구·권역을 선택해주세요.';return}
  lastRequest=request;showResults(request);
 };
 return {
  update(nextRows,meta={}){
   if(dead)return;rows=nextRows;loading=!!meta.loading;error=meta.error||'';updatedAt=meta.updatedAt||0;
   const chosenModel=model.value,chosenColor=color.value,chosenRegion=region.value;
   modelOptions(chosenModel);updateColors(chosenColor);options(region,[...new Set(rows.map(r=>String(r.region||'')).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko')),'구·권역 선택',chosenRegion);
   datalist.replaceChildren();for(const name of [...new Set(rows.map(r=>r.location).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko'))){const option=el('option');option.value=name;datalist.append(option)}
   submit.disabled=loading||!!error;parse.disabled=loading||!!error;
   if(error){clearTimeout(parseTimer);lastRequest=null;result.replaceChildren(el('p',error));}
   else if(lastRequest)showResults(lastRequest);
   else if(input.value.trim()&&!parsed&&!loading)parseInput();
  },
  destroy(){dead=true;clearTimeout(parseTimer);rows=[];lastRequest=null;modelChoices.clear();section.remove()}
 };
}
