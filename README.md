# ContestFlow

공모전 공고, 참가 신청, 서류 검토, 심사와 결과 발표를 한곳에서 처리하는 개인 졸업작품입니다. 신청자·주최자·심사위원의 업무 흐름을 설계하고, Java 21·Spring Boot·H2를 사용해 웹 서비스로 구현했습니다.

**[Windows 포터블 다운로드](https://github.com/SeonghoonJeon/contestflow-showcase/releases/latest/download/ContestFlow-Portfolio-Windows.zip)** · [릴리스 안내](https://github.com/SeonghoonJeon/contestflow-showcase/releases/latest)

## 실행 방법

1. Windows 64비트에서 ZIP 전체를 압축 해제합니다. Java 21 실행 환경이 포함되어 있습니다.
2. `START_ContestFlow.cmd`를 더블클릭합니다. 서버가 준비되면 브라우저가 열립니다.
3. 로그인 화면에서 **주최자 · 데모 관리자**를 누르면 공모전과 사이트 관리를 시작할 수 있습니다. 신청자·심사위원 계정과 카카오 앱 설정은 패키지의 `START_HERE.md`에 있습니다.

첫 실행 때 PC에 시연용 데이터베이스를 생성합니다. 기본 접속 주소는 `http://127.0.0.1:18080`입니다.

## 시연에서 볼 수 있는 기능

현황과 제출 자료를 확인하는 신청자, 서류 검토와 결과 확정을 진행하는 주최자, 항목별 점수와 의견을 입력하는 심사위원이 같은 공모전에서 작업합니다.

![주최자 결과 화면의 항목별 평균, 심사 완료 인원, 수상 결과와 발표 상태](organizer-results.png)

*졸업작품의 주최자 결과 화면입니다. 작품과 점수는 시연 데이터입니다.*

## 대표 구현

| 기능 | 구현 내용 | 코드 |
| --- | --- | --- |
| 공모전별 신청서와 심사 기준 | 신청 질문·필수 첨부파일·심사 기준을 공모전마다 설정합니다. 참가 신청을 받을 때 실제로 적용된 양식으로 서버가 필수 입력과 파일을 검증합니다. | [설정 저장과 제출 검증](cases/CONTEST-CONFIGURATION.md) |
| 심사위원 자동 배정과 본심사 시작 조건 | 본심사 대상 작품을 공모전 심사위원단에 배정합니다. 서류 검토와 발표자료 처리가 끝나고 심사위원이 서약하면 평가를 열어줍니다. | [자동 배정과 평가 시작 조건](cases/REVIEW-WORKFLOW.md) |
| 점수 집계와 결과 확정·발표 | 심사 점수를 집계하고 수상 결과를 검증합니다. 확정 뒤 심사 구성이 바뀌면 결과를 다시 확인한 후 발표합니다. | [집계 규칙과 확정 검증](cases/RESULT-DECISIONS.md) |

## 추가 구현과 실행 점검

심사 입력 복원과 재접속 후 화면 복원은 [입력 복원 코드](review-drafts.js)와 [화면 복원 코드](navigation.js)에서 확인할 수 있습니다. Node.js 24에서 아래 명령을 실행하면 두 기능의 모의 브라우저 테스트 23개를 실행할 수 있습니다.

```sh
node --test support/navigation.test.cjs review-drafts.test.cjs
```

Spring Boot의 대표 업무 흐름은 원본 서비스의 통합 테스트에서 검증합니다. 실행 중인 서버와 H2 상태는 [실행 점검](support/TECHNICAL-NOTES.md)을 참고하세요.
