# ContestFlow

공모전 공고, 참가 신청, 서류 검토, 심사와 결과 발표를 한곳에서 처리하는 개인 프로젝트입니다. 신청자·주최자·심사위원의 업무 흐름을 설계하고, Java 21·Spring Boot·H2를 사용해 웹 서비스로 구현했습니다.

**[Windows 포터블 다운로드](https://github.com/SeonghoonJeon/contestflow-showcase/releases/latest/download/ContestFlow-Portfolio-Windows.zip)** · [릴리스 안내](https://github.com/SeonghoonJeon/contestflow-showcase/releases/latest)

## 실행 방법

1. Windows 64비트에서 ZIP 전체를 압축 해제합니다. Java 21 실행 환경이 포함되어 있습니다.
2. `START_ContestFlow.cmd`를 더블클릭합니다. 서버가 준비되면 브라우저가 열립니다.
3. **신청자 · 오수빈**으로 로그인하고 `2026 아이디어 공모전`에 신청서를 제출합니다. 제출 후 주최자 메인 화면에 **접수 시연 완료**가 표시됩니다.

첫 실행 때 PC에 시연용 데이터베이스를 생성합니다. 기본 접속 주소는 `http://127.0.0.1:18080`입니다. 로그인 정보는 ZIP의 `START_HERE.md`를 확인하세요.

[시연 순서 자세히 보기](https://seonghoonjeon.github.io/contestflow-showcase/#demo-flow)

![주최자 결과 화면의 항목별 평균, 심사 완료 인원, 수상 결과와 발표 상태](organizer-results.png)

*ContestFlow의 주최자 결과 화면입니다. 작품과 점수는 시연 데이터입니다.*

## 대표 구현

| 기능 | 구현 내용 | 코드 |
| --- | --- | --- |
| 공모전별 신청서와 심사 기준 | 신청 질문·필수 첨부파일·심사 기준을 공모전마다 설정합니다. 참가 신청을 받을 때 실제로 적용된 양식으로 서버가 필수 입력과 파일을 검증합니다. | [설정 저장과 제출 검증](cases/CONTEST-CONFIGURATION.md) |
| 심사 자동 배정 및 본심사 시작 조건 | 공모전 초대를 수락한 심사위원에게 본심사 대상 신청서를 자동 배정합니다. 서류 검토와 발표자료 처리가 끝나고 심사위원이 서약하면 평가할 수 있습니다. | [자동 배정과 평가 시작 조건](cases/REVIEW-WORKFLOW.md) |
| 점수 집계와 결과 확정·발표 | 심사 점수를 집계하고 수상 결과를 검증합니다. 확정 뒤 심사 구성이 바뀌면 결과를 다시 확인한 후 발표합니다. | [집계 규칙과 확정 검증](cases/RESULT-DECISIONS.md) |

## 추가 구현과 실행 점검

- **작성 중인 평가 복원** · 같은 탭에서 평가 화면을 다시 열면 제출 전 점수와 의견을 이어서 작성할 수 있습니다. [입력 복원 코드](review-drafts.js)
- **새로고침 후 화면 복원** · 새로고침하면 로그인한 계정의 권한을 확인한 뒤 이전에 보던 화면을 다시 엽니다. [화면 복원 코드](navigation.js)

두 기능의 자동 테스트 23개와 포터블 서버의 상태 확인 방법을 정리했습니다. [테스트와 실행 점검](support/TECHNICAL-NOTES.md)
