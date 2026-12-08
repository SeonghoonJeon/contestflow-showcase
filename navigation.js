const navigationStorageKey='contestflow_navigation_v1';
let navigationRestorePending=true;
let navigationRestoring=false;
const navigationExternalEntry=(()=>{
  try{const query=new URLSearchParams(window.location?.search || '');return ['social','social_error','invite'].some(key=>query.has(key));}
  catch(error){return false;}
})();
const navigationMenus={
  judge:['배정된 심사','심사 완료','평가 기준','공모전 초대','알림'],
  applicant:['신청 내역','알림','문의 내역','내 정보 수정'],
  admin:['공모전 관리','새 공모전 만들기','공모전 수정','신청서 관리','심사위원단 관리','결과 발표 관리','알림','문의 관리','사이트 관리']
};
function clearSavedNavigation(){
  navigationRestorePending=false;
  try{sessionStorage.removeItem(navigationStorageKey);}catch(error){}
}
function navigationChanged(){if(!navigationRestoring)navigationRestorePending=false;}
function navigationId(value){return value==null ? null : /^\d+$/.test(String(value)) ? String(value) : null;}
function rememberNavigation(){
  if(navigationRestorePending || navigationRestoring)return;
  const view=['main','detail','mypage','admin','judge'].includes(state.view)?state.view:null;
  if(!view)return;
  const task=state.judgeReviewTarget!=null?judgeTasks[state.judgeReviewTarget]:null;
  const page={version:1,memberId:state.token && state.member?.id!=null?String(state.member.id):null,view,role:state.role,
    contestId:navigationId(state.currentContest?.backendId),
    judgeMenu:state.judgeMenu,judgeContestId:navigationId(state.judgeContestId),assignmentId:navigationId(task?.assignmentId),
    pledgeContestId:navigationId(state.judgePledgeContestId),judgeStatusFilter:state.judgeStatusFilter,
    applicantMenu:state.applicantMenu,applicantDetailId:navigationId(state.applicantDetailId),
    adminMenu:state.adminMenu,adminScopeId:navigationId(state.adminContestScopeId),
    adminApplicationId:navigationId(state.adminApplicationDetailId),editingContestId:navigationId(state.editingContestId),
    resultContestId:navigationId(state.adminResultContestId)};
  try{sessionStorage.setItem(navigationStorageKey,JSON.stringify(page));}catch(error){}
}
function prepareSavedNavigation(member){
  if(!navigationRestorePending)return null;
  if(navigationExternalEntry)return null;
  let page;try{page=JSON.parse(sessionStorage.getItem(navigationStorageKey) || 'null');}catch(error){return null;}
  if(page?.version!==1 || page.memberId!==(member?.id!=null?String(member.id):null)
      || !['main','detail','mypage','admin','judge'].includes(page.view))return null;
  if(!member && !['main','detail'].includes(page.view))return null;
  const role={judge:'judge',admin:'admin',mypage:'applicant'}[page.view] || page.role;
  if(member){
    if(!['applicant','admin','judge'].includes(role) || !hasRole(role))return null;
    state.role=role;
  }
  return page;
}
async function restoreSavedNavigation(page){
  if(!navigationRestorePending)return;
  navigationRestoring=true;
  try{
    if(!page)return;
    if(page.view==='detail'){
      const contest=contests.find(item=>String(item.backendId)===navigationId(page.contestId));
      if(contest)await openDetail(contest.id);
      return;
    }
    state.view=page.view;
    if(page.view==='judge'){
      state.judgeMenu=navigationMenus.judge.includes(page.judgeMenu)?page.judgeMenu:'배정된 심사';
      state.judgeReviewTarget=null;state.judgePledgeContestId=null;
      const contestId=navigationId(page.judgeContestId);
      state.judgeContestId=judgeTasks.some(task=>String(task.contest?.backendId)===contestId)?contestId:null;
      state.judgeStatusFilter=['전체','본심사 대기','서약 필요','미평가','평가중','제출완료'].includes(page.judgeStatusFilter)?page.judgeStatusFilter:'전체';
      const index=judgeTasks.findIndex(task=>String(task.assignmentId)===navigationId(page.assignmentId));
      if(index>=0){
        const task=judgeTasks[index];state.judgeContestId=String(task.contest.backendId);
        if(!task.workflowLocked){
          if(task.pledgePending)state.judgePledgeContestId=task.contest.backendId;
          else state.judgeReviewTarget=index;
        }
      }else if(page.pledgeContestId){
        const id=navigationId(page.pledgeContestId),task=judgeTasks.find(item=>String(item.contest?.backendId)===id);
        if(task?.pledgePending && !task.workflowLocked){state.judgeContestId=id;state.judgePledgeContestId=task.contest.backendId;}
      }
    }else if(page.view==='mypage'){
      state.applicantMenu=navigationMenus.applicant.includes(page.applicantMenu)?page.applicantMenu:'신청 내역';
      state.applicantDetailId=applications.find(item=>String(item.id)===navigationId(page.applicantDetailId))?.id ?? null;
    }else if(page.view==='admin'){
      state.adminMenu=navigationMenus.admin.includes(page.adminMenu)?page.adminMenu:'공모전 관리';
      if(state.adminMenu==='사이트 관리' && !state.siteAdmin)state.adminMenu='공모전 관리';
      if(state.adminMenu==='사이트 관리' && state.siteAdmin && typeof loadDemoCredentials==='function')await loadDemoCredentials();
      const owns=id=>creatorContests.some(item=>String(item.backendId)===navigationId(id));
      state.adminContestScopeId=owns(page.adminScopeId)?navigationId(page.adminScopeId):'전체';
      if(state.adminMenu==='공모전 수정'){
        if(owns(page.editingContestId))await openContestEdit(navigationId(page.editingContestId));
        else state.adminMenu='공모전 관리';
      }else if(state.adminMenu==='신청서 관리'){
        const row=adminApplications.find(item=>String(item.id)===navigationId(page.adminApplicationId));
        if(row)await openAdminApplicationDetail(row.id);
      }else if(state.adminMenu==='결과 발표 관리' && owns(page.resultContestId))await openResultPreview(navigationId(page.resultContestId));
    }
  }finally{navigationRestoring=false;navigationRestorePending=false;}
}
async function restorePublicNavigation(){
  const page=prepareSavedNavigation(null);await restoreSavedNavigation(page);render();
}
window.addEventListener('beforeunload',rememberNavigation);
