// ===== 화면 =====
const $ = (s, r) => (r || document).querySelector(s);
function el(tag, attrs, ...kids) {
  const n = document.createElement(tag);
  for (const k in (attrs || {})) { const v = attrs[k]; if (v === false || v == null) continue; if (k === "class") n.className = v; else if (k.startsWith("on")) n.addEventListener(k.slice(2), v); else if (k === "value") n.value = v; else n.setAttribute(k, v === true ? "" : v); }
  kids.flat().forEach(c => { if (c !== null && c !== undefined && c !== false && c !== "") n.append(c.nodeType ? c : document.createTextNode(String(c))); });
  return n;
}
const store = {
  get(k, d) { try { const v = localStorage.getItem(k); return v ? JSON.parse(v) : d; } catch (e) { return d; } },
  set(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} },
  del(k) { try { localStorage.removeItem(k); } catch (e) {} },
};
const K = k => PACK.id + "." + k;      // 저장 키: 팩마다 따로 보관
const ro = w => { const c = String(w).charCodeAt(String(w).length - 1), j = c >= 0xac00 && c <= 0xd7a3 ? (c - 0xac00) % 28 : 0; return w + (j === 0 || j === 8 ? "로" : "으로"); };
const TYPE_LABEL = { mc: "객관식", ox: "OX", sa: "단답형", blank: "괄호 넣기", essay: "서술형" };
const fmtTime = s => { s = Math.max(0, Math.round(s)); return String(Math.floor(s / 60)).padStart(2, "0") + ":" + String(s % 60).padStart(2, "0"); };
const pill = (t, c) => el("span", { class: "pill " + (c || "") }, t);
const ansText = (q, v) => v === null || v === undefined || v === "" ? "미응답" : isText(q) ? String(v) : (v + 1) + "번 " + q.opts[v].t;
const rightText = q => q.type === "essay" ? q.answer : isText(q) ? q.ansText : (q.ans + 1) + "번 " + q.opts[q.ans].t;
// 서술형 채점 내역: 핵심 키워드마다 들어갔는지(✓/✗)
function kwBox(q, val) {
  const r = checkEssay(q, val);
  return el("div", { class: "kw" }, el("span", {}, "핵심 키워드 " + r.n + " / " + q.points.length + " (정답 기준 " + q.need + "개)"), q.points.map((p, i) => pill((r.hit[i] ? "✓ " : "✗ ") + p[0], r.hit[i] ? "hit" : "miss")));
}
// 정답·내 답·해설 줄 (서술형은 모범답안과 키워드 채점 내역)
function answerLines(q, val, ok) {
  if (q.type === "essay") return [kwBox(q, val), el("p", { class: "model" }, "모범답안: " + q.answer), el("p", { class: "model" }, "내 답: " + ansText(q, val))].concat(q.exp ? [el("p", { class: "exp" }, "해설: " + q.exp)] : []);
  return [el("p", {}, "정답: " + rightText(q)), !ok && isText(q) ? el("p", {}, "내 답: " + ansText(q, val)) : "", el("p", { class: "exp" }, "해설: " + q.exp)];
}
const OK_LABEL = q => q.type === "essay" ? "내용상 맞게 썼으면 정답으로 처리" : "표현만 다른 정답이면 정답으로 처리";
function chips(host, items, cur, on) {
  const h = typeof host === "string" ? $(host) : host; h.textContent = "";
  items.forEach(([v, t]) => h.append(el("button", { type: "button", class: "chip" + (v === cur ? " on" : ""), "aria-pressed": v === cur ? "true" : "false", onclick: () => on(v) }, t)));
  return h;
}

// ---- 저장 데이터: 무한 풀기 오답 / 모의고사 회차 / 파트별 채점 기록
let notes = store.get(K("notes"), []);
let exams = store.get(K("exams"), []);     // [{no,t,n,ok,score,used,wrong:[{id,q,n,t,last}]}]
let roundNo = store.get(K("round"), 0);
let weak = store.get(K("weak"), null);     // {파트: [오답 수, 채점 수, 가중 오답]}
if (!weak) { weak = {}; notes.forEach(x => { const w = wk(topicOf(x.q)); w[0] += x.n; w[1] += x.n; w[2] += 1 + 2 * (x.n - 1); }); store.set(K("weak"), weak); }
function wk(tp) { return weak[tp] || (weak[tp] = [0, 0, 0]); }
// 처음 틀리면 가중치 1, 오답노트에 있던 문제를 다시 틀리면 2
function grade(q, ok, repeat) { const w = wk(topicOf(q)); w[1]++; if (!ok) { w[0]++; w[2] += repeat ? 2 : 1; } store.set(K("weak"), weak); }
function ungrade(q, repeat) { const w = wk(topicOf(q)); w[0] = Math.max(0, w[0] - 1); w[2] = Math.max(0, w[2] - (repeat ? 2 : 1)); store.set(K("weak"), weak); }
const saveNotes = () => store.set(K("notes"), notes);
const saveExams = () => store.set(K("exams"), exams);
function addTo(list, q, val) { const id = noteId(q), n = list.find(x => x.id === id); if (n) { n.n++; n.t = Date.now(); n.last = val; n.q = q; } else list.unshift({ id, q, n: 1, t: Date.now(), last: val }); }
function addNote(q, val) { addTo(notes, q, val); if (notes.length > 300) notes.length = 300; saveNotes(); badge(); }
function removeNote(id) { notes = notes.filter(x => x.id !== id); saveNotes(); badge(); }
const examWrongTotal = () => exams.reduce((s, r) => s + r.wrong.length, 0);
function badge() { const n = notes.length + examWrongTotal(); document.querySelectorAll("[data-notes]").forEach(e => { e.textContent = n; }); }

