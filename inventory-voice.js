import {parseRequest,productAliases,inferRegions,recommendStock} from './inventory-voice-core.js?v=20261228-voice2';

export function mountVoiceStock(root){
 const el=(tag,text,className)=>{const n=document.createElement(tag);if(text!==undefined)n.textContent=text;if(className)n.className=className;return n};
 const section=el('details',undefined,'voice-stock'),summary=el('summary','음성으로 재고 찾기');
 summary.append(el('span','구·권역 기준 최대 5곳','voice-subtitle'));section.append(summary);
 const ua=globalThis.navigator?.userAgent||'';
 const androidApp=/Android/i.test(ua)&&(/;\s*wv\b|\bVersion\/4\.0/i.test(ua));
 const iosApp=/iPhone|iPad|iPod/i.test(ua)&&!/Safari\//i.test(ua);
 const inApp=androidApp||iosApp;
 const body=el('div',undefined,'voice-body');section.append(body);root.append(section);
 body.append(el('p','예: “갤럭시 S26 울트라 블랙, ○○통신 두 대”','voice-example'));
 const speech=el('textarea');speech.rows=2;speech.maxLength=500;speech.placeholder='제품명 · 색상 · 거래처 · 수량을 말하거나 입력하세요';speech.setAttribute('aria-label','음성 재고 검색 문장');
 const mic=el('button','말로 입력','voice-mic');mic.type='button';mic.setAttribute('aria-pressed','false');
 const parse=el('button','입력 내용 확인','quiet');parse.type='button';
 const action=el('div',undefined,'voice-actions');action.append(mic,parse);body.append(speech,action);
 const activity=el('div',undefined,'voice-activity');activity.hidden=true;
 const bars=el('div',undefined,'voice-waves');bars.setAttribute('aria-hidden','true');
 for(let i=0;i<5;i++)bars.append(el('span'));
 const activityText=el('div'),activityTitle=el('strong'),activityHint=el('span');activityText.append(activityTitle,activityHint);activity.append(bars,activityText);body.append(activity);
 activity.setAttribute('role','status');activity.setAttribute('aria-live','polite');
 const voiceStatus=el('p','', 'voice-hint');voiceStatus.setAttribute('role','status');voiceStatus.setAttribute('aria-live','polite');body.append(voiceStatus);
 const keyboard=el('button','키보드 마이크로 입력','voice-keyboard');keyboard.type='button';
 keyboard.onclick=()=>{stopVoice();speech.focus();voiceStatus.textContent='키보드의 마이크 버튼을 누르고 말씀한 뒤, 입력 내용 확인을 눌러주세요.'};body.append(keyboard);
 body.append(el('p','별도 AI 구독 없이 사용합니다. 음성은 기기·음성인식 서비스에서 처리될 수 있으며 SKW에는 녹음·검색 문장을 저장하지 않습니다.','voice-note'));
 const form=el('form',undefined,'voice-fields');body.append(form);
 const model=el('select'),color=el('select'),store=el('input'),region=el('select'),quantity=el('input');
 store.type='text';store.maxLength=120;store.placeholder='거래처명 입력';store.autocomplete='off';
 const datalist=el('datalist');datalist.id='voice-stock-locations';store.setAttribute('list',datalist.id);
 quantity.type='number';quantity.min='1';quantity.max='999';quantity.step='1';quantity.value='1';quantity.required=true;
 for(const [title,input] of [['실제 모델코드',model],['색상',color],['요청 거래처',store],['기준 구·권역 (B열)',region],['요청 수량',quantity]]){
  const label=el('label',undefined,title==='실제 모델코드'?'voice-wide':undefined);label.append(el('span',title),input);form.append(label);
 }
 form.append(datalist);const submit=el('button','가까운 권역 재고 추천','voice-submit');submit.type='submit';form.append(submit);
 body.append(el('p','수량 충족 우선 · 같은 구 → 인접 구·군 → 그 외 권역. 같은 순위는 보유 수량순입니다. 실제 이동거리·시간 기준은 아닙니다.','voice-note'));
 const result=el('div',undefined,'voice-results');result.setAttribute('aria-live','polite');body.append(result);
 let rows=[],loading=true,error='',updatedAt=0,dead=false,recognizer=null,timer=null,lastRequest=null;
 const Recognition=globalThis.SpeechRecognition||globalThis.webkitSpeechRecognition;
 if(!Recognition){mic.disabled=true;voiceStatus.textContent=inApp?'현재 앱에서는 버튼으로 직접 음성입력을 지원하지 않아요. 아래 키보드 마이크로 입력을 이용해주세요.':'현재 환경에서는 버튼으로 직접 음성입력을 지원하지 않아요. 키보드 마이크나 직접 입력을 이용해주세요.';}
 function options(select,values,placeholder,chosen=''){
  select.replaceChildren();const empty=el('option',placeholder);empty.value='';select.append(empty);
  for(const value of values){const o=el('option',value);o.value=value;select.append(o)}
  select.value=values.includes(chosen)?chosen:'';
 }
 function updateColors(chosen=color.value){options(color,[...new Set(rows.filter(r=>r.modelName===model.value).map(r=>r.color).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko')),'색상 전체 (선택 가능)',chosen)}
 function invalidate(){lastRequest=null;result.replaceChildren();}
 function fillStoreRegion(){const found=inferRegions(store.value,rows);region.value=found.length===1?found[0]:'';invalidate();if(found.length>1)voiceStatus.textContent='이 거래처명에 여러 권역이 있습니다. 기준 구·권역을 직접 선택해주세요.';else if(!found.length&&store.value.trim())voiceStatus.textContent='현재 재고에서 거래처 권역을 찾지 못했습니다. 기준 구·권역을 직접 선택해주세요.';}
 store.oninput=fillStoreRegion;region.onchange=invalidate;quantity.oninput=invalidate;color.onchange=invalidate;
 model.onchange=()=>{updateColors('');invalidate()};speech.oninput=invalidate;
 function parseSpeech(){
  invalidate();if(loading||error){voiceStatus.textContent=error||'재고 자료를 불러온 뒤 다시 입력해주세요.';return}
  const text=speech.value.trim();if(!text){voiceStatus.textContent='제품명·색상·거래처·수량을 먼저 입력해주세요.';return}
  const p=parseRequest(text,rows);model.value=p.models.length===1?p.models[0]:'';updateColors(p.colors.length===1?p.colors[0]:'');
  store.value=p.locations.length===1?p.locations[0]:'';
  region.value=p.regions.length===1?p.regions[0]:'';quantity.value=Number.isSafeInteger(p.quantity)?p.quantity:1;
  const notices=[];
  if(p.models.length!==1)notices.push(p.models.length?'일치하는 실제 모델이 여러 개라 모델코드를 선택해주세요.':'제품을 확정하지 못했어요. 실제 모델코드를 선택해주세요.');
  if(p.colors.length!==1)notices.push(p.colors.length?'색상이 여러 개와 일치해요. 원하는 색상을 선택해주세요.':'색상을 확인하고 선택해주세요. 현재 색상 전체로 표시돼요.');
  if(!store.value)notices.push('거래처명을 확인해주세요.');
  if(!region.value)notices.push('거래처의 기준 구·권역을 선택해주세요.');
  if(!p.quantityExplicit)notices.push('수량을 듣지 못해 1대로 입력했어요.');
  voiceStatus.textContent=notices.length?notices.join(' '):'입력 내용을 확인한 뒤 재고 추천을 눌러주세요.';
 }
 parse.onclick=parseSpeech;
 function showResults(request){
  result.replaceChildren();if(dead)return;
  if(loading||error){result.append(el('p',error||'재고 자료를 불러오는 중입니다.'));return}
  try{
   const data=recommendStock(rows,request);
   result.append(el('h3',request.store+' 기준 재고 추천'));
   result.append(el('p',request.model+' · '+(request.color||'색상 전체')+' · '+request.quantity+'대 · '+request.region,'voice-hint'));
   result.append(el('p',(updatedAt?'재고 반영 '+new Date(updatedAt).toLocaleString('ko-KR')+' · ':'')+'총 '+data.totalPlaces+'곳 / '+data.totalUnits+'대','voice-note'));
   if(!data.places.length){result.append(el('p','조건에 맞는 재고 보유처가 없습니다. 모델·색상을 확인해주세요.'));return}
   data.places.forEach((place,i)=>{
    const card=el('article',undefined,'voice-place');
    const top=el('div',undefined,'voice-place-top');top.append(el('strong',(i+1)+'. '+place.location),el('span',place.count+'대','voice-count'));card.append(top);
    card.append(el('p',place.region+' · '+place.label));
    card.append(el('p',place.enough?'요청 수량 충족':'요청보다 '+place.shortage+'대 부족',place.enough?'voice-enough':'voice-short'));
    card.append(el('p','색상별 '+place.variants.map(([name,n])=>name+' '+n+'대').join(' · '),'voice-note'));
    if(place.managers.length)card.append(el('p','담당 '+place.managers.join(' · '),'voice-note'));
    result.append(card);
   });
   if(data.excluded)result.append(el('p','보유처·모델·색상이 중복 충돌하는 일련번호 '+data.excluded+'개 행은 수량에서 제외했습니다. 원본 시트를 확인해주세요.','voice-note'));
   result.append(el('p','시트 기준 조회 결과이며 예약·이동 확정이 아닙니다. 이동 전 보유처에 확인해주세요.','voice-note'));
  }catch(e){result.append(el('p',e.message));}
 }
 form.onsubmit=e=>{
  e.preventDefault();if(!store.value.trim()){voiceStatus.textContent='요청 거래처명을 입력해주세요.';store.focus();return}
  const request={model:model.value,color:color.value,store:store.value.trim(),region:region.value,quantity:Number(quantity.value)};
  if(!request.model||!request.region){voiceStatus.textContent='실제 모델코드와 기준 구·권역을 선택해주세요.';return}
  lastRequest=request;showResults(request);
 };
 function setActivity(state,title='',hint=''){
  activity.dataset.state=state;activity.hidden=state==='idle';activityTitle.textContent=title;activityHint.textContent=hint;
  bars.hidden=state!=='listening';
  const active=state==='starting'||state==='listening';
  mic.setAttribute('aria-pressed',String(active));
  mic.textContent=state==='starting'?'연결 중 · 취소':state==='listening'?'듣고 있어요 · 중지':'말로 입력';
 }
 function releaseVoice(){
  const previous=recognizer;recognizer=null;clearTimeout(timer);timer=null;
  if(previous){try{previous.abort()}catch{}}
 }
 function stopVoice(){releaseVoice();setActivity('idle');}
 function permissionMessage(){
  if(androidApp)return '휴대폰 설정 → 애플리케이션 → SKW → 권한에서 마이크를 확인해주세요. 마이크 항목이 없거나 허용해도 안 되면 앱의 음성 연결 지원을 확인해야 해요. 지금은 키보드 마이크로 입력할 수 있어요.';
  if(iosApp)return '휴대폰 설정 → 앱 → SKW에서 마이크 권한을 확인해주세요. 마이크 항목이 없거나 허용해도 안 되면 키보드 마이크로 입력해주세요.';
  return '마이크 접근이 허용되지 않았어요. 웹에서는 주소 옆 사이트 설정에서, 앱에서는 휴대폰 설정 → 애플리케이션 → SKW → 권한에서 마이크를 확인해주세요. 권한 항목이 없거나 계속 안 되면 키보드 마이크로 입력해주세요.';
 }
 mic.onclick=()=>{
  if(!Recognition||dead)return;
  if(recognizer){stopVoice();voiceStatus.textContent='음성입력을 중지했어요. 입력된 내용은 그대로 확인할 수 있어요.';return}
  let r;try{r=new Recognition()}catch{setActivity('error','음성입력을 시작하지 못했어요','키보드 마이크로도 입력할 수 있어요.');voiceStatus.textContent='현재 환경에서 직접 음성입력을 시작할 수 없어요. 키보드 마이크로 입력해주세요.';return}
  recognizer=r;r.lang='ko-KR';r.continuous=false;r.interimResults=true;r.maxAlternatives=1;
  let committed='',heard=false;invalidate();setActivity('starting','마이크 연결 중…','권한 요청이 뜨면 마이크 사용을 허용해주세요.');voiceStatus.textContent='마이크가 연결되면 듣기 표시가 나타납니다.';
  const listening=()=>{if(dead||recognizer!==r)return;setActivity('listening','듣고 있어요','제품명 · 색상 · 거래처 · 수량을 말씀해주세요.');voiceStatus.textContent='말로 입력 버튼을 다시 누르면 중지할 수 있어요.';};
  r.onstart=listening;r.onaudiostart=listening;
  r.onspeechstart=()=>{if(dead||recognizer!==r)return;setActivity('listening','음성을 인식하고 있어요','말씀하신 내용이 입력창에 표시됩니다.');};
  r.onresult=event=>{
   if(dead||recognizer!==r)return;
   let interim='';for(let i=event.resultIndex;i<event.results.length;i++){const text=event.results[i][0]?.transcript||'';if(event.results[i].isFinal)committed+=' '+text;else interim+=' '+text;}
   heard=heard||!!(committed+interim).trim();speech.value=(committed+' '+interim).trim().slice(0,500);
   setActivity('listening','음성을 인식하고 있어요','입력창에 표시되는 내용을 확인해주세요.');
   if(committed.trim())parseSpeech();
  };
  r.onerror=event=>{
   if(dead||recognizer!==r)return;
   const message={
    'not-allowed':permissionMessage(),
    'service-not-allowed':inApp?'현재 앱에서 음성인식 서비스를 연결하지 못했어요. 아래 키보드 마이크로 입력을 이용해주세요.':'음성인식 서비스를 사용할 수 없어요. 키보드 마이크나 직접 입력을 이용해주세요.',
    'audio-capture':'마이크를 찾을 수 없어요. 다른 앱이 사용 중인지 또는 마이크 연결 상태를 확인해주세요.',
    'no-speech':'음성을 듣지 못했어요. 다시 말하거나 키보드 마이크로 입력해주세요.',
    'network':'음성인식 연결이 불안정해요. 인터넷 연결을 확인하거나 키보드 마이크로 입력해주세요.'
   }[event.error]||'음성입력이 중단됐어요. 다시 시도하거나 키보드 마이크로 입력해주세요.';
   releaseVoice();setActivity('error',event.error==='not-allowed'?'마이크를 사용할 수 없어요':'음성입력이 중단됐어요','아래 안내를 확인해주세요.');voiceStatus.textContent=message;
  };
  r.onend=()=>{
   if(dead||recognizer!==r)return;recognizer=null;clearTimeout(timer);timer=null;
   setActivity('done',heard?'음성입력 완료':'음성입력이 끝났어요',heard?'입력 내용을 확인한 뒤 재고 추천을 눌러주세요.':'말로 입력을 눌러 다시 시도할 수 있어요.');
   if(!heard)voiceStatus.textContent='인식된 음성이 없어요. 다시 말하거나 키보드 마이크로 입력해주세요.';
  };
  try{r.start();if(recognizer===r)timer=setTimeout(()=>{if(recognizer!==r)return;releaseVoice();setActivity('done','음성입력을 마쳤어요','입력된 내용을 확인하거나 다시 말해주세요.');},30000)}
  catch{releaseVoice();setActivity('error','음성입력을 시작하지 못했어요','키보드 마이크로도 입력할 수 있어요.');voiceStatus.textContent='키보드 마이크로 입력을 이용해주세요.';}
 };
 const visibility=()=>{if(document.hidden)stopVoice()};document.addEventListener('visibilitychange',visibility);
 const closePanel=()=>{if(!section.open)stopVoice()};section.addEventListener('toggle',closePanel);
 return {
  update(nextRows,meta={}){
   if(dead)return;rows=nextRows;loading=!!meta.loading;error=meta.error||'';updatedAt=meta.updatedAt||0;
   const chosenModel=model.value,chosenColor=color.value,chosenRegion=region.value;
   options(model,[...new Set(rows.map(r=>String(r.modelName||'')).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko',{numeric:true})),'모델코드 선택',chosenModel);
   // Human product names help users confirm speech-to-code conversion.
   for(const o of model.options){if(o.value){const label=productAliases(o.value).find(x=>x!==o.value);if(label)o.textContent=o.value+' · '+label;}}
   updateColors(chosenColor);options(region,[...new Set(rows.map(r=>String(r.region||'')).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko')),'구·권역 선택',chosenRegion);
   datalist.replaceChildren();for(const name of [...new Set(rows.map(r=>r.location).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'ko'))){const o=el('option');o.value=name;datalist.append(o)}
   submit.disabled=loading||!!error;parse.disabled=loading||!!error;
   if(error){stopVoice();lastRequest=null;result.replaceChildren(el('p',error));}
   else if(lastRequest)showResults(lastRequest);
  },
  destroy(){dead=true;stopVoice();recognizer=null;document.removeEventListener('visibilitychange',visibility);section.removeEventListener('toggle',closePanel);rows=[];lastRequest=null;section.remove()}
 };
}
