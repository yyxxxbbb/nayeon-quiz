# 새 문서로 퀴즈 팩 만들기

엔진·화면 코드는 그대로 두고 `packs/` 에 팩 파일 하나만 추가한다.

## 절차

1. 문서(PDF/PPT)를 저장소 밖이나 `.gitignore` 된 폴더에 두고 Claude Code 에 읽힌다. (강의자료 원본은 커밋하지 않는다)
2. `packs/pack-template.js` 를 복사해 `packs/pack-<id>.js` 를 만들고 내용을 채운다.
3. `node tests/engine.test.js packs/pack-<id>.js` 가 모두 통과할 때까지 고친다.
4. 빌드한다.
   - 지금 사이트를 이 문서로 바꿀 때: `python3 build.py packs/pack-<id>.js`
   - 기존 것과 나란히 둘 때: `mkdir <id> && cp apple-touch-icon.png icon-*.png <id>/ && python3 build.py packs/pack-<id>.js <id>/index.html`
     → 주소는 `…/nayeon-quiz/<id>/`. 이 경우 `<id>/manifest.webmanifest` 는 루트 것을 복사해 이름만 고친다.
5. 브라우저로 열어 처음 화면 맨 위에 오류 안내가 없는지, 무한 문제 풀기·모의고사가 도는지 본다.

## 팩을 만들 때 쓰는 프롬프트

```
[목표] 첨부한 문서로 퀴즈 팩 packs/pack-<id>.js 를 만든다.
[입력] @문서 파일, @packs/pack-template.js (형식), @packs/pack-ch11.js (분량·말투 참고용, 내용은 가져오지 않음)
[동작]
- 문서의 목차대로 sections(범위)를 나누고, 범위마다 2~6개의 topics(파트)를 만든다. what 은 내용 요약, fix 는 헷갈리는 지점.
- 문서에 실제로 있는 내용만 문제로 만든다. 문서에 없는 사실·수치를 지어내지 않는다.
- ox: 핵심 사실마다 참 1개 + 그 사실을 뒤집은 거짓 1개를 같은 key 로. 범위마다 참·거짓 각각 3개 이상(가능하면 10개 이상).
- mc: 정답 1 + 오답 3. 오답은 같은 범위의 다른 개념에서 가져와 그럴듯하게.
- sa: 답이 낱말 하나로 떨어지는 것만. accepts 에 한글·영문·줄임 표기를 같이.
- 사례·용어 정의가 문서에 있으면 cases / terms 를 채운다 (각 4개 이상일 때만).
- 순서가 있는 절차, 그림·표의 수치, 유형별 특징, 구성요소가 있으면 extras 에 넣는다. 없으면 extras 를 지운다.
- 모든 문항에 exp(해설)를 쓴다. 거짓 진술의 해설은 무엇이 틀렸는지부터.
- id 는 영문·숫자로 문서마다 다르게. brand / title / heading / intro / source / unit 을 문서에 맞게.
[건드리지 말 것] src/, build.py, 기존 팩 파일
[완료 기준] node tests/engine.test.js packs/pack-<id>.js 모두 통과, validatePack 오류 0건
[출력] 팩 파일 1개 + 범위·파트 목록과 유형별 문항 수 표, 설명 3줄 이내
```

모델·effort: 문서를 읽고 문제를 만드는 일이라 Opus / 높은 effort 가 맞다. 문항 추가·오탈자 수정은 Sonnet 으로 충분하다.

## 분량 기준 (11장 팩, 슬라이드 23쪽)

객관식 55 · OX 115 · 단답형 36 · 사례 16 · 용어 28 · 파트 14개. 여기에 조합형·사례·용어·순서·수치 문제가 풀 때마다 새로 만들어진다.