// ---- 문제 카드 (연습·모의고사·복습 공용)
function qCard(q, st, onPick) {
  const box = el("div", { class: "q" });
  box.append(el("div", { class: "q-meta" }, pill(SEC_NAME[q.sec]), pill(TYPE_LABEL[q.type]), st.tag ? pill(st.tag, "hot") : ""));
  box.append(el("p", { class: "q-text" }, (st.no ? st.no + ". " : "") + q.q));
  if (q.ctx) box.append(el("div", { class: "q-ctx" }, q.ctx));
  if (isText(q)) {
    const es = q.type === "essay";
    const inp = es ? el("textarea", { id: st.reveal ? null : "sa-input", "aria-label": "서술형 답", class: "sa-in", placeholder: st.reveal ? "미응답" : "핵심 개념을 넣어 문장으로 쓰세요", value: st.val || "", disabled: st.reveal })
      : el("input", { type: "text", id: st.reveal ? null : "sa-input", "aria-label": TYPE_LABEL[q.type] + " 답", class: "sa-in", autocomplete: "off", placeholder: st.reveal ? "미응답" : "답을 입력하세요", value: st.val || "", disabled: st.reveal });
    // 한글 입력기 대응: 글자를 조합하는 중에는 화면을 다시 그리지 않고, 조합이 끝난 뒤 한 번만 처리한다
    let composing = false, pending = false;
    const submit = () => {
      pending = false;
      if (st.reveal || !inp.isConnected) return;
      if (st.live) { onPick(inp.value); if (st.onEnter) st.onEnter(); }
      else if (inp.value.trim()) onPick(inp.value);
      else { inp.placeholder = "답을 먼저 입력해 주세요"; inp.focus(); }
    };
    const ask = () => { if (composing) { pending = true; setTimeout(() => { if (pending) submit(); }, 300); } else submit(); };
    inp.addEventListener("compositionstart", () => { composing = true; });
    inp.addEventListener("compositionend", () => { composing = false; if (st.live) onPick(inp.value); if (pending) setTimeout(() => { if (pending) submit(); }, 0); });
    if (!es) inp.addEventListener("keydown", e => {
      if (e.key !== "Enter" && e.code !== "Enter" && e.code !== "NumpadEnter") return;
      e.preventDefault();
      if (e.isComposing) composing = true;
      ask();
    });
    if (st.live) { inp.addEventListener("input", () => onPick(inp.value)); box.append(el("div", { class: "sa" + (es ? " es" : "") }, inp), el("p", { class: "small" }, es ? "입력한 답은 바로 저장됩니다. 핵심 키워드가 기준 개수 이상 들어 있으면 정답으로 채점합니다." : "입력한 답은 바로 저장됩니다. Enter를 누르면 다음 문제로 넘어갑니다.")); }
    else box.append(el("form", { class: "sa" + (es ? " es" : ""), onsubmit: e => { e.preventDefault(); ask(); } }, inp, el("button", { class: "btn primary", type: "submit", disabled: st.reveal }, "답 제출")));
  } else {
    const list = el("div", { class: "opts" + (q.type === "ox" ? " two" : "") });
    q.opts.forEach((o, i) => {
      const b = el("button", { type: "button", class: "opt", "data-i": i, disabled: st.reveal, onclick: () => onPick(i) }, el("span", { class: "num" }, String(i + 1)), el("span", { class: "txt" }, o.t));
      if (st.val === i) b.classList.add("sel");
      if (st.reveal) {
        if (i === q.ans) { b.classList.add("ok"); b.append(el("span", { class: "mark" }, "정답")); }
        else if (st.val === i) { b.classList.add("bad"); b.append(el("span", { class: "mark" }, "내 선택")); }
        if (o.e) b.append(el("span", { class: "oe" }, o.e));
      }
      list.append(b);
    });
    box.append(list);
  }
  return box;
}
function feedback(q, val, ok, extra) {
  return el("div", { class: "fb " + (ok ? "ok" : "bad"), role: "status" },
    el("strong", {}, ok ? "정답입니다" : "오답입니다"),
    answerLines(q, val, ok), extra || "");
}

// 답을 낸 직후의 중복 Enter(한글 입력기가 Enter를 두 번 보내는 경우)로 다음 문제로 건너뛰지 않게 잠깐 잠근다
let lockUntil = 0;
const lock = () => { lockUntil = Date.now() + 450; };
const locked = () => Date.now() < lockUntil;

