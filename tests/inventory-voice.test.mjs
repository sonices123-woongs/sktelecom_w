import test from 'node:test';
import assert from 'node:assert/strict';
import {parseRequest,resolveModels,regionKey,regionRank,recommendStock,spokenNumber,inferRegions,productFamily} from '../inventory-voice-core.js';
const row=(overrides={})=>({modelName:'SM-S948N',color:'블랙',location:'중앙통신',region:'A 중구',manager:'김담당',serialNo:'SN1',...overrides});
const sample=[row(),row({modelName:'SM-S942N',serialNo:'SN2'}),row({modelName:'SM-S947N',serialNo:'SN3'}),row({modelName:'IP16P-256',serialNo:'SN4'})];
test('Korean spoken request resolves actual S26 Ultra SKU, color, store, quantity and sheet region',()=>{
 const p=parseRequest('갤럭시 에스 이십육 울트라 검정 중앙통신 두 대 부탁해',sample);
 assert.deepEqual(p.models,['SM-S948N']);assert.deepEqual(p.colors,['블랙']);assert.deepEqual(p.locations,['중앙통신']);assert.equal(p.quantity,2);assert.deepEqual(p.regions,['A 중구']);
});
test('base model does not silently select Ultra/Plus and iPhone Pro does not select base',()=>{
 assert.deepEqual(resolveModels('갤럭시 S26 블랙',sample),['SM-S942N']);
 assert.deepEqual(resolveModels('갤럭시 S26 플러스',sample),['SM-S947N']);
 assert.deepEqual(resolveModels('아이폰 16 프로',sample),['IP16P-256']);
 assert.deepEqual(resolveModels('아이폰 16',sample),[]);
 assert.deepEqual(resolveModels('갤럭시 S27',sample),[]);
});
test('capacity suffix does not suppress product identification',()=>assert.deepEqual(resolveModels('S26 울트라 256기가 블랙',sample),['SM-S948N']));
test('SKU variants and broad color terms remain ambiguous for explicit confirmation',()=>{
 const rows=[row({modelName:'SM-S948N-256',color:'스카이블루'}),row({modelName:'SM-S948N-512',color:'라이트블루'})];
 const p=parseRequest('S26 울트라 파란색 중앙통신 세 대',rows);
 assert.equal(p.models.length,2);assert.equal(p.colors.length,2);assert.equal(p.quantity,3);
});
test('unknown dealer requires explicit district; duplicate dealer names do not invent district',()=>{
 assert.deepEqual(parseRequest('S26 울트라 새거래처 두 대',sample).regions,[]);
 assert.deepEqual(inferRegions('중앙통신',[row(),row({region:'A 북구'})]),['A 중구','A 북구']);
 assert.deepEqual(parseRequest('S26 울트라 중구 새거래처 두 대',sample).regions,['A 중구']);
});
test('A is Daegu but unrelated city codes are never treated as Daegu',()=>{
 assert.equal(regionKey('A 중구'),'대구 중구');assert.equal(regionKey('대구광역시 중구'),'대구 중구');
 assert.notEqual(regionKey('B 중구'),regionKey('A 중구'));
 assert.equal(regionRank('A중구','A 서구').tier,1);
 assert.equal(regionRank('A중구','A 군위군').tier,2);
 assert.equal(regionRank('A중구','B 중구').tier,3);
});
test('requested quantity first, then district tiers, at most five distinct holders',()=>{
 const rows=[];let n=0;
 for(const [location,region,count] of [['부족매장','A중구',1],['동일구매장','A 중구',2],['인접매장','A 서구',3],['먼매장','A 군위군',4],['외부매장','B 구미',5],['인접두번째','A 동구',2],['외부두번째','B 경산',6]]){
  for(let i=0;i<count;i++)rows.push(row({location,region,serialNo:'id'+n++}));
 }
 const result=recommendStock(rows,{model:'SM-S948N',region:'A중구',color:'블랙',quantity:2});
 assert.equal(result.places.length,5);assert.equal(result.totalPlaces,7);
 assert.deepEqual(result.places.slice(0,4).map(p=>p.location),['동일구매장','인접매장','인접두번째','먼매장']);
 assert(result.places.every(p=>p.enough));
});
test('partial stock is explicitly marked and exact color/model are respected',()=>{
 const result=recommendStock([row(),row({color:'화이트',serialNo:'2'}),row({modelName:'SM-S942N',serialNo:'3'})],{model:'SM-S948N',region:'A중구',color:'블랙',quantity:3});
 assert.equal(result.totalUnits,1);assert.equal(result.places[0].shortage,2);assert.equal(result.places[0].enough,false);
});
test('duplicate rows do not inflate stock and conflicting serials are excluded',()=>{
 const same=row();assert.equal(recommendStock([same,{...same}],{model:same.modelName,region:same.region}).totalUnits,1);
 const result=recommendStock([same,row({location:'다른곳'})],{model:same.modelName,region:same.region});
 assert.equal(result.totalUnits,0);assert.equal(result.excluded,2);
});
test('unsafe quantities and missing origin are rejected',()=>{
 for(const quantity of [0,-1,1.5,1000,NaN])assert.throws(()=>recommendStock(sample,{model:'SM-S948N',region:'A중구',quantity}));
 assert.throws(()=>recommendStock(sample,{model:'SM-S948N',region:''}));
 assert.equal(spokenNumber('스무'),20);assert.equal(spokenNumber('이십육'),26);
});

