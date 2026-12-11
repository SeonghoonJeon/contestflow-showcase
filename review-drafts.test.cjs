const {test}=require('node:test'),assert=require('node:assert/strict');
const fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const source=fs.readFileSync(path.join(__dirname,'review-drafts.js'),'utf8');
const originalSubmit=fs.readFileSync(path.join(__dirname,'support','review-submit.js'),'utf8');
function setup(saved=new Map()){
  const state={token:'test-token',member:{id:1},view:'judge',judgeReviewTarget:0,modal:false,uiDialog:null},calls=[],alerts=[],listeners={};
  const tasks=[{backend:true,assignmentId:81,applicationId:501,contest:{backendId:42,title:'공모전',shortTitle:'공모전',thumb:'blue'},applicant:'제출작',status:'미평가',files:[],reviewComment:'',criteria:[
    {id:7,type:'SCORE',name:'적합성',max:20,value:null},{id:8,type:'SCORE',name:'구현',max:25,value:null},{id:9,type:'CHECK',name:'서류',max:15,checked:false}]}];
  let root=null,fields={},dialog=async()=>null,handler=async()=>({}),serverTask=JSON.parse(JSON.stringify(tasks[0]));
  const document={activeElement:null,getElementById:id=>id==='judgeReviewEditor'?root:fields[id] || null};
  const storage={get length(){return saved.size;},key:i=>[...saved.keys()][i] ?? null,getItem:key=>saved.get(key)||null,setItem:(key,value)=>saved.set(key,value),removeItem:key=>saved.delete(key)};
  const context=vm.createContext({state,judgeTasks:tasks,accountEpoch:3,sessionStorage:storage,document,
    window:{addEventListener:(name,fn)=>listeners[name]=fn},escapeHtml:value=>String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#39;'),
    shortTitleHtml:value=>String(value),FileList:()=>'',alert:message=>alerts.push(message),
    apiRequest:async(url,options)=>{calls.push({url,options});const result=await handler(url,options);
      serverTask.reviewComment=options.body.overallComment;serverTask.status=options.body.finalSubmit?'제출완료':'평가중';
      for(const score of options.body.scores){const c=serverTask.criteria.find(c=>c.id===score.criterionId);c.value=score.score;c.checked=score.checked;}return result;},
    refreshJudgeData:async()=>{context.judgeTasks=[JSON.parse(JSON.stringify(serverTask))];},
    setView:view=>{state.view=view;render();},
    openUiDialog:async()=>{state.uiDialog={};render();const result=await dialog();state.uiDialog=null;render();return result;}
  });
  vm.runInContext(source,context);vm.runInContext(originalSubmit,context);
  const run=code=>vm.runInContext(code,context);
  function mount(){
    fields={};root=null;if(state.view!=='judge' || state.judgeReviewTarget==null)return;
    const task=context.judgeTasks[state.judgeReviewTarget];if(!task)return;
    context.mountTask=task;const draft=run('judgeReviewDraftFor(mountTask)'),baseline=draft?.baseline || run('JSON.stringify(judgeReviewValues(mountTask))');
    const inputs=task.criteria.map((criterion,i)=>{
      const value=draft?.values.scores[i];const input={id:'scoreInput'+i,dataset:{reviewCriterion:String(criterion.id),reviewType:criterion.type},value:value?value.value:String(criterion.value ?? ''),checked:value?value.checked:!!criterion.checked,disabled:task.status==='제출완료',focus(){document.activeElement=this;}};
      fields[input.id]=input;return input;
    });
    const comment={id:'overallComment',value:draft?draft.values.comment:task.reviewComment || '',disabled:task.status==='제출완료',focus(){document.activeElement=this;},setSelectionRange(start,end){this.selectionStart=start;this.selectionEnd=end;}};fields.overallComment=comment;
    const note={textContent:''},buttons=[{dataset:{reviewSubmit:'임시 저장'}},{dataset:{reviewSubmit:'최종 제출'}}];
    root={dataset:{reviewKey:run('judgeReviewDraftKey(mountTask)'),reviewOwner:run('judgeReviewAccount()'),reviewRubric:run('judgeReviewRubric(mountTask)'),reviewBaseline:baseline,reviewLocked:String(task.status==='제출완료')},
      setAttribute(){},contains:input=>inputs.includes(input) || input===comment,
      querySelector:selector=>selector==='#overallComment'?comment:selector==='[data-review-draft-status]'?note:null,
      querySelectorAll:selector=>selector==='[data-review-criterion]'?inputs:selector==='[data-review-input]'?[...inputs,comment]:selector==='[data-review-submit]'?buttons:[]};
  }
  function render(){const focus=run('captureJudgeReviewDraft()');mount();context.focusSnapshot=focus;run('restoreJudgeReviewFocus(focusSnapshot)');}
  context.render=render;mount();
  function fill(){fields.scoreInput0.value='16.5';fields.scoreInput1.value='0';fields.scoreInput2.checked=true;fields.overallComment.value='작성 중인 의견\n둘째 줄';run('captureJudgeReviewDraft()');}
  return {state,saved,calls,alerts,listeners,context,document,storage,run,render,mount,fill,fields:()=>fields,root:()=>root,
    setDialog:value=>{dialog=value;},setHandler:value=>{handler=value;}};
}