// ================= 무한 문제 풀기 =================
const P = { sec: 0, type: "all", tp: 0, recent: [], n: 0, ok: 0, streak: 0, cur: null, val: null, done: false, fromNote: false, okNow: false, hints: [] };
function pNext() {
  P.fromNote = false;
  const cand = notes.filter(x => (!P.sec || x.q.sec === P.sec) && (P.type === "all" || x.q.type === P.type) && (!P.tp || topicOf(x.q) === P.tp) && !P.recent.includes(x.q.key));
  if (cand.length && Math.random() < 0.15) { P.cur = reshuffle(pick(cand).q); P.fromNote = true; }
  else if (P.tp) { let q; for (let i = 0; i < 600; i++) { q = nextQuestion(TOPICS[P.tp].sec, P.type, P.recent); if (topicOf(q) === P.tp) break; } P.cur = q; }
  else P.cur = nextQuestion(P.sec, P.type, P.recent);
  P.recent.push(P.cur.key); if (P.recent.length > (P.tp ? 6 : 15)) P.recent.shift();
  P.val = null; P.done = false; P.hints = []; pDraw();
}
// 힌트 영역만 다시 그린다 (문제 카드와 단답형 입력칸은 건드리지 않음)
function pHint() {
  const h = $("#p-hint"); if (!h) return; h.textContent = "";
  P.hints.forEach((t, i) => h.append(el("div", { class: "q-ctx" }, pill("힌트 " + (i + 1)), t)));
  if (!P.done && P.hints.length < 2) h.append(el("button", { class: "btn", type: "button", id: "p-hint-btn", onclick: () => {
    P.hints.push(hintOf(P.cur, P.hints.length + 1)); pHint();
    const i = $("#sa-input"); if (i) i.focus();
  } }, P.hints.length ? "힌트 더 보기" : "힌트 보기"));
  h.hidden = !h.children.length;
}
function pAnswer(v) {
  if (P.done) return;
  P.val = v; P.done = true; lock(); P.okNow = isCorrect(P.cur, v); P.n++; grade(P.cur, P.okNow, P.fromNote);
  if (P.okNow) { P.ok++; P.streak++; if (P.fromNote) removeNote(noteId(P.cur)); } else { P.streak = 0; addNote(P.cur, v); }
  pDraw();
}
function pDraw() {
  const q = P.cur, host = $("#p-body"); host.textContent = "";
  $("#p-n").textContent = P.n; $("#p-rate").textContent = P.n ? Math.round(P.ok / P.n * 100) + "%" : "-"; $("#p-streak").textContent = P.streak;
  host.append(qCard(q, { val: P.val, reveal: P.done, tag: P.fromNote ? "오답 복습" : "" }, pAnswer));
  host.append(el("div", { class: "hint", id: "p-hint" })); pHint();
  if (P.done) {
    let extra = "";
    if (P.okNow && P.fromNote) extra = el("p", { class: "small" }, "오답노트에서 지웠습니다.");
    if (!P.okNow) extra = el("p", { class: "small" }, "오답노트에 담았습니다. ", isText(q) ? el("button", { class: "link", type: "button", onclick: () => { P.okNow = true; P.ok++; P.streak = 1; ungrade(q, P.fromNote); removeNote(noteId(q)); pDraw(); } }, OK_LABEL(q)) : "");
    host.append(feedback(q, P.val, P.okNow, extra));
    const nb = el("button", { class: "btn primary", type: "button", id: "p-next", onclick: () => { if (!locked()) pNext(); } }, "다음 문제 (Enter)");
    host.append(el("div", { class: "row end" }, nb)); nb.focus();
  } else if (isText(q)) { const i = $("#sa-input"); if (i) i.focus(); }
}
function pFilters() {
  chips("#p-sec", [[0, "전체"]].concat(SECS.map(s => [s, secShort(s)])), P.tp ? -1 : P.sec, v => { P.sec = v; P.tp = 0; pFilters(); pNext(); });
  const c0 = can(0);
  chips("#p-type", [["all", "전체"], ["mc", "객관식"], ["ox", "OX"], ["sa", "단답형"]].concat(c0.blank ? [["blank", "괄호 넣기"]] : [], c0.essay ? [["essay", "서술형"]] : []), P.type, v => { P.type = v; pFilters(); pNext(); });
  const f = $("#p-focus"); f.textContent = ""; f.hidden = !P.tp;
  if (P.tp) f.append(pill("집중 연습", "hot"), el("b", {}, TOPICS[P.tp].name), el("button", { class: "link", type: "button", onclick: () => { P.tp = 0; P.sec = 0; pFilters(); pNext(); } }, "해제"));
}
function focusTopic(tp) { P.tp = tp; P.sec = TOPICS[tp].sec; P.recent = []; P.cur = null; location.hash = "#practice"; }

