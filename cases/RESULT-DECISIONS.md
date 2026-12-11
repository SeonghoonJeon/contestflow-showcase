# 결과 확정 검증

주최자가 결과 확정을 요청하면 서버는 해당 공모전의 주최자인지 확인하고, 최종 심사 진행 상태와 집계 결과를 검사합니다. 확정할 제출작과 수상명은 서버에서 다시 검증한 후 저장합니다.

## 원본 코드

Spring Boot의 `ReviewService.validateDecisions`와 보조 메서드 발췌입니다. 다음 코드는 포터블에 포함된 서비스의 일부입니다.

```java
Map<Long, ApiDtos.ResultDecisionRequest> validateDecisions(List<ReviewResult> results, ApiDtos.ResultConfirmRequest request) {
    if (!Boolean.TRUE.equals(request.eligibilityConfirmed())) {
        throw ApiException.badRequest("수상 적격성 검토 완료를 확인해 주세요.");
    }
    if (request.confirmationNote() == null || request.confirmationNote().isBlank()
            || request.confirmationNote().length() > 2000) {
        throw ApiException.badRequest("결과 확정 사유를 2000자 이내로 입력해 주세요.");
    }
    if (results.isEmpty() || request.decisions() == null || request.decisions().size() != results.size()) {
        throw ApiException.badRequest("집계된 모든 제출작의 결과를 지정해 주세요.");
    }
    Map<Long, ApiDtos.ResultDecisionRequest> decisions = new LinkedHashMap<>();
    var applicationIds = results.stream().map(result -> result.application.id).collect(Collectors.toSet());
    for (ApiDtos.ResultDecisionRequest decision : request.decisions()) {
        if (decision == null || !applicationIds.contains(decision.applicationId())
                || decisions.putIfAbsent(decision.applicationId(), decision) != null
                || decision.selectionStatus() == null) {
            throw ApiException.badRequest("중복되거나 공모전 집계 대상이 아닌 제출작이 포함되어 있습니다.");
        }
        String award = normalizeAwardName(decision.awardName());
        if (decision.selectionStatus() == SelectionStatus.SELECTED && award == null) {
            throw ApiException.badRequest("수상 대상 제출작의 수상명을 입력해 주세요.");
        }
        if (award != null && (award.length() > 80 || decision.selectionStatus() != SelectionStatus.SELECTED)) {
            throw ApiException.badRequest("수상명은 수상 대상에만 80자 이내로 지정할 수 있습니다.");
        }
    }
    // Unresolved ties cannot be split into different awards or selection outcomes.
    Map<Integer, ApiDtos.ResultDecisionRequest> tiedDecisions = new LinkedHashMap<>();
    for (ReviewResult result : results) {
        if (!Boolean.TRUE.equals(result.tie)) continue;
        ApiDtos.ResultDecisionRequest decision = decisions.get(result.application.id);
        ApiDtos.ResultDecisionRequest previous = tiedDecisions.putIfAbsent(result.rankNo, decision);
        if (previous != null && (previous.selectionStatus() != decision.selectionStatus()
                || !Objects.equals(normalizeAwardName(previous.awardName()), normalizeAwardName(decision.awardName())))) {
            throw ApiException.conflict("미해결 동점자는 서로 다른 수상명이나 선정 상태로 확정할 수 없습니다.");
        }
    }
    return decisions;
}

private String normalizeAwardName(String value) {
    return value == null || value.isBlank() ? null : value.strip();
}
```

## 원본 테스트

`ResultDecisionTest`는 선정·예비 구분, 제출작 중복·누락, 수상명, 적격성 확인과 동점 처리 등을 검증하는 7개 테스트를 포함합니다. 아래는 그중 동점자 결과가 다르면 확정을 거부하는 테스트입니다.

```java
@Test
void rejectsSplittingUnresolvedTiesIntoDifferentAwardsOrOutcomes() {
    var rows = List.of(result(1, 1, true), result(2, 1, true));
    assertThatThrownBy(() -> service.validateDecisions(rows,
            request(decision(1, SelectionStatus.SELECTED, "대상"), decision(2, SelectionStatus.SELECTED, "우수상"))))
            .isInstanceOf(ApiException.class).hasMessageContaining("동점");
    assertThatThrownBy(() -> service.validateDecisions(rows,
            request(decision(1, SelectionStatus.SELECTED, "대상"), decision(2, SelectionStatus.NOT_SELECTED, null))))
            .isInstanceOf(ApiException.class).hasMessageContaining("동점");
}
```
