# 퍼블리싱 현황판 (PDS Publishing IA) 인수인계 문서

프레임워크(Vue/React 등)에 의존하지 않는 **순수 HTML + CSS + JS + JSON** 기반 퍼블리싱 현황판입니다.  
이 `ia/` 폴더만 다른 프로젝트에 복사해도 동일하게 사용할 수 있습니다.

> **문서 성격**: 작업이 마무리된 상태를 정리한 기록입니다. 어떤 작업이 진행되었는지 파악하는 용도이며,  
> 다른 PC에서 Claude · Gemini 등 데스크톱 AI 앱으로 이어서 작업한다는 전제로 작성했습니다.  
> 남은 작업 목록은 다루지 않으며, 추가 작업은 사용자가 요청할 때 진행합니다.

---

## 1. 폴더 구조

```text
ia/
├── index.html          # 현황판 진입 페이지 (다크모드 깜빡임 방지 스크립트 포함)
├── ia-board.css        # 순수 px 단위 스타일 (Light / Dark PDS 토큰 기준)
├── ia-board.js         # JSON 로드 · KPI 집계 · 필터 · 메모 Collapse · 상단 이동 버튼
├── manifest.json       # 불러올 카테고리 JSON 파일 목록 및 좌측 대메뉴 노출 순서
├── README.md           # 본 인수인계 문서
└── data/               # 순수 카테고리별 화면 데이터 JSON
    ├── auth.json
    ├── dashboard.json
    ├── product.json
    ├── mypage.json
    └── cs.json
```

---

## 2. 실행 및 검증 방법

> JSON 파일을 `fetch()`로 불러오므로 탐색기 더블클릭(`file://`)이 아닌 로컬 서버(`http://`)로 열어야 합니다.

- **현재 Vue 워크스페이스(`packages/ui-docs`)**:
  `npm run dev` 실행 후 `http://localhost:5820/ia` 접속
- **다른 순수 HTML 프로젝트**:
  `ia/` 폴더를 복사한 뒤 VS Code Live Server 또는 로컬 웹서버로 `ia/index.html` 열기
- **검증 규칙 (`packages/ui-docs`)**:
  코드 수정 후에는 `npx eslint`와 `packages/ui-docs` 내 `npx vue-tsc -b`로 검증합니다.  
  이 검증은 연동 파일(`vite.config.ts`, `src/main.ts`, `src/App.vue`)에만 해당합니다.  
  `ia/` 폴더 파일은 어떤 프로젝트(HTML · Vue · React 등)에도 복사해 쓰는 독립 파일이므로 **검사 대상이 아닙니다.**

### 2-1. 배포 (기획자 · 디자이너 확인용)

배포 서버(프로젝트 폐쇄망 서버 · GitHub Pages · GitLab Pages 등)와 경로(도메인 바로 아래 · 하위 경로)에 상관없이 **서버 설정 없이** 열리도록 설정되어 있습니다.

1. `packages/ui-docs`에서 `npm run build` 실행 → `packages/ui-docs/dist/` 생성 (`dist`는 git 추적 제외)
2. `dist/` **안의 내용 전체**를 배포 위치에 올림
3. 접속: `{배포 주소}/ia/` (현황판), `{배포 주소}/` (UI 컴포넌트 문서)

| 설정 | 위치 | 이유 |
|---|---|---|
| `base: './'` | `vite.config.ts` | 상대 경로 빌드 → 하위 경로(예: `계정.github.io/레파지토리명/`)에서도 동작 |
| `buildCopyPlugin` | `vite.config.ts` | build 시 `ia/` → `dist/ia/`, `packages/markup`의 `.html` · 리소스 → `dist/markup/` 복사, GitHub Pages용 `.nojekyll` 생성 |
| `createWebHashHistory` | `src/main.ts` | 주소가 `/#/...` 형태 → 서버 설정 없이 새로고침해도 404 없음 |

- 배포 전 로컬 확인: `npm run build` 후 `npx vite preview` (도메인 바로 아래 기준)

---

## 3. 데이터(JSON) 관리 규칙

> **현재 `data/*.json`은 예시용 임시 데이터입니다.** 실제 데이터는 사용자가 직접 작성합니다.  
> `link`의 `/pages/...` 경로와 담당자(`사용자1~4`)는 임의 값이므로 링크가 열리지 않아도 **임의로 수정하지 않습니다.**  
> 퍼블 작업본은 `packages/markup` 아래에 넣는 것을 전제로 하며, 폴더명·경로가 바뀌면 사용자가 경로 수정을 요청합니다.

### 3-1. 카테고리 추가 · 순서 변경 (`manifest.json`)
`ia/manifest.json`의 `files` 배열 순서 그대로 좌측 `대메뉴`에 노출됩니다.  
`ia/data/` 아래에 새 카테고리 JSON을 만든 뒤 `files`에 항목을 추가하세요.