// ================= 실전 모의고사 =================
const EXAM_SEC = 60 * 60;
let E = store.get(K("exam"), null), eCount = Math.max(...examSizes()), eTimer = null, eFilter = "all", eConfirm = false;
const eSave = () => { if (E && !E.done) store.set(K("exam"), E); };
const newRound = () => { roundNo++; store.set(K("round"), roundNo); return roundNo; };
function eStart() {
  const qs = buildExam(eCount);
  E = { no: newRound(), qs, ans: qs.map(() => null), flag: qs.map(() => false), memo: "", idx: 0, startAt: Date.now(), endAt: Date.now() + EXAM_SEC * 1000, done: false };
  eConfirm = false; eSave(); eDraw();
}
function eFinish(auto) {
  if (!E || E.done) return;
  clearInterval(eTimer); eTimer = null;
  if (!E.no) E.no = newRound();
  E.done = true; E.auto = !!auto; E.used = auto ? EXAM_SEC : Math.min(EXAM_SEC, Math.round((Date.now() - E.startAt) / 1000));
  E.res = E.qs.map((q, i) => isCorrect(q, E.ans[i]));
  const wrong = [];
  E.qs.forEach((q, i) => { grade(q, E.res[i], false); if (!E.res[i]) addTo(wrong, q, E.ans[i]); });
  const ok = E.res.filter(Boolean).length;
  exams.push({ no: E.no, t: Date.now(), n: E.qs.length, ok, score: Math.round(ok / E.qs.length * 100), used: E.used, wrong: wrong.reverse() });
  if (exams.length > 30) exams.shift();
  saveExams(); badge();
  store.del(K("exam")); eFilter = "all"; eDraw(); window.scrollTo(0, 0);
}
function eTick() {
  if (!E || E.done) return;
  const left = (E.endAt - Date.now()) / 1000, t = $("#e-time");
  if (left <= 0) return eFinish(true);
  if (t) { t.textContent = fmtTime(left); t.parentNode.className = "clock" + (left < 300 ? " crit" : left < 600 ? " warn" : ""); }
}
function eGo(i) { E.idx = Math.max(0, Math.min(E.qs.length - 1, i)); eConfirm = false; eSave(); eDraw(); }
function eDraw() {
  const host = $("#e-body"); host.textContent = ""; host.className = E && !E.done ? "" : "narrow";
  if (!E) return eSetup(host);
  if (E.done) return eResult(host);
  if (E.endAt <= Date.now()) return eFinish(true);
  if (!eTimer) eTimer = setInterval(eTick, 500);
  const n = E.qs.length, q = E.qs[E.idx], answered = E.ans.filter(a => a !== null && a !== "").length;
  host.append(el("div", { class: "e-bar" },
    el("div", { class: "clock" }, el("span", { class: "lbl" }, (E.no ? "제" + E.no + "회 · " : "") + "남은 시간"), el("span", { id: "e-time", class: "t" }, fmtTime((E.endAt - Date.now()) / 1000))),
    el("div", { class: "prog" }, "답한 문제 ", el("b", {}, answered + " / " + n)),
    el("button", { class: "btn primary", type: "button", onclick: () => { eConfirm = true; eDraw(); } }, "제출")));
  if (eConfirm) host.append(el("div", { class: "confirm", role: "alertdialog" },
    el("p", {}, n - answered ? "아직 답하지 않은 문제가 " + (n - answered) + "개 있습니다. 제출하면 수정할 수 없습니다." : "모든 문제에 답했습니다. 제출하면 수정할 수 없습니다."),
    el("div", { class: "row" }, el("button", { class: "btn primary", type: "button", onclick: () => eFinish(false) }, "제출하고 채점"), el("button", { class: "btn", type: "button", onclick: () => { eConfirm = false; eDraw(); } }, "계속 풀기"))));
  const main = el("div", { class: "e-main" });
  main.append(qCard(q, { val: E.ans[E.idx], no: E.idx + 1, live: true, onEnter: () => { if (locked() || E.idx >= n - 1) return; lock(); eGo(E.idx + 1); } }, v => { E.ans[E.idx] = isText(q) ? v : (E.ans[E.idx] === v ? null : v); eSave(); if (!isText(q)) eDraw(); else eNav(); }));
  main.append(el("div", { class: "row between" },
    el("button", { class: "btn", type: "button", disabled: E.idx === 0, onclick: () => eGo(E.idx - 1) }, "이전"),
    el("button", { class: "btn" + (E.flag[E.idx] ? " flagged" : ""), type: "button", "aria-pressed": E.flag[E.idx] ? "true" : "false", onclick: () => { E.flag[E.idx] = !E.flag[E.idx]; eSave(); eDraw(); } }, E.flag[E.idx] ? "다시 볼 문제로 표시됨" : "다시 볼 문제로 표시"),
    el("button", { class: "btn primary", type: "button", disabled: E.idx === n - 1, onclick: () => eGo(E.idx + 1) }, "다음")));
  const memo = el("textarea", { id: "e-memo", class: "memo", placeholder: "계산, 헷갈리는 보기, 나중에 확인할 내용을 적어 두세요. 문제를 넘겨도 지워지지 않습니다.", value: E.memo });
  memo.addEventListener("input", () => { E.memo = memo.value; eSave(); });
  const side = el("aside", { class: "e-side" },
    el("section", { class: "panel" }, el("h3", {}, "문항 번호판"), el("div", { class: "nav", id: "e-nav" }), el("p", { class: "small" }, "채워진 칸은 답한 문제, 점이 찍힌 칸은 다시 볼 문제입니다.")),
    el("section", { class: "panel" }, el("h3", {}, el("label", { for: "e-memo" }, "메모장")), memo));
  host.append(el("div", { class: "e-grid" }, main, side));
  eNav();
  if (isText(q)) { const i = $("#sa-input"); if (i) { i.focus(); i.setSelectionRange(i.value.length, i.value.length); } }
}
function eNav() {
  const nav = $("#e-nav"); if (!nav) return; nav.textContent = "";
  E.qs.forEach((q, i) => {
    const a = E.ans[i] !== null && E.ans[i] !== "";
    nav.append(el("button", { type: "button", class: "nb" + (a ? " a" : "") + (E.flag[i] ? " f" : "") + (i === E.idx ? " cur" : ""), "aria-label": (i + 1) + "번" + (a ? " 답함" : " 안 풂") + (E.flag[i] ? " 다시 볼 문제" : ""), onclick: () => eGo(i) }, String(i + 1)));
  });
  const p = $(".prog b"); if (p) p.textContent = E.ans.filter(a => a !== null && a !== "").length + " / " + E.qs.length;
}
function eSetup(host) {
  const mix = examMix(eCount), mcN = mix.slice(0, 7).reduce((a, b) => a + b, 0);
  const cnt = el("div", { class: "chips" });
  host.append(el("div", { class: "card" },
    el("h2", {}, "제" + (roundNo + 1) + "회 실전 모의고사"),
    el("p", {}, "제한 시간 60분 안에 푸는 시험 형식입니다. 푸는 동안에는 정답이 보이지 않고, 제출하면 한꺼번에 채점해 문제마다 해설을 보여 줍니다. 시간이 다 되면 자동으로 제출됩니다."),
    el("p", { class: "small" }, "실제 기출문제가 아니라 " + ro(PACK.source || "이 자료") + " 만든 예상문제입니다. 회차마다 문제가 새로 구성됩니다." + (exams.length ? " 지금까지 " + exams.length + "회 응시, 최근 점수 " + exams[exams.length - 1].score + "점." : "")),
    el("h3", {}, "문항 수"), cnt,
    el("ul", { class: "facts" }, el("li", {}, "객관식 " + mcN + "문항, OX " + mix[7] + "문항, 단답형 " + mix[8] + "문항" + (mix[9] ? ", 괄호 넣기 " + mix[9] + "문항" : "") + (mix[10] ? ", 서술형 " + mix[10] + "문항" : "")), el("li", {}, "문항당 배점 같음, 100점 만점으로 환산"), el("li", {}, "메모장과 '다시 볼 문제' 표시를 쓸 수 있음"), el("li", {}, "틀린 문제는 오답노트의 실전 모의고사 탭에 회차별로 모임")),
    el("div", { class: "row" }, el("button", { class: "btn primary big", type: "button", onclick: eStart }, "60분 시험 시작"))));
  chips(cnt, examSizes().map(n => [n, n + "문항"]), eCount, v => { eCount = v; eDraw(); });
}
// 채점 결과 화면에서 서술형을 정답으로 고친다: 점수·회차 오답노트·약점 기록을 같이 바로잡는다
function eOverride(i) {
  if (!E || !E.done || E.res[i]) return;
  const q = E.qs[i], r = exams.find(x => x.no === E.no);
  E.res[i] = true; ungrade(q, false);
  if (r) { r.ok++; r.score = Math.round(r.ok / r.n * 100); r.wrong = r.wrong.filter(x => x.id !== noteId(q)); saveExams(); badge(); }
  eDraw();
}
function eResult(host) {
  const n = E.qs.length, ok = E.res.filter(Boolean).length, score = Math.round(ok / n * 100);
  const by = (f) => { const m = {}; E.qs.forEach((q, i) => { const k = f(q); m[k] = m[k] || [0, 0]; m[k][1]++; if (E.res[i]) m[k][0]++; }); return m; };
  const bars = (title, m, names) => el("div", { class: "panel" }, el("h3", {}, title), Object.keys(m).sort().map(k => el("div", { class: "bar" }, el("span", { class: "bl" }, names[k]), el("span", { class: "bt" }, el("span", { class: "bf", style: "width:" + Math.round(m[k][0] / m[k][1] * 100) + "%" })), el("span", { class: "bv" }, m[k][0] + " / " + m[k][1]))));
  const filt = el("div", { class: "chips" });
  host.append(el("div", { class: "card result" },
    el("h2", {}, "제" + E.no + "회 채점 결과"),
    E.auto ? el("p", { class: "small" }, "제한 시간이 끝나 자동으로 제출되었습니다.") : "",
    el("div", { class: "score" }, el("div", { class: "big-n" }, score, el("small", {}, "점")), el("div", {}, el("p", {}, n + "문항 중 ", el("b", {}, ok + "문항 정답")), el("p", {}, "걸린 시간 " + fmtTime(E.used) + " / 60:00"), el("p", { class: "small" }, "틀린 " + (n - ok) + "문항은 오답노트의 실전 모의고사 탭 " + E.no + "회차에 담았습니다."))),
    el("div", { class: "two-col" }, bars(UNIT + "별 정답", by(q => q.sec), SEC_NAME), bars("유형별 정답", by(q => q.type), TYPE_LABEL)),
    E.memo.trim() ? el("div", { class: "panel" }, el("h3", {}, "시험 중 메모"), el("pre", { class: "memo-view" }, E.memo)) : "",
    el("div", { class: "row" }, el("button", { class: "btn primary", type: "button", onclick: () => { E = null; eDraw(); window.scrollTo(0, 0); } }, "다음 회차 보기"),
      el("button", { class: "btn", type: "button", onclick: () => { N.tab = "exam"; N.round = E.no; N.page = 0; N.on = false; location.hash = "#notes"; } }, E.no + "회차 오답노트"), el("a", { class: "btn", href: "#weak" }, "약점 분석"))));
  host.append(el("div", { class: "row between wrap" }, el("h2", {}, "문제별 해설"), filt));
  const list = el("div", { class: "review" });
  E.qs.forEach((q, i) => {
    if (eFilter === "wrong" && E.res[i]) return;
    if (eFilter === "flag" && !E.flag[i]) return;
    list.append(el("article", { class: "rv " + (E.res[i] ? "ok" : "bad") },
      el("div", { class: "rv-head" }, el("span", { class: "verdict" }, E.res[i] ? "정답" : "오답"), E.flag[i] ? pill("다시 볼 문제", "hot") : ""),
      qCard(q, { val: E.ans[i], no: i + 1, reveal: true }, () => {}),
      el("div", { class: "fb " + (E.res[i] ? "ok" : "bad") }, q.type === "essay" ? answerLines(q, E.ans[i], E.res[i]) : [el("p", {}, "내 답: " + ansText(q, E.ans[i])), el("p", {}, "정답: " + rightText(q)), el("p", { class: "exp" }, "해설: " + q.exp)],
        q.type === "essay" && !E.res[i] ? el("p", { class: "small" }, el("button", { class: "link", type: "button", onclick: () => eOverride(i) }, OK_LABEL(q))) : "")));
  });
  if (!list.children.length) list.append(el("p", { class: "empty" }, "해당하는 문제가 없습니다."));
  host.append(list);
  chips(filt, [["all", "전체"], ["wrong", "오답만"], ["flag", "다시 볼 문제"]], eFilter, v => { eFilter = v; eDraw(); });
}

