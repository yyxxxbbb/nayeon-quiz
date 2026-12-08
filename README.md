# nayeon-quiz

강의자료로 만든 시험 대비 퀴즈. HTML 파일 하나로 동작한다.

- 무한 문제 풀기 · 60분 실전 모의고사 · 오답노트 · 약점 분석
- 문제 데이터는 문서별 팩(`packs/`) 하나로 바꿔 끼운다

```bash
python3 build.py              # packs/pack-ch11.js → index.html
node tests/engine.test.js     # 엔진·팩 검사
```

구조와 규칙은 [CLAUDE.md](CLAUDE.md), 새 문서로 팩 만드는 법은 [docs/new-pack.md](docs/new-pack.md).
