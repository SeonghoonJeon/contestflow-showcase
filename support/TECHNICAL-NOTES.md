# 실행 점검

## 실행 구조

브라우저의 요청은 로컬 Spring Boot 서버가 처리합니다. 서버는 HTML·CSS·JavaScript 화면과 API를 제공하고, 공모전 데이터는 파일 기반 H2에 저장합니다. 업로드한 문서는 포터블 폴더의 `runtime/uploads`에 저장합니다.

## 시연 계정 입력

시연 계정을 선택하면 `selectDemoAccount`가 이메일과 비밀번호를 입력란에 채웁니다. 주최자·신청자·심사위원 모두 **로그인** 버튼을 눌러 접속합니다. 아래는 포터블의 해당 처리 구간입니다.

```javascript
password.value = fields.password;
password.focus();
```

## 서버와 DB 상태 확인

포터블 실행 후 다음 명령으로 브라우저 페이지를 열지 않고 상태를 확인할 수 있습니다.

```powershell
.\check-health.ps1 -LocalBaseUrl http://127.0.0.1:18080
```

[상태 점검 코드](../check-health.ps1)는 `/api/health`에 요청해 서버가 응답하는지, H2 데이터베이스가 연결되어 있는지 확인합니다.

## 화면 복원 테스트

저장소 폴더에서 Node.js 24로 아래 명령을 실행하면 두 기능의 자동 테스트 23개를 확인할 수 있습니다. 브라우저의 화면 처리 로직을 모의 환경에서 검증하므로 포터블 서버를 켤 필요가 없습니다.

```sh
node --test support/navigation.test.cjs review-drafts.test.cjs
```

- [평가 입력 복원 테스트](../review-drafts.test.cjs) · 작성 중인 점수와 의견을 이어서 입력하는지, 계정을 바꾸거나 평가를 최종 제출하면 이전 입력을 복원하지 않는지 확인합니다.
- [작업 화면 복원 테스트](navigation.test.cjs) · 새로고침하면 이전 화면을 열 수 있는지, 계정 또는 심사 배정이 바뀌면 현재 권한에 맞는 화면을 여는지 확인합니다.
