// Rules shared by inventory lists and same-store multi-model search.
const normalize=value=>String(value??'').normalize('NFKC').toLowerCase().replace(/[\s_-]/g,'');
const selected=(values,value)=>!values?.length||values.includes(value);
export function isDemoPhone(item){return String(item?.note??'').normalize('NFKC').replace(/[\s\u200B-\u200D\uFEFF]+/g,'').includes('시연')}
export function modelStockMatch(item,query){const q=normalize(query);return q.length>=3&&(normalize(item.modelName).includes(q)||(/^\d+$/.test(q)&&String(item.modelName||'').replace(/\D/g,'').includes(q)))}
function criterionMatch(item,criterion){return modelStockMatch(item,criterion.search)&&selected(criterion.color,item.color)&&selected(criterion.capacity,item.capacity)}
// Each condition needs one distinct physical unit. This also handles overlapping queries.
function allocateDistinct(matches){
 const owners=new Map();
 function assign(condition,seen){
  for(const unit of matches[condition]){
   if(seen.has(unit.id))continue;seen.add(unit.id);
   if(!owners.has(unit.id)||assign(owners.get(unit.id),seen)){owners.set(unit.id,condition);return true}
  }
  return false;
 }
 return matches.every((_,index)=>assign(index,new Set()));
}
export function findCommonStock(rows,criteria,scope={}){
 if(criteria.length<2||criteria.length>5)throw new Error('추가재고 검색은 2~5개 조건을 입력해주세요.');
 if(criteria.some(c=>normalize(c.search).length<3))throw new Error('각 모델명을 3자 이상 입력해주세요.');
 const stores=new Map();
 rows.forEach((row,index)=>{
  if(isDemoPhone(row)||!String(row.location||'').trim()||!selected(scope.manager,row.manager)||!selected(scope.region,row.region))return;
  if(!criteria.some(c=>criterionMatch(row,c)))return;
  // Region is part of the identity: same-named shops in different districts must not join.
  const key=JSON.stringify([normalize(row.region),normalize(row.location)]);
  if(!stores.has(key))stores.set(key,{location:row.location,region:row.region||'',managers:new Set(),units:new Map()});
  const store=stores.get(key),serial=String(row.serialNo||'').trim().toLowerCase();
  const id=serial?'sn:'+normalize(row.modelName)+':'+serial:'row:'+index;
  if(!store.units.has(id))store.units.set(id,{id,item:row});
  if(row.manager)store.managers.add(row.manager);
 });
 const found=[];
 for(const store of stores.values()){
  const matches=criteria.map(c=>[...store.units.values()].filter(unit=>criterionMatch(unit.item,c)));
  if(!allocateDistinct(matches))continue;
  found.push({location:store.location,region:store.region,managers:[...store.managers].sort((a,b)=>a.localeCompare(b,'ko')),matches:matches.map(units=>units.map(unit=>unit.item))});
 }
 return found.sort((a,b)=>a.region.localeCompare(b.region,'ko')||a.location.localeCompare(b.location,'ko'));
}
