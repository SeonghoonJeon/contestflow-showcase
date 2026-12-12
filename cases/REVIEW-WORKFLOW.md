# 심사 자동 배정 및 본심사 시작 조건

주최자는 공모전 단위로 심사위원을 초대합니다. 신청서가 본심사 대상으로 넘어가면 수락한 심사위원단에 자동 배정됩니다. 뒤늦게 초대를 수락한 심사위원도 기존 본심사 대상 작품을 배정받습니다.

## 신청서의 심사위원 배정

`ApplicationService.assignToAllContestJudges`는 수락한 심사위원을 찾고, 참여 충돌이 있거나 이미 회피한 배정은 제외합니다.

```java
private void assignToAllContestJudges(Application application) {
    invitationRepository.findByContestIdOrderByCreatedAtDesc(application.contest.id).stream()
            .filter(invitation -> invitation.invitationStatus == JudgeInvitationStatus.ACCEPTED)
            .filter(invitation -> invitation.acceptedJudgeRole != null)
            .map(invitation -> invitation.acceptedJudgeRole)
            .distinct()
            .filter(judgeRole -> !hasParticipationConflict(application, judgeRole))
            .forEach(judgeRole -> {
                JudgeAssignment assignment = assignmentRepository
                        .findByApplicationIdAndJudgeRoleId(application.id, judgeRole.id)
                        .orElseGet(JudgeAssignment::new);
                if (assignment.recusedAt != null) {
                    return;
                }
                assignment.contest = application.contest;
                assignment.application = application;
                assignment.creatorRole = application.contest.creatorRole;
                assignment.judgeRole = judgeRole;
                assignment.assignedAt = LocalDateTime.now();
                assignment.active = true;
                assignmentRepository.save(assignment);
            });
}
```

## 본심사 시작과 서약

본심사를 열기 전에 서버가 서류 검토 대기 건수와 발표자료 제출·처리 대기 건수를 확인합니다. 두 대기 항목이 모두 해소되고 본심사 대상이 있을 때 서약을 진행할 수 있습니다. 이후 현재 배정과 서약을 확인해 평가를 허용합니다.

```java
public void requireAccepted(Long contestId, Long judgeRoleId) {
    readinessService.requireReady(contestId);
    if (!hasAccepted(contestId, judgeRoleId)) {
        throw ApiException.forbidden("심사위원 공정성·비밀유지 서약에 먼저 동의해 주세요.");
    }
}
```

## 본심사 완료 알림

`ReviewService`는 활성 배정의 평가가 모두 최종 제출되고, 모든 본심사 대상 신청서에 배정이 있을 때 주최자에게 완료 알림을 보냅니다. 공모전 단위 잠금으로 동시 제출의 확인 순서를 제어하고, 공모전별 알림 키로 중복을 방지합니다.

```java
private void notifyIfMainReviewComplete(Contest contest) {
    List<JudgeAssignment> active = assignmentRepository.findByContestIdAndActiveTrue(contest.id);
    if (active.isEmpty()) {
        return;
    }
    Set<Long> submitted = reviewRepository.findByContestIdAndReviewStatus(contest.id, ReviewStatus.SUBMITTED)
            .stream().map(review -> review.judgeAssignment.id).collect(Collectors.toSet());
    if (active.stream().anyMatch(assignment -> !submitted.contains(assignment.id))) {
        return;
    }
    Set<Long> coveredApplications = active.stream()
            .map(assignment -> assignment.application.id).collect(Collectors.toSet());
    if (ethicsService.isReviewReady(contest.id)
            && applicationService.allReviewTargetsAssigned(contest.id, coveredApplications)) {
        notificationService.mainReviewCompleted(contest, active.size());
    }
}
```

## 검증 사례

- `MainReviewReadinessServiceTest`는 서류 검토나 발표자료 처리가 남아 있을 때 평가가 잠기고, 두 단계가 완료되면 열리는지 확인합니다.
- `ContestWorkflowIntegrationTest.recusalCreatesCoverageGapUntilAnotherJudgeAccepts`는 심사위원이 회피한 뒤 새 심사위원을 초대하여 배정 상태가 회복되는 과정을 확인합니다.
- `ContestWorkflowIntegrationTest.completeContestWorkflow`는 평가가 남아 있으면 완료 알림이 없고, 마지막 평가가 최종 제출되면 주최자에게 한 건이 생기는지 확인합니다.