test('Daegu after a generation is not parsed as a unit count',()=>{const p=parseRequest('갤럭시 S26 대구 중구 중앙통신',sample);assert.deepEqual(p.models,['SM-S942N']);assert.equal(p.quantityExplicit,false);assert.equal(p.quantity,1)});

test('screenshot request resolves S26 Ultra codes and a unique dealer shorthand',()=>{
 const rows=[row({location:'상창통신'}),row({modelName:'SM-S948NW',location:'서문통신',serialNo:'S2'})];
 const p=parseRequest('상창에 s26 울트라 블랙 2대',rows);
 assert.deepEqual(p.models,['SM-S948N','SM-S948NW']);assert.deepEqual(p.colors,['블랙']);assert.deepEqual(p.locations,['상창통신']);assert.deepEqual(p.regions,['A 중구']);assert.equal(p.quantity,2);
});
test('full SKU resolves its exact suffix and unavailable SKU is not substituted',()=>{
 const rows=[row(),row({modelName:'SM-S948NW',serialNo:'2'})];
 assert.deepEqual(resolveModels('SM-S948NW 블랙',rows),['SM-S948NW']);assert.deepEqual(resolveModels('S948N 블랙',rows),['SM-S948N']);
 assert.deepEqual(resolveModels('S948NX 블랙',rows),[]);
});
test('multiple dealers sharing a short name are left ambiguous',()=>{
 const p=parseRequest('상창에 s26 울트라 블랙 2대',[row({location:'상창통신'}),row({location:'상창모바일',region:'A 서구',serialNo:'2'})]);
 assert.equal(p.locations.length,2);assert.deepEqual(p.regions,[]);
});
test('family search counts all requested codes but excludes the base S26',()=>{
 const rows=[row(),row({modelName:'SM-S948NW',serialNo:'2'}),row({modelName:'SM-S942N',serialNo:'3'})];
 const result=recommendStock(rows,{models:['SM-S948N','SM-S948NW'],region:'A중구',quantity:2});
 assert.equal(result.totalUnits,2);assert.equal(result.places[0].enough,true);assert.deepEqual(result.places[0].codes,['SM-S948N','SM-S948NW']);
});


test('M176 shorthand resolves actual SM-M176 variants without a name dictionary',()=>{
 const rows=[row({modelName:'SM-M176N',location:'성창텔레콤'}),row({modelName:'SM-M176NW',location:'서문통신',serialNo:'2'}),row({modelName:'SM-M175N',serialNo:'3'})];
 const p=parseRequest('성창에 m176 블랙 2대',rows);
 assert.deepEqual(p.models,['SM-M176N','SM-M176NW']);assert.deepEqual(p.locations,['성창텔레콤']);assert.deepEqual(p.colors,['블랙']);assert.equal(p.quantity,2);
 assert.equal(productFamily('SM-M176N'),'M176');assert.equal(productFamily('SM-M176NW'),'M176');
 assert.deepEqual(resolveModels('m176n 블랙',rows),['SM-M176N']);assert.deepEqual(resolveModels('SM-M176NW',rows),['SM-M176NW']);
 assert.deepEqual(resolveModels('M176NX 블랙',rows),[]);assert.deepEqual(resolveModels('M1760 블랙',rows),[]);
});
test('non-S/A/F code prefixes and case are derived from stock, without mixing known named models',()=>{
 for(const code of ['M176','E123','X321','LMV500'])assert.deepEqual(resolveModels(code,[row({modelName:code+'N'})]),[code+'N']);
 assert.equal(productFamily('SM-S948N'),'갤럭시 S26 울트라');
 assert.notEqual(productFamily('IP16P-256'),productFamily('IP16PM-256'));
});
