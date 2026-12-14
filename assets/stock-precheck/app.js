'use strict';
const $=s=>document.querySelector(s),esc=s=>String(s??'—').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const inventory=structuredClone(STOCK_DEMO.inventory),batches=[],completed=new Map();let busy=false,current=null;
const selector=$('#activity'),fileInput=$('#file'),template=$('.template-download');
const selected=()=>STOCK_DEMO.activities.find(a=>a.activity===selector.value);
function context(){const {activity,activityName,area,stage}=selected();return {activity,activityName,area,stage};}
const signed=n=>n>0?'+'+n:String(n);
function busyState(on){
 busy=on;selector.disabled=on;
 const disabled=on||!selected();
 fileInput.disabled=disabled;$('#submit').disabled=disabled||!fileInput.files.length;
 document.querySelectorAll('[data-demo]').forEach(b=>b.disabled=disabled);
 $('#submit').textContent=on?'处理中，请勿重复提交…':'上传并预检，通过后自动执行';
}
for(const a of STOCK_DEMO.activities)selector.add(new Option(`${a.label} · ${a.activityName}`,a.activity));
selector.onchange=()=>{
 const a=selected();fileInput.value='';$('#result').hidden=true;$('#message').textContent='';
 $('#filename').textContent='支持 .xlsx，最大 10 MB';
 $('#activityInfo').textContent=a?`活动 Code　${a.activity}　·　${a.gifts.length} 个绑定赠品`:'选择活动后可下载对应模版';
 template.setAttribute('aria-disabled',String(!a));
 if(a)template.href='assets/stock-precheck/'+a.template+'?v=20261214-activity';
 else template.removeAttribute('href');
 busyState(false);
};
selector.onchange();
function detailTable(rows){return `<div class="table-wrap"><table><thead><tr><th>原表位置</th><th>区域 / 城市</th><th>客户 / KA</th><th>赠品名称 / code</th><th>匹配方式</th><th>调整前</th><th>申请调整</th><th>预计 / 实际调整后</th><th>检查结果</th></tr></thead><tbody>${rows.map(r=>`<tr><td>${esc(r.sources.map(s=>s.location+(s.tier?' · 坎级 '+s.tier:'')+' ('+signed(s.delta)+')').join('、'))}</td><td>${esc(r.region)}<br>${esc(r.city)}</td><td>${esc(r.customer)}</td><td class="name">${esc(r.name)}<br><span class="muted">${esc(r.code||'未匹配')}${r.method==='唯一模糊匹配'?'<br>系统名称：'+esc(STOCK_DEMO.gifts.find(g=>g.code===r.code)?.name):''}</span></td><td>${esc(r.method||'匹配失败')}</td><td>${esc(r.before)}</td><td>${esc(signed(r.delta))}</td><td class="${r.after<0?'red':''}">${esc(r.after)}</td><td class="${r.issues.length?'red':'green'}">${r.issues.length?esc(r.issues.join('；')):r.delta===0?'合并净额为0，无变化':'通过'}</td></tr>`).join('')}</tbody></table></div>`;}
function reportBody(b){const issues=b.result.rows.filter(r=>r.issues.length),negative=issues.filter(r=>r.issues.some(i=>i.includes('负库存'))).length;return `<div class="section-head"><div><h2>${b.success?'执行后核查报告':'导入预检异常报告'}</h2><div class="muted">${esc(b.id)} · ${esc(b.time)} · 操作人：演示管理员</div></div></div><div class="status-banner ${b.success?'ok':''}"><strong>${b.success?'整批调整成功（演示）':'整批阻断 · 调整未执行'}</strong><div>${esc(b.reason)}</div></div>${b.activityBlocked?'<p>实际执行库存项　0</p>':`<div class="metrics"><div class="metric"><span>原始调整项 / 合并库存项</span><b>${b.result.inputCount} / ${b.result.rows.length}</b></div><div class="metric"><span>净申请调整量</span><b>${esc(signed(b.result.total))}</b></div><div class="metric"><span>异常库存项 / 其中负库存</span><b class="${issues.length?'red':''}">${issues.length} / ${negative}</b></div><div class="metric"><span>实际执行库存项</span><b>${b.success?b.result.rows.filter(r=>r.delta!==0).length:0}</b></div></div>`}<p>活动名称　${esc(b.context.activityName)}　活动 Code　${esc(b.context.activity)}　大区：${esc(b.context.area)}　阶段：${esc(b.context.stage)}</p><p>来源文件：${esc(b.filename)}</p><p class="report-note">${b.activityBlocked?'':b.success?'下表为本次演示执行前后实际值，仅包含本批涉及的库存行。未新增库存行。':'下表为预检预计值，不代表执行结果；保留原申请量，不自动清零、不跳过异常项。'}<br>${esc(b.note)}<br>数据口径：${esc(STOCK_DEMO.source)}。页面不提供真实库存总额或首发量核验结论。</p>`;}
function render(b){current=b;$('#result').hidden=false;$('#result').innerHTML=reportBody(b)+`<div class="action-row"><p>${b.success?'已记录本次演示流水。同一文件与导入范围重复提交不会再次调整。':'请根据报告修正文件后重新上传。其他正常项也未执行。'}</p><button id="download">下载HTML报告</button></div><div class="filters"><input id="search" aria-label="搜索明细" placeholder="搜索城市、客户、赠品或code"><select id="filter" aria-label="筛选检查结果"><option value="all">全部明细</option><option value="error">仅异常项</option><option value="pass">仅通过项</option></select></div><div id="rows"></div>`;
 $('#download').onclick=()=>download(b);
 if(b.activityBlocked){$('#result .filters').remove();return;}
 const update=()=>{const q=StockCore.norm($('#search').value),f=$('#filter').value;const rows=b.result.rows.filter(r=>(f==='all'||(f==='error'?r.issues.length:!r.issues.length))&&StockCore.norm([r.city,r.customer,r.name,r.code,...r.issues].join(' ')).includes(q));$('#rows').innerHTML=rows.length?detailTable(rows):'<div class="empty">没有符合条件的明细</div>';};$('#search').oninput=update;$('#filter').onchange=update;update();}