test('notification and dialog rerenders preserve decimal and zero scores checkboxes comments and focus',()=>{
  const h=setup();h.fill();h.document.activeElement=h.fields().overallComment;h.document.activeElement.selectionStart=3;h.document.activeElement.selectionEnd=5;
  h.state.notificationOpen=true;h.render();h.state.notificationOpen=false;h.render();
  assert.equal(h.fields().scoreInput0.value,'16.5');assert.equal(h.fields().scoreInput1.value,'0');assert.equal(h.fields().scoreInput2.checked,true);
  assert.equal(h.fields().overallComment.value,'작성 중인 의견\n둘째 줄');assert.equal(h.document.activeElement,h.fields().overallComment);assert.equal(h.document.activeElement.selectionStart,3);
  assert.equal(h.calls.length,0);
});
test('leaving the list and reopening after task reordering restores by assignment rather than index',()=>{
  const h=setup();h.fill();h.state.judgeReviewTarget=null;h.render();
  const original=h.context.judgeTasks[0],other=JSON.parse(JSON.stringify(original));other.assignmentId=82;other.applicationId=502;
  h.context.judgeTasks=[other,original];h.state.judgeReviewTarget=0;h.render();assert.equal(h.fields().scoreInput0.value,'');assert.equal(h.fields().overallComment.value,'');
  h.state.judgeReviewTarget=1;h.render();assert.equal(h.fields().scoreInput0.value,'16.5');assert.equal(h.fields().overallComment.value,'작성 중인 의견\n둘째 줄');
});
test('reloading the same tab restores the draft while logout clears private review data',()=>{
  const h=setup();h.fill();const afterReload=setup(h.saved);assert.equal(afterReload.fields().scoreInput0.value,'16.5');assert.equal(afterReload.fields().scoreInput2.checked,true);
  afterReload.run('clearJudgeReviewDrafts()');afterReload.state.member={id:2};afterReload.context.accountEpoch++;
  afterReload.render();assert.equal(afterReload.saved.size,0);assert.equal(afterReload.fields().scoreInput0.value,'');
});
test('invalid or changed rubrics and completed submissions cannot restore stale scores',()=>{
  for(const change of [task=>{task.criteria[0].id=70;},task=>{task.status='제출완료';}]){
    const h=setup();h.fill();change(h.context.judgeTasks[0]);h.mount();assert.equal(h.fields().scoreInput0.value,'');assert.equal(h.saved.size,0);
  }
  const h=setup();h.fill();for(const key of h.saved.keys())h.saved.set(key,'{broken json');h.run('judgeReviewDrafts.clear()');h.mount();assert.equal(h.fields().scoreInput0.value,'');
});
test('disabled browser storage still preserves edits across in-page rerenders',()=>{
  const h=setup();h.storage.setItem=()=>{throw new Error('blocked');};h.fill();h.render();assert.equal(h.fields().scoreInput0.value,'16.5');assert.equal(h.fields().overallComment.value,'작성 중인 의견\n둘째 줄');
});
test('validation failures and cancelled final confirmation keep all edited fields without an API save',async()=>{
  const h=setup();h.fill();h.fields().scoreInput1.value='';await h.run('submitReview(0,true)');h.render();
  assert.match(h.alerts.at(-1),/점수를 입력/);assert.equal(h.fields().scoreInput0.value,'16.5');assert.equal(h.fields().scoreInput2.checked,true);
  h.fields().scoreInput1.value='0';h.setDialog(async()=>null);await h.run('submitReview(0,true)');h.render();
  assert.equal(h.calls.length,0);assert.equal(h.fields().scoreInput1.value,'0');assert.equal(h.fields().overallComment.value,'작성 중인 의견\n둘째 줄');assert.equal(h.fields().scoreInput0.disabled,false);
});
test('failed temporary save retains edits and a successful retry clears only its saved draft',async()=>{
  const h=setup();h.fill();h.setHandler(async()=>{throw new Error('network');});await h.run('submitReview(0,false)');h.render();
  assert.equal(h.saved.size,1);assert.equal(h.fields().scoreInput0.value,'16.5');assert.equal(h.fields().scoreInput0.disabled,false);
  h.setHandler(async()=>({}));await h.run('submitReview(0,false)');assert.equal(h.saved.size,0);assert.equal(h.fields().scoreInput0.value,'16.5');
  h.render();assert.equal(h.saved.size,0);assert.equal(h.calls.length,2);assert.equal(h.calls[1].options.body.finalSubmit,false);
});

