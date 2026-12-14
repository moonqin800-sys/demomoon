global.window=globalThis;
const assert=require('node:assert/strict');
require('../assets/stock-precheck/data.js');
require('../assets/stock-precheck/core.js');
const base={...STOCK_DEMO.inventory.find(r=>r.id==='DEMO-2'),name:STOCK_DEMO.gifts.find(g=>g.code==='SW_BC_6942456012487X1').name,location:'J4'};
const check=(rows,inv=structuredClone(STOCK_DEMO.inventory))=>StockCore.precheck(rows,STOCK_DEMO.gifts,inv);
assert.equal(check([{...base,delta:-10}]).rows[0].after,-7);
assert.equal(check([{...base,delta:-3}]).passed,true);
assert.equal(check([{...base,delta:-4},{...base,delta:2,location:'J5'}]).rows[0].after,1);
assert.equal(check([{...base,delta:-4},{...base,delta:4,location:'J5'}]).rows[0].delta,0);
for(const delta of [1.5,'3',NaN,Infinity])assert.equal(check([{...base,delta}]).passed,false);
for(const field of ['customer','city','region','activity','area','stage'])assert.equal(check([{...base,[field]:'不存在',delta:1}]).passed,false);
assert.equal(check([{...base,name:'小龙哈彼',delta:1}]).passed,false);
assert.equal(check([{...base,name:'Babycare 多功能育儿收纳包20L',delta:1}]).passed,true);
assert.equal(check([{...base,name:'不存在赠品',delta:1}]).passed,false);
const duplicate=structuredClone(STOCK_DEMO.inventory);duplicate.push({...duplicate.find(r=>r.id===base.id)});assert.equal(check([{...base,delta:1}],duplicate).passed,false);
const inv=structuredClone(STOCK_DEMO.inventory),before=JSON.stringify(inv),result=check([{...base,delta:1}],inv);
assert.equal(StockCore.commit(result,inv,true).ok,false);assert.equal(JSON.stringify(inv),before);
assert.equal(StockCore.commit(result,inv).ok,true);assert.equal(inv.find(r=>r.id===base.id).stock,4);
const insufficient=check([{...base,delta:-4}],inv);inv.find(r=>r.id===base.id).stock=0;assert.equal(StockCore.commit(insufficient,inv).ok,false);assert.equal(inv.find(r=>r.id===base.id).stock,0);
console.log('PASS: negative/zero boundary, duplicate aggregation, numeric validation, scope isolation, fuzzy ambiguity, missing/duplicate inventory, rollback and live recheck');

const matrix=new Map([['A2','活动 Code'],['A3','DEMO'],['C2','TOP-KA皇家'],['C3','客户系统名称'],['E3','城市名称'],['E4','无锡市'],['AC3','TTL'],['AC4',23],['AD3','备注']]);
const letters=[...'FGHIJKLMNOPQRSTUVWXYZ','AA','AB'];
for(const col of letters){matrix.set(col+'2',3);matrix.set(col+'3','赠品'+col);}
assert.deepEqual(StockCore.giftColumns(matrix),letters.map(col=>({col,tier:3})));
matrix.delete('AA3');assert.throws(()=>StockCore.giftColumns(matrix),/AA3/);
matrix.set('AA3','赠品AA');matrix.delete('AA2');assert.throws(()=>StockCore.giftColumns(matrix),/AA2/);
console.log('PASS: 23 gifts at one tier, multi-letter columns, ignored totals and missing headers');

const [royal,other]=STOCK_DEMO.activities;
const header=new Map([['A2','活动 Code'],['A3',royal.activity],['B1',royal.activityName]]);
assert.equal(StockCore.activityIssue(header,royal.activity),'');
assert.match(StockCore.activityIssue(header,other.activity),/不一致/);
assert.match(StockCore.activityIssue(new Map(),royal.activity),/A3/);
assert.match(StockCore.activityIssue(header,''),/请选择|请先选择/);
assert.equal(StockCore.matchGift('伟易达探索智立方',other.gifts).error,'赠品未匹配');
assert.equal(StockCore.matchGift('伟易达探索智立方',royal.gifts).code,'SW_WYD_6951697153514X1');
console.log('PASS: activity code required, cross-activity mismatch and isolated gift bindings');
