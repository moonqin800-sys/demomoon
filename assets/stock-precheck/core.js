(function(root){
'use strict';
const norm = s => String(s??'').normalize('NFKC').replace(/\s+/g,'').toLowerCase();
const key = r => JSON.stringify(['activity','area','region','city','customer','code','stage'].map(k=>r[k]));
function matchGift(name,gifts){
 const n=norm(name); if(!n)return {error:'赠品名称为空'};
 const exact=gifts.filter(g=>norm(g.name)===n);
 const candidates=exact.length?exact:gifts.filter(g=>norm(g.name).includes(n)||n.includes(norm(g.name)));
 return candidates.length===1?{...candidates[0],method:exact.length?'精确匹配':'唯一模糊匹配'}:{error:candidates.length?'赠品匹配多候选':'赠品未匹配',candidates:candidates.map(g=>g.code)};
}
function precheck(input,gifts,inventory){
 const groups=new Map(),errors=[];
 input.forEach(r=>{
  if(r.delta===''||r.delta===null||r.delta===undefined||r.delta===0)return;
  const item={...r,locations:[r.location],sources:[{location:r.location,delta:r.delta,tier:r.tier}],before:null,after:null,issues:[]};
  if(typeof r.delta!=='number'||!Number.isSafeInteger(r.delta))item.issues.push('调整量须为安全整数');
  for(const field of ['activity','area','region','city','customer','stage'])if(!r[field])item.issues.push('缺少必要维度：'+field);
  const matched=matchGift(r.name,gifts);Object.assign(item,matched);
  if(matched.error)item.issues.push(matched.error+(matched.candidates?.length?'：'+matched.candidates.join('、'):''));
  if(item.issues.length){errors.push(item);return;}
  const k=key(item);if(groups.has(k)){const prev=groups.get(k);prev.delta+=item.delta;prev.locations.push(r.location);prev.sources.push({location:r.location,delta:r.delta,tier:r.tier});}else groups.set(k,item);
 });
 for(const item of groups.values()){
  if(!Number.isSafeInteger(item.delta)){item.issues.push('合并调整量超出安全整数范围');continue;}
  const matches=inventory.filter(s=>key(s)===key(item));
  if(matches.length!==1){item.issues.push(matches.length?'库存定位多条记录':'对应库存行不存在');continue;}
  const stock=matches[0];item.id=stock.id;item.before=stock.stock;item.after=stock.stock+item.delta;
  if(!Number.isSafeInteger(item.before)||!Number.isSafeInteger(item.after))item.issues.push('库存数据异常');
  else if(item.after<0)item.issues.push('调整后存在负库存');
 }
 const rows=[...groups.values(),...errors];return {rows,passed:rows.length>0&&rows.every(r=>!r.issues.length),total:rows.reduce((s,r)=>s+(Number.isSafeInteger(r.delta)?r.delta:0),0),inputCount:input.filter(r=>r.delta!==''&&r.delta!==null&&r.delta!==undefined&&r.delta!==0).length};
}
function commit(result,inventory,fail=false,gifts=root.STOCK_DEMO?.gifts||[]){
 if(!result.passed)return {ok:false,result,reason:'预检未通过'};
 const fresh=precheck(result.rows.map(r=>({...r,location:r.locations.join('、')})),gifts,inventory);
 fresh.inputCount=result.inputCount;fresh.rows.forEach((r,i)=>{r.locations=result.rows[i].locations;r.sources=result.rows[i].sources;});
 if(!fresh.passed)return {ok:false,result:fresh,reason:'执行前实时库存复核未通过'};
 const next=inventory.map(r=>({...r}));
 for(const r of fresh.rows.filter(r=>r.delta!==0)){const target=next.find(s=>key(s)===key(r));target.stock+=r.delta;}
 if(fail)return {ok:false,result:fresh,reason:'模拟提交失败，整批回滚，调整未生效'};
 inventory.splice(0,inventory.length,...next);return {ok:true,result:fresh};
}
function giftColumns(cells){
 const extra=new Set(['TTL','调整拉动pos','备注','可增加赠品_箱','LE增加-箱'].map(norm));
 const used=new Set();
 for(const [ref,value] of cells){
  const match=/^([A-Z]+)([0-9]+)$/.exec(ref);
  if(!match||Number(match[2])<2||/^[A-E]$/.test(match[1])||!norm(value))continue;
  used.add(match[1]);
 }
 const columns=[];
 for(const col of used){
  const label=norm(cells.get(col+'3')),raw=norm(cells.get(col+'2'));
  if(!raw&&extra.has(label))continue;
  if(!label)throw Error('赠品表头缺失：'+col+'3');
  const tier=Number(raw.replace(/^坎级[:：]?/,''));
  if(!Number.isSafeInteger(tier)||tier<=0)throw Error(col+'2 缺少有效坎级，请填写正整数');
  columns.push({col,tier});
 }
 if(!columns.length)throw Error('未找到赠品列，请从 F 列起填写坎级和赠品名称');
 return columns;
}
function activityIssue(cells,expected,row){
 if(!expected)return '请先选择目标活动。';
 const perRow=norm(cells.get('A3'))==='活动code';
 if(!perRow&&norm(cells.get('A2'))!=='活动code')
  return '模版缺少有效的活动 Code 表头（A3）。请下载新版模版，从 A4 起填写活动 Code。';
 // The previous template stored one activity code in A3 for the whole sheet.
 if(perRow&&!row)return '';
 const ref=perRow?'A'+row:'A3',value=cells.get(ref);
 if(typeof value!=='string'||!value.trim())return `${ref} 缺少有效的活动 Code，请填写所选活动编码，不要使用公式。`;
 if(value.trim()!==expected)return `${ref} 活动 Code 不一致。文件为 ${value.trim()}，所选活动为 ${expected}。请核对目标活动并使用对应模版。`;
 return '';
}
async function parseXlsx(file,context){
 if(file.size>10*1024*1024)throw Error('文件超过10 MB，请拆分后上传');
 const bytes=new Uint8Array(await file.arrayBuffer()),dv=new DataView(bytes.buffer);let eocd=-1;
 for(let p=bytes.length-22;p>=Math.max(0,bytes.length-65557);p--)if(dv.getUint32(p,true)===0x06054b50){eocd=p;break;}
 if(eocd<0)throw Error('不是有效的xlsx文件，或文件已损坏');
 const entries=new Map();let offset=dv.getUint32(eocd+16,true),total=0;
 for(let i=0;i<dv.getUint16(eocd+10,true);i++){
  if(dv.getUint32(offset,true)!==0x02014b50)throw Error('Excel压缩目录损坏');
  const method=dv.getUint16(offset+10,true),size=dv.getUint32(offset+20,true),expanded=dv.getUint32(offset+24,true),nl=dv.getUint16(offset+28,true),el=dv.getUint16(offset+30,true),cl=dv.getUint16(offset+32,true),local=dv.getUint32(offset+42,true);
  total+=expanded;if(total>30*1024*1024)throw Error('Excel解压内容超过30 MB');
  const name=new TextDecoder().decode(bytes.slice(offset+46,offset+46+nl));
  entries.set(name,{method,size,expanded,local});offset+=46+nl+el+cl;
 }
 async function xml(name,optional=false){
  const entry=entries.get(name);if(!entry){if(optional)return null;throw Error('Excel缺少必要内容：'+name);}
  const {local,size,method,expanded}=entry;if(dv.getUint32(local,true)!==0x04034b50)throw Error('Excel数据损坏');
  const start=local+30+dv.getUint16(local+26,true)+dv.getUint16(local+28,true);let content=bytes.slice(start,start+size);
  if(method===8){try{content=new Uint8Array(await new Response(new Blob([content]).stream().pipeThrough(new DecompressionStream('deflate-raw'))).arrayBuffer());}catch{throw Error('浏览器无法解压Excel，请使用新版Chrome或Edge');}}
  else if(method!==0)throw Error('不支持的Excel压缩方式');
  if(content.length!==expanded)throw Error('Excel内容大小校验失败');
  const doc=new DOMParser().parseFromString(new TextDecoder().decode(content),'application/xml');if(doc.querySelector('parsererror'))throw Error('Excel XML内容损坏');return doc;
 }
 const workbook=await xml('xl/workbook.xml'),rels=await xml('xl/_rels/workbook.xml.rels');
 const sheets=[...workbook.getElementsByTagName('sheet')],sheet=sheets.find(s=>s.getAttribute('name')==='重点NKA门店调整');if(!sheet)throw Error('未找到「重点NKA门店调整」工作表');
 const id=sheet.getAttribute('r:id');const rel=[...rels.getElementsByTagName('Relationship')].find(r=>r.getAttribute('Id')===id);if(!rel)throw Error('工作表关系损坏');
 const target=rel.getAttribute('Target');const path=target.startsWith('/')?target.slice(1):'xl/'+target.replace(/^\.\//,'');
 const shared=await xml('xl/sharedStrings.xml',true),strings=shared?[...shared.getElementsByTagName('si')].map(s=>[...s.getElementsByTagName('t')].map(t=>t.textContent).join('')):[];
 const doc=await xml(path),rows=[...doc.getElementsByTagName('row')];if(rows.length>10000)throw Error('模板超过10000行，请拆分上传');
 const cells=new Map();for(const c of doc.getElementsByTagName('c')){
  const type=c.getAttribute('t'),v=c.getElementsByTagName('v')[0]?.textContent??'';
  let val=type==='s'?strings[Number(v)]:type==='inlineStr'?[...c.getElementsByTagName('t')].map(t=>t.textContent).join(''):type==='e'?'错误值 '+v:v===''?'':type==='str'?v:Number(v);
  if(c.getElementsByTagName('f').length&&/^(?:[F-Z]|[A-Z]{2,})(?:[4-9]|[1-9]\d+)$/.test(c.getAttribute('r')))val='公式单元格，请粘贴为数值';
  if(/^A\d+$/.test(c.getAttribute('r'))&&c.getElementsByTagName('f').length)val='';
  cells.set(c.getAttribute('r'),val);
 }
 const issue=activityIssue(cells,context.activity);
 if(issue)return {issue,input:[],ignored:[]};
 for(const [c,label] of [['B','客户系统类型'],['C','客户系统名称'],['D','区域'],['E','城市名称']])if(norm(cells.get(c+'3'))!==norm(label))throw Error('模板第3行表头不符合要求：'+label);
 const columns=giftColumns(cells);
 const input=[];
 for(const row of rows){
  const n=Number(row.getAttribute('r'));if(n<=3)continue;
  const changes=columns.filter(({col})=>{
   const delta=cells.get(col+n);return delta!==''&&delta!==undefined&&delta!==0;
  });
  if(!changes.length)continue;
  const issue=activityIssue(cells,context.activity,n);
  if(issue)return {issue,input:[],ignored:[]};
  for(const {col,tier} of changes){
   input.push({...context,tier,customer:String(cells.get('C'+n)??'').trim(),region:String(cells.get('D'+n)??'').trim(),city:String(cells.get('E'+n)??'').trim(),name:String(cells.get(col+'3')),delta:cells.get(col+n),location:'重点NKA门店调整!'+col+n});
  }
 }
 return {input,ignored:sheets.filter(s=>s!==sheet).map(s=>s.getAttribute('name'))};
}
root.StockCore={norm,key,matchGift,precheck,commit,giftColumns,activityIssue,parseXlsx};
})(typeof window==='undefined'?globalThis:window);