```json
{
  "_comment": "대메뉴(카테고리) 순서 정리 json 파일 입니다",
  "files": [
    { "file": "auth.json",      "_title": "인증" },
    { "file": "dashboard.json", "_title": "대시보드" },
    { "file": "product.json",   "_title": "상품" },
    { "file": "mypage.json",    "_title": "마이페이지" },
    { "file": "cs.json",        "_title": "고객센터" }
  ]
}
```

| 필드 | 필수 | 설명 |
|---|---|---|
| `files[].file` | O | `ia/data/` 아래 카테고리 JSON 파일명 |
| `files[]._title` | X | 관리용 메모. 화면에는 쓰이지 않으며, 대메뉴명은 각 카테고리 파일의 `category` 값을 사용 |
| `_comment` | X | 관리용 설명. 화면에는 쓰이지 않음 |

*(`files` 항목을 `"auth.json"`처럼 파일명 문자열로만 적거나, `files` 없이 파일명 배열만 적어도 동작합니다.)*

### 3-2. 카테고리 파일 스키마 (`data/*.json`)

```json
{
  "id": "auth",
  "category": "공통 / 인증",
  "items": [
    {
      "depth": ["로그인", "기본 로그인", "이메일 로그인"],
      "link": "/markup/auth/email-login",
      "owner": "사용자1",
      "status": "완료",
      "doneDate": "2026-11-18",
      "modDate": "2026-12-01",
      "memo": [
        "2026-11-18 기본 폼 마크업 완료",
        "2026-12-01 자동 로그인 포커스 링 반영"
      ]
    }
  ]
}
```

| 필드 | 필수 | 설명 |
|---|---|---|
| `id` | O | 카테고리 고유 영문 ID |
| `category` | O | 좌측 대메뉴명 및 테이블 `Depth 1`으로 자동 사용 |
| `depth` | O | `Depth 2 ~ 4` 배열 (1~3개 입력, 마지막 항목이 화면명으로 강조됨) |
| `link` | O | 클릭 시 새 탭으로 열릴 화면 경로 |
| `owner` | O | 담당자명 |
| `status` | O | `대기` · `진행` · `수정` · `완료` · `삭제` 중 택 1 |
| `doneDate` | X | 완료일 (`YYYY-MM-DD`), 미등록 시 생략 가능(화면 미노출) |
| `modDate` | X | 수정일 (`YYYY-MM-DD`), 미등록 시 생략 가능(화면 미노출) |
| `memo` | X | 문자열 배열. 마지막 항목이 최상단 노출, 이전 메모는 Collapse 처리. 맨 앞 `YYYY-MM-DD `는 자동으로 `[MM-DD]` 날짜로 분리 표시 |

*(목록 `No`와 상단 KPI 숫자는 JSON에서 자동 계산되므로 직접 입력하지 않습니다.)*

---

## 4. 상단 KPI 자동 집계 기준

- **전체화면**: `삭제` 상태를 제외한 총 화면 본수
- **진행**: `진행` 상태 본수
- **대기**: `대기` 상태 본수
- **완료**: `완료` + `수정` 상태 합산 본수 *(완료된 화면의 수정 작업 포함)*
- **진척률**: `Math.round((완료 / 전체화면) * 100)`%

---

## 5. 화면 링크 연결 규칙 및 외부 연동 파일 (현재 `ui-docs`)

현재 `packages/ui-docs`에는 `packages/markup` 아래 **`.html`과 `.vue` 모두** 클릭 즉시 열리도록 아래 3개 파일이 연동되어 있습니다.

| 파일 | 역할 |
|---|---|
| `packages/ui-docs/vite.config.ts` | 개발 서버: `/ia` → `/ia/` 리다이렉트(`iaBoardPlugin`), `packages/markup` 아래 정적 `.html` 및 리소스 서빙(`markupStaticPlugin`) / build: `base: './'`, `dist` 복사(`buildCopyPlugin`) |
| `packages/ui-docs/src/main.ts` | `packages/markup/**/*.vue`를 `/markup/...` 경로로 자동 라우트 등록(`meta: { standalone: true }`), 해시 라우팅(`createWebHashHistory`) |
| `packages/ui-docs/src/App.vue` | `standalone` 경로일 때 기존 `UI COMPONENTS` 사이드바 없이 `<RouterView />` + `<ModalHost />`만 전체화면 렌더링 |

`link`는 **사이트 루트 기준**(`/markup/...`)으로 작성하고, `ia-board.js`의 `resolveHref()`가 `ia/` 기준 상대 경로로 바꿔 엽니다 (하위 경로 배포 대응).

