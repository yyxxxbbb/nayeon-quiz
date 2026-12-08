# nayeon-quiz

강의자료(PDF/PPT)로 만든 시험 대비 퀴즈 사이트. **HTML 파일 하나**로 동작하고, GitHub Pages(`main` 브랜치 루트)로 배포한다.
주 사용 환경은 아이패드 Safari이며 "홈 화면에 추가"로 앱처럼 쓴다.

- 저장소: `yyxxxbbb/nayeon-quiz` (공개)
- 배포 주소(예정): https://yyxxxbbb.github.io/nayeon-quiz/
- 현재 들어 있는 팩: 인터넷마케팅 11장 "인터넷 소비자 편의성" (`packs/pack-ch11.js`)

## 작업 방식 (사용자 선호)

- 답변은 항상 한국어. 훈계하거나 이래라저래라 하는 말투는 쓰지 않는다.
- 결과 보고는 **변경 부분만 diff + 설명 3줄 이내**. 파일 전체를 다시 출력하지 않는다.
- 한 번에 변경 1개씩. 요청에 없는 리팩터링·라이브러리 추가는 하지 않는다.
- 사용자가 요청 끝에 "…의 프롬프트"라고 쓰면 구현이 아니라 그 요청을 수행할 프롬프트를 써 달라는 뜻이다.
  형식: `[목표] / [대상 파일] / [동작] / [건드리지 말 것] / [기존 규칙] / [완료 기준] / [출력]` + 모델·effort 추천 한 줄, 변경 하나당 프롬프트 하나.

## 구조

```
index.html              빌드 결과물. Pages 가 그대로 서빙한다. 직접 고치지 않는다 (build.py 가 덮어씀)
manifest.webmanifest    빌드 결과물 (홈 화면 앱 이름)
apple-touch-icon.png, icon-192.png, icon-512.png   홈 화면 아이콘
.nojekyll
build.py                src + 팩 1개 → index.html
src/template.html       마크업 + CSS. /*DATA*/ /*VALIDATE*/ /*ENGINE*/ /*UI*/ 자리에 아래 파일들이 들어간다
src/validate.js         validatePack(PACK): 팩 형식 검사. 오류는 콘솔 + 처음 화면 맨 위 한 줄(#h-warn)
src/engine.js           문제 생성·채점·파트 판정·힌트. PACK 만 읽는다
src/ui.js               화면(처음/무한 문제 풀기/실전 모의고사/오답노트/약점 분석), 저장, 라우팅
packs/pack-ch11.js      11장 팩 (문서별 문제 데이터)
packs/pack-template.js  새 문서용 빈 팩 틀 (필드마다 설명과 예시)
tests/                  engine.test.js(node), ime_test.py·hint_resume_test.py(playwright)
docs/new-pack.md        새 문서로 팩 만드는 절차
```

핵심 원칙: **엔진·화면 코드는 문서 내용을 모른다.** 문서에 따라 달라지는 것은 전부 `PACK` 하나에 있고,
빌드된 HTML 안에서도 `/* PACK-BEGIN */ ~ /* PACK-END */` 구간만 바꾸면 다른 문서의 퀴즈가 된다.
`src/` 안에 특정 문서의 낱말(예: "11장", "그림 11-", 과목 용어)을 넣지 않는다.

## 빌드·테스트·배포

```bash
python3 build.py                       # packs/pack-ch11.js → index.html
python3 build.py packs/다른팩.js        # 팩을 바꿔 빌드
node tests/engine.test.js              # 엔진·팩 검사 (다른 팩: node tests/engine.test.js packs/다른팩.js)
python3 tests/ime_test.py              # 한글 입력(조합 중 Enter) 제출 시나리오 14개. playwright + chromium 필요
python3 tests/hint_resume_test.py      # 힌트, "이어서 풀기" 버튼
```

- `src/` 나 팩을 고치면 반드시 `python3 build.py` 로 `index.html` 을 다시 만들고 같이 커밋한다. 빌드 도구·번들러는 없다.
- 배포는 `main` 에 push 하면 끝. GitHub 저장소 Settings → Pages 에서 "Deploy from a branch / main / (root)" 로 한 번 켜야 한다.
- playwright 테스트는 `file://` 로 `index.html` 을 연다. Pretendard 글꼴 CDN 요청은 테스트에서 막아 둔다.

## PACK (문서별 데이터)

형식의 기준은 `packs/pack-template.js`. 요약:

| 필드 | 내용 |
|---|---|
| `id` | 저장 키 앞머리. 문서마다 다르게. **바꾸면 그 사용자의 기존 기록이 안 보인다** |
| `brand` `title` `heading` `intro` `source` `unit` | 상단 이름, 탭 제목, 처음 화면 제목·소개, "~로 만든 예상문제" 출처, 범위 단위("절"/"장") |
| `sections` | 범위. `{번호: {name, full, short, desc}}` |
| `topics` | 파트(약점 분석 단위). `{번호: {sec, name, what, fix}}` |
| `ox` | `{sec, tp, truth(1/0), key, text, exp}`. 같은 사실은 같은 `key` (한 key 에 참 1·거짓 1까지, 한 파트 안에서만). 범위마다 참·거짓 각 3개 이상 |
| `mc` | `{sec, tp, q, answer, wrongs[3], exp}` |
| `sa` | `{sec, tp, q, accepts[], exp}`. 첫 번째가 대표 정답 |
| `cases` `terms` (선택) | 사례↔개념(서로 다른 개념 4개 이상), 용어↔정의(4개 이상). `cases[].group`: 같은 group 끼리는 서로 오답 보기로 안 나옴 |
| `extras` (선택) | `sequences`(순서·단계), `figures`(그림·표 수치), `features`(특징→분류), `pairs`(구성요소↔세부) |

