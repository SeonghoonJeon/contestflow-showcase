# 점수 집계와 결과 확정·발표

제출 완료된 활성 심사만 집계합니다. 주최자가 수상 결과를 확정하고 발표할 때에는 서버가 선정 상태와 심사 구성을 다시 검사합니다.

## 점수 집계

`ReviewService.buildAggregate`는 심사위원 총점과 항목별 평균을 계산합니다. 평가가 5건 이상이면 총점 평균에서 최고·최저 점수를 각각 한 건 제외합니다. 총점 평균이 같으면 심사 항목 순서대로 항목별 평균을 비교합니다.

```java
private ApplicationAggregate buildAggregate(
        Application application,
        List<ApplicationReview> reviews,
        List<EvaluationCriterion> criteria
) {
    List<BigDecimal> totals = reviews.stream()
            .map(review -> Objects.requireNonNullElse(review.totalScore, BigDecimal.ZERO))
            .sorted()
            .toList();
    BigDecimal total = totals.stream().reduce(BigDecimal.ZERO, BigDecimal::add)
            .setScale(2, RoundingMode.HALF_UP);
    List<BigDecimal> scoresForAverage = totals.size() >= 5
            ? totals.subList(1, totals.size() - 1)
            : totals;
    BigDecimal average = scoresForAverage.stream().reduce(BigDecimal.ZERO, BigDecimal::add)
            .divide(BigDecimal.valueOf(scoresForAverage.size()), 2, RoundingMode.HALF_UP);
    Map<Long, BigDecimal> criterionScores = new LinkedHashMap<>();
    for (EvaluationCriterion criterion : criteria) {
        BigDecimal criterionTotal = reviews.stream()
                .flatMap(review -> scoreRepository.findByReviewId(review.id).stream())
                .filter(detail -> Objects.equals(detail.criterion.id, criterion.id))
                .map(this::calculateContribution)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
        criterionScores.put(
                criterion.id,
                criterionTotal.divide(BigDecimal.valueOf(reviews.size()), 2, RoundingMode.HALF_UP)
        );
    }
    return new ApplicationAggregate(application, reviews.size(), total, average, criterionScores);
}
```

## 결과 확정 검증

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

## 발표 시 다시 확인하는 조건

확정 후 심사 대상이나 유효한 평가 건수가 바뀌면 결과를 다시 확정해야 합니다. 발표가 완료되면 신청 상태가 갱신되고 결과 알림이 생성됩니다.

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
