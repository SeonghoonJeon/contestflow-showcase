# 공모전별 신청서와 심사 기준

주최자는 공모전마다 신청 질문, 필수 첨부파일, 심사 항목과 배점을 설정합니다. 공모전 정보와 양식, 기준은 한 트랜잭션으로 저장합니다. 참가 신청에는 작성할 때 연결한 양식을 사용하며, 서버에서 필수 항목과 파일을 검증합니다.

## 공모전과 양식 저장

`ContestService.createConfiguration`에서 양식과 심사 기준을 먼저 검사한 다음 함께 저장합니다.

```java
public ApiDtos.ContestResponse createConfiguration(ApiDtos.ContestConfigurationRequest request) {
    MemberRole creatorRole = currentMember.requireRole(RoleCode.CREATOR);
    validateFormSetting(request.formSetting());
    validateCriteria(request.criteria());
    Contest contest = new Contest();
    contest.creatorRole = creatorRole;
    applyContestRequest(contest, request.contest());
    contestRepository.save(contest);
    saveForm(contest, request.formSetting());
    saveCriteria(contest, request.criteria());
    return mapper.contest(contest);
}
```

## 접수 이후 양식과 기준 변경 제한

접수 내역이 생기면 이미 만들어진 신청서와 심사 기준의 일관성을 위해 기본 정보만 수정할 수 있습니다.

```java
private void requireConfigurationUnlocked(Contest contest) {
    if (applicationRepository.countByContestId(contest.id) > 0) {
        throw ApiException.conflict("신청 내역이 있는 공모전의 신청서 양식과 심사기준은 변경할 수 없습니다. 기본 정보만 수정해 주세요.");
    }
}
```

## 신청서 제출

`ApplicationService.submit`은 신청서 소유자와 접수 기간을 확인한 뒤, 저장된 양식으로 입력 내용과 필수 파일을 검사합니다. 최초 제출 때 접수번호를 발급하고 주최자에게 접수 알림을 보냅니다.

```java
public ApiDtos.ApplicationResponse submit(Long applicationId) {
    Application application = applicationRepository.findForSubmission(applicationId)
            .orElseThrow(() -> ApiException.notFound("신청서를 찾을 수 없습니다."));
    requireApplicantOwner(application);
    if (application.applicationStatus != ApplicationStatus.DRAFT
            && application.applicationStatus != ApplicationStatus.SUBMITTED) {
        return toResponse(application);
    }
    ensureApplicationWindow(application.contest);
    validateRequiredSubmission(application);
    if (application.applicationStatus == ApplicationStatus.DRAFT) {
        application.applicationStatus = ApplicationStatus.SUBMITTED;
        application.submittedAt = LocalDateTime.now();
        application.receiptNo = buildReceiptNo(application);
        notificationService.applicationSubmitted(application);
    }
    return toResponse(application);
}
```

## 검증 사례

- `ContestWorkflowIntegrationTest.updatesContestConfigurationAtomicallyAndRejectsInvalidWeights`는 유효하지 않은 배점으로 수정할 때 기존 공모전 설정이 유지되는지 확인합니다.
- `ApplicationServiceTest`는 접수 마감 전후 신청서 수정, 공모전별 발표자료 제출 기간, 검토 기간의 제약을 확인합니다.
- `ContestWorkflowIntegrationTest.completeContestWorkflow`는 처음 제출했을 때 주최자에게 접수 알림이 한 건 생기고 재제출하면 중복되지 않는지 확인합니다.
