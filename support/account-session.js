let accountEpoch = 0;
let sessionRestoreRequest = null;
let sessionRestoreEpoch = -1;
const accountFormRequests = new Map();
function clearAccountData(){
  applications = []; adminApplications = []; creatorContests = []; exhibitionContests = [];
  judgeMembers = []; myJudgeInvitations = []; myInquiries = []; myResults = [];
  myActionItems = []; myNotifications = []; adminInquiries = []; adminResultRows = [];
  judgeTasks = []; completedReviews = []; editingContestPayload = null;
  adminAssignmentsByContestId = {}; adminJudgeCandidatesByContestId = {}; adminInvitationsByContestId = {};
  adminReviewsByContestId = {}; adminReviewErrorsByContestId = {};
  adminConfirmationRecordsByContestId = {}; adminConfirmationErrorsByContestId = {};
  adminFormSettingsByContestId = {}; adminContestSummariesById = {}; adminResultReadinessByContestId = {};
  judgePledgesByContestId = {};
  for(const key of ['judgeReviewTarget','judgePledgeContestId','judgeContestId','adminApplicationDetailId','adminResultContestId',
      'editingContestId','applicantDetailId','editingApplicationId','editingInquiryId','activeApplicationForm']) state[key] = null;
  state.adminSelectedApplicationIds = []; state.adminOverdueApplicationIds = [];
  state.judgeStatusFilter = '전체';
  state.exhibitionAdminAvailable = false; state.notificationOpen = false; state.demoScreeningBusy=false;
  state.siteAdmin = false;
  state.demoCredentials = null;
  state.exhibitionScenario = null; state.demoResetBusy = false;
  if(typeof uiDialogResolver === 'function') uiDialogResolver(null);
  uiDialogResolver = null; state.uiDialog = null; state.toast = null;
  accountFormRequests.clear();
  if(typeof clearSocialMerge === 'function') clearSocialMerge();
  if(typeof clearEmailVerification === 'function') clearEmailVerification();
  if(typeof clearJudgeReviewDrafts === 'function') clearJudgeReviewDrafts();
  if(typeof clearSavedNavigation === 'function') clearSavedNavigation();
}
function persistAuth(token, member, writeStorage = true){
  token = token || '';
  if(token !== state.token || String(member?.id || '') !== String(state.member?.id || '')){
    accountEpoch++;
    clearAccountData();
    state.sessionStatus = '';
  }
  state.token = token;
  state.member = member || null;
  syncSocialConnections();
  if(typeof syncEmailVerification === 'function') syncEmailVerification();
  state.demoResetContestId = null;
  state.userName = member ? displayNameFromMember(member) : '사용자';
  if(writeStorage){
    if(token) localStorage.setItem('contestflow_auth_token', token);
    else localStorage.removeItem('contestflow_auth_token');
    if(member) localStorage.setItem('contestflow_auth_member', JSON.stringify(member));
    else localStorage.removeItem('contestflow_auth_member');
  }
}
function finishAccountSession(notice = '', writeStorage = true){
  // A delayed response in this tab must not erase a newer login from another tab.
  if(writeStorage && (localStorage.getItem('contestflow_auth_token') || '') !== state.token) writeStorage = false;
  persistAuth('', null, writeStorage);
  state.role = 'guest'; state.view = 'main'; state.modal = false;
  state.sessionStatus = notice ? 'expired' : '';
  state.sessionMessage = notice;
  render();
}
function logout(){
  if(state.token) apiRequest('/api/auth/logout', {method:'POST',keepalive:true}).catch(()=>{});
  finishAccountSession();
}
function staleAccountResponse(){
  const error = new Error('로그인 계정이 변경되어 이전 요청을 중단했습니다. 현재 화면에서 다시 시도해 주세요.');
  error.code = 'account_changed';
  return error;
}
async function apiRequest(path, options = {}){
  const epoch = accountEpoch, requestToken = state.token;
  const headers = {Accept:'application/json', ...(options.headers || {})};
  if(requestToken) headers.Authorization = `Bearer ${requestToken}`;
  const init = {...options,headers};
  if(options.body && !(options.body instanceof FormData)){
    headers['Content-Type'] = 'application/json';
    init.body = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
  }
  const response = await fetch(path, init);
  const text = await response.text();
  if(requestToken && requestToken === state.token &&
      (localStorage.getItem('contestflow_auth_token') || '') !== requestToken){
    syncAccountFromStorage({key:'contestflow_auth_token'}).catch(()=>{});
    throw staleAccountResponse();
  }
  if(epoch !== accountEpoch && (requestToken || /^\/api\/auth\/(login|register)(?:\?|$)/.test(path)))
    throw staleAccountResponse();
  let data = null;
  if(text){ try { data = JSON.parse(text); } catch(error){ data = text; } }
  if(!response.ok){
    const error = new Error(data?.message || '요청 처리 중 오류가 발생했습니다.');
    error.status = response.status;
    if(response.status === 401 && requestToken &&
        !/^\/api\/auth\/(login|register|logout|social\/exchange)(?:\?|$)/.test(path)){
      error.message = '로그인이 만료되었습니다. 다시 로그인해 주세요.';
      finishAccountSession(error.message);
    }
    throw error;
  }
  state.apiConnected = true;
  return data;
}
function SessionNotice(){
  if(!['error','expired'].includes(state.sessionStatus)) return '';
  const retry = state.sessionStatus === 'error' && state.token;
  return `<aside id="sessionNotice" class="session-notice" role="status" aria-live="polite">
    <p>${escapeHtml(state.sessionMessage || '로그인 상태를 확인하지 못했습니다. 연결을 확인한 뒤 다시 시도해 주세요.')}</p>
    <div><button type="button" onclick="${retry ? 'restoreSession()' : "openModal('applicant','login')"}">${retry ? '다시 확인' : '다시 로그인'}</button>
    <button type="button" onclick="dismissSessionNotice()" aria-label="로그인 안내 닫기">닫기</button></div>
  </aside>`;
}
function updateSessionNotice(){
  document.getElementById('sessionNotice')?.remove();
  const markup = SessionNotice();
  if(markup) app.insertAdjacentHTML('beforeend', markup);
}
function dismissSessionNotice(){ state.sessionStatus = ''; updateSessionNotice(); }
async function restoreSession(){
  if(!state.token){if(typeof restorePublicNavigation === 'function')await restorePublicNavigation();return false;}
  if(sessionRestoreEpoch === accountEpoch && sessionRestoreRequest) return sessionRestoreRequest;
  const epoch = accountEpoch;
  sessionRestoreEpoch = epoch;
  state.sessionStatus = 'checking'; updateSessionNotice();
  sessionRestoreRequest = (async()=>{
    try {
      const member = await apiRequest('/api/auth/me');
      if(epoch !== accountEpoch) return false;
      if(member?.id == null) throw new Error('Invalid member response');
      persistAuth(state.token, member);
      const restoredEpoch = accountEpoch;
      state.role = roleFromMember(member);
      const savedNavigation=typeof prepareSavedNavigation==='function'?prepareSavedNavigation(member):null;
      state.sessionStatus = '';
      try { await loadRoleData(); }
      catch(error){
        if(restoredEpoch !== accountEpoch) return false;
        state.sessionStatus = 'error';
        state.sessionMessage = '로그인은 유지 중입니다. 회원 정보를 불러오지 못해 다시 확인이 필요합니다.';
      }
      if(restoredEpoch !== accountEpoch) return false;
      if(state.sessionStatus!=='error' && typeof restoreSavedNavigation==='function')await restoreSavedNavigation(savedNavigation);
      if(restoredEpoch !== accountEpoch) return false;
      render();
      return true;
    } catch(error){
      if(epoch !== accountEpoch) return false;
      state.sessionStatus = 'error';
      state.sessionMessage = '로그인 상태를 확인하지 못했습니다. 연결을 확인한 뒤 다시 시도해 주세요.';
      updateSessionNotice();
      return false;
    } finally {
      if(sessionRestoreEpoch === epoch){sessionRestoreRequest = null; sessionRestoreEpoch = -1;}
    }
  })();
  return sessionRestoreRequest;
}
async function syncAccountFromStorage(event){
  if(event.storageArea && event.storageArea !== localStorage) return;
  if(event.key !== null && event.key !== 'contestflow_auth_token') return;
  const token = localStorage.getItem('contestflow_auth_token') || '';
  if(token === state.token) return;
  if(!token){ finishAccountSession('다른 창에서 로그아웃되어 이 창의 로그인도 종료되었습니다.', false); return; }
  persistAuth(token, null, false);
  state.role = 'guest'; state.view = 'main'; state.modal = false;
  render();
  await restoreSession();
}
function accountFormBusy(kind){ return accountFormRequests.has(kind); }
function setAccountFeedback(kind, message, tone = 'error'){
  const feedback = document.getElementById(kind + 'Feedback');
  if(feedback){ feedback.textContent = message; feedback.dataset.tone = tone; }
}
function refreshAccountControls(){
  for(const [kind,label,pending] of [['profile','정보 저장','저장 중…'],['password','비밀번호 변경','변경 중…']]){
    const button = document.getElementById(kind + 'Submit');
    if(button){button.disabled = accountFormBusy(kind); button.textContent = accountFormBusy(kind) ? pending : label;}
  }
}
async function runAccountForm(kind, action){
  if(!state.token){ openModal('applicant','login'); return; }
  if(accountFormBusy(kind)) return;
  const epoch = accountEpoch;
  const attempt = {};
  accountFormRequests.set(kind, attempt);
  setAccountFeedback(kind, ''); refreshAccountControls();
  try { await action(epoch); }
  catch(error){if(epoch === accountEpoch) setAccountFeedback(kind, error.message || '처리하지 못했습니다. 다시 시도해 주세요.');}
  finally {
    if(accountFormRequests.get(kind) === attempt){accountFormRequests.delete(kind); refreshAccountControls();}
  }
}
async function updateMyProfile(event){
  event.preventDefault();
  const name = document.getElementById('profileRealName')?.value.trim() || '';
  const nickname = document.getElementById('profileNickname')?.value.trim() || '';
  const phone = document.getElementById('profilePhone')?.value.trim() || '';
  if(!name || !nickname){ setAccountFeedback('profile', '본명과 닉네임을 입력해 주세요.'); return; }
  await runAccountForm('profile', async epoch=>{
    const member = await apiRequest('/api/auth/me', {method:'PUT',body:{name,nickname,phone}});
    if(epoch !== accountEpoch) return;
      if(typeof resetProfileFormDraft === 'function') resetProfileFormDraft();
    persistAuth(state.token, member);
    render();
    setAccountFeedback('profile', '내 정보가 저장되었습니다.', 'success');
  });
}
async function changeMyPassword(event){
  event.preventDefault();
  const currentPassword = document.getElementById('currentPassword')?.value || '';
  const newPassword = document.getElementById('newPassword')?.value || '';
  const confirmPassword = document.getElementById('confirmPassword')?.value || '';
  const passwordBytes=[...newPassword].reduce((bytes,char)=>bytes+(char.codePointAt(0)>0xffff ? 4 : char.codePointAt(0)>0x7ff ? 3 : char.codePointAt(0)>0x7f ? 2 : 1),0);
  const message = !currentPassword || !newPassword ? '현재 비밀번호와 새 비밀번호를 입력해 주세요.'
    : newPassword !== confirmPassword ? '새 비밀번호 확인이 일치하지 않습니다.'
    : newPassword.length < 8 || passwordBytes>72 ? '새 비밀번호는 8자 이상, UTF-8 기준 72바이트 이하로 입력해 주세요.' : '';
  if(message){setAccountFeedback('password',message);return;}
  await runAccountForm('password', async epoch=>{
    await apiRequest('/api/auth/me/password', {method:'POST',body:{currentPassword,newPassword}});
    if(epoch !== accountEpoch) return;
    finishAccountSession('비밀번호가 변경되었습니다. 모든 기기에서 로그아웃되었으니 다시 로그인해 주세요.');
  });
}
window.restoreSession = restoreSession;
window.dismissSessionNotice = dismissSessionNotice;
window.addEventListener('storage', event=>{syncAccountFromStorage(event).catch(()=>{});});