- **정적 HTML 파일**: `"link": "/markup/auth/login.html"` → `../markup/auth/login.html` → `packages/markup/auth/login.html` 열림
- **Vue 파일**: `"link": "/markup/auth/login"` *(또는 `".vue"` 포함 작성 시 자동 보정)* → `../#/markup/auth/login` → `packages/markup/auth/login.vue` 전체화면으로 열림
- **상대 경로(`../...`) · 외부 주소(`https://...`)**: 그대로 열림

---

## 6. 다른 프로젝트로 이식 · 폴더 구조 변경 시 체크리스트

### 순수 HTML 프로젝트로 가져갈 때
1. `ia/` 폴더만 통째로 복사 (`vite.config.ts`, `main.ts`, `App.vue` 불필요)
2. `ia/data/*.json`의 `link` 값을 실제 HTML 경로에 맞게 수정 (예: `"/pub/auth/login.html"` 또는 `"../pub/auth/login.html"`)
3. *(선택)* 축약 링크 표시에서 앞 폴더명을 숨기고 싶으면 `ia-board.js`의 `formatShortLink()` 정규식에 폴더명 추가
4. `/`로 시작하는 `link`는 `ia/`가 사이트 루트 바로 아래에 있다고 보고 `../`로 바뀝니다. 확장자 없는 `link`는 Vue 해시 경로(`../#/...`)로 열리므로, HTML 프로젝트에서는 확장자(`.html`)를 꼭 적습니다.

### React 등 다른 프레임워크로 가져갈 때
- 확장자 없는 `link`는 `../#/...`(해시 라우팅)로 열립니다. 라우터 방식이 다르면 `ia-board.js`의 `resolveHref()`를 그 프로젝트에 맞게 수정합니다.

### 다른 Vue(Vite) 프로젝트로 가져갈 때
1. `ia/` 폴더 복사
2. `vite.config.ts`: `markupDir`와 URL 접두어(`'/markup/'`)를 새 프로젝트 경로에 맞게 수정, 배포가 필요하면 `base: './'`와 `buildCopyPlugin`도 함께 적용
3. `src/main.ts`: `import.meta.glob(...)` 경로와 `.replace(...)` URL 접두어를 새 폴더 구조에 맞게 수정, `createWebHashHistory` 적용
4. `src/App.vue`: `route.meta.standalone` 분기 적용
5. `ia-board.js`: `formatShortLink()` 접두어 필요 시 수정

---

## 7. 주요 커스터마이징 위치

- **테마 / 색상 / 숫자 컬러 / 수정일 주황 톤**: `ia-board.css` 상단 `.theme-light`, `.theme-dark` CSS 변수
- **브레드크럼형 / 4컬럼 분리형 컬럼 폭 · 패딩**: `ia-board.css`의 `.tbl-breadcrumb`, `.tbl-four` 선택자
- **테마 저장 키**: `ia-board.js` 및 `index.html`의 `pds-ia-theme` (`localStorage`)
- **보기 형태 저장 키**: `ia-board.js`의 `pds-ia-view` (`localStorage`, 값: `breadcrumb` · `four`)

---

## 8. 확정된 UI 설계 원칙 (수정 시 유지할 사항)

- **단위**: `ia-board.css`의 폰트·패딩·마진은 모두 **`px` 단위 고정** (`rem` · Tailwind 유틸리티 미사용)
- **정렬/필터**: 담당자·진행상태 헤더 소팅은 의도적으로 제외했으며, 상단 상태 칩·담당자 select·검색으로만 필터링
- **헤더/KPI 범위**: 상단 `h1`(전체 퍼블리싱 현황)과 KPI 5종은 항상 **전체 기준 고정**, 좌측 카테고리 선택 시 리스트 상단 `h2`만 `{카테고리} 화면 산출물 리스트`로 변경
- **테이블 2종 분리 정책** *(한쪽 수정 시 다른 쪽 스타일을 임의로 건드리지 않음)*:
  - `.tbl-breadcrumb`: PC(`>=1024px`)에서 `화면 경로 / 화면명` · `Page 링크` 각 `30%`, 메모 `400px` (`330~400px`)
  - `.tbl-four`: `No`·`담당자`·`진행상태`·`완료일 / 수정일`은 최소폭(`.col-fit`), `Depth 1~4`는 최대폭 + 단어 단위 줄바꿈(`.col-d1~d4`), 메모 `300px` (`280~300px`)
- **편의 UI**:
  - 테마 선택 세그먼트(`Light / Dark`)는 좌측 `aside` 맨 하단(`.aside-footer`) 고정, `localStorage` 저장
  - 우측 하단 상단 이동 버튼(`#scroll-top-btn`)은 `window.scrollY > 240`일 때만 노출
  - 리스트 상단 `보기 전환` 버튼으로 브레드크럼형(기본) ↔ 4컬럼 분리형 전환 (작업자가 보기 편한 방식 선택용), `localStorage` 저장
