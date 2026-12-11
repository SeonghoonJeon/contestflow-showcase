const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'..','navigation.js'),'utf8');
const account=fs.readFileSync(path.join(__dirname,'account-session.js'),'utf8');
const key='contestflow_navigation_v1';
function bookmark(extra={}){return {version:1,memberId:'1',view:'judge',role:'judge',judgeMenu:'배정된 심사',judgeContestId:'42',assignmentId:'88',judgeStatusFilter:'전체',...extra};}
function setup(page=bookmark(),options={}){
  const member={id:1,nickname:'회원',roles:['APPLICANT','CREATOR','JUDGE'],...options.member};
  const state={token:options.guest?'':'token',member:options.guest?null:member,role:'guest',view:'main',judgeReviewTarget:null,judgePledgeContestId:null,judgeContestId:null};
  const saved=new Map(page?[[key,JSON.stringify(page)]]:[]),local=new Map(state.token?[['contestflow_auth_token',state.token]]:[]),listeners={},opened=[];
  let load=async()=>{},fetcher=async()=>({ok:true,status:200,text:async()=>JSON.stringify(member)});
  const context=vm.createContext({state,URLSearchParams,FormData:class{},
    sessionStorage:{getItem:k=>saved.get(k)||null,setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)},
    localStorage:{getItem:k=>local.get(k)||null,setItem:(k,v)=>local.set(k,v),removeItem:k=>local.delete(k)},
    window:{location:{search:options.search || ''},addEventListener:(name,fn)=>listeners[name]=fn},
    document:{getElementById:()=>null},app:{insertAdjacentHTML:()=>{}},
    hasRole:role=>state.member?.roles.includes({applicant:'APPLICANT',admin:'CREATOR',judge:'JUDGE'}[role]),
    roleFromMember:()=> 'applicant',displayNameFromMember:m=>m.nickname,syncSocialConnections:()=>{},escapeHtml:String,
    loadRoleData:async()=>load(),fetch:async()=>fetcher(),render:()=>vm.runInContext('rememberNavigation()',context),
    openDetail:async id=>{opened.push(id);state.view='detail';},
    openContestEdit:async id=>opened.push('edit:'+id),openAdminApplicationDetail:async id=>opened.push('application:'+id),openResultPreview:async id=>opened.push('result:'+id),loadDemoCredentials:async()=>opened.push('credentials'),
    contests:[{id:'api-42',backendId:42}],applications:[{id:501}],creatorContests:[{backendId:42}],adminApplications:[{id:501,contestId:42}],
    judgeTasks:[{assignmentId:77,contest:{backendId:99}},{assignmentId:88,contest:{backendId:42}}]
  });
  vm.runInContext(account,context);vm.runInContext(source,context);
  return {state,saved,local,context,listeners,opened,run:code=>vm.runInContext(code,context),setLoad:value=>load=value,setFetch:value=>fetcher=value};
}
test('startup does not replace a saved page with main and restores the role before loading its data',async()=>{
  const h=setup(),before=h.saved.get(key),roles=[];h.run('rememberNavigation()');assert.equal(h.saved.get(key),before);
  h.setLoad(async()=>{roles.push(h.state.role);h.run('rememberNavigation()');assert.equal(h.saved.get(key),before);});
  assert.equal(await h.run('restoreSession()'),true);assert.deepEqual(roles,['judge']);assert.equal(h.state.view,'judge');assert.equal(h.state.judgeContestId,'42');
  assert.equal(h.state.judgeReviewTarget,1);assert.equal(JSON.parse(h.saved.get(key)).assignmentId,'88');
});
test('contest selection and its status filter survive a reload without opening an arbitrary review',async()=>{
  const h=setup(bookmark({assignmentId:null,judgeStatusFilter:'평가중'}));await h.run('restoreSession()');
  assert.equal(h.state.view,'judge');assert.equal(h.state.judgeContestId,'42');assert.equal(h.state.judgeReviewTarget,null);assert.equal(h.state.judgeStatusFilter,'평가중');
  h.state.judgeReviewTarget=0;h.listeners.beforeunload();assert.equal(JSON.parse(h.saved.get(key)).assignmentId,'77');
});
test('removed assignments and unopened main review access restore only the accessible list or pledge',async()=>{
  for(const kind of ['removed','locked','pledge']){
    const h=setup();if(kind==='removed')h.context.judgeTasks=[];
    else h.context.judgeTasks[1][kind==='locked'?'workflowLocked':'pledgePending']=true;
    await h.run('restoreSession()');assert.equal(h.state.judgeReviewTarget,null);
    assert.equal(h.state.judgePledgeContestId,kind==='pledge'?42:null);if(kind==='removed')assert.equal(h.state.judgeContestId,null);
  }
});
test('a bookmark belonging to another member or a revoked role never restores its private page',async()=>{
  for(const options of [{member:{id:2}},{member:{roles:['APPLICANT']}}]){
    const h=setup(bookmark(),options);await h.run('restoreSession()');assert.equal(h.state.view,'main');assert.equal(h.state.judgeReviewTarget,null);
    assert.equal(JSON.parse(h.saved.get(key)).view,'main');
  }
});
test('a fresh login discards the old bookmark and continues to land on main',async()=>{
  const h=setup();h.run('clearSavedNavigation()');h.state.view='main';h.state.role='judge';await h.run('restoreSession()');
  assert.equal(h.state.view,'main');assert.equal(JSON.parse(h.saved.get(key)).view,'main');
});
test('an interrupted authentication leaves the bookmark intact and retry restores the intended review',async()=>{
  const h=setup(),before=h.saved.get(key);h.setFetch(async()=>{throw new Error('offline');});assert.equal(await h.run('restoreSession()'),false);
  assert.equal(h.saved.get(key),before);h.setFetch(async()=>({ok:true,status:200,text:async()=>JSON.stringify(h.state.member)}));
  await h.run('restoreSession()');assert.equal(h.state.view,'judge');assert.equal(h.state.judgeReviewTarget,1);
});
test('explicit OAuth and invitation entries take priority over a previous page bookmark',async()=>{
  for(const search of ['?social=success','?social_error=cancelled','?invite=DEMO']){
    const h=setup(bookmark(),{search});h.state.view='mypage';h.state.applicantMenu='내 정보 수정';await h.run('restoreSession()');
    assert.equal(h.state.view,'mypage');assert.equal(h.state.applicantMenu,'내 정보 수정');assert.equal(h.state.judgeReviewTarget,null);
  }
});
test('public contest detail restores for guests using a stable existing contest ID',async()=>{
  const h=setup(bookmark({memberId:null,view:'detail',role:'guest',contestId:'42'}),{guest:true});await h.run('restoreSession()');
  assert.deepEqual(h.opened,['api-42']);assert.equal(h.state.view,'detail');
  const missing=setup(bookmark({memberId:null,view:'detail',role:'guest',contestId:'999'}),{guest:true});await missing.run('restoreSession()');assert.equal(missing.state.view,'main');assert.equal(missing.opened.length,0);
});
test('site administration and selected creator resources require current permission and ownership',async()=>{
  const denied=setup(bookmark({view:'admin',role:'admin',adminMenu:'사이트 관리'}));await denied.run('restoreSession()');assert.equal(denied.state.adminMenu,'공모전 관리');
  assert.equal(denied.opened.length,0);
  const allowed=setup(bookmark({view:'admin',role:'admin',adminMenu:'사이트 관리'}));allowed.state.siteAdmin=true;await allowed.run('restoreSession()');assert.equal(allowed.state.adminMenu,'사이트 관리');assert.deepEqual(allowed.opened,['credentials']);
  const own=setup(bookmark({view:'admin',role:'admin',adminMenu:'공모전 수정',editingContestId:'42',adminScopeId:'42'}));await own.run('restoreSession()');assert.deepEqual(own.opened,['edit:42']);assert.equal(own.state.adminContestScopeId,'42');
  const other=setup(bookmark({view:'admin',role:'admin',adminMenu:'공모전 수정',editingContestId:'999'}));await other.run('restoreSession()');assert.equal(other.opened.length,0);assert.equal(other.state.adminMenu,'공모전 관리');
});
test('malformed or unavailable browser storage cannot break normal login restoration',async()=>{
  const h=setup();h.saved.set(key,'{broken');await h.run('restoreSession()');assert.equal(h.state.view,'main');
  const blocked=setup();blocked.context.sessionStorage.getItem=()=>{throw new Error('denied');};blocked.context.sessionStorage.setItem=()=>{throw new Error('denied');};await blocked.run('restoreSession()');assert.equal(blocked.state.view,'main');
});
test('navigation explicitly chosen while loading is not replaced by a late restore response',async()=>{
  const h=setup();let finish;h.setLoad(()=>new Promise(resolve=>finish=resolve));const pending=h.run('restoreSession()');
  await new Promise(resolve=>setImmediate(resolve));h.run('navigationChanged()');h.state.view='detail';finish();await pending;assert.equal(h.state.view,'detail');
});
