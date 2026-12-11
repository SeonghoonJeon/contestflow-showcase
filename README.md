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
| 결과 확정 검증 | 서버가 전체 집계 대상의 선정 상태, 수상명과 적격성 확인을 검사합니다. 동점이 해소되지 않은 작품은 같은 결과로만 확정할 수 있습니다. | [Spring Boot 코드와 테스트 사례](RESULT-DECISIONS.md) |
| 심사 입력 복원 | 화면을 다시 열어도 입력 중인 점수와 의견을 유지합니다. 계정이나 심사 배정이 바뀌거나 최종 제출되면 이전 입력을 복원하지 않습니다. | [입력 복원](review-drafts.js) · [제출 처리](review-submit.js) · [테스트](review-drafts.test.cjs) |
| 재접속 후 작업 화면 복원 | 저장한 화면을 열기 전에 현재 계정, 활성 역할, 심사 배정을 다시 확인합니다. | [화면 복원](navigation.js) · [계정 전환](account-session.js) · [테스트](navigation.test.cjs) |

## 테스트와 실행 점검

이 저장소의 브라우저 로직은 Node.js 24에서 패키지 설치 없이 검사할 수 있습니다.

```sh
node --test navigation.test.cjs review-drafts.test.cjs
```

심사 입력·저장 12건과 화면 복원 11건을 모의 브라우저와 API로 검증합니다. Spring Boot 결과 확정 검증은 포터블의 원본 프로젝트에서 테스트합니다. 실행 중인 서버와 H2 상태 확인은 [실행 점검](TECHNICAL-NOTES.md)을 참고하세요.