test('cancelling final submission never changes the saved task or brings back cleared draft values',async()=>{
  const h=setup();h.fill();await h.run('submitReview(0,true)');assert.equal(h.context.judgeTasks[0].criteria[0].value,null);assert.equal(h.context.judgeTasks[0].reviewComment,'');
  h.fields().scoreInput0.value='';h.fields().scoreInput1.value='';h.fields().scoreInput2.checked=false;h.fields().overallComment.value='';
  h.run('captureJudgeReviewDraft()');h.render();assert.equal(h.saved.size,0);assert.equal(h.fields().scoreInput0.value,'');assert.equal(h.fields().overallComment.value,'');
});
test('repeated save clicks send one request and keep input disabled until the response',async()=>{
  const h=setup();h.fill();let finish;h.setHandler(()=>new Promise(resolve=>finish=resolve));
  const pending=h.run('submitReview(0,false)');await h.run('submitReview(0,false)');assert.equal(h.calls.length,1);assert.equal(h.fields().scoreInput0.disabled,true);
  finish({});await pending;assert.equal(h.fields().scoreInput0.disabled,false);assert.equal(h.saved.size,0);
});
test('a late save response cannot clear or reopen a different logged-in account',async()=>{
  const h=setup();h.fill();let finish;h.setHandler(()=>new Promise(resolve=>finish=resolve));const pending=h.run('submitReview(0,false)');
  h.run('clearJudgeReviewDrafts()');h.state.member={id:2};h.context.accountEpoch++;h.state.view='main';h.state.judgeReviewTarget=null;h.render();
  finish({});await pending;assert.equal(h.state.view,'main');assert.equal(h.root(),null);assert.equal(h.saved.size,0);
});
test('final save clears its draft and closing a dirty review warns before leaving',async()=>{
  const h=setup();let warned=false;const event={preventDefault(){warned=true;}};h.listeners.beforeunload(event);assert.equal(warned,false);
  h.fill();h.listeners.beforeunload(event);assert.equal(warned,true);
  h.setDialog(async()=>({confirmed:true}));await h.run('submitReview(0,true)');assert.equal(h.saved.size,0);assert.equal(h.state.judgeReviewTarget,null);assert.equal(h.state.judgeMenu,'심사 완료');
});
test('restored comments and score text cannot inject markup into the review page',()=>{
  const h=setup();h.fill();h.fields().overallComment.value='</textarea><script>bad</script>';h.run('captureJudgeReviewDraft()');
  const result=h.run('JudgeReviewForm(judgeTasks[0])');assert.doesNotMatch(result,/<script>bad/);assert.match(result,/&lt;\/textarea&gt;/);
});
