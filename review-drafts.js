const judgeReviewDrafts=new Map();
const judgeReviewRequests=new Map();
const judgeReviewDraftPrefix='contestflow_review_draft_v1:';
function judgeReviewAccount(){return state.token && state.member?.id != null ? `${state.member.id}:${accountEpoch}` : '';}
function judgeReviewDraftKey(task){
  return task?.backend && state.member?.id != null && task.assignmentId != null
    ? `${judgeReviewDraftPrefix}${state.member.id}:${task.assignmentId}:${task.applicationId}:${task.contest?.backendId}` : '';
}
function judgeReviewRubric(task){return JSON.stringify((task.criteria || []).map(c=>[String(c.id),c.type,Number(c.max)]));}
function judgeReviewValues(task){return {scores:(task.criteria || []).map(c=>({id:String(c.id),type:c.type,value:c.type==='CHECK'?'':String(c.value ?? ''),checked:c.type==='CHECK' && !!c.checked})),comment:task.reviewComment || ''};}
function removeJudgeReviewDraft(key){
  judgeReviewDrafts.delete(key);
  try{sessionStorage.removeItem(key);}catch(error){}
}
function clearJudgeReviewDrafts(){
  judgeReviewDrafts.clear();judgeReviewRequests.clear();
  try{
    const prefix=`${judgeReviewDraftPrefix}${state.member?.id}:`;
    const keys=Array.from({length:sessionStorage.length},(_,i)=>sessionStorage.key(i));
    keys.filter(key=>key?.startsWith(prefix)).forEach(key=>sessionStorage.removeItem(key));
  }catch(error){}
}
function judgeReviewDraftFor(task){
  const key=judgeReviewDraftKey(task);
  if(!key || !judgeReviewAccount())return null;
  if(task.status==='제출완료' || task.workflowLocked || task.pledgePending){removeJudgeReviewDraft(key);return null;}
  let draft=judgeReviewDrafts.get(key);
  if(!draft){try{draft=JSON.parse(sessionStorage.getItem(key) || 'null');}catch(error){}}
  const rubric=judgeReviewRubric(task);
  if(!draft || draft.key!==key || draft.rubric!==rubric || !Array.isArray(draft.values?.scores)
      || draft.values.scores.length!==(task.criteria || []).length || typeof draft.values.comment!=='string'
      || draft.values.scores.some((v,i)=>v.id!==String(task.criteria[i].id) || v.type!==task.criteria[i].type || typeof v.value!=='string' || typeof v.checked!=='boolean')){
    if(draft)removeJudgeReviewDraft(key);return null;
  }
  judgeReviewDrafts.set(key,draft);return draft;
}
function captureJudgeReviewDraft(){
  const root=document.getElementById('judgeReviewEditor');
  if(!root || root.dataset.reviewOwner!==judgeReviewAccount() || root.dataset.reviewCommitted==='true')return null;
  const task=judgeTasks.find(item=>judgeReviewDraftKey(item)===root.dataset.reviewKey);
  if(!task || task.status==='제출완료' || task.workflowLocked || task.pledgePending || judgeReviewRubric(task)!==root.dataset.reviewRubric)return null;
  const inputs=Array.from(root.querySelectorAll('[data-review-criterion]'));
  if(inputs.length!==task.criteria.length)return null;
  const values={scores:inputs.map(input=>({id:input.dataset.reviewCriterion,type:input.dataset.reviewType,
    value:input.dataset.reviewType==='CHECK'?'':input.value,checked:input.dataset.reviewType==='CHECK' && input.checked})),comment:root.querySelector('#overallComment')?.value || ''};
  const key=root.dataset.reviewKey,baseline=root.dataset.reviewBaseline;
  if(JSON.stringify(values)===baseline)removeJudgeReviewDraft(key);
  else{
    const draft={key,rubric:root.dataset.reviewRubric,baseline,values};judgeReviewDrafts.set(key,draft);
    try{sessionStorage.setItem(key,JSON.stringify(draft));}catch(error){}
  }
  const note=root.querySelector('[data-review-draft-status]');
  if(note)note.textContent=judgeReviewDrafts.has(key)?'입력 내용 보관 중 · 서버에 저장하려면 임시 저장을 눌러 주세요.':'점수와 의견을 입력한 뒤 임시 저장하거나 최종 제출해 주세요.';
  const active=document.activeElement;
  return active && root.contains(active) ? {key,owner:root.dataset.reviewOwner,id:active.id,start:active.selectionStart,end:active.selectionEnd} : null;
}
function restoreJudgeReviewFocus(saved){
  if(!saved || state.uiDialog || state.modal || saved.owner!==judgeReviewAccount())return;
  const root=document.getElementById('judgeReviewEditor'),input=saved.id && document.getElementById(saved.id);
  if(root?.dataset.reviewKey!==saved.key || !input || !root.contains(input) || input.disabled)return;
  input.focus({preventScroll:true});
  if(typeof saved.start==='number' && typeof input.setSelectionRange==='function')try{input.setSelectionRange(saved.start,saved.end);}catch(error){}
}
function commitJudgeReviewDraft(task,finalSubmit=false){
  const key=judgeReviewDraftKey(task),root=document.getElementById('judgeReviewEditor');
  const current=judgeTasks.find(item=>judgeReviewDraftKey(item)===key);
  if(current){current.criteria=task.criteria;current.reviewComment=task.reviewComment;current.status=finalSubmit?'제출완료':'평가중';}
  removeJudgeReviewDraft(key);
  if(root?.dataset.reviewKey===key)root.dataset.reviewCommitted='true';
}
function refreshJudgeReviewControls(){
  const root=document.getElementById('judgeReviewEditor');if(!root)return;
  const busy=judgeReviewRequests.has(root.dataset.reviewKey),locked=root.dataset.reviewLocked==='true';
  root.setAttribute('aria-busy',String(busy));
  root.querySelectorAll('[data-review-input]').forEach(input=>{input.disabled=busy || locked;});
  root.querySelectorAll('[data-review-submit]').forEach(button=>{
    button.disabled=busy || locked;button.textContent=busy ? '처리 중…' : button.dataset.reviewSubmit;
  });
}
async function submitReview(index,finalSubmit=true){
  const task=judgeTasks[index],key=judgeReviewDraftKey(task),owner=judgeReviewAccount();
  if(!key || !owner || judgeReviewRequests.has(key) || task.status==='제출완료')return;
  const root=document.getElementById('judgeReviewEditor');
  if(root?.dataset.reviewKey!==key || root.dataset.reviewOwner!==owner)return;
  captureJudgeReviewDraft();const attempt={};judgeReviewRequests.set(key,attempt);refreshJudgeReviewControls();
  try{await submitReviewRequest(index,finalSubmit);}
  finally{
    if(judgeReviewRequests.get(key)===attempt)judgeReviewRequests.delete(key);
    if(owner===judgeReviewAccount())refreshJudgeReviewControls();
  }
}
function JudgeReviewForm(task){
  if(!task)return '<div class="empty"><h3>심사 배정 정보를 다시 확인해 주세요.</h3><button class="btn" type="button" onclick="showJudgeContestList()">공모전 목록</button></div>';
  const draft=judgeReviewDraftFor(task),key=judgeReviewDraftKey(task),rubric=judgeReviewRubric(task);
  const criteria=(task.criteria || []).map((criterion,i)=>({...criterion,
    value:draft ? draft.values.scores[i].value : criterion.value,
    checked:draft ? draft.values.scores[i].checked : criterion.checked}));
  const locked=task.status==='제출완료',busy=judgeReviewRequests.has(key),disabled=locked || busy ? 'disabled' : '';
  const baseline=draft?.baseline || JSON.stringify(judgeReviewValues(task));
  const comment=draft ? draft.values.comment : task.reviewComment || '';
  const cover=['blue','green','purple','navy'].includes(task.contest.thumb)?task.contest.thumb:'blue';
  return `<div class="dash-head"><h1>심사 입력</h1><p>${escapeHtml(task.contest.title)} · ${escapeHtml(task.applicant)} 제출작을 평가합니다.</p></div>
    <div class="detail-grid" style="grid-template-columns:minmax(0,.9fr) minmax(360px,1.1fr)">
      <section class="panel" style="padding:24px"><h2>제출 정보</h2>
        <div class="contest-info" style="margin:18px 0"><div class="thumb ${cover}">${shortTitleHtml(task.contest.shortTitle)}</div><div><div class="contest-title">${escapeHtml(task.contest.title)}</div><div class="contest-meta">${task.team==='팀'?'팀명':'지원자'} ${escapeHtml(task.applicant)}</div></div></div>
        <h2 style="margin-top:24px">제출 파일</h2>${FileList(task.files,task.applicationId,false,task.expectedDocuments || [])}
      </section>
      <section id="judgeReviewEditor" class="panel" style="padding:24px" data-review-key="${escapeHtml(key)}" data-review-owner="${escapeHtml(judgeReviewAccount())}" data-review-rubric="${escapeHtml(rubric)}" data-review-baseline="${escapeHtml(baseline)}" data-review-locked="${locked}" aria-busy="${busy}">
        <h2>평가 항목</h2>
        ${locked ? '<p class="filter-result-note">최종 제출한 평가서입니다.</p>' : `<p class="review-draft-note" data-review-draft-status>${draft?'입력 내용 보관 중 · 서버에 저장하려면 임시 저장을 눌러 주세요.':'점수와 의견을 입력한 뒤 임시 저장하거나 최종 제출해 주세요.'}</p>`}
        ${!criteria.length ? '<p class="filter-result-note">심사 기준을 불러오지 못했습니다. 목록으로 돌아갔다 다시 열어 주세요.</p>' : ''}
        ${criteria.map((criterion,i)=>criterion.type==='CHECK' ? `<label class="field" style="display:flex;flex-direction:row;align-items:center;gap:10px"><input id="scoreInput${i}" data-review-input data-review-criterion="${escapeHtml(criterion.id)}" data-review-type="CHECK" type="checkbox" ${criterion.checked?'checked':''} ${disabled} style="width:20px;height:20px" onchange="captureJudgeReviewDraft()"><span>${escapeHtml(criterion.name)} 확인</span></label>`
          : `<label class="field">${escapeHtml(criterion.name)} (${Number(criterion.max || 100)}점 만점) <span id="score${i}" style="color:var(--purple)">${criterion.value==null || criterion.value===''?'미입력':`${escapeHtml(criterion.value)}점`}</span><input id="scoreInput${i}" data-review-input data-review-criterion="${escapeHtml(criterion.id)}" data-review-type="${escapeHtml(criterion.type)}" type="number" min="0" max="${Number(criterion.max || 100)}" step="any" inputmode="decimal" placeholder="점수 입력" value="${escapeHtml(criterion.value ?? '')}" ${disabled} oninput="limitJudgeScore(this,${i},${Number(criterion.max || 100)});captureJudgeReviewDraft()"></label>`).join('')}
        <label class="field">종합 의견<textarea id="overallComment" data-review-input ${disabled} oninput="captureJudgeReviewDraft()" placeholder="선정 근거와 보완이 필요한 부분을 신청자가 이해할 수 있게 작성해 주세요.">${escapeHtml(comment)}</textarea></label>
        <div class="form-actions"><button class="btn" type="button" onclick="backToJudgeContest()">목록으로</button><button class="btn" type="button" onclick="recuseJudgeAssignment(state.judgeReviewTarget)">이해관계 신고·회피</button>
          ${locked?'<span class="mini-badge badge-green">최종 제출 완료</span>':!criteria.length?'':`<button class="btn" type="button" data-review-submit="임시 저장" onclick="submitReview(state.judgeReviewTarget,false)" ${busy?'disabled':''}>${busy?'처리 중…':'임시 저장'}</button><button class="btn primary" type="button" data-review-submit="최종 제출" onclick="submitReview(state.judgeReviewTarget,true)" ${busy?'disabled':''}>${busy?'처리 중…':'최종 제출'}</button>`}
        </div>
      </section>
    </div>`;
}
window.addEventListener('beforeunload',event=>{
  captureJudgeReviewDraft();
  if(judgeReviewDrafts.size && judgeReviewAccount()){event.preventDefault();event.returnValue='';}
});