function history(){ $('#history').innerHTML=`<div class="table-wrap"><table><thead><tr><th>批次 / 时间</th><th>目标活动</th><th>文件</th><th>状态</th><th>调整项</th><th>操作</th></tr></thead><tbody>${batches.slice().reverse().map(b=>`<tr><td>${esc(b.id)}<br>${esc(b.time)}</td><td>${esc(b.context.activityName)}<br>${esc(b.context.activity)}</td><td>${esc(b.filename)}</td><td class="${b.success?'green':'red'}">${b.success?'执行成功（演示）':'整批阻断'}</td><td>${b.result.rows.length}</td><td><button data-batch="${b.id}">查看报告</button></td></tr>`).join('')}</tbody></table></div>`;document.querySelectorAll('[data-batch]').forEach(el=>el.onclick=()=>{render(batches.find(b=>b.id===el.dataset.batch));$('#result').scrollIntoView({behavior:'smooth'});});}
async function download(b){const css=await fetch('assets/stock-precheck/style.css').then(r=>r.text());const html=`<!doctype html><html lang="zh-CN"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${esc(b.id)} 库存核查报告</title><style>${css}body{padding:32px}h1{font-size:24px}</style><h1>${esc(b.context.area)} · ${esc(b.context.activityName)} 配额调整${b.success?'执行后核查':'预检异常'}报告</h1><div class="notice">演示报告 · 模拟库存，非生产执行结果</div>${reportBody(b)}${b.activityBlocked?'':detailTable(b.result.rows)}</html>`;const url=URL.createObjectURL(new Blob([html],{type:'text/html;charset=utf-8'}));const a=document.createElement('a');a.href=url;a.download=b.id+'-库存核查报告.html';a.click();setTimeout(()=>URL.revokeObjectURL(url),1000);}
// Keep customer names and original stock records out of the public fixture.
async function loadSampleRows(input){
 const known=new Set(inventory.map(StockCore.key));
 const pending=new Map();
 for(const row of input){
  const {code}=StockCore.matchGift(row.name,selected().gifts);
  if(!code)continue;
  const {activity,area,region,city,customer,stage}=row;
  const item={activity,area,region,city,customer,code,stage};
  const key=StockCore.key(item);
  if(!known.has(key))pending.set(key,item);
 }
 const encoder=new TextEncoder();
 for(const [key,item] of pending){
  const digest=await crypto.subtle.digest('SHA-256',encoder.encode(key));
  const hash=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
  if(Object.hasOwn(STOCK_DEMO.sampleKeys,hash))inventory.push({...item,id:'SAMPLE-'+hash,stock:STOCK_DEMO.sampleKeys[hash]});
 }
}
async function run(input,filename,mode='',note='',token=''){
 if(token&&completed.has(token)){render(completed.get(token));$('#message').textContent='此文件与范围已执行过，已返回原批次，未重复调整。';return;}
 let result=StockCore.precheck(input,selected().gifts,inventory),success=false,reason='存在匹配或库存异常，整批未提交。';
 if(!result.rows.length)reason=mode==='activityIssue'?note:'没有有效调整项，未执行。';
 if(mode==='activityIssue')note='活动校验未通过，未进行赠品匹配和库存计算。';
 if(result.passed){$('#message').textContent='预检通过，正在复核演示实时库存并整批提交…';await new Promise(r=>setTimeout(r,350));
  if(mode==='concurrent'){const r=result.rows[0];inventory.find(s=>StockCore.key(s)===StockCore.key(r)).stock=0;note+=' 模拟兑换使库存降为0，该变化属于兑换，不属于本批调整。';}
  const committed=StockCore.commit(result,inventory,mode==='rollback',selected().gifts);success=committed.ok;result=committed.result;reason=success?'所有明细通过，已自动完成演示库存调整。':committed.reason;
 }
 const b={id:'PRE-'+new Date().toISOString().slice(0,10).replaceAll('-','')+'-'+String(batches.length+1).padStart(3,'0'),time:new Date().toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}),context:context(),filename,result,success,reason,note,activityBlocked:mode==='activityIssue'};batches.push(b);if(success&&token)completed.set(token,b);render(b);history();$('#message').textContent=success?'演示执行完成。':'检查结束，整批调整未执行。';$('#result').scrollIntoView({behavior:'smooth'});
}
fileInput.onchange=()=>{
 $('#filename').textContent=fileInput.files[0]?.name||'支持 .xlsx，最大 10 MB';
 $('#message').textContent='';$('#result').hidden=true;busyState(false);
};
$('#submit').onclick=async()=>{
 const f=fileInput.files[0];if(busy||!selected()||!f)return;
 busyState(true);$('#result').hidden=true;
 try{
  if(!/\.xlsx$/i.test(f.name))throw Error('仅支持.xlsx格式');
  $('#message').textContent='正在核对活动 Code…';
  const scope=context(),parsed=await StockCore.parseXlsx(f,scope);
  if(parsed.issue){await run([],f.name,'activityIssue',parsed.issue);return;}
  const hash=await crypto.subtle.digest('SHA-256',await f.arrayBuffer());
  const token=JSON.stringify(scope)+Array.from(new Uint8Array(hash)).join(',');
  await loadSampleRows(parsed.input);
  const ignored=parsed.ignored.length?'未处理工作表：'+parsed.ignored.join('、')+'。':'';
  await run(parsed.input,f.name,'',ignored+'仅处理重点NKA工作表。演示快照覆盖有限，未收录的库存行将阻断。',token);
 }catch(e){$('#message').textContent='文件解析失败，未执行任何调整：'+e.message;}
 finally{busyState(false);}
};
document.querySelectorAll('[data-demo]').forEach(button=>button.onclick=async()=>{
 if(busy||!selected())return;
 busyState(true);
 try{
  const type=button.dataset.demo,a=selected();
  const useAvailable=type==='concurrent'||type==='rollback';
  const stock=inventory.find(r=>r.activity===a.activity&&(useAvailable?r.stock>0:r.code==='SW_BC_6942456012487X1'));
  if(!stock){$('#message').textContent='当前演示库存已用完，请刷新页面后重试。';return;}
  const index=a.gifts.findIndex(g=>g.code===stock.code),gift=a.gifts[index];
  const row={...stock,...context(),name:gift.name,tier:gift.boundTier,delta:useAvailable?-stock.stock:-(stock.stock+7),location:'重点NKA门店调整!'+String.fromCharCode(69+index)+'4'};
  if(type==='success')Object.assign(row,{name:'Babycare 多功能育儿收纳包20L',delta:2});
  if(type==='missing')Object.assign(row,{customer:'示例客户乙',city:'台州市',region:'浙南',delta:1});
  if(type==='ambiguous')row.name='小龙哈彼';
  await run([row],'演示场景 · '+button.textContent,type,'使用模拟库存演示。','demo:'+a.activity+':'+type);
 }finally{busyState(false);}
});