// ================= 오답노트 =================
const N = { tab: "practice", round: null, view: store.get(K("view"), "1"), page: 0, on: false, list: [], i: 0, cur: null, val: null, done: false, okNow: false, ok: 0, clear: false, finished: false };
const curRound = () => exams.find(r => r.no === N.round) || null;
const srcList = () => N.tab === "practice" ? notes : (curRound() ? curRound().wrong : []);
function srcRemove(id) { if (N.tab === "practice") return removeNote(id); const r = curRound(); if (r) { r.wrong = r.wrong.filter(x => x.id !== id); saveExams(); badge(); } }
function srcAdd(q, val) { if (N.tab === "practice") return addNote(q, val); const r = curRound(); if (r) { addTo(r.wrong, q, val); saveExams(); } }
function nStart() { N.list = shuffle(srcList().map(x => x.id)); N.on = true; N.i = 0; N.ok = 0; nLoad(); }
function nLoad() {
  while (N.i < N.list.length && !srcList().find(x => x.id === N.list[N.i])) N.i++;
  if (N.i >= N.list.length) { N.on = false; N.finished = true; N.page = 0; return nDraw(); }
  N.cur = reshuffle(srcList().find(x => x.id === N.list[N.i]).q); N.val = null; N.done = false; nDraw();
}
function nAnswer(v) {
  if (N.done) return; N.val = v; N.done = true; lock(); N.okNow = isCorrect(N.cur, v); grade(N.cur, N.okNow, true);
  if (N.okNow) { N.ok++; srcRemove(N.list[N.i]); } else srcAdd(N.cur, v);
  nDraw();
}
function nGo(d) { N.page += d; nDraw(); const p = $("#n-pager"); if (p && p.getBoundingClientRect().top < 0) p.scrollIntoView(); }
function noteCard(x) {
  return el("article", { class: "rv bad" },
    el("div", { class: "rv-head" }, el("span", { class: "verdict" }, "틀린 횟수 " + x.n), el("button", { class: "link", type: "button", onclick: () => { srcRemove(x.id); nDraw(); } }, "노트에서 지우기")),
    qCard(x.q, { val: isText(x.q) ? x.last : (typeof x.last === "number" ? x.last : null), reveal: true }, () => {}),
    el("div", { class: "fb bad" }, el("p", {}, "내 답: " + ansText(x.q, x.last)), el("p", {}, "정답: " + rightText(x.q)), el("p", { class: "exp" }, "해설: " + x.q.exp)));
}
function nDraw() {
  const host = $("#n-body"); host.textContent = "";
  if (N.tab === "exam" && !curRound() && exams.length) N.round = exams[exams.length - 1].no;
  const wide = !N.on && (N.view === "2" || N.view === "4");
  $("#v-notes").classList.toggle("narrow", !wide);
  chips("#n-tabs", [["practice", "무한 문제 풀기 " + notes.length], ["exam", "실전 모의고사 " + examWrongTotal()]], N.tab, v => { N.tab = v; N.on = false; N.page = 0; N.clear = false; N.finished = false; nDraw(); });
  const r = curRound();
  if (N.tab === "exam") {
    if (!exams.length) { host.append(el("div", { class: "card" }, el("p", { class: "empty" }, "아직 본 모의고사가 없습니다. 시험을 제출하면 회차별로 틀린 문제가 여기에 모입니다."), el("div", { class: "row" }, el("a", { class: "btn primary", href: "#exam" }, "모의고사 보러 가기")))); return; }
    const rc = el("div", { class: "chips" });
    host.append(el("div", { class: "panel" }, el("h3", {}, "회차 선택"), rc,
      el("p", { class: "small" }, r.no + "회차 · " + new Date(r.t).toLocaleString("ko-KR", { month: "long", day: "numeric", hour: "2-digit", minute: "2-digit" }) + " · " + r.n + "문항 중 " + r.ok + "문항 정답(" + r.score + "점) · 걸린 시간 " + fmtTime(r.used) + " · 남은 오답 " + r.wrong.length + "개")));
    chips(rc, exams.slice().reverse().map(x => [x.no, x.no + "회차 · " + x.score + "점 · 오답 " + x.wrong.length]), N.round, v => { N.round = v; N.on = false; N.page = 0; N.clear = false; nDraw(); });
  }
  const label = N.tab === "practice" ? "무한 문제 풀기" : r.no + "회차";
  if (N.on) {
    host.append(el("div", { class: "row between" }, el("p", { class: "small" }, label + " 오답 다시 풀기 " + (N.i + 1) + " / " + N.list.length + " · 맞히면 오답노트에서 지워집니다."), el("button", { class: "btn", type: "button", onclick: () => { N.on = false; nDraw(); } }, "목록으로")));
    host.append(qCard(N.cur, { val: N.val, reveal: N.done }, nAnswer));
    if (N.done) {
      const extra = !N.okNow && isText(N.cur) ? el("p", { class: "small" }, el("button", { class: "link", type: "button", onclick: () => { N.okNow = true; N.ok++; ungrade(N.cur, true); srcRemove(N.list[N.i]); nDraw(); } }, OK_LABEL(N.cur))) : "";
      host.append(feedback(N.cur, N.val, N.okNow, extra));
      const nb = el("button", { class: "btn primary", type: "button", id: "n-next", onclick: () => { if (locked()) return; N.i++; nLoad(); } }, N.i + 1 < N.list.length ? "다음 문제 (Enter)" : "마치기 (Enter)");
      host.append(el("div", { class: "row end" }, nb)); nb.focus();
    } else if (isText(N.cur)) { const i = $("#sa-input"); if (i) i.focus(); }
    return;
  }
  if (N.finished) { host.append(el("div", { class: "fb ok" }, el("strong", {}, "다시 풀기를 마쳤습니다"), el("p", {}, N.list.length + "문항 중 " + N.ok + "문항을 맞혀 오답노트에서 지웠습니다."))); N.finished = false; }
  const list = srcList();
  if (!list.length) {
    host.append(el("div", { class: "card" }, el("p", { class: "empty" }, N.tab === "practice" ? "무한 문제 풀기에서 틀린 문제가 여기에 모입니다. 지금은 비어 있습니다." : r.no + "회차에는 남은 오답이 없습니다."),
      N.tab === "practice" ? el("div", { class: "row" }, el("a", { class: "btn primary", href: "#practice" }, "문제 풀러 가기")) : el("div", { class: "row" }, el("button", { class: "btn", type: "button", onclick: () => { N.clear = true; nDraw(); } }, "이 회차 기록 삭제"))));
    if (!(N.clear && N.tab === "exam")) return;
  }
  const vc = el("div", { class: "chips" });
  if (list.length) host.append(el("div", { class: "row between wrap" }, el("p", {}, label + "에서 틀린 문제 ", el("b", {}, list.length + "개")),
    el("div", { class: "row" }, el("button", { class: "btn primary", type: "button", onclick: nStart }, "오답 다시 풀기"), el("button", { class: "btn", type: "button", onclick: () => { N.clear = true; nDraw(); } }, N.tab === "practice" ? "전체 삭제" : "이 회차 기록 삭제"))));
  if (N.clear) host.append(el("div", { class: "confirm" }, el("p", {}, N.tab === "practice" ? "무한 문제 풀기 오답 " + list.length + "개를 모두 지웁니다. 되돌릴 수 없습니다." : r.no + "회차의 점수 기록과 오답 " + list.length + "개를 지웁니다. 되돌릴 수 없습니다."),
    el("div", { class: "row" }, el("button", { class: "btn danger", type: "button", onclick: () => { if (N.tab === "practice") { notes = []; saveNotes(); } else { exams = exams.filter(x => x.no !== N.round); saveExams(); N.round = null; } badge(); N.clear = false; N.page = 0; nDraw(); } }, "삭제"), el("button", { class: "btn", type: "button", onclick: () => { N.clear = false; nDraw(); } }, "취소"))));
  if (!list.length) return;
  const size = N.view === "all" ? list.length : Number(N.view), pages = Math.max(1, Math.ceil(list.length / size));
  N.page = Math.max(0, Math.min(N.page, pages - 1));
  const from = N.page * size, items = list.slice(from, from + size);
  host.append(el("div", { class: "row between wrap" }, el("div", { class: "row" }, el("span", { class: "lab" }, "보기"), vc),
    N.view === "all" ? "" : el("p", { class: "small tn" }, (N.page + 1) + " / " + pages + "쪽 · 문제 " + (from + 1) + (items.length > 1 ? "~" + (from + items.length) : "") + " / " + list.length)));
  chips(vc, [["1", "한쪽 보기"], ["2", "두쪽 보기"], ["4", "4쪽 보기"], ["all", "전체 보기"]], N.view, v => { const first = N.page * (N.view === "all" ? 1 : Number(N.view)); N.view = v; store.set(K("view"), v); N.page = v === "all" ? 0 : Math.floor(first / Number(v)); nDraw(); });
  const grid = el("div", { class: "ng v" + N.view }, items.map(noteCard));
  if (N.view === "all") host.append(grid);
  else host.append(el("div", { class: "pager", id: "n-pager" },
    el("button", { class: "arrow prev", type: "button", "aria-label": "이전 문제", disabled: N.page === 0, onclick: () => nGo(-1) }, "‹"), grid,
    el("button", { class: "arrow next", type: "button", "aria-label": "다음 문제", disabled: N.page >= pages - 1, onclick: () => nGo(1) }, "›")));
}

