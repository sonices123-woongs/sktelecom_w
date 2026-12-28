// Deterministic search over the inventory already authorized for this user.
// No AI API, geocoder, additional database read, or microphone access.
export const normalize = value => String(value ?? '').normalize('NFKC').toLowerCase().replace(/[^a-z0-9가-힣]/g, '');
const koNumbers = {'한':1,'하나':1,'일':1,'두':2,'둘':2,'이':2,'세':3,'셋':3,'삼':3,'네':4,'넷':4,'사':4,'다섯':5,'오':5,'여섯':6,'육':6,'일곱':7,'칠':7,'여덟':8,'팔':8,'아홉':9,'구':9,'열':10,'십':10,'스물':20,'스무':20};
export function spokenNumber(value) {
 const text=String(value).replace(/\s/g,'');
 if(/^\d+$/.test(text))return Number(text);
 if(Object.hasOwn(koNumbers,text))return koNumbers[text];
 if(/^[일이삼사오육칠팔구]?십[일이삼사오육칠팔구]?$/.test(text)) {
  const [t,u]=text.split('십');return (t?koNumbers[t]:1)*10+(u?koNumbers[u]:0);
 }
 return NaN;
}
function speechText(value) {
 return String(value??'').normalize('NFKC').toLowerCase()
  .replace(/프로\s*맥스/g,'promax').replace(/pro\s*max/g,'promax')
  .replace(/갤럭시|galaxy/g,'galaxy').replace(/아이폰/g,'iphone')
  .replace(/울트라/g,'ultra').replace(/플러스|\+/g,'plus').replace(/프로/g,'pro')
  .replace(/폴드/g,'fold').replace(/플립/g,'flip').replace(/제트/g,'z')
  .replace(/에스/g,'s').replace(/에이/g,'a')
  .replace(/([sa]|iphone|fold|flip)\s*([일이삼사오육칠팔구]?십[일이삼사오육칠팔구]?|열|스물)(?=\s|ultra|plus|pro|$)/g,(_,p,n)=>p+spokenNumber(n));
}
const samsung = {
 S901:'S22',S906:'S22 플러스',S908:'S22 울트라',S911:'S23',S916:'S23 플러스',S918:'S23 울트라',
 S921:'S24',S926:'S24 플러스',S928:'S24 울트라',S931:'S25',S936:'S25 플러스',S938:'S25 울트라',
 S942:'S26',S947:'S26 플러스',S948:'S26 울트라',
 F926:'Z 폴드3',F936:'Z 폴드4',F946:'Z 폴드5',F956:'Z 폴드6',F966:'Z 폴드7',
 F711:'Z 플립3',F721:'Z 플립4',F731:'Z 플립5',F741:'Z 플립6',F766:'Z 플립7',
 A155:'A15',A165:'A16 LTE',A166:'A16 5G',A175:'A17 LTE',A176:'A17 5G',A185:'A18 LTE'
};
export function productAliases(model) {
 const text=String(model??''),code=text.toUpperCase().match(/(?:SM-)?([SAF]\d{3})/);
 const aliases=[text];
 if(code&&samsung[code[1]]) {
  const label=samsung[code[1]];aliases.push('갤럭시 '+label,label,label.replace(/^Z /,''));
 }
 const ip=text.toUpperCase().match(/^(?:IP|IPHONE)[- ]?(\d{2})(PM|PL|PLUS|P|E|AIR)?(?=\d|[-_ /]|$)/);
 if(ip){const variant={PM:'프로맥스',PL:'플러스',PLUS:'플러스',P:'프로',E:'e',AIR:'에어'}[ip[2]]||'';aliases.push('아이폰 '+ip[1]+' '+variant);}
 return [...new Set(aliases)];
}
function compactModelCode(model){return normalize(model).replace(/^sm(?=[a-z]\d)/,'')}
function modelCodeBase(model){return compactModelCode(model).match(/^([a-z]{1,5}\d{3,4})(?!\d)/)?.[1]||''}
export function productFamily(model){return productAliases(model).find(alias=>alias!==model)||modelCodeBase(model).toUpperCase()||String(model||'')}
const speechKey=value=>normalize(speechText(value)).replace(/galaxy/g,'');
export function resolveModels(text,rows) {
 const modelText=String(text??'').replace(/(?:^|\s)(?:64|128|256|512)\s*(?:기가|gb|g)?(?=\s|$)/gi,' ');
 const q=speechKey(modelText),models=[...new Set(rows.map(r=>String(r.modelName||'')).filter(Boolean))];
 const explicitCode=modelText.match(/(?:^|[^a-z0-9])(?:sm[\s-]*)?([a-z]{1,5}\d{3,4}[a-z][a-z0-9_-]*)(?=\s|[가-힣,.!?]|$)/i);
 if(explicitCode){const requested=normalize(explicitCode[1]);return models.filter(m=>compactModelCode(m)===requested).sort();}
 const candidates=[];
 for(const model of models){
  const aliases=[...productAliases(model),...rows.filter(r=>r.modelName===model).flatMap(r=>[r.productName,r.modelLabel].filter(Boolean))];
  let score=0;
  for(const alias of aliases){
   const key=speechKey(alias);if(key.length<2)continue;
   const index=q.indexOf(key);if(index<0)continue;
   const tail=q.slice(index+key.length);
   // A base model must not absorb Plus/Ultra/Pro/FE or a longer generation.
   if(/^(?:\d|ultra|plus|pro|fe|air|e\d)/.test(tail)&&!normalize(model).includes(key))continue;
   score=Math.max(score,key.length);
  }
  // Match code families present in actual inventory, including M176 and other prefixes.
  const code=modelCodeBase(model);
  if(code&&q.includes(code)&&!/\d/.test(q[q.indexOf(code)+code.length]||''))score=Math.max(score,code.length+10);
  if(score)candidates.push({model,score});
 }
 if(!candidates.length)return [];
 const max=Math.max(...candidates.map(c=>c.score));
 return candidates.filter(c=>c.score===max).map(c=>c.model).sort((a,b)=>a.localeCompare(b,'ko',{numeric:true}));
}
const colorAliases={
 '블랙':['black','검정','검은색','검정색','흑색'], '화이트':['white','하양','하얀색','흰색'],
 '블루':['blue','파랑','파란색','청색'], '실버':['silver','은색'], '그레이':['gray','grey','회색'],
 '레드':['red','빨강','빨간색'], '핑크':['pink','분홍','분홍색'], '그린':['green','초록','초록색'],
 '퍼플':['purple','보라','보라색'], '골드':['gold','금색'], '네이비':['navy','남색'], '오렌지':['orange','주황','주황색']
};
export function resolveColors(text,rows) {
 const q=normalize(text),colors=[...new Set(rows.map(r=>String(r.color||'')).filter(Boolean))];
 const direct=colors.filter(c=>q.includes(normalize(c))).sort((a,b)=>b.length-a.length);
 if(direct.length)return direct.filter(c=>normalize(c).length===normalize(direct[0]).length);
 const families=Object.entries(colorAliases).filter(([name,aliases])=>[name,...aliases].some(a=>q.includes(normalize(a))));
 return colors.filter(c=>families.some(([name,aliases])=>[name,...aliases].some(a=>normalize(c).includes(normalize(a)))));
}
// Only A is interpreted as Daegu, as defined by the user's level-3 organization data.
const daeguDistricts=['중구','동구','서구','남구','북구','수성구','달서구','달성군','군위군'];
export function regionKey(value){
 const raw=String(value??'').trim(),key=normalize(raw);
 const district=daeguDistricts.find(d=>key.endsWith(d));
 if(district&&(/^(?:a|대구)/.test(key)||key===district))return '대구 '+district;
 return key;
}
// District adjacency, not driving distance. Ties use stock count and name.
const near={
 '중구':['동구','서구','남구','북구','수성구','달서구'],
 '동구':['중구','북구','수성구','군위군'],
 '서구':['중구','북구','달서구'],
 '남구':['중구','수성구','달서구'],
 '북구':['중구','동구','서구'],
 '수성구':['중구','동구','남구','달성군'],
 '달서구':['중구','서구','남구','달성군'],
 '달성군':['달서구','수성구'],
 '군위군':['동구']
};
export function regionRank(origin,destination){
 const a=regionKey(origin),b=regionKey(destination);
 if(!a||!b)return {tier:4,label:'지역 미확인'};
 if(a===b)return {tier:0,label:'같은 구·권역'};
 if(a.startsWith('대구 ')&&b.startsWith('대구 ')){
  if(near[a.slice(3)]?.includes(b.slice(3)))return {tier:1,label:'인접 구·군'};
  return {tier:2,label:'대구 내 다른 구·군'};
 }
 return {tier:3,label:'그 외 권역 · 거리 미계산'};
}
function dealerAliases(name){
 const full=normalize(name),short=full.replace(/^(?:주식회사|유한회사|주)/,'').replace(/(?:텔레콤|모바일|휴대폰|통신)$/,'');
 return [...new Set([full,short])].filter(a=>a.length>=2);
}
export function resolveLocations(text,rows){
 const q=normalize(text),names=[...new Set(rows.map(r=>String(r.location||'')).filter(Boolean))];
 const hits=names.map(name=>({name,score:Math.max(0,...dealerAliases(name).filter(a=>q.includes(a)).map(a=>a.length+(a===normalize(name)?1000:0)))})).filter(x=>x.score>0);
 if(!hits.length)return [];
 const best=Math.max(...hits.map(x=>x.score));return hits.filter(x=>x.score===best).map(x=>x.name);
}
export function inferRegions(location,rows){
 const q=normalize(location);if(!q)return [];
 return [...new Set(rows.filter(r=>normalize(r.location)===q).map(r=>String(r.region||'')).filter(Boolean))];
}
export function parseRequest(text,rows){
 const locations=resolveLocations(text,rows);
 let rest=String(text??'');if(locations.length===1)rest=rest.replaceAll(locations[0],' ');
 const quantityMatch=rest.match(/(\d+|[일이삼사오육칠팔구]?십[일이삼사오육칠팔구]?|스무|스물|한|하나|두|둘|세|셋|네|넷|다섯|여섯|일곱|여덟|아홉|열)\s*(?:대|개)(?=\s|[,.!?]|$|만|요|가|를|는|씩|정도|필요|부탁|찾아|있|재고)/);
 const quantity=quantityMatch?spokenNumber(quantityMatch[1]):1;
 const modelText=quantityMatch?rest.replace(quantityMatch[0],' '):rest;
 const models=resolveModels(modelText,rows);
 const scoped=models.length?rows.filter(r=>models.includes(r.modelName)):rows;
 const colors=resolveColors(modelText,scoped);
 const regions=[...new Set(rows.map(r=>String(r.region||'')).filter(Boolean))];
 const explicit=regions.filter(r=>normalize(modelText).includes(normalize(r))||normalize(modelText).includes(normalize(regionKey(r))));
 const district=daeguDistricts.find(d=>normalize(modelText).includes(d));
 const regionMatches=locations.length===1?inferRegions(locations[0],rows):[];
 return {models,colors,locations,quantity,quantityExplicit:!!quantityMatch,
  regions:explicit.length?explicit:district?regions.filter(r=>regionKey(r)==='대구 '+district):regionMatches};
}
export function recommendStock(rows,{model,models,color='',region,quantity=1}){
 const requestedModels=new Set(Array.isArray(models)&&models.length?models:model?[model]:[]);
 if(!requestedModels.size||!region)throw new Error('모델과 기준 구·권역을 선택해주세요.');
 if(!Number.isSafeInteger(quantity)||quantity<1||quantity>999)throw new Error('수량은 1~999대로 입력해주세요.');
 // Same serial at two locations is not safely allocatable; do not count it twice.
 const serialPlaces=new Map();
 const matching=rows.filter(r=>requestedModels.has(r.modelName)&&(!color||r.color===color)&&r.location);
 for(const r of rows){const sn=normalize(r.serialNo);if(!sn)continue;
  const identity=JSON.stringify([r.modelName,r.color,regionKey(r.region),normalize(r.location)]);
  if(!serialPlaces.has(sn))serialPlaces.set(sn,new Set());serialPlaces.get(sn).add(identity);
 }
 const groups=new Map(),seen=new Set();let excluded=0;
 for(const r of matching){
  const sn=normalize(r.serialNo);if(sn&&serialPlaces.get(sn)?.size>1){excluded++;continue}
  if(sn&&seen.has(sn))continue;if(sn)seen.add(sn);
  const key=JSON.stringify([regionKey(r.region),normalize(r.location)]);
  if(!groups.has(key))groups.set(key,{location:r.location,region:r.region,count:0,managers:new Set(),variants:new Map(),codes:new Set(),...regionRank(region,r.region)});
  const g=groups.get(key);g.count++;g.codes.add(r.modelName);if(r.manager)g.managers.add(r.manager);
  const variant=r.color||'색상 미등록';g.variants.set(variant,(g.variants.get(variant)||0)+1);
 }
 const places=[...groups.values()].map(g=>({...g,enough:g.count>=quantity,shortage:Math.max(0,quantity-g.count),managers:[...g.managers].sort(),variants:[...g.variants],codes:[...g.codes].sort()}))
  .sort((a,b)=>Number(b.enough)-Number(a.enough)||a.tier-b.tier||b.count-a.count||a.location.localeCompare(b.location,'ko'));
 return {places:places.slice(0,5),totalPlaces:places.length,totalUnits:places.reduce((n,p)=>n+p.count,0),excluded};
}