팩에 없는 유형은 엔진이 건너뛰고 그 몫을 고정 객관식·조합형으로 돌린다 (`can()`, `examMix()`, `examSizes()`).

## 건드릴 때 지켜야 하는 것

기록이 사용자 브라우저(localStorage)에 쌓여 있어서, 아래를 바꾸면 이미 쌓인 오답노트·약점 분석이 깨진다.

- **문제 key 형식**: `mc{i}` `ox{i}` `sa{i}` `case{i}`/`caser{i}` `term{i}`/`termr{i}` `st{v}-{i}` `num{그림번호}-{이름}` `ch{i}` `cp{i}`/`cpr{i}` `cbn…`/`cbp…`(조합형).
  extras 의 두 번째 묶음부터는 뒤에 `@번호` 가 붙는다. `topicOf(q)` 가 이 key 로 파트를 찾는다.
- **`noteId(q)`** = `type|q|ctx|정렬한 보기 글자`. 오답노트 항목의 식별자다.
- **팩 안 문항의 순서**: key 가 배열 순번이라, 기존 팩의 `mc`/`ox`/`sa`/`cases`/`terms` 는 중간 삽입·삭제·재정렬을 하지 않는다. 추가는 맨 끝에만. 문구 수정은 괜찮지만 그 문항의 기존 오답노트 항목과는 따로 논다.
- **저장 키**: `{PACK.id}.notes` `.exams` `.round` `.weak` `.exam`(진행 중 시험) `.view`. 접근은 `store.get/set/del` (try/catch 로 감싼 것)만 쓴다.
- **약점 가중치**: 처음 틀리면 +1, 오답노트에 있던 문제를 다시 틀리면 +2. 비중은 `shares()` (합이 100이 되게 큰 나머지부터 배분).

화면 쪽 규칙:

- 바닐라 JS, 프레임워크·외부 스크립트 없음. 결과물은 HTML 한 파일 (아이콘·manifest 제외).
- `alert` / `confirm` / `prompt` 를 쓰지 않는다. 확인이 필요하면 화면 안에 확인 영역을 그린다 (`eConfirm`, `wClear` 방식).
- 단답형 입력은 한글 조합(IME) 처리가 들어 있다: `compositionstart/end`, 조합 중 Enter 는 조합이 끝난 뒤 제출, 제출 직후 450ms 동안 Enter 중복 입력 무시(`lock()`/`locked()`). 이 부분을 고치면 `tests/ime_test.py` 를 꼭 돌린다. 테스트에서 "다음" Enter 는 470ms 이상 기다린 뒤 눌러야 한다.
- 모의고사 단답형에서 Enter = 답 저장 후 다음 문제. 무한 풀기에서 Enter = 제출, 한 번 더 = 다음 문제.
- 힌트는 무한 문제 풀기에만 있다 (`hintOf(q, 1|2)`: 1단계 파트 안내(단답형은 정답 글자를 ○로 가림), 2단계 유형별). 모의고사·오답 다시 풀기에는 넣지 않는다.
- 처음 화면 "이어서 풀기" 버튼(`#h-resume`)은 제출하지 않고 나온 시험이 남아 있고 제한 시간이 안 끝났을 때만 보인다. 위치는 "실전 모의고사" 제목 바로 오른쪽.
- `[hidden]{display:none!important}` 가 있어야 화면 전환이 된다. 색은 흰 바탕 + 초록 포인트(`--accent:#0f6b5c`) 단일 테마.
- 해시 라우팅: `#home` `#practice` `#exam` `#notes` `#weak`.

## 기능 요약

- **무한 문제 풀기**: 범위·유형 필터, 답하면 바로 해설, 힌트 2단계, 약점 분석에서 넘어온 "파트 집중 연습".
- **실전 모의고사**: 60분 제한·자동 제출, 20/30/40문항, 메모장, 문항 번호판, "다시 볼 문제" 표시, 회차 번호, 새로고침해도 이어짐.
- **오답노트**: 무한 문제 풀기 / 실전 모의고사(회차별) 탭, 한쪽·두쪽·4쪽·전체 보기, 좌우 화살표, 오답 다시 풀기.
- **약점 분석**: 파트별 가중 오답 비중(%), 보완 계획 상위 3개, 파트별 집중 연습 버튼.

## 지금 상태와 남은 일

- [x] 엔진 + 팩 구조로 분리, 11장 팩 동작·기록 호환 확인 (2026-12-08)
- [x] 홈 화면 앱 설정(아이콘, manifest, 전체 화면) 추가, 아이패드 크기·터치 화면에서 브라우저 테스트
- [ ] 이 저장소에 첫 push
- [ ] Settings → Pages 켜기, 배포 주소가 열리는지 확인
- [ ] 실제 아이패드 Safari 에서 확인: 문제 풀이, 단답형 한글 입력, 홈 화면에 추가한 뒤 기록 유지
- [ ] (나중) 다른 문서로 팩 추가. 문서가 여러 개가 되면 `ch12/index.html` 처럼 폴더별로 빌드해서 주소를 나눈다 (`docs/new-pack.md`)

알아둘 점: 홈 화면에 추가한 앱과 Safari 탭은 저장 공간이 따로라서 기록이 섞이지 않는다. 검색엔진 노출은 `noindex` 로 막아 두었지만 주소를 아는 사람은 열 수 있다.