// ================= 약점 분석 =================
let wClear = false;
function shares(vals) { // 합이 100이 되도록 반올림
  const tot = vals.reduce((a, b) => a + b, 0) || 1, raw = vals.map(v => v / tot * 100), out = raw.map(Math.floor);
  let rest = 100 - out.reduce((a, b) => a + b, 0);
  raw.map((v, i) => [v - out[i], i]).sort((a, b) => b[0] - a[0]).forEach(([, i]) => { if (rest > 0) { out[i]++; rest--; } });
  return out;
}
function wDraw() {
  const host = $("#w-body"); host.textContent = "";
  const all = Object.keys(TOPICS).map(k => ({ tp: +k, t: TOPICS[k], w: weak[k] || [0, 0, 0] }));
  const totN = all.reduce((s, r) => s + r.w[1], 0), totWrong = all.reduce((s, r) => s + r.w[0], 0);
  if (!totN) { host.append(el("div", { class: "card" }, el("p", { class: "empty" }, "아직 채점한 문제가 없습니다. 문제를 풀면 파트별로 틀린 횟수를 모아 약한 부분을 계산합니다."), el("div", { class: "row" }, el("a", { class: "btn primary", href: "#practice" }, "문제 풀러 가기")))); return; }
  if (!totWrong) { host.append(el("div", { class: "card" }, el("p", {}, "지금까지 채점한 " + totN + "문항을 모두 맞혔습니다. 틀린 문제가 생기면 여기에 약점 비중이 나타납니다."))); return; }
  const rows = all.filter(r => r.w[2] > 0).sort((a, b) => b.w[2] - a.w[2] || b.w[0] / b.w[1] - a.w[0] / a.w[1]);
  const pc = shares(rows.map(r => r.w[2])); rows.forEach((r, i) => { r.pc = pc[i]; });
  const repeat = {}; notes.concat(...exams.map(x => x.wrong)).forEach(x => { if (x.n >= 2) { const t = topicOf(x.q); repeat[t] = (repeat[t] || 0) + 1; } });
  const secW = SECS.map(s => rows.filter(r => r.t.sec === s).reduce((a, r) => a + r.w[2], 0)), secPc = shares(secW);
  const top = rows[0], top3 = rows.slice(0, 3).reduce((a, r) => a + r.pc, 0);
  const shape = top.pc >= 40 ? "오답이 한 파트에 몰려 있어서, 이 파트만 정리해도 점수가 가장 크게 오릅니다."
    : top3 >= 65 ? "상위 " + Math.min(3, rows.length) + "개 파트가 약점의 " + top3 + "%를 차지합니다. 이 파트들 위주로 보면 됩니다."
    : "오답이 여러 파트에 퍼져 있습니다. 한 파트를 깊게 보기보다 비중 순서대로 넓게 훑는 쪽이 맞습니다.";
  host.append(el("div", { class: "card" },
    el("h2", {}, "가장 약한 부분: " + top.t.name + " (" + top.pc + "%)"),
    el("p", {}, "채점한 " + totN + "문항 중 " + totWrong + "문항을 틀렸습니다(정답률 " + Math.round((1 - totWrong / totN) * 100) + "%). " + shape),
    SECS.length > 1 ? el("p", {}, UNIT + "별 약점 비중은 " + SECS.map((s, i) => secShort(s) + " " + secPc[i] + "%").join(", ") + "입니다.") : "",
    totN < 30 ? el("p", { class: "small" }, "채점한 문제가 " + totN + "개뿐이라 비중이 크게 바뀔 수 있습니다. 30문제 넘게 풀면 안정됩니다.") : "",
    el("p", { class: "small" }, "계산 방식: 파트별 가중 오답 ÷ 전체 가중 오답. 처음 틀리면 1, 오답노트에 있던 문제를 다시 틀리면 2로 셉니다.")));
  // 보완 계획
  const plan = rows.filter((r, i) => i < 3 && (i === 0 || r.pc >= 8));
  host.append(el("h2", { class: "h" }, "보완 계획"));
  plan.forEach((r, i) => host.append(el("div", { class: "card plan" },
    el("div", { class: "row between wrap" }, el("h3", {}, (i + 1) + "순위 · " + r.t.name), el("span", { class: "share" }, "복습 비중 " + r.pc + "%")),
    el("div", { class: "q-meta" }, pill(SEC_NAME[r.t.sec]), pill("오답 " + r.w[0] + " / 채점 " + r.w[1]), pill("오답률 " + Math.round(r.w[0] / r.w[1] * 100) + "%"), repeat[r.tp] ? pill("반복해서 틀린 문제 " + repeat[r.tp] + "개", "hot") : ""),
    el("p", {}, el("b", {}, "어떤 내용인가  "), r.t.what),
    el("p", {}, el("b", {}, "보완할 점  "), r.t.fix),
    el("p", {}, el("b", {}, "얼마나  "), "복습 시간의 " + r.pc + "%, 20문제를 푼다면 약 " + Math.max(1, Math.round(r.pc / 5)) + "문제를 이 파트에 쓰면 됩니다."),
    el("div", { class: "row" }, el("button", { class: "btn primary", type: "button", onclick: () => focusTopic(r.tp) }, "이 파트만 집중 연습")))));
  const rest = rows.filter(r => !plan.includes(r));
  if (rest.length) host.append(el("p", { class: "small" }, "나머지 " + rest.reduce((a, r) => a + r.pc, 0) + "%: " + rest.map(r => r.t.name + " " + r.pc + "%").join(", ")));
  // 전체 표
  host.append(el("h2", { class: "h" }, "파트별 약점 비중"));
  host.append(el("div", { class: "card" }, rows.map(r => el("div", { class: "wrow" },
    el("button", { class: "link wl", type: "button", title: "이 파트만 집중 연습", onclick: () => focusTopic(r.tp) }, r.t.name),
    el("span", { class: "bt" }, el("span", { class: "bf bad", style: "width:" + Math.round(r.pc / rows[0].pc * 100) + "%" })),
    el("span", { class: "bv" }, r.pc + "%"),
    el("span", { class: "meta" }, secShort(r.t.sec) + " · 오답 " + r.w[0] + " / 채점 " + r.w[1] + " · 오답률 " + Math.round(r.w[0] / r.w[1] * 100) + "%")))));
  const clean = all.filter(r => r.w[1] > 0 && !r.w[2]), never = all.filter(r => !r.w[1]);
  if (clean.length) host.append(el("p", { class: "small" }, "틀린 적 없는 파트: " + clean.map(r => r.t.name + "(" + r.w[1] + "문항)").join(", ")));
  if (never.length) host.append(el("p", { class: "small" }, "아직 안 풀어 본 파트: " + never.map(r => r.t.name).join(", ")));
  host.append(el("div", { class: "row end" }, el("button", { class: "btn", type: "button", onclick: () => { wClear = true; wDraw(); } }, "분석 기록 초기화")));
  if (wClear) host.append(el("div", { class: "confirm" }, el("p", {}, "파트별 채점 기록을 지우고 처음부터 다시 셉니다. 오답노트는 그대로 남습니다."),
    el("div", { class: "row" }, el("button", { class: "btn danger", type: "button", onclick: () => { weak = {}; store.set(K("weak"), weak); wClear = false; wDraw(); } }, "초기화"), el("button", { class: "btn", type: "button", onclick: () => { wClear = false; wDraw(); } }, "취소"))));
}

