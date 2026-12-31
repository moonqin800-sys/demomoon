(function model(root) {
  'use strict';

  const regions = ['东区','南区','西区','北区'];
  // Prototype only. Keep the eight zeros as text in both the table and Excel.
  const defaultPassword = '00000000';
  const coverageType = '无人覆盖';
  const locations = [
    [['浦东新区','上海'],['西湖区','杭州'],['工业园区','苏州'],['鄞州区','宁波'],['秦淮区','南京'],['包河区','合肥'],['瓯海区','温州'],['惠山区','无锡']],
    [['天河区','广州'],['南山区','深圳'],['香洲区','珠海'],['岳麓区','长沙'],['南海区','佛山'],['湖里区','厦门'],['南城区','东莞'],['丰泽区','泉州']],
    [['锦江区','成都'],['高新区','西安'],['江北区','重庆'],['盘龙区','昆明'],['观山湖区','贵阳'],['城关区','兰州'],['涪城区','绵阳'],['青秀区','南宁']],
    [['朝阳区','北京'],['南开区','天津'],['市南区','青岛'],['沈河区','沈阳'],['长安区','石家庄'],['历下区','济南'],['高新区','大连'],['道里区','哈尔滨']],
  ];
  const activities = {
    NT_Y25MRMD_A_250301: 'Y25 无人门店新学员活动',
    DEMO_Y27: 'Y27 无导门店招新（演示）',
  };
  // Match the prototype's existing buy-gift activities by code, including those on imported accounts.
  const giftActivities = new Map(typeof activityManageItems==='undefined'
    ? [['B_RKAMDMD_A_260801','RKA无导门店买赠活动']]
    : activityManageItems.filter(item=>item.type==='buyfree_cam').map(item=>[item.code,item.name]));
  const stores = [
    ['上海浦江路','杭州城西','苏州金鸡湖','宁波万达','南京新街口','合肥滨湖','温州南站','无锡惠山'],
    ['广州天河','深圳南山','珠海香洲','长沙岳麓','佛山桂城','厦门湖里','东莞南城','泉州丰泽'],
    ['成都春熙路','西安高新','重庆北城','昆明盘龙','贵阳观山湖','兰州城关','绵阳涪城','南宁青秀'],
    ['北京朝阳','天津南开','青岛市南','沈阳北站','石家庄长安','济南历下','大连高新','哈尔滨道里'],
  ];
  const pad = (n) => String(n).padStart(2,'0');
  function timestamp(date = new Date()) {
    const local = new Date(date.getTime() + 8 * 3600000);
    return local.toISOString().slice(0,19).replace('T',' ');
  }
  const day = () => timestamp().slice(0,10);
  // The automatic start includes the opening time. Date controls compare calendar days.
  const startDate = row => (row.start || '').slice(0,10);
  const validMobile = (value) => /^1[3-9]\d{9}$/.test(value);
  const validDate = (value) => !value || (/^\d{4}-\d{2}-\d{2}$/.test(value) &&
    Number.isFinite(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value);
  function rangeError(start, end, allowSameDay=false) {
    if (!validDate(start) || !validDate(end)) return '日期请使用 YYYY-MM-DD 格式';
    if (start && end && start > end) return '账号截止日期不能早于账号开始日期';
    if (!allowSameDay && start && start===end) return '账号截止日期须晚于开始日期';
    return '';
  }
  function status(row, today) {
    if (startDate(row) > today) return '未生效';
    if (row.end && row.end <= today) return '已失效';
    return '有效';
  }
  function defaults() {
    return {
      approvers:regions.map((region,i)=>({
        id:'default-'+region,region,area:'',city:'',name:['陈佳','林悦','周岚','赵欣'][i],
        mobile:`1380000000${i+1}`,created:'2026-12-11 20:28:54',updated:'2026-12-11 20:28:54',operator:'系统',
      })),
      changes:{}, added:[],
    };
  }
  function seed(i) {
    const zone = i % 4, chain = Math.floor(i / 4), series = Math.floor(chain/8);
    const code = String(10100001 + i * 7);
    const brand = ['爱婴室','孩子王','乐友','爱婴岛','贝贝熊'][chain % 5];
    const store = `${brand}${stores[zone][chain%8]}${series ? series+1+'号' : ''}店`;
    const [area,city]=locations[zone][chain%8];
    const created = `2026-12-${pad(11 - (chain%9))} ${pad(20 - (chain%10))}:${pad(28+i%30)}:54`;
    const audit = ['','审核通过','待审核','审核驳回'][chain%4];
    return {
      id:3929+i, campaign:i%7===6 ? 'DEMO_Y27' : 'NT_Y25MRMD_A_250301',
      code, store, region:regions[zone], area, city, userCode:i%3===0 ? '' : `U${code}`, login:'VCCR'+code,
      password:`demo${(1427 + i*37)%10000}`, remark: i<10?'20261211 运营手工导入':'门店账号批量导入',
      created, updated:created, gift:i%3===2 ? 'B_RKAMDMD_A_260801':'',
      start:i%19===17 ? '2099-01-01' : '2026-12-01',
      end:i%13===11 && i%19!==17 ? '2026-12-15' : '',
      auditAt:audit && audit!=='待审核' ? '2026-12-12 10:35:28' : '', audit,
    };
  }
  // Key each sample by its creation date. Yesterday's edits must never apply to today's batch.
  const dailyCount = 16, sampleDays = 7, dayMs = 86400000;
  // Keep earlier daily samples unchanged as the rolling seven-day window moves.
  const firstNewSampleDay = '2026-12-31';
  const legacyCount = 3441 - dailyCount * sampleDays;
  function dailySeed(index, dayNumber) {
    const serial = dayNumber*dailyCount + index;
    const row = seed(serial);
    const store = ['母婴坊','爱婴家','乐宝贝','小脚丫'][Math.floor(serial/32)%4] +
      stores[index%4][Math.floor(serial/4)%8]+'店';
    const date = new Date(dayNumber*dayMs).toISOString().slice(0,10);
    const created = date+' 00:00:00';
    return {...row, store, daily:'是', created, updated:created, remark:'每日新增账号',
      password:date>=firstNewSampleDay ? defaultPassword : row.password,
      gift:'', start:created, end:'', audit:'', auditAt:''};
  }
  function accounts(state, scope, today = day()) {
    if (scope && !regions.includes(scope)) return [];
    const rows = [];
    function add(base) {
      if (scope && base.region !== scope) return;
      const r = {...base,...state.changes[base.id]};
      r.activity = activities[r.campaign];
      r.daily = base.daily || '否';
      r.coverage = coverageType;
      // Both columns use the same saved value, including any pre-existing reset.
      r.defaultPassword = r.password;
      r.kaType = 'MBS';
      r.giftActivity = giftActivities.get(r.gift)||'';
      const approver = resolveApprover(state.approvers,r.region,r.area,r.city);
      r.phone = approver?.mobile || '';
      r.approverId = approver?.id || '';
      r.status = status(r,today);
      rows.push(r);
    }
    state.added.forEach(add);
    const currentDay = Date.parse(today)/dayMs;
    for (let offset=0; offset<sampleDays; offset++) {
      for (let i=0; i<dailyCount; i++) add(dailySeed(i,currentDay-offset));
    }
    for (let i=0; i<legacyCount; i++) add(seed(i));
    // Retain any previously edited records from the older demo fixture.
    for (let i=legacyCount; i<3441; i++) {
      if (state.changes[3929+i]) add(seed(i));
    }
    return rows;
  }
  function priority(person) {
    return person.city ? '城市' : person.area ? '区域' : '大区';
  }
  function resolveApprover(approvers,region,area='',city='') {
    const candidates=(approvers||[]).filter(person=>person.region===region);
    return candidates.find(person=>person.city && person.area===area && person.city===city)
      || candidates.find(person=>person.area && person.area===area && !person.city)
      || candidates.find(person=>!person.area && !person.city)
      || null;
  }
  const approverTemplate=[
    ['region','大区'],['area','区域'],['city','城市'],['name','审批人姓名'],['mobile','审批手机号'],
  ];
  function previewApprovers(records,current) {
    const existing=new Map(current.map(person=>[
      [person.region,person.area||'',person.city||''].join('\u001f'),person,
    ]));
    const seen=new Set(),upserts=[],errors=[];
    for(const record of records) {
      const person=Object.fromEntries(approverTemplate.map(([key,label])=>[key,String(record[label]||'').trim()]));
      const issues=[];
      if(!regions.includes(person.region)) issues.push('大区应为东区、南区、西区或北区');
      if(person.area.length>80||person.city.length>80) issues.push('区域和城市名称请控制在80字以内');
      if(person.city&&!person.area) issues.push('城市级规则需要填写所属区域');
      if(person.name.length>20) issues.push('审批人姓名请控制在20字以内');
      if(!validMobile(person.mobile)) issues.push('审批手机号应为有效的11位手机号');
      const key=[person.region,person.area,person.city].join('\u001f');
      if(seen.has(key)) issues.push('导入文件中存在重复的大区、区域、城市范围');
      if(issues.length) {
        errors.push({line:record._line,reason:issues.join('，')});
        continue;
      }
      seen.add(key);
      const matched=existing.get(key);
      upserts.push({
        id:matched?.id||`approver-import-${Date.now().toString(36)}-${upserts.length}`,
        ...person,
        created:matched?.created||matched?.updated||timestamp(),
        updated:timestamp(),
        matched:Boolean(matched),
      });
    }
    return {upserts,errors,matched:upserts.filter(person=>person.matched).length,
      added:upserts.filter(person=>!person.matched).length};
  }
  function filter(rows, q) {
    const matches = (s, key) => !key || String(s).toLowerCase().includes(key.toLowerCase());
    return rows.filter(r => ['campaign','region','area','city','status','audit','daily','coverage'].every(k=>!q[k] || r[k]===q[k])
      && (!q.startFrom || startDate(r) >= q.startFrom)
      && (!q.startTo || (r.start && startDate(r) <= q.startTo))
      && (!q.end || (r.end && r.end <= q.end))
      && (matches(r.login,q.user) || matches(r.userCode,q.user) || matches(r.store,q.user))
      && matches(r.code,q.code) && matches(r.gift,q.gift) && matches(r.mobile || r.phone,q.phone));
  }
  const template = [
    ['campaign','活动code'],['region','大区'],['area','区域'],['city','城市'],
    ['code','门店code'],['store','门店名称'],
    ['userCode','用户code'],['login','登录名称'],['remark','备注'],['gift','买赠code'],
    ['start','账号开始日期'],['end','账号截止时间'],['coverage','覆盖类型'],
  ];
  function preview(records, current) {
    const logins = new Set(current.map(r=>r.login.toLowerCase()));
    const stores = new Set(current.map(r=>r.campaign+'|'+r.code));
    const additions = [], errors = [];
    let nextId = current.reduce((max,r)=>r.daily==='是'?max:Math.max(r.id,max),7369);
    const created = timestamp();
    for (const record of records) {
      const r = Object.fromEntries(template.map(([key,label])=>[key, String(record[label] || '').trim()]));
      // Accept the previous Excel header without changing the stored timestamp.
      if (!Object.hasOwn(record,'账号开始日期')) r.start = String(record['账号开始时间'] || '').trim();
      const problem = [];
      if (!Object.hasOwn(activities,r.campaign)) problem.push('活动code不存在');
      if (!regions.includes(r.region)) problem.push('大区应为东区、南区、西区或北区');
      if (r.area.length>80 || r.city.length>80) problem.push('区域和城市名称请控制在80字以内');
      if (r.coverage && r.coverage!==coverageType) problem.push(`覆盖类型请填写“${coverageType}”或留空`);
      r.coverage = coverageType;
      if (!r.store || !r.code || !r.login) problem.push('门店名称、门店code、登录名称必填');
      if (Object.values(r).some(s=>s.length>160)) problem.push('单项内容请控制在160字以内');
      const dateIssue = rangeError(r.start || created.slice(0,10),r.end);
      if (dateIssue) problem.push(dateIssue);
      const key = r.campaign+'|'+r.code, login = r.login.toLowerCase();
      if (logins.has(login)) problem.push('登录名称重复');
      if (stores.has(key)) problem.push('活动内门店重复');
      if (problem.length) {
        errors.push({line:record._line, reason:problem.join('，')});
        continue;
      }
      logins.add(login);
      stores.add(key);
      additions.push({...r,id:++nextId,created,start:r.start || created,updated:created,password:defaultPassword,audit:'',auditAt:''});
    }
    return {additions,errors};
  }
  function resetPasswords(state, rows) {
    const updated = timestamp();
    for (const {id} of rows) {
      state.changes[id] = {...state.changes[id], password:defaultPassword, updated};
    }
  }
  const api = {regions,coverageType,activities,defaults,accounts,filter,template,approverTemplate,preview,previewApprovers,day,timestamp,startDate,validMobile,validDate,rangeError,status,priority,resolveApprover,defaultPassword,resetPasswords};
  if (typeof module !== 'undefined') module.exports = api;
  else root.StoreAccounts = api;
})(globalThis);
