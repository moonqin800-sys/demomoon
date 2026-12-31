(function start() {
  'use strict';
  const D = window.StoreAccounts;
  let host, regional, contacts, area, observer;
  const storeKey = 'elearning-store-accounts-v1';
  // This is a preview preference for the regional list only. It never overrides a menu choice.
  const regionKey = 'store-preview-region';
  const $s = selector => host.querySelector(selector);
  const escape = value => String(value??'').replace(/[&<>"']/g, c => ({
    '&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;',
  })[c]);
  const icon = name => `<svg class="icon" aria-hidden="true"><use href="#i-${name}"/></svg>`;
  const options = (pairs,cur) => pairs.map(item=>{
    const [v,label] = Array.isArray(item) ? item : [item,item];
    return `<option value="${escape(v)}"${v===cur?' selected':''}>${escape(label)}</option>`;
  }).join('');
  function readState() {
    const data = localStorage.getItem(storeKey);
    const defaults=D.defaults();
    if (!data) return defaults;
    const saved=JSON.parse(data);
    const approvers=Array.isArray(saved.approvers) ? saved.approvers :
      defaults.approvers.map(item=>{
        const legacy=saved.contacts?.[item.region]||{};
        return {...item,...legacy,created:legacy.created||legacy.updated||item.created};
      });
    const next={...defaults,...saved,approvers:approvers.map((person,index)=>({
      id:String(person.id||'approver-'+index),
      region:D.regions.includes(person.region)?person.region:defaults.approvers[index%D.regions.length].region,
      area:String(person.area||'').trim(),city:String(person.city||'').trim(),
      name:String(person.name||''),mobile:String(person.mobile||''),updated:String(person.updated||person.created||D.timestamp()),
      operator:String(person.operator||'系统'),
      created:String(person.created||person.updated||D.timestamp()),
    }))};
    delete next.contacts;
    return next;
  }
  let state, records, recordsDay;
  let page = 1, size = 10, query = {}, selectedIds = new Set(), approverQuery = {}, accountTab = 'accounts';
  function refreshRecords() {
    state = readState();
    recordsDay=D.day();
    records = D.accounts(state,area,recordsDay);
  }
  function sync() {
    if (!host) return;
    refreshRecords();
    if (contacts) showContacts();
    else showList();
  }
  function commit(apply, message, regionalAccountEdit=false) {
    if (!host || (regional && !regionalAccountEdit)) return;
    const next = readState();
    if (JSON.stringify(next)!==JSON.stringify(state)) {
      throw Error('其他窗口已更改数据，请取消并刷新后重试。');
    }
    apply(next);
    try { localStorage.setItem(storeKey,JSON.stringify(next)); }
    catch { throw Error('浏览器本地空间不足，请缩小导入范围或检查存储设置。'); }
    dialog.close();
    sync();
    if (message) toast(message);
    return next;
  }
  function currentOperatorAccount() {
    const identity=top.querySelector('.sa-demo select');
    return identity?.selectedOptions[0]?.textContent.trim()||'总部管理员';
  }
  const top = document.querySelector('.top-actions');
  const previousActions = [...top.childNodes];
  const originalTitle = document.title;
  const menuItems = [['newUserAccount','无人门店账号管理'],['storeApprovers','审批人管理'],
    ['regionalStoreAccount','区域无人门店账号管理']];
  const routes = new Map([...menuItems,['fsgStores','FSG门店查询']].map(([name])=>
    [name,document.querySelector('.grouped-nav a[href$="menu='+name+'"]')]));
  let activeMenu;
  const positions = new Map();
  const viewKey = ()=>activeMenu+area;
  function go(name) {
    if (name===activeMenu) return;
    history.pushState(null,'','?menu='+name);
    render(name);
  }
  for (const [name,link] of routes) {
    link.addEventListener('click',e=>{
      if (e.button!==0 || e.metaKey || e.ctrlKey || e.shiftKey || e.altKey) return;
      e.preventDefault();
      go(name);
    });
  }
  window.addEventListener('popstate',()=>{
    const name=initialPageFromUrl();
    if (routes.has(name)) render(name);
  });
  function render(name) {
    const previousMenu=activeMenu,previousArea=area;
    if (host && !contacts) {
      const grid = $s('.sa-grid');
      positions.set(viewKey(),{query,page,size,left:grid.scrollLeft,top:grid.scrollTop,tab:accountTab});
    }
    observer?.disconnect();
    dialog.close();
    host?.replaceChildren();
    if (activeMenu) switchPage(name);
    activeMenu=name;
    for (const [key,link] of routes) {
      link.classList.toggle('active',key===name);
      if (key===name) link.setAttribute('aria-current','page');
      else link.removeAttribute('aria-current');
    }
    host = document.querySelector('.store-page.active');
    document.body.classList.toggle('store-active',!!host);
    if (!host) {
      top.replaceChildren(...previousActions);
      document.title=originalTitle;
      return;
    }
    regional = name==='regionalStoreAccount';
    contacts = name==='storeApprovers';
    area = regional ? (D.regions.find(r=>r===sessionStorage.getItem(regionKey)) || D.regions[0]) : '';
    if(previousMenu!==name||(regional&&previousArea!==area)) selectedIds.clear();
    document.title = document.querySelector('#pageTitle').textContent + ' · elearning管理后台';
    top.innerHTML = `<label class="sa-demo">演示身份<select aria-label="切换演示身份">
      ${options([['','总部管理员'],...D.regions.map(r=>[r,r+'经理'])],area)}
    </select></label>`;
    top.querySelector('select').onchange = e=>{
      const value=e.target.value;
      if (!value) return go('newUserAccount');
      sessionStorage.setItem(regionKey,value);
      if (regional) render(name);
      else go('regionalStoreAccount');
    };
    const menu = document.createElement('select');
    menu.setAttribute('aria-label','账号管理菜单');
    menu.className='sa-mobile-menu';
    menu.innerHTML=options(menuItems,name);
    menu.onchange=()=>go(menu.value);
    document.querySelector('#breadcrumb').append(menu);
    refreshRecords();
    if (contacts) {
      approverQuery=positions.get(viewKey())?.approverQuery||{};
      return showContacts();
    }
    const saved=positions.get(viewKey());
    page=saved?.page || 1;
    size=saved?.size || 10;
    const dailyLink=new URLSearchParams(location.search).get('tab')==='daily';
    accountTab=saved?.tab || (dailyLink?'daily':'accounts');
    if (dailyLink !== (accountTab==='daily')) syncTabUrl();
    query=saved?.query || defaultQuery();
    mountAccounts();
    if (saved) {
      const form=$s('.sa-search');
      for (const [key,value] of Object.entries(query)) {
        const field=form.elements.namedItem(key);
        if(field) field.value=value;
      }
      $s('.sa-grid').scrollTo(saved.left,saved.top);
    }
  }
  window.addEventListener('pageshow', e=>{
    if (!e.persisted) return;
    dialog.close();
    sync();
  });
  window.addEventListener('storage',e=>{
    if (e.key===storeKey && !dialog.open) sync();
  });
  const dialog = document.createElement('dialog');
  dialog.className = 'sa-dialog';
  dialog.setAttribute('aria-labelledby','saTitle');
  document.body.append(dialog);
  dialog.onclose = ()=>{
    if (host && localStorage.getItem(storeKey) && JSON.stringify(readState())!==JSON.stringify(state)) sync();
  };
  function modal(title, content, action, submit, danger=false) {
    dialog.innerHTML = `<form novalidate>
      <header><h2 id="saTitle">${title}</h2><button type="button" aria-label="关闭" data-dismiss>${icon('x')}</button></header>
      <div class="sa-body">${content}<div class="sa-issue" role="alert"></div></div>
      <footer>${submit ? `<button type="button" data-dismiss>取消</button>
        <button type="submit" class="${danger?'sa-red':'sa-blue'}">${action}</button>`
        : `<button type="button" data-dismiss class="sa-blue">${action||'关闭'}</button>`}
      </footer></form>`;
    dialog.querySelectorAll('[data-dismiss]').forEach(b=>b.onclick=()=>dialog.close());
    dialog.querySelector('form').onsubmit = e=>{
      e.preventDefault();
      if (!submit || !dialog.open) return;
      const form = e.currentTarget;
      try {
        submit(Object.fromEntries(new FormData(form)),form);
      } catch (err) {
        form.querySelector('.sa-issue').textContent = err.message;
      }
    };
    dialog.showModal();
    (dialog.querySelector('[autofocus]') || dialog.querySelector('footer button')).focus();
  }
  function fail(form, field, message) {
    form.elements.namedItem(field)?.focus();
    throw Error(message);
  }
  function sortedApprovers() {
    const rank={城市:0,区域:1,大区:2};
    return [...state.approvers].sort((a,b)=>
      D.regions.indexOf(a.region)-D.regions.indexOf(b.region)
      || rank[D.priority(a)]-rank[D.priority(b)]
      || a.area.localeCompare(b.area,'zh-CN') || a.city.localeCompare(b.city,'zh-CN'));
  }
  function showContacts() {
    const people=sortedApprovers().filter(person=>
      (!approverQuery.region||person.region===approverQuery.region)
      &&(!approverQuery.area||person.area===approverQuery.area)
      &&(!approverQuery.city||person.city===approverQuery.city)
      &&(!approverQuery.phone||person.mobile.includes(approverQuery.phone)));
    host.innerHTML = `<form class="sa-search sa-approver-search" autocomplete="off">
      <fieldset><legend>条件查询</legend><div class="sa-fields">
      <label>大区<select name="region"><option value="">全部大区</option>${options(D.regions,approverQuery.region||'')}</select></label>
      <label>区域<select name="area"><option value="">全部区域</option></select></label>
      <label>城市<select name="city"><option value="">全部城市</option></select></label>
      <label>手机号<input name="phone" inputmode="numeric" maxlength="11" placeholder="输入手机号"></label>
      <div class="sa-search-actions"><button type="submit" class="sa-blue">${icon('search')}查询</button>
      <button type="reset">清空</button></div></div></fieldset>
      </form>
      <div class="sa-tools">
      <button type="button" class="sa-blue" data-add>${icon('plus')}新增审批人</button>
      <button type="button" data-match-import>${icon('upload')}匹配导入</button>
      <button type="button" data-export-approvers>${icon('download')}导出</button>
      <button type="button" data-template-approvers>${icon('download')}下载模板</button>
      </div>
      <div class="sa-grid" tabindex="0" aria-label="审批人列表，可横向滚动"><table aria-label="审批人列表" class="sa-people">
      <thead><tr>${['大区','区域','城市','审批人姓名','审批手机号','创建时间','更新时间','操作人账号','操作'].map(t=>`<th scope="col">${t}</th>`).join('')}</tr></thead>
      <tbody>${people.map(person=>`<tr>
        <td>${person.region}</td><td>${escape(person.area)||'—'}</td><td>${escape(person.city)||'—'}</td>
        <td>${escape(person.name)||'—'}</td><td>${escape(person.mobile)}</td><td>${escape(person.created)}</td>
        <td>${escape(person.updated)}</td><td>${escape(person.operator)}</td>
        <td><button data-edit-person="${escape(person.id)}" class="sa-teal">编辑</button>
        <button data-delete="${escape(person.id)}" class="sa-red">删除</button></td></tr>`).join('')}</tbody></table>
        ${people.length?'':'<div class="sa-empty">未找到符合条件的审批人，请调整查询条件。</div>'}</div>
      `;
    const search=$s('.sa-approver-search');
    const rebuildOptions=()=>{
      const region=search.elements.region.value,area=search.elements.area.value;
      const scoped=state.approvers.filter(person=>!region||person.region===region);
      const areas=[...new Set(scoped.map(person=>person.area).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
      search.elements.area.innerHTML='<option value="">全部区域</option>'+options(areas,area);
      const cities=[...new Set(scoped.filter(person=>!area||person.area===area).map(person=>person.city).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
      search.elements.city.innerHTML='<option value="">全部城市</option>'+options(cities,search.elements.city.value);
    };
    rebuildOptions();
    if(approverQuery.area) search.elements.area.value=approverQuery.area;
    rebuildOptions();
    if(approverQuery.city) search.elements.city.value=approverQuery.city;
    search.onreset=e=>{
      e.preventDefault();
      approverQuery={};
      showContacts();
    };
    search.onsubmit=e=>{
      e.preventDefault();
      approverQuery=Object.fromEntries([...new FormData(search)].map(([key,value])=>[key,value.trim()]));
      positions.set(viewKey(),{approverQuery});
      showContacts();
    };
    search.elements.region.onchange=()=>{search.elements.area.value='';search.elements.city.value='';rebuildOptions();};
    search.elements.area.onchange=()=>{search.elements.city.value='';rebuildOptions();};
    $s('[data-add]').onclick = ()=>personForm('');
    $s('[data-match-import]').onclick = importApprovers;
    $s('[data-export-approvers]').onclick = e=>downloadApprovers(e.currentTarget,false);
    $s('[data-template-approvers]').onclick = e=>downloadApprovers(e.currentTarget,true);
    host.querySelectorAll('[data-edit-person]').forEach(b=>b.onclick=()=>personForm(b.dataset.editPerson));
    host.querySelectorAll('[data-delete]').forEach(b=>b.onclick=()=>{
      const id=b.dataset.delete,current=state.approvers.find(person=>person.id===id);
      modal('删除审批规则',`<p>确认删除 <b>${current.region} · ${escape(current.area)||'全部区域'} · ${escape(current.city)||'全部城市'}</b> 的审批规则吗？</p>
        <p>删除后，当前范围内的账号会自动重新匹配审批人。规则可重新新增，历史审核记录保留。</p>`,
        '确认删除',()=>commit(next=>{next.approvers=next.approvers.filter(person=>person.id!==id);},'审批规则已删除'),true);
    });
  }
  function personForm(id) {
    const current=state.approvers.find(person=>person.id===id);
    const row=current||{region:D.regions[0],area:'',city:'',name:'',mobile:''};
    const areaOptions=[...new Set(records.filter(r=>r.region===row.region).map(r=>r.area).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
    const cityOptions=[...new Set(records.filter(r=>r.region===row.region&&(!row.area||r.area===row.area)).map(r=>r.city).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
    modal(current?'编辑审批人':'新增审批人',`
      <label>大区<select name="region">${options(D.regions,row.region)}</select></label>
      <label>区域<input name="area" list="sa-area-options" maxlength="80" placeholder="留空表示本大区全部区域" autocomplete="off" value="${escape(row.area)}"></label>
      <label>城市<input name="city" list="sa-city-options" maxlength="80" placeholder="留空表示该区域全部城市" autocomplete="off" value="${escape(row.city)}"></label>
      <datalist id="sa-area-options">${areaOptions.map(value=>`<option value="${escape(value)}">`).join('')}</datalist>
      <datalist id="sa-city-options">${cityOptions.map(value=>`<option value="${escape(value)}">`).join('')}</datalist>
      <label>审批手机号<input name="mobile" inputmode="numeric" maxlength="11" placeholder="请输入 11 位手机号" autocomplete="off" required autofocus value="${escape(row.mobile)}"></label>
      <label>审批人姓名<input name="person" maxlength="20" placeholder="选填" autocomplete="off" value="${escape(row.name)}"></label>
      `,
      '保存',(data,form)=>{
        const region=data.region,area=data.area.trim(),city=data.city.trim();
        const name=data.person.trim(),mobile=data.mobile.trim();
        if(city&&!area) return fail(form,'area','城市级规则需要同时选择或填写所属区域');
        if (!D.validMobile(mobile)) return fail(form,'mobile','请填写正确的 11 位手机号');
        const duplicate=state.approvers.find(person=>person.id!==current?.id
          &&person.region===region&&person.area===area&&person.city===city);
        if(duplicate) return fail(form,city?'city':area?'area':'region','该范围已存在审批人，请编辑现有规则或改选范围');
        commit(next=>{
          const now=D.timestamp();
          const person={id:current?.id||'approver-'+Date.now().toString(36),region,area,city,name,mobile,
            created:current?.created||now,updated:now,operator:currentOperatorAccount()};
          if(current)next.approvers=next.approvers.map(item=>item.id===current.id?person:item);
          else next.approvers.push(person);
        },current?'审批人信息已更新':'审批人已新增');
      });
    const form=dialog.querySelector('form');
    const region=form.elements.region,area=form.elements.area,city=form.elements.city;
    const update=()=>{
      const a=area.value.trim();
      const items=records.filter(r=>r.region===region.value);
      form.querySelector('#sa-area-options').innerHTML=[...new Set(items.map(r=>r.area).filter(Boolean))]
        .sort((a,b)=>a.localeCompare(b,'zh-CN')).map(v=>`<option value="${escape(v)}">`).join('');
      form.querySelector('#sa-city-options').innerHTML=[...new Set(items.filter(r=>!a||r.area===a).map(r=>r.city).filter(Boolean))]
        .sort((a,b)=>a.localeCompare(b,'zh-CN')).map(v=>`<option value="${escape(v)}">`).join('');
    };
    region.onchange=()=>{ area.value=''; city.value=''; update(); };
    area.oninput=update;
    city.oninput=update;
  }
  const approverColumns=[...D.approverTemplate,['created','创建时间'],['updated','更新时间'],['operator','操作人账号']];
  const approverScope=person=>[person.region,person.area||'',person.city||''].join('\u001f');
  async function downloadApprovers(button,template) {
    const original=button.innerHTML;
    button.disabled=true;
    button.textContent='生成中…';
    try {
      const rows=template?[]:sortedApprovers().filter(person=>
        (!approverQuery.region||person.region===approverQuery.region)
        &&(!approverQuery.area||person.area===approverQuery.area)
        &&(!approverQuery.city||person.city===approverQuery.city)
        &&(!approverQuery.phone||person.mobile.includes(approverQuery.phone)));
      await LsmExcel.download(template?'审批人匹配导入模板':'审批人管理',
        template?D.approverTemplate:approverColumns,rows,[],D.day());
      toast(template?'审批人模板已下载':`已导出 ${rows.length} 条审批规则`);
    } catch {
      toast('文件生成失败，请刷新后重试');
    } finally {
      button.disabled=false;
      button.innerHTML=original;
    }
  }
  function importApprovers() {
    let pending;
    modal('审批人匹配导入',`<p>按“大区＋区域＋城市”匹配现有规则。范围相同的规则更新姓名和手机号，新的范围新增规则。</p>
      <p class="sa-hint">模板需包含大区、区域、城市、审批人姓名、审批手机号。城市级规则需填写区域，手机号必填。相同范围在文件中重复或任一行异常时，整批不导入。</p>
      <input type="file" aria-label="选择审批人 Excel" accept=".xlsx" autofocus>
      <div class="sa-import-result" role="status"></div>`, '确认导入',()=>{
        if(!pending||pending.errors.length) return;
        commit(next=>{
        const now=D.timestamp(),operator=currentOperatorAccount();
        const updatedUpserts=pending.upserts.map(person=>({...person,updated:now,operator}));
        const incoming=new Map(updatedUpserts.map(person=>[approverScope(person),person]));
          const handled=new Set();
          next.approvers=next.approvers.map(person=>{
            const key=approverScope(person),replacement=incoming.get(key);
            if(!replacement) return person;
            handled.add(key);
            return replacement;
          });
          for(const [key,person] of incoming) if(!handled.has(key)) next.approvers.push(person);
        },`匹配导入完成，更新 ${pending.matched} 条，新增 ${pending.added} 条`);
      });
    const file=dialog.querySelector('input[type=file]');
    const confirm=dialog.querySelector('[type=submit]');
    const result=dialog.querySelector('.sa-import-result');
    const issue=dialog.querySelector('.sa-issue');
    confirm.disabled=true;
    file.onchange=async()=>{
      confirm.disabled=true;
      pending=null;
      result.textContent='';
      issue.textContent='';
      if(!file.files[0]) return;
      file.disabled=true;
      result.textContent='正在校验…';
      try {
        const imported=await LsmExcel.read(file.files[0],{
          headers:D.approverTemplate.map(([,label])=>label),
          message:'表头不匹配，请使用审批人匹配导入模板并保留五个字段。',
        });
        pending=D.previewApprovers(imported,state.approvers);
        if(pending.errors.length) {
          result.innerHTML=`共 ${imported.length} 条，${pending.errors.length} 条异常。整批未导入，请修正后重新选择文件。<ul>${pending.errors.map(row=>`<li>第 ${row.line} 行，${escape(row.reason)}</li>`).join('')}</ul>`;
          return;
        }
        result.innerHTML=`已通过校验，将更新 <strong>${pending.matched}</strong> 条、新增 <strong>${pending.added}</strong> 条。<ul>${pending.upserts.map(person=>`<li>${person.matched?'更新':'新增'}　${person.region}　${escape(person.area)||'全部区域'}　${escape(person.city)||'全部城市'}　${escape(person.mobile)}</li>`).join('')}</ul>`;
        confirm.disabled=false;
      } catch(err) {
        result.textContent='';
        issue.textContent=/[\u4e00-\u9fa5]/.test(err.message)?err.message:'无法读取文件，请使用本页下载的 Excel 模板。';
      } finally {
        file.disabled=false;
      }
    };
  }
  const headquartersColumns = [
    ['id','ID',82], ['campaign','活动code',173], ['activity','活动名称',184],
    ['region','大区',74], ['area','区域',104], ['city','城市',88], ['kaType','KA类型',84],
    ['code','门店code',107], ['store','门店名称',190], ['coverage','覆盖类型',142],
    ['login','登录名称',142], ['password','登录密码',113], ['defaultPassword','默认密码',113],
    ['start','账号开始日期',168], ['end','账号截止时间',139], ['status','门店状态',84], ['updated','更新密码时间',168],
    ['gift','买赠code',177], ['giftActivity','买赠活动名称',184],
    ['phone','审核手机号',136], ['audit','审核状态',110], ['auditAt','审核时间',170],
  ];
  const columnByKey = Object.fromEntries(headquartersColumns.map(column=>[column[0],column]));
  const accountKeys = ['code','store','login','defaultPassword','password'];
  const detailKeys = ['updated','region','area','city','kaType','coverage','phone'];
  const newAccountColumns = ['start',...accountKeys,...detailKeys].map(key=>columnByKey[key]);
  const regionalWidths = {code:90,store:156,login:112,defaultPassword:85,password:85,start:146,end:106};
  const regionalColumns = [...accountKeys,'start','end','status',...detailKeys,'audit','auditAt'].map(key=>{
    const [,label,width] = columnByKey[key];
    return [key,label,regionalWidths[key] || width];
  });
  const fields = [
    ['campaign','活动名称',Object.entries(D.activities)],['region','大区','region'],['area','区域','area'],['city','城市','city'],
    ['code','门店代码'],
    ['status','门店状态',['有效','未生效','已失效']],
    ['start','账号开始日期','range'],['end','账号截止日期','date'],['gift','买赠code'],
    ['audit','审核状态',['待审核','审核通过','审核驳回']],
    ['coverage','覆盖类型',[D.coverageType]],
  ];
  const regionalFields = fields.filter(([key])=>!['campaign','gift','coverage'].includes(key));
  const newAccountFields = fields.filter(([key])=>['region','area','city','start'].includes(key));
  const newAccountsLabel = '新增账号';
  const showAccountImport = false;
  function accountColumns() {
    if (accountTab==='daily') return newAccountColumns;
    return regional ? regionalColumns : headquartersColumns;
  }
  function defaultQuery() {
    const scope=regional?{region:area}:{};
    if(accountTab!=='daily') return scope;
    const today=D.day();
    return {...scope,daily:'是',startFrom:today,startTo:today};
  }
  function syncTabUrl() {
    const url=new URL(location.href);
    if(accountTab==='daily') url.searchParams.set('tab','daily');
    else url.searchParams.delete('tab');
    history.replaceState(history.state,'',url);
  }
  const normalizeRangeDate=value=>value.trim().replaceAll('/','-');
  function dateRangeField(initial='') {
    // Text endpoints share one calendar. Native date inputs can open a second picker in WebKit.
    return `<div class="sa-date-field">
      <span id="saRangeLabel">账号开始日期</span>
      <div class="sa-date-range" role="group" aria-labelledby="saRangeLabel">
        <input type="text" name="startFrom" aria-label="账号开始日期范围起点" placeholder="开始日期" value="${escape(initial)}">
        <span aria-hidden="true">至</span>
        <input type="text" name="startTo" aria-label="账号开始日期范围终点" placeholder="结束日期" value="${escape(initial)}">
        <button type="button" class="sa-calendar-toggle" aria-label="选择账号开始日期范围"
          aria-controls="saCalendar" aria-expanded="false">${icon('calendar')}</button>
        <div id="saCalendar" class="sa-calendar" hidden>
          <div class="sa-month">
            <button type="button" data-month="-1" aria-label="上个月">‹</button>
            <strong aria-live="polite"></strong>
            <button type="button" data-month="1" aria-label="下个月">›</button>
          </div>
          <div class="sa-days"></div>
          <div class="sa-calendar-foot"><span role="status"></span><button type="button" data-today>今天</button></div>
        </div>
      </div>
    </div>`;
  }
  function bindDateRange(form) {
    const field=form.querySelector('.sa-date-range'), toggle=field.querySelector('.sa-calendar-toggle');
    const calendar=field.querySelector('.sa-calendar'), days=calendar.querySelector('.sa-days');
    const {startFrom:from,startTo:to}=form.elements;
    let month,first;
    function draw() {
      const year=month.getUTCFullYear(), index=month.getUTCMonth();
      const start=first||normalizeRangeDate(from.value), end=first||normalizeRangeDate(to.value);
      const today=D.day(), count=new Date(Date.UTC(year,index+1,0)).getUTCDate();
      calendar.querySelector('strong').textContent=`${year} 年 ${index+1} 月`;
      calendar.querySelector('[role=status]').textContent=first?`已选 ${first}，请选择结束日期`:'请选择开始日期';
      days.innerHTML=[...'一二三四五六日'].map(d=>`<span>${d}</span>`).join('')+
        '<span></span>'.repeat((month.getUTCDay()+6)%7)+
        Array.from({length:count},(_,i)=>{
          const date=month.toISOString().slice(0,8)+String(i+1).padStart(2,'0');
          const style=date===start||date===end?'sa-endpoint':date>start&&date<end?'sa-between':'';
          return `<button type="button" data-date="${date}" class="${style}" aria-label="${date}"
            ${date===today?'aria-current="date"':''}>${i+1}</button>`;
        }).join('');
    }
    function close() {
      calendar.hidden=true;
      toggle.setAttribute('aria-expanded','false');
      first='';
    }
    function open() {
      if(!calendar.hidden) return;
      if(!field.contains(document.activeElement)) toggle.focus();
      const anchor=[from.value,to.value].map(normalizeRangeDate).find(date=>date&&D.validDate(date))||D.day();
      month=new Date(anchor.slice(0,7)+'-01T00:00:00Z');
      draw();
      calendar.hidden=false;
      toggle.setAttribute('aria-expanded','true');
    }
    function rangeChanged() {
      form.querySelector('.sa-issue').textContent='';
      close();
    }
    function select(start,end) {
      from.value=start;
      to.value=end;
      rangeChanged();
      toggle.focus();
    }
    toggle.onmousedown=e=>e.preventDefault();
    toggle.onclick=()=>calendar.hidden?open():close();
    from.onclick=to.onclick=open;
    field.onclick=e=>{
      if(e.target===field || e.target===field.querySelector(':scope > span')) open();
    };
    from.oninput=to.oninput=rangeChanged;
    field.onfocusout=e=>{ if(!field.contains(e.relatedTarget)) close(); };
    field.onkeydown=e=>{
      if(e.key==='Escape'&&!calendar.hidden) {
        e.preventDefault();
        close();
        toggle.focus();
      }
    };
    calendar.onmousedown=e=>e.preventDefault();
    calendar.onclick=e=>{
      const button=e.target.closest('button');
      if(!button) return;
      const {date,month:step}=button.dataset;
      if(button.hasAttribute('data-today')) return select(D.day(),D.day());
      if(step) month.setUTCMonth(month.getUTCMonth()+Number(step));
      else if(first) return first<=date?select(first,date):select(date,first);
      else {
        first=date;
        toggle.focus();
      }
      draw();
    };
    form.addEventListener('reset',close);
    form.addEventListener('submit',close);
  }
  function pageRows(list) { return list.slice((page-1)*size,page*size); }
  function updateSelectionTools() {
    const count=$s('[data-selected-count]');
    if(count) count.textContent=String(selectedIds.size);
    host.querySelectorAll('[data-bulk]').forEach(button=>button.disabled=!selectedIds.size);
    const pageSelect=$s('[data-select-page]');
    if(pageSelect) {
      const rows=pageRows(D.filter(records,query));
      const checked=rows.filter(row=>selectedIds.has(row.id)).length;
      pageSelect.checked=rows.length>0&&checked===rows.length;
      pageSelect.indeterminate=checked>0&&checked<rows.length;
    }
  }
  function mountAccountTabs() {
    const tablist=document.createElement('div');
    tablist.className='sa-account-tabs';
    tablist.setAttribute('role','group');
    tablist.setAttribute('aria-label','账号列表类型');
    for(const [tab,label] of [['accounts','账号管理'],['daily',newAccountsLabel]]) {
      const button=document.createElement('button');
      button.type='button';
      button.className='sa-account-tab';
      button.dataset.accountTab=tab;
      button.setAttribute('aria-pressed',String(accountTab===tab));
      button.textContent=label;
      tablist.append(button);
    }
    host.prepend(tablist);
    host.querySelectorAll('[data-account-tab]').forEach(button=>{
      button.onclick=()=>{
        const nextTab=button.dataset.accountTab;
        if(nextTab===accountTab) return;
        accountTab=nextTab;
        syncTabUrl();
        if(recordsDay!==D.day()) refreshRecords();
        query=defaultQuery();
        selectedIds.clear();
        page=1;
        mountAccounts();
      };
      button.onkeydown=e=>{
        if(!['ArrowLeft','ArrowRight','Home','End'].includes(e.key)) return;
        e.preventDefault();
        const tabs=[...host.querySelectorAll('[data-account-tab]')];
        const current=tabs.indexOf(button);
        const index=e.key==='Home'?0:e.key==='End'?tabs.length-1:
          (current+(e.key==='ArrowRight'?1:tabs.length-1))%tabs.length;
        tabs[index].click();
        host.querySelector('[data-account-tab][aria-pressed="true"]').focus();
      };
    });
  }
  function mountAccounts() {
    observer?.disconnect();
    const dailyTab = accountTab==='daily';
    const searchFields = dailyTab ? newAccountFields : (regional ? regionalFields : fields);
    const hasRange = searchFields.some(([, ,type])=>type==='range');
    const fieldsClass = dailyTab ? ' sa-daily-fields' : '';
    const displayColumns = accountColumns();
    host.innerHTML = `<form class="sa-search${!dailyTab?' sa-account-search':''}" autocomplete="off">
      <fieldset><legend>条件查询</legend><div class="sa-fields${fieldsClass}">
      ${searchFields.map(([key,label,type])=>type==='range'?dateRangeField(dailyTab?D.day():''):`<label>${label}${type==='region'?
        `<select name="region">${regional?options([[area,area]],area):'<option value="">全部大区</option>'+options(D.regions,query.region||'')}</select>`:
        ['area','city'].includes(type)?`<select name="${key}"><option value="">全部${label}</option></select>`:
        Array.isArray(type)?
        `<select name="${key}"><option value="">${['audit','coverage'].includes(key)?'全部':'请选择'}</option>${options(type)}</select>`:
        `<input name="${key}" placeholder="${label}" type="${type||'text'}">`}</label>`).join('')}
      <div class="sa-search-actions">
        <button type="submit" class="sa-blue">${icon('search')}查询</button>
        <button type="submit" data-export title="按当前查询条件导出所有匹配记录（Excel）">${icon('download')}查询导出</button>
        ${dailyTab?'':'<button type="reset">清空</button>'}
      </div></div>
      <div class="sa-issue" role="alert"></div></fieldset>
      <div class="sa-tools">${regional||dailyTab?
        `<strong class="sa-scope">${icon('store')}<span data-scope-region></span></strong>
         <span>${!regional?'仅查询、导出自动新增的账号':dailyTab?'仅查询、导出本大区账号':'仅操作本大区账号'}</span>`:
        showAccountImport ? `<button type="button" class="sa-blue" data-import>${icon('upload')}追加导入(Excel)</button>
         <button type="button" class="sa-blue" data-template>${icon('download')}模板下载</button>` : ''}
        ${dailyTab?'':`<span class="sa-selection-summary">已选 <strong data-selected-count>0</strong> 个账号</span>
        <button type="button" class="sa-red" data-bulk="end" disabled>批量修改账号截止时间</button>
        <button type="button" data-bulk="reset" class="sa-red" disabled>批量密码重置</button>`}
      </div>
    </form>
    <div class="sa-grid" tabindex="0" aria-label="门店账号列表，可左右滚动">
      <table class="sa-accounts${regional&&!dailyTab?' sa-regional-accounts':''}" aria-label="${regional?area:'全部区域'}门店账号">
        <colgroup>${dailyTab?'':'<col style="width:42px">'}${displayColumns.map(([key, ,w])=>`<col data-key="${key}" style="--col-width:${w}px">`).join('')}${dailyTab?'':'<col style="width:140px">'}</colgroup>
        <thead><tr>${dailyTab?'':'<th class="sa-check-head"><input type="checkbox" data-select-page aria-label="选择本页账号"></th>'}
          ${displayColumns.map(([,label])=>`<th scope="col">${label}</th>`).join('')}
          ${dailyTab?'':'<th class="sa-fixed" scope="col">操作</th>'}</tr></thead>
        <tbody></tbody>
      </table>
      <div class="sa-empty" hidden>未找到符合条件的门店账号，请调整查询条件。${dailyTab?'':'<button type="button">清空条件</button>'}</div>
    </div>
    <div class="sa-scroll"><input type="range" min="0" value="0" aria-label="左右滚动账号列表"></div>
    <div class="sa-paging" aria-label="分页"></div>`;
    mountAccountTabs();
    const grid = $s('.sa-grid'), slider = $s('.sa-scroll input');
    const alignScroll = ()=>{
      const max = grid.scrollWidth - grid.clientWidth;
      slider.parentElement.hidden = max<=0;
      slider.max = max;
      slider.value = grid.scrollLeft;
      slider.style.setProperty('--thumb', (100*grid.clientWidth/grid.scrollWidth)+'%');
    };
    grid.onscroll=()=>{ slider.value=grid.scrollLeft; };
    slider.oninput=()=>{ grid.scrollLeft=Number(slider.value); };
    observer = new ResizeObserver(alignScroll);
    observer.observe(grid);
    observer.observe($s('.sa-accounts'));
    const form = $s('.sa-search');
    form.onreset = e=>{
      e.preventDefault();
      if(recordsDay!==D.day()) refreshRecords();
      query = defaultQuery();
      for(const field of form.querySelectorAll('input[name],select[name]')) {
        field.value=query[field.name]||'';
      }
      if(form.elements.region) rebuildLocationOptions();
      selectedIds.clear();
      page = 1;
      $s('.sa-issue').textContent = '';
      $s('.sa-grid').scrollLeft=0;
      showList();
    };
    if(!dailyTab) $s('.sa-empty button').onclick=()=>form.reset();
    form.onsubmit = e=>{
      e.preventDefault();
      if (recordsDay!==D.day()) refreshRecords();
      const data = Object.fromEntries([...new FormData(form)].map(([k,v])=>[k,v.trim()]));
      if(regional) data.region=area;
      if(dailyTab) data.daily='是';
      if(hasRange) {
        for(const key of ['startFrom','startTo']) {
          data[key]=normalizeRangeDate(data[key]);
          if(!D.validDate(data[key])) {
            $s('.sa-issue').textContent='请输入有效的账号开始日期，格式为 YYYY-MM-DD。';
            return form.elements[key].focus();
          }
          form.elements[key].value=data[key];
        }
      }
      const error = D.rangeError(data.startFrom,data.end,true);
      $s('.sa-issue').textContent=error;
      if (error) return form.elements.end.focus();
      if(data.startFrom && data.startTo && data.startFrom>data.startTo) {
        $s('.sa-issue').textContent='账号开始日期范围的结束日期不能早于起始日期';
        return form.elements.startTo.focus();
      }
      query = data;
      selectedIds.clear();
      page = 1;
      $s('.sa-grid').scrollLeft=0;
      const list=showList();
      if (e.submitter?.hasAttribute('data-export')) {
        if (!list.length) {
          $s('.sa-issue').textContent='没有可导出的账号，请调整查询条件。';
          return;
        }
        download(e.submitter,false,list);
      }
    };
    const rebuildLocationOptions=()=>{
      const region=form.elements.region.value;
      const selectedArea=form.elements.area.value;
      const scoped=records.filter(row=>!region||row.region===region);
      const areas=[...new Set(scoped.map(row=>row.area).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
      form.elements.area.innerHTML='<option value="">全部区域</option>'+options(areas,selectedArea);
      const selectedCity=form.elements.city.value;
      const cities=[...new Set(scoped.filter(row=>!selectedArea||row.area===selectedArea).map(row=>row.city).filter(Boolean))].sort((a,b)=>a.localeCompare(b,'zh-CN'));
      form.elements.city.innerHTML='<option value="">全部城市</option>'+options(cities,selectedCity);
    };
    if(hasRange) bindDateRange(form);
    if(form.elements.region) rebuildLocationOptions();
    for(const [key,value] of Object.entries(query)) {
      const field=form.elements.namedItem(key);
      if(field) field.value=value;
    }
    if(form.elements.region) {
      rebuildLocationOptions();
      form.elements.region.onchange=()=>{
        form.elements.area.value='';
        form.elements.city.value='';
        rebuildLocationOptions();
      };
      form.elements.area.onchange=()=>{
        form.elements.city.value='';
        rebuildLocationOptions();
      };
    }
    if(dailyTab) return showList();
    if(!regional && showAccountImport) {
      $s('[data-template]').onclick=e=>download(e.currentTarget,true);
      $s('[data-import]').onclick=importFile;
    }
    host.querySelectorAll('[data-bulk]').forEach(button=>button.onclick=()=>{
      if(button.dataset.bulk==='reset') resetAccount(null);
      else if(button.dataset.bulk==='end') bulkEndDate();
    });
    $s('[data-select-page]').onchange=e=>{
      for(const row of pageRows(D.filter(records,query))) {
        if(e.currentTarget.checked) selectedIds.add(row.id);
        else selectedIds.delete(row.id);
      }
      updateSelectionTools();
      showList();
    };
    $s('tbody').onclick = e=>{
      const b = e.target.closest('button');
      if (!b) return;
      const row = records.find(r=>r.id===Number(b.dataset.id));
      if (!row || (regional && row.region!==area)) return;
      if (b.dataset.action==='reset') resetAccount(row);
      else if (b.dataset.action==='edit') editAccount(row);
    };
    $s('tbody').onchange=e=>{
      const checkbox=e.target.closest('[data-account-check]');
      if(!checkbox) return;
      const id=Number(checkbox.dataset.id);
      if(checkbox.checked) selectedIds.add(id);
      else selectedIds.delete(id);
      updateSelectionTools();
    };
    showList();
  }
  function showList() {
    const displayColumns = accountColumns();
    const scopeRegion = $s('[data-scope-region]');
    if (scopeRegion) scopeRegion.textContent = area || query.region || '全部大区';
    const list = D.filter(records,query);
    const total = list.length, last = Math.ceil(total/size)||1;
    page = Math.min(Math.max(1,page),last);
    $s('tbody').innerHTML = pageRows(list).map(row=>{
      const cells = displayColumns.map(([key])=>{
        const value = escape(row[key]);
        return `<td title="${value}">${key==='phone' && !value?'<span class="sa-unset">未配置</span>':value}</td>`;
      }).join('');
      if(accountTab==='daily') return `<tr>${cells}</tr>`;
      const actions=`<button class="sa-teal" data-action="edit" data-id="${row.id}">编辑</button><button class="sa-red" data-action="reset" data-id="${row.id}">密码重置</button>`;
      return `<tr><td class="sa-check-cell"><input type="checkbox" data-account-check data-id="${row.id}" aria-label="选择${escape(row.store)}账号" ${selectedIds.has(row.id)?'checked':''}></td>${cells}<td class="sa-fixed">${actions}</td></tr>`;
    }).join('');
    $s('.sa-grid').scrollTop = 0;
    $s('.sa-empty').hidden = total>0;
    const center = Math.max(2,Math.min(page,last-1));
    const pageNumbers = [...new Set([1,center-1,center,center+1,last])].filter(n=>n<=last);
    const pager = $s('.sa-paging');
    pager.innerHTML = `<button aria-label="上一页" data-page="${page-1}" ${page<=1?'disabled':''}>‹</button>
      ${pageNumbers.map((n,i)=>(i && n>pageNumbers[i-1]+1?'<span>…</span>':'')+
        `<button data-page="${n}" ${n===page?'aria-current="page"':''}>${n}</button>`).join('')}
      <button aria-label="下一页" data-page="${page+1}" ${page>=last?'disabled':''}>›</button>
      <form><label>到第 <input type="number" inputmode="numeric" aria-label="页码" min="1" max="${last}" value="${page}" required> 页</label><button class="sa-blue">确定</button></form>
      <span role="status">共 ${total} 条</span>
      <select aria-label="每页条数">${options([10,20,30,50,100].map(n=>[n,n+' 条/页']),size)}</select>`;
    pager.onclick = e=>{
      const button=e.target.closest('[data-page]');
      if (button) {page=Number(button.dataset.page);showList();}
    };
    pager.querySelector('form').onsubmit = e=>{
      e.preventDefault();
      page = Number(pager.querySelector('input').value);
      showList();
    };
    pager.querySelector('select').onchange = e=>{
      size = Number(e.target.value);
      page = 1;
      showList();
    };
    updateSelectionTools();
    return list;
  }
  function editAccount(r) {
    modal('编辑门店账号',`<dl>
      <dt>门店名称</dt><dd>${escape(r.store)}（${escape(r.code)}）</dd>
      <dt>登录名称</dt><dd>${escape(r.login)}</dd>
      <dt>大区</dt><dd>${r.region}</dd>
      <dt>区域、城市</dt><dd>${escape(r.area)||'—'}、${escape(r.city)||'—'}</dd>
      <dt>覆盖类型</dt><dd>${escape(r.coverage)}</dd>
      <dt>每日新增账号</dt><dd>${r.daily}</dd>
      <dt>审核手机号</dt><dd>${r.phone||'未配置'} <small>由审批人管理统一维护</small></dd>
      <dt>当前状态</dt><dd>${r.status}</dd></dl>
      <label>账号开始日期<input name="start" type="date" value="${escape(D.startDate(r))}" autofocus></label>
      <label>账号截止日期<input name="end" type="date" value="${escape(r.end)}"></label>
      <p class="sa-hint">账号截止时间为空表示长期有效，截止日期当天零点起失效</p>
      <label>备注<input name="remark" maxlength="160" value="${escape(r.remark)}"></label>`,
      '保存',({start,end,remark},form)=>{
        const error = D.rangeError(start,end);
        if (error) return fail(form,'end',error);
        commit(next=>{
          assertAccountScope(next,r.id);
          const startTime = start===D.startDate(r) ? r.start : start;
          next.changes[r.id] = {...next.changes[r.id],start:startTime,end,remark:remark.trim()};
        },'门店账号已更新',true);
      });
  }
  function assertAccountScope(next,id) {
    if (regional && !D.accounts(next,area,recordsDay).some(row=>row.id===id)) {
      throw Error('账号已不属于当前大区，请刷新后重试。');
    }
  }
  function resetAccount(row) {
    const batch = row===null;
    const count = batch ? selectedIds.size : 1;
    const target = batch
      ? `<p>确认重置已勾选的 <strong>${count}</strong> 个账号的密码吗？</p>`
      : `<dl><dt>门店名称</dt><dd>${escape(row.store)}（${escape(row.region)}）</dd>
          <dt>登录名称</dt><dd>${escape(row.login)}</dd></dl>`;
    modal(batch?'批量密码重置':'密码重置',`${target}
      <div class="sa-reset-value"><span>重置后密码</span><strong>${D.defaultPassword}</strong></div>
      <p class="sa-hint">确认后，${batch?'所选账号':'该账号'}的默认密码和登录密码将同步更新。<br>仅用于原型演示，不发送短信。</p>`,
      '确认重置',()=>{
        const saved = commit(next=>{
          if (!batch) assertAccountScope(next,row.id);
          D.resetPasswords(next,batch ? selectedAccountRows(next) : [row]);
        },null,true);
        if (!saved) return;
        // All selected accounts receive the same password in this prototype.
        const id = batch ? selectedIds.values().next().value : row.id;
        const password = saved.changes[id].password;
        if (batch) {
          selectedIds.clear();
          showList();
        }
        showResetResult(batch ? `<p>已重置 <strong>${count}</strong> 个账号的密码。</p>` : target,password);
      },true);
  }
  function showResetResult(details,password) {
    modal(`<svg class="sa-success-icon" viewBox="0 0 20 20" aria-hidden="true">
      <circle cx="10" cy="10" r="10" fill="currentColor"/>
      <path d="m5.5 10 3 3 6-6" fill="none" stroke="white" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/>
      </svg>密码重置成功`,`${details}
      <div class="sa-reset-value sa-reset-result">
        <span>重置后默认密码</span><strong>${escape(password)}</strong>
        <button type="button" data-copy-password>
          <svg class="icon" viewBox="0 0 24 24" aria-hidden="true"><rect x="8" y="8" width="13" height="13" rx="2"/><path d="M5 16a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9a2 2 0 0 1 2 2"/></svg>
          <span aria-live="polite">复制</span>
        </button>
      </div>`,'确认');
    const copy = dialog.querySelector('[data-copy-password]');
    const label = copy.querySelector('span');
    const issue = dialog.querySelector('.sa-issue');
    const value = dialog.querySelector('.sa-reset-result strong');
    let timer;
    copy.onclick = async () => {
      clearTimeout(timer);
      issue.textContent = '';
      label.textContent = '复制';
      try {
        await navigator.clipboard.writeText(password);
        label.textContent = '已复制';
        timer = setTimeout(()=>{label.textContent = '复制';},2000);
      } catch {
        if (!dialog.open || !copy.isConnected) return;
        window.getSelection()?.selectAllChildren(value);
        issue.textContent = '无法自动复制，请手动复制上方密码。';
      }
    };
  }
  function selectedAccountRows(next) {
    const all=D.accounts(next,'',recordsDay);
    const rows=all.filter(row=>selectedIds.has(row.id));
    if(!rows.length||rows.length!==selectedIds.size) throw Error('所选账号已变化，请取消后重新选择。');
    if(regional&&rows.some(row=>row.region!==area)) throw Error('所选账号包含其他大区数据，请取消后重新选择。');
    return rows;
  }
  function bulkEndDate() {
    const count=selectedIds.size;
    modal('批量修改账号截止时间',`<p>将为${regional?area:''}已勾选的 <strong>${count}</strong> 个账号设置账号截止时间。</p>
      <label>账号截止时间<input name="end" type="date" autofocus></label>
      <p class="sa-hint">留空会清除这些账号的截止时间，表示账号长期有效。新日期不能早于任一账号的开始日期。</p>`,
      '确认修改',(data,form)=>{
        const end=data.end.trim();
        const dateIssue=D.rangeError('',end,true);
        if(dateIssue) return fail(form,'end','请选择有效的截止日期');
        commit(next=>{
          const rows=selectedAccountRows(next);
          const invalid=rows.find(row=>D.rangeError(D.startDate(row),end,true));
          if(invalid) throw Error(`账号「${invalid.store}」的截止时间不能早于开始时间，请调整日期或取消该账号。`);
          for(const row of rows) next.changes[row.id]={...next.changes[row.id],end};
        },`已修改 ${count} 个账号的截止时间`,true);
        selectedIds.clear();
        sync();
      });
  }
  async function download(button, template, rows=[]) {
    const title = template ? '无人门店账号导入模板' : area+(accountTab==='daily'?newAccountsLabel:'无人门店账号查询');
    const label = button.innerHTML;
    button.disabled = true;
    button.textContent = '生成中…';
    try {
      await LsmExcel.download(title,template?D.template:accountColumns(),rows,[],D.day());
      toast(template?'模板已下载':`已导出 ${rows.length} 条模拟账号`);
    } catch {
      toast('文件生成失败，请刷新后重试');
    } finally {
      button.disabled = false;
      button.innerHTML = label;
    }
  }
  function importFile() {
    let pending;
    modal('追加导入(Excel)',`<p>请选择按模板填写的 .xlsx 文件，最多 10 MB。只追加新账号，不覆盖已有数据。</p>
      <p class="sa-hint">必填活动code、大区、门店code、门店名称、登录名称。示例活动 NT_Y25MRMD_A_250301 或 DEMO_Y27。审核手机号按城市、区域、大区顺序匹配审批规则。</p>
      <p>新账号的默认密码和登录密码均为 <strong>${D.defaultPassword}</strong>。</p>
      <p class="sa-hint">账号开始日期留空时，默认为账号创建当天。覆盖类型为“${D.coverageType}”，可留空。手工导入不计入每日新增。</p>
      <p class="sa-hint">仅用于原型演示，请勿上传真实账号或个人资料。</p>
      <input type="file" aria-label="选择 Excel" accept=".xlsx" autofocus>
      <div class="sa-import-result" role="status"></div>`, '确认导入',()=>{
        if (!pending || pending.errors.length) return;
        commit(next=>{next.added=[...pending.additions,...next.added];},
          `成功追加 ${pending.additions.length} 条演示账号`);
        $s('.sa-search').reset();
      });
    const file = dialog.querySelector('input[type=file]');
    const confirm = dialog.querySelector('[type=submit]');
    const result = dialog.querySelector('.sa-import-result');
    const issue = dialog.querySelector('.sa-issue');
    confirm.disabled = true;
    file.onchange=async()=>{
      confirm.disabled = true;
      pending = null;
      result.textContent = '';
      issue.textContent = '';
      if (!file.files[0]) return;
      file.disabled=true;
      result.textContent='正在校验…';
      try {
        const recordsInFile = await LsmExcel.read(file.files[0],{
          headers:D.template.filter(([key])=>!['coverage','area','city','start'].includes(key)).map(c=>c[1]),
          optionalHeaders:['区域','城市','覆盖类型','账号开始日期','账号开始时间'], message:'表头不匹配，请下载本页模板并保留活动、大区、门店及账号列。',
        });
        const header = recordsInFile[0];
        if (Object.hasOwn(header,'账号开始日期')===Object.hasOwn(header,'账号开始时间')) {
          throw Error('请保留一个「账号开始日期」列，旧模板可使用「账号开始时间」。');
        }
        pending = D.preview(recordsInFile,records);
        const {additions,errors} = pending;
        if (errors.length) {
          result.innerHTML=`共 ${recordsInFile.length} 条，${errors.length} 条异常。整批未导入，请更正后重新选择文件。<ul>${errors.map(r=>`<li>第 ${r.line} 行，${escape(r.reason)}</li>`).join('')}</ul>`;
          return;
        }
        result.innerHTML=`已通过校验，将新增 <strong>${additions.length}</strong> 条账号。<ul>${additions.map(r=>`<li>${r.region}　${escape(r.store)}　${escape(r.login)}</li>`).join('')}</ul>`;
        confirm.disabled=false;
      } catch (err) {
        result.textContent='';
        issue.textContent=/[\u4e00-\u9fa5]/.test(err.message)?err.message:'无法读取文件，请使用本页下载的 Excel 模板。';
      } finally {
        file.disabled=false;
      }
    };
  }
  document.querySelector('#toast').setAttribute('role','status');
  render(initialPageFromUrl());
})();