// ================= 라우팅·단축키 =================
const VIEWS = ["home", "practice", "exam", "notes", "weak"];
function route() {
  let v = location.hash.replace("#", ""); if (!VIEWS.includes(v)) v = "home";
  VIEWS.forEach(x => { $("#v-" + x).hidden = x !== v; const a = $('nav a[href="#' + x + '"]'); if (a) a.classList.toggle("on", x === v); });
  if (v === "practice") { pFilters(); if (!P.cur) pNext(); else pDraw(); }
  if (v === "exam") eDraw();
  if (v === "notes") nDraw();
  if (v === "weak") { wClear = false; wDraw(); }
  if (v === "home") $("#h-resume").hidden = !(E && !E.done && E.endAt > Date.now());
}
document.addEventListener("keydown", e => {
  const tag = (e.target.tagName || "").toLowerCase();
  if (tag === "textarea" || tag === "input" || e.metaKey || e.ctrlKey || e.altKey) return;
  const v = VIEWS.find(x => !$("#v-" + x).hidden), arrow = e.key === "ArrowRight" ? 1 : e.key === "ArrowLeft" ? -1 : 0;
  if (/^[1-5]$/.test(e.key)) {
    const b = $("#v-" + v + " .q .opt[data-i='" + (Number(e.key) - 1) + "']:not([disabled])");
    if (b && !b.closest(".review")) { b.click(); e.preventDefault(); }
  } else if (e.key === "Enter" && tag !== "button" && tag !== "a") {
    const b = v === "practice" ? $("#p-next") : v === "notes" ? $("#n-next") : null; if (b) { b.click(); e.preventDefault(); }
  } else if (arrow && v === "exam" && E && !E.done) eGo(E.idx + arrow);
  else if (arrow && v === "notes" && !N.on) { const b = $("#n-pager .arrow." + (arrow > 0 ? "next" : "prev") + ":not([disabled])"); if (b) b.click(); }
});
window.addEventListener("hashchange", route);
// 처음 화면·상단 문구를 팩에서 채운다
(function fillFromPack() {
  const c = can(0), made = [c.combo && "진술 조합", c.case && "사례 연결", c.term && "용어 정의"].concat(SEQ.map(s => s.name), c.num && "그림 수치", c.chan && !SEQ.length && !c.num && "특징 분류").filter(Boolean);
  document.title = PACK.title; $("#h-brand").textContent = PACK.brand; $("#h-title").textContent = PACK.heading || PACK.title;
  $("#h-intro").append((PACK.intro ? PACK.intro + " " : "") + "고정 문제 ", el("b", {}, PACK.mc.length + PACK.ox.length + PACK.sa.length + BLANKS.length + ESSAYS.length), "개" + (made.length ? "에 더해, " + made.join("·") + " 문제는 풀 때마다 새로 만들어집니다." : "가 들어 있습니다."));
  $("#h-unit").textContent = UNIT;
  SECS.forEach(s => { const x = PACK.sections[s]; $("#h-scope").append(el("div", {}, el("b", {}, x.full || x.name), x.desc ? el("span", {}, x.desc) : "")); });
})();
badge(); route();
