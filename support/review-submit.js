async function submitReviewRequest(index, finalSubmit = true){
  const reviewOwner=judgeReviewAccount();
  const sourceTask=judgeTasks[index];
  const task=sourceTask ? {...sourceTask,criteria:sourceTask.criteria?.map(criterion=>({...criterion}))} : null;
  if(!task || task.workflowLocked || task.pledgePending){
    alert(task?.waitingReason || "심사위원 서약을 완료한 뒤 평가해 주세요.");
    return;
  }
  let scores = [];
  let overallComment = "";
  if(task.backend && state.token){
    if(!task.criteria?.length){
      alert("심사 기준을 불러오지 못했습니다. 목록으로 돌아갔다 다시 열어 주세요.");
      return;
    }
    scores = task.criteria.map((criterion,i)=>{
      const input = document.getElementById(`scoreInput${i}`);
      const raw = criterion.type === "CHECK" ? "" : input?.value.trim() || "";
      const checked = criterion.type === "CHECK" ? !!input?.checked : null;
      criterion.value = raw ? Number(raw) : null;
      criterion.checked = checked;
      return {
        criterionId: criterion.id,
        score: criterion.value,
        checked,
        comment: null
      };
    }).filter(score=>score.criterionId);
    overallComment = document.getElementById("overallComment")?.value || "";
    task.reviewComment = overallComment;
    if(finalSubmit){
      const missing = task.criteria.find(criterion=>criterion.type !== "CHECK" && criterion.value === null);
      if(missing){ alert(`${missing.name} 점수를 입력해 주세요.`); return; }
      const outOfRange = task.criteria.find(criterion=>criterion.type !== "CHECK"
        && (!Number.isFinite(criterion.value) || criterion.value < 0 || criterion.value > criterion.max));
      if(outOfRange){ alert(`${outOfRange.name} 점수는 0점부터 ${outOfRange.max}점까지 입력해 주세요.`); return; }
      if(!overallComment.trim()){
        alert("최종 제출 전에 종합 의견을 입력해 주세요.");
        return;
      }
    }
  }
  if(finalSubmit){
    const confirmed = await openUiDialog({
      title:"평가서 최종 제출",
      message:"제출 후에는 점수와 의견을 수정할 수 없습니다. 입력한 평가 내용을 최종 제출할까요?",
      confirmLabel:"최종 제출"
    });
    if(!confirmed || reviewOwner!==judgeReviewAccount()) return;
  }
  if(reviewOwner!==judgeReviewAccount())return;
  if(task?.backend && state.token){
    try {
      await apiRequest(`/api/judge/assignments/${task.assignmentId}/review`, {
        method: "PUT",
        body: { overallComment, finalSubmit, scores }
      });
      if(reviewOwner!==judgeReviewAccount())return;
      commitJudgeReviewDraft(task,finalSubmit);
      await refreshJudgeData();
      if(reviewOwner!==judgeReviewAccount())return;
      alert(finalSubmit ? "평가서가 최종 제출되었습니다." : "작성 중인 평가서가 저장되었습니다.");
      if(finalSubmit){
        state.judgeReviewTarget = null;
        state.judgeMenu = "심사 완료";
      }
      setView("judge");
    } catch(error) {
      alert(error.message || "평가서 제출에 실패했습니다.");
    }
    return;
  }
  const key = reviewKey(index);
  if(!completedReviews.includes(key)){
    completedReviews.push(key);
    saveReviews(completedReviews);
  }
  alert("평가서가 저장되었습니다.");
  state.judgeReviewTarget = null;
  state.judgeMenu = "심사 완료";
  setView("judge");
}
