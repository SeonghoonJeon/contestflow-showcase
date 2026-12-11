# 실행 점검

## 실행 구조

브라우저의 요청은 로컬 Spring Boot 서버가 처리합니다. 서버는 HTML·CSS·JavaScript 화면과 API를 제공하고, 공모전 데이터는 파일 기반 H2에 저장합니다. 업로드한 문서는 포터블 폴더의 `runtime/uploads`에 저장합니다.

## 서버와 DB 상태 확인

포터블 실행 후 다음 명령으로 브라우저 페이지를 열지 않고 상태를 확인할 수 있습니다.

```powershell
.\check-health.ps1 -LocalBaseUrl http://127.0.0.1:18080
```

[상태 점검 코드](../check-health.ps1)는 `/api/health`의 HTTP 응답과 서버·DB 상태를 확인합니다. 발표 때 사용한 외부 HTTPS 주소를 별도로 확인하려면 `-PublicBaseUrl`을 추가할 수 있습니다.
