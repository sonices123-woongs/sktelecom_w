import test from 'node:test';
import assert from 'node:assert/strict';
import {isDemoPhone,findCommonStock,modelStockMatch} from '../inventory-common-stock.js';
let sn=0;
const row=(model,location='두모델매장',color='블랙',extra={})=>({modelName:'SM-'+model+'N',location,color,manager:'담당',region:'A 중구',serialNo:String(++sn),capacity:'기본용량',note:'',...extra});
const criteria=[{search:'A185',color:['블랙']},{search:'M176',color:['블랙']}];
test('any 시연 substring, including spacing and invisible separators, is excluded',()=>{
 for(const note of ['시연','매장 시연 재고','시연폰','시연용','시 연','시\u200b연'])assert(isDemoPhone({note}),note);
 for(const note of ['',null,undefined,'일반 재고','판매용'])assert.equal(isDemoPhone({note}),false);
});
test('AND search returns only holders with both black models',()=>{
 const rows=[row('A185'),row('M176'),row('A185','하나만'),row('M176','다른색','화이트'),row('A185','다른색')];
 const found=findCommonStock(rows,criteria);assert.deepEqual(found.map(s=>s.location),['두모델매장']);assert.deepEqual(found[0].matches.map(x=>x.length),[1,1]);
});
test('each condition has independent color and capacity',()=>{
 const rows=[row('A185'),row('M176','두모델매장','화이트',{capacity:'256G'})];
 assert.equal(findCommonStock(rows,criteria).length,0);
 assert.equal(findCommonStock(rows,[criteria[0],{search:'M176',color:['화이트']}]).length,1);
 assert.equal(findCommonStock(rows,[{...criteria[0],capacity:['512G']},{search:'M176',color:['화이트']}]).length,0);
});
test('same-named shops in different regions never join',()=>{
 const rows=[row('A185','같은이름','블랙',{region:'A 중구'}),row('M176','같은이름','블랙',{region:'A 서구'})];assert.equal(findCommonStock(rows,criteria).length,0);
});
test('region and manager scope apply to every requested model',()=>{
 const rows=[row('A185'),row('M176','두모델매장','블랙',{manager:'다른담당'})];
 assert.equal(findCommonStock(rows,criteria).length,1);
 assert.equal(findCommonStock(rows,criteria,{manager:['담당']}).length,0);
 assert.equal(findCommonStock(rows,criteria,{region:['A 서구']}).length,0);
});
test('demo stock cannot qualify a store and duplicate serials cannot meet two conditions',()=>{
 assert.equal(findCommonStock([row('A185'),row('M176','두모델매장','블랙',{note:'시연'})],criteria).length,0);
 const one=row('A185');const repeated=[criteria[0],criteria[0]];
 assert.equal(findCommonStock([one,{...one}],repeated).length,0);
 assert.equal(findCommonStock([one,row('A185')],repeated).length,1);
});
test('overlapping model conditions allocate different units using augmenting matching',()=>{
 const rows=[row('A185'),row('A185','두모델매장','화이트')];
 assert.equal(findCommonStock(rows,[{search:'A185',color:[]},{search:'A185',color:['블랙']}]).length,1);
});
test('short/empty input is rejected instead of showing unqualified stores',()=>{
 for(const search of ['', 'A1'])assert.throws(()=>findCommonStock([], [{search},criteria[1]]));
 assert.throws(()=>findCommonStock([],[]));assert.throws(()=>findCommonStock([],Array(6).fill(criteria[0])));
 assert(modelStockMatch(row('M176'),'m176'));assert(modelStockMatch(row('M176'),'176'));assert.equal(modelStockMatch(row('M176'),'M17X'),false);
});

test('serial identifiers are scoped to the actual model code',()=>{const rows=[row('A185','동일매장','블랙',{serialNo:'1000001'}),row('M176','동일매장','블랙',{serialNo:'1000001'})];assert.equal(findCommonStock(rows,criteria).length,1)});
