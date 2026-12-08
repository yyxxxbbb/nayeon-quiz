// ===== 문제 생성 엔진 (PACK 만 읽는다. 문서가 바뀌어도 이 아래는 고치지 않는다) =====
const rnd = n => Math.floor(Math.random() * n);
const pick = a => a[rnd(a.length)];
const shuffle = a => { a = a.slice(); for (let i = a.length - 1; i > 0; i--) { const j = rnd(i + 1); [a[i], a[j]] = [a[j], a[i]]; } return a; };
const TOPICS = PACK.topics, SECS = Object.keys(PACK.sections).map(Number), UNIT = PACK.unit || "절";
const SEC_NAME = {}; SECS.forEach(s => { SEC_NAME[s] = PACK.sections[s].name; });
const secShort = s => PACK.sections[s].short || (s + UNIT);
const X = PACK.extras || {}, SEQ = X.sequences || [], FIGS = X.figures || [], FEATS = X.features || [], PAIRS = X.pairs || [];
const CASES = PACK.cases || [], TERMS = PACK.terms || [];
const inSec = (x, sec) => !sec || x.sec === sec;
// 받침 유무에 따라 조사 고르기: josa("사과", "과", "와") → "사과와"
const josa = (w, a, b) => { const c = String(w).charCodeAt(String(w).length - 1); return w + (c >= 0xac00 && c <= 0xd7a3 ? ((c - 0xac00) % 28 ? a : b) : a); };
const fill = (t, o) => t.replace(/\{(\w+)\}/g, (m, k) => (o[k] === undefined ? "" : o[k]));

// 정답 1개 + 오답 n개 → 섞인 객관식
function mkMC(sec, key, q, ctx, correct, wrongs, exp, optExp) {
  const opts = shuffle([{ t: correct, c: 1 }].concat(wrongs.map(w => ({ t: w, c: 0 }))));
  return { type: "mc", sec, key, q, ctx: ctx || "", opts: opts.map(o => ({ t: o.t, e: optExp ? optExp[o.t] : "" })), ans: opts.findIndex(o => o.c), exp };
}
// 순서 고정 객관식
function mkFixed(sec, key, q, ctx, options, ansIdx, exp) {
  return { type: "mc", sec, key, fixed: true, q, ctx: ctx || "", opts: options.map(t => ({ t, e: "" })), ans: ansIdx, exp };
}
const qStatic = i => { const m = PACK.mc[i]; return mkMC(m.sec, "mc" + i, m.q, "", m.answer, m.wrongs, m.exp); };
const qOX = i => { const o = PACK.ox[i]; return { type: "ox", sec: o.sec, key: "ox" + i, q: o.text, ctx: "", opts: [{ t: "O (옳다)", e: "" }, { t: "X (옳지 않다)", e: "" }], ans: o.truth ? 0 : 1, exp: o.exp, fixed: true }; };
const qSA = i => { const s = PACK.sa[i]; return { type: "sa", sec: s.sec, key: "sa" + i, q: s.q, ctx: "", accepts: s.accepts, ansText: s.accepts[0], exp: s.exp }; };
// 괄호 넣기: 문장 속 ( ) 에 들어갈 말을 쓴다. 채점은 단답형과 같다
const BLANKS = PACK.blank || [], ESSAYS = PACK.essay || [];
const qBlank = i => { const b = BLANKS[i]; return { type: "blank", sec: b.sec, key: "bl" + i, q: b.text, ctx: "", accepts: b.accepts, ansText: b.accepts[0], exp: b.exp }; };
// 서술형: 핵심 키워드(points) 가운데 need 개 이상이 답에 들어 있으면 정답. 키워드마다 다른 표기를 배열로 받는다
const qEssay = i => { const s = ESSAYS[i], pts = s.points.map(p => [].concat(p)); return { type: "essay", sec: s.sec, key: "es" + i, q: s.q, ctx: "", answer: s.answer, points: pts, need: s.need || Math.ceil(pts.length / 2), exp: s.exp || "" }; };
const isText = q => q.type === "sa" || q.type === "blank" || q.type === "essay";

// 조합형: 옳은 것 / 옳지 않은 것 고르기 (OX 진술을 조합). 같은 key 의 진술은 한 문제에 같이 나오지 않는다
function comboPick(sec, neg) {
  const pool = PACK.ox.map((o, i) => ({ o, i })).filter(x => x.o.sec === sec);
  const T = shuffle(pool.filter(x => x.o.truth)), F = shuffle(pool.filter(x => !x.o.truth));
  for (const first of (neg ? F : T)) {
    const used = new Set([first.o.key]), chosen = [first];
    for (const x of (neg ? T : F)) { if (chosen.length >= 4) break; if (used.has(x.o.key)) continue; used.add(x.o.key); chosen.push(x); }
    if (chosen.length === 4) return chosen;
  }
  return null;
}
const COMBO_SECS = SECS.filter(s => comboPick(s, true) && comboPick(s, false));
function qCombo(sec, neg) {
  if (!COMBO_SECS.includes(sec)) { const w = []; COMBO_SECS.forEach(s => { const n = PACK.ox.filter(o => o.sec === s).length; for (let i = 0; i < n; i++) w.push(s); }); sec = pick(w); }
  const chosen = comboPick(sec, neg), answer = chosen[0], optExp = {};
  chosen.forEach(x => { optExp[x.o.text] = (x.o.truth ? "옳은 설명. " : "틀린 설명. ") + x.o.exp; });
  const q = SEC_NAME[sec].split(" ")[0] + " 내용에 대한 설명으로 " + (neg ? "옳지 않은 것은?" : "옳은 것은?");
  const key = "cb" + (neg ? "n" : "p") + chosen.map(x => x.i).sort((a, b) => a - b).join("-");
  return mkMC(sec, key, q, "", answer.o.text, chosen.slice(1).map(x => x.o.text), answer.o.exp, optExp);
}

// 사례 ↔ 개념. group 이 같은 사례(와 그 개념)는 서로의 오답 보기로 쓰지 않는다
const groupConcepts = g => CASES.filter(x => x.group === g).map(x => x.concept);
function qCase(sec, rev) {
  const c = pick(CASES.filter(x => inSec(x, sec))), ci = CASES.indexOf(c);
  if (!rev) {
    const skip = c.group ? groupConcepts(c.group) : [];
    const others = [...new Set(CASES.map(x => x.concept))].filter(k => k !== c.concept && !skip.includes(k));
    return mkMC(c.sec, "case" + ci, "다음 사례와 가장 관련이 깊은 개념은?", c.case, c.concept, shuffle(others).slice(0, 3), "'" + c.case + "' 사례는 '" + c.concept + "'의 예로 제시되었다.");
  }
  const seen = new Set([c.concept]), wrongs = [], we = {};
  for (const x of shuffle(CASES)) {
    if (wrongs.length >= 3) break;
    if (seen.has(x.concept)) continue;
    if (x.group && groupConcepts(x.group).includes(c.concept)) continue;
    seen.add(x.concept); wrongs.push(x.case); we[x.case] = "'" + x.concept + "'의 사례다.";
  }
  we[c.case] = "'" + c.concept + "'의 사례가 맞다.";
  return mkMC(c.sec, "caser" + ci, "다음 개념의 사례로 제시된 것은?", c.concept, c.case, wrongs, "'" + c.concept + "'의 사례는 '" + c.case + "'이다.", we);
}

function qTerm(sec, rev) {
  const t = pick(TERMS.filter(x => inSec(x, sec))), ti = TERMS.indexOf(t);
  const others = shuffle(TERMS.filter(x => x !== t)).slice(0, 3);
  if (!rev) return mkMC(t.sec, "term" + ti, "다음 설명에 해당하는 것은?", t.def, t.term, others.map(x => x.term), "'" + t.term + "': " + t.def + ".");
  const we = {}; others.forEach(x => { we[x.def] = "'" + x.term + "'에 대한 설명이다."; }); we[t.def] = "'" + t.term + "'에 대한 설명이 맞다.";
  return mkMC(t.sec, "termr" + ti, "'" + t.term + "'에 대한 설명으로 옳은 것은?", "", t.def, others.map(x => x.def), "'" + t.term + "': " + t.def + ".", we);
}

// extras 문제의 key: 첫 번째 묶음은 꼬리표 없이, 두 번째부터 "@번호"
const tail = k => (k ? "@" + k : "");
const setOf = k => { const m = String(k).match(/@(\d+)$/); return m ? Number(m[1]) : 0; };

// 순서(sequences): 몇 단계인지, 누가 누구에게, 다음 단계, 어느 구간인지
function qStep(v, sec) {
  const cand = SEQ.filter(x => inSec(x, sec)), S = pick(cand.length ? cand : SEQ), k = SEQ.indexOf(S), st = S.steps, n = st.length;
  const hasDir = st.every(s => s.from && s.to), hasPhase = (S.phases || []).length >= 2;
  const label = i => st[i].text + (hasDir ? " (" + st[i].from + " → " + st[i].to + ")" : "");
  const vs = [0, 2].concat(hasDir ? [1] : [], hasPhase ? [3] : []);
  if (v === undefined || !vs.includes(v)) v = pick(vs);
  const all = (S.word || S.name) + ": " + st.map((s, i) => (i + 1) + "." + s.text).join(" → ");
  if (v === 0) {
    const i = rnd(n), wrongs = shuffle([...Array(n).keys()].filter(j => j !== i && label(j) !== label(i))).slice(0, 3).map(label);
    return mkMC(S.sec, "st0-" + i + tail(k), S.label + "에서 " + (i + 1) + "단계에 해당하는 것은?", "", label(i), wrongs, (i + 1) + "단계는 " + label(i) + "이다. " + all);
  }
  if (v === 1) {
    const i = rnd(n), ok = st[i].from + " → " + st[i].to;
    const pairs = [...new Set(st.map(s => s.from + " → " + s.to))].filter(p => p !== ok);
    return mkMC(S.sec, "st1-" + i + tail(k), (S.short || S.label) + "의 " + (i + 1) + "단계 '" + st[i].text + "'은(는) 누가 누구에게 보내는가?", "", ok, shuffle(pairs).slice(0, 3), (i + 1) + "단계 " + st[i].text + ": " + ok + ".");
  }
  if (v === 2) {
    const i = rnd(n - 1), wrongs = shuffle([...Array(n).keys()].filter(j => j !== i + 1 && j !== i && label(j) !== label(i + 1))).slice(0, 3).map(label);
    return mkMC(S.sec, "st2-" + i + tail(k), (S.short || S.label) + "에서 다음 단계 바로 뒤에 이어지는 단계는?", (i + 1) + "단계: " + label(i), label(i + 1), wrongs, (i + 2) + "단계는 " + label(i + 1) + "이다. " + all);
  }
  const i = rnd(n), ph = S.phases, names = ph.map(p => p.name);
  const q = (S.short || S.label) + "에서 다음 단계는 " + names.slice(0, -1).map(x => josa(x, "과", "와")).join(" ") + " " + names[names.length - 1] + " 중 언제 발생하는가?";
  const exp = (i + 1) + "단계다. " + ph.map((p, j) => ((j ? ph[j - 1].upto + 1 : 1) + "~" + p.upto + "단계는 " + p.name + (p.note ? "(" + p.note + ")" : ""))).join(", ") + "에 발생한다.";
  return mkFixed(S.sec, "st3-" + i + tail(k), q, label(i), names, ph.findIndex(p => i < p.upto), exp);
}

// 그림·표 수치(figures)
function qNum(sec) {
  const cand = FIGS.filter(x => inSec(x, sec)), F = pick(cand.length ? cand : FIGS), v = FIGS.indexOf(F), r = pick(F.rows), fmt = x => x + (F.unit || "");
  const vals = [...new Set(F.rows.map(x => x.value))].filter(x => x !== r.value);
  const q = fill(F.ask || "{label}에서 {name}의 수치는?", { label: F.label, name: r.name, group: r.group });
  return mkMC(F.sec, "num" + v + "-" + r.name, q, "", fmt(r.value), shuffle(vals).slice(0, 3).map(fmt), F.exp || (F.label + ": " + F.rows.map(x => x.name + " " + x.value).join(", ") + "."));
}
// 특징 → 분류(features)
function qChannel(sec) {
  const cand = FEATS.filter(x => inSec(x, sec)), S = pick(cand.length ? cand : FEATS), k = FEATS.indexOf(S), i = rnd(S.items.length), f = S.items[i], noun = S.noun || "분류";
  return mkFixed(S.sec, "ch" + i + tail(k), "다음 설명에 해당하는 " + josa(noun, "은", "는") + "?", f.text, S.categories, f.cat, "'" + f.text + "'는 " + S.categories[f.cat] + " " + noun + "의 특징이다.");
}
// 구성요소 ↔ 세부(pairs)
function qComp(sec) {
  const cand = PAIRS.filter(x => inSec(x, sec)), S = pick(cand.length ? cand : PAIRS), k = PAIRS.indexOf(S), it = S.items, i = rnd(it.length), rev = rnd(2);
  const exp = S.exp || (it.map(x => x.name + "(" + x.detail + ")").join(", ") + ".");
  if (!rev) return mkFixed(S.sec, "cp" + i + tail(k), S.label + " 중 다음 내용과 관련된 것은?", it[i].detail, it.map(x => x.name), i, exp);
  return mkMC(S.sec, "cpr" + i + tail(k), (S.short || S.label) + " 중 '" + it[i].name + "'의 세부 내용으로 옳은 것은?", "", it[i].detail, it.filter((x, j) => j !== i).map(x => x.detail), exp);
}

// ---- 덱: 고정 문제는 한 바퀴 돌기 전까지 반복하지 않는다
const decks = {};
function draw(name, idxs) {
  const k = name + ":" + idxs.length + ":" + (idxs[0] ?? "");
  if (!decks[k] || !decks[k].length) decks[k] = shuffle(idxs);
  return decks[k].pop();
}
const idxOf = (arr, sec) => arr.map((x, i) => i).filter(i => !sec || arr[i].sec === sec);

// 팩에 따라 쓸 수 있는 문제 유형 (범위 sec 기준)
function can(sec) {
  const some = a => a.some(x => inSec(x, sec));
  return {
    mc: idxOf(PACK.mc, sec).length > 0, ox: idxOf(PACK.ox, sec).length > 0, sa: idxOf(PACK.sa, sec).length > 0,
    blank: idxOf(BLANKS, sec).length > 0, essay: idxOf(ESSAYS, sec).length > 0,
    combo: sec ? COMBO_SECS.includes(sec) : COMBO_SECS.length > 0,
    case: some(CASES) && new Set(CASES.map(x => x.concept)).size >= 4, term: some(TERMS) && TERMS.length >= 4,
    step: some(SEQ), comp: some(PAIRS), num: some(FIGS), chan: some(FEATS),
  };
}
// 무한 모드: 필터에 맞는 다음 문제. 팩에 없는 유형의 몫은 고정 객관식·조합형이 나눠 가진다
function nextQuestion(sec, type, recent) {
  const build = (sec, type) => {
    const c = can(sec), g = [];
    if (type === "all" || type === "mc") {
      const W = { case: 9, term: 10, step: 5, comp: 2, num: 4, chan: 3 };
      let spare = 0; Object.keys(W).forEach(k => { if (!c[k]) spare += W[k]; });
      const both = c.mc && c.combo;
      if (c.mc) g.push([22 + (both ? spare / 2 : spare), () => qStatic(draw("mc", idxOf(PACK.mc, sec)))]);
      if (c.combo) g.push([20 + (both ? spare / 2 : spare), () => qCombo(sec, rnd(2) === 0)]);
      if (c.case) g.push([W.case, () => qCase(sec, rnd(2) === 0)]);
      if (c.term) g.push([W.term, () => qTerm(sec, rnd(2) === 0)]);
      if (c.step) g.push([W.step, () => qStep(undefined, sec)]);
      if (c.comp) g.push([W.comp, () => qComp(sec)]);
      if (c.num) g.push([W.num, () => qNum(sec)]);
      if (c.chan) g.push([W.chan, () => qChannel(sec)]);
    }
    if ((type === "all" || type === "ox") && c.ox) g.push([type === "ox" ? 1 : 20, () => qOX(draw("ox", idxOf(PACK.ox, sec)))]);
    if ((type === "all" || type === "sa") && c.sa) g.push([type === "sa" ? 1 : 12, () => qSA(draw("sa", idxOf(PACK.sa, sec)))]);
    if ((type === "all" || type === "blank") && c.blank) g.push([type === "blank" ? 1 : 10, () => qBlank(draw("bl", idxOf(BLANKS, sec)))]);
    if ((type === "all" || type === "essay") && c.essay) g.push([type === "essay" ? 1 : 5, () => qEssay(draw("es", idxOf(ESSAYS, sec)))]);
    return g;
  };
  let gens = build(sec, type);
  if (!gens.length) gens = build(0, type);
  if (!gens.length) gens = build(0, "all");
  const total = gens.reduce((s, g) => s + g[0], 0);
  let q;
  for (let t = 0; t < 40; t++) {
    let r = Math.random() * total;
    const g = gens.find(g => (r -= g[0]) < 0) || gens[0];
    q = g[1]();
    if (!recent || !recent.includes(q.key)) break;
  }
  return q;
}

// 모의고사 구성: [고정객관식, 조합형, 사례, 용어, 순서, 수치, 특징/구성요소, OX, 단답형]
const EXAM_EXTRA = { 20: [2, 1], 30: [4, 2], 40: [5, 3] };   // 괄호 넣기·서술형 (팩에 있을 때만)
const EXAM_MIX = { 20: [6, 3, 1, 2, 1, 1, 0, 4, 2], 30: [9, 4, 2, 2, 2, 1, 1, 5, 4], 40: [12, 6, 3, 3, 2, 1, 1, 7, 5] };
// 팩에 없는 유형의 몫을 고정 객관식·조합형(없으면 OX)으로 돌리고, 문항이 모자라면 있는 유형으로 채운다
function examMix(n) {
  const m = (EXAM_MIX[n] || EXAM_MIX[20].map(x => Math.round(x * n / 20))).slice(), c = can(0);
  const ok = [c.mc, c.combo, c.case, c.term, c.step, c.num, c.chan || c.comp, c.ox, c.sa];
  const sum = (a, f) => a.reduce((s, x) => s + f(x), 0);
  const cap = [PACK.mc.length, c.combo ? sum(COMBO_SECS, s => PACK.ox.filter(o => o.sec === s).length) : 0, c.case ? CASES.length * 2 : 0, c.term ? TERMS.length * 2 : 0, sum(SEQ, s => s.steps.length * 2), sum(FIGS, f => f.rows.length), sum(FEATS, f => f.items.length) + sum(PAIRS, p => p.items.length * 2), PACK.ox.length, PACK.sa.length];
  let spare = 0;
  m.forEach((x, i) => { const keep = ok[i] ? Math.min(x, cap[i]) : 0; spare += x - keep; m[i] = keep; });
  spare += n - (m.reduce((a, b) => a + b, 0) + spare);
  const order = [0, 1, 7, 8, 3, 2, 4, 5];                 // 남는 몫을 받는 순서
  for (let guard = 0; spare > 0 && guard < 400; guard++) {
    const i = order.find((j, t) => ok[j] && m[j] < cap[j] && (t >= 2 || guard % 2 === t || !(ok[order[1 - t]] && m[order[1 - t]] < cap[order[1 - t]])));
    if (i === undefined) break;
    m[i]++; spare--;
  }
  // 괄호 넣기·서술형: 팩에 있을 때만 [괄호, 서술형] 몫을 고정 객관식·OX·조합형·단답형에서 차례로 떼어 온다 (없는 팩은 구성 그대로)
  const ex = (EXAM_EXTRA[n] || EXAM_EXTRA[20].map(x => Math.round(x * n / 20))).map((x, j) => Math.min(x, (j ? ESSAYS : BLANKS).length));
  const donors = [0, 7, 1, 8];
  ex.forEach(x => { for (let t = 0, k = 0; t < x && k < 200; k++) { const d = donors[k % donors.length]; if (m[d] > 1) { m[d]--; t++; } } });
  return m.concat(ex);
}
const examTotal = n => examMix(n).reduce((a, b) => a + b, 0);
// 이 팩으로 만들 수 있는 문항 수 선택지 (20/30/40 중 가능한 것, 하나도 안 되면 만들 수 있는 최대치)
function examSizes() { const s = [20, 30, 40].filter(n => examTotal(n) === n); return s.length ? s : [examTotal(20)]; }
function buildExam(n) {
  const m = examMix(n), keys = new Set(), mc = [], ox = [], sa = [], blank = [], essay = [];
  const uniq = (gen, out) => { for (let t = 0; t < 60; t++) { const q = gen(); if (!keys.has(q.key)) { keys.add(q.key); out.push(q); return; } } };
  shuffle(idxOf(PACK.mc, 0)).slice(0, m[0]).forEach(i => { const q = qStatic(i); keys.add(q.key); mc.push(q); });
  for (let i = 0; i < m[1]; i++) uniq(() => qCombo(COMBO_SECS[i % COMBO_SECS.length], i % 2 === 0), mc);
  for (let i = 0; i < m[2]; i++) uniq(() => qCase(0, i % 2 === 1), mc);
  for (let i = 0; i < m[3]; i++) uniq(() => qTerm(0, i % 2 === 1), mc);
  for (let i = 0; i < m[4]; i++) uniq(() => qStep(i % 3), mc);
  for (let i = 0; i < m[5]; i++) uniq(() => qNum(0), mc);
  for (let i = 0; i < m[6]; i++) uniq(() => ((FEATS.length && (rnd(2) || !PAIRS.length)) ? qChannel() : qComp()), mc);
  shuffle(idxOf(PACK.ox, 0)).slice(0, m[7]).forEach(i => { const q = qOX(i); keys.add(q.key); ox.push(q); });
  shuffle(idxOf(PACK.sa, 0)).slice(0, m[8]).forEach(i => { const q = qSA(i); keys.add(q.key); sa.push(q); });
  shuffle(idxOf(BLANKS, 0)).slice(0, m[9]).forEach(i => { const q = qBlank(i); keys.add(q.key); blank.push(q); });
  shuffle(idxOf(ESSAYS, 0)).slice(0, m[10]).forEach(i => { const q = qEssay(i); keys.add(q.key); essay.push(q); });
  const out = { mc, ox, sa, blank, essay };                              // 중복으로 빠진 만큼 다른 문제로 채운다
  for (let t = 0; t < 400 && mc.length + ox.length + sa.length + blank.length + essay.length < n; t++) { const q = nextQuestion(0, "all"); if (!keys.has(q.key)) { keys.add(q.key); out[q.type].push(q); } }
  return shuffle(mc).concat(ox, sa, blank, essay);
}

// ---- 채점
const norm = s => String(s).toLowerCase().replace(/[\s·.,()\[\]'"’‘“”\-_/~:;!?→]/g, "").replace(/(입니다|이다|이요|요)$/, "");
function checkSA(q, input) {
  const a = norm(input); if (!a) return false;
  return q.accepts.some(x => norm(x) === a) || q.accepts.some(x => /^[\d.]+$/.test(x) && a.replace(/(퍼센트|%|분|억달러|억|단계|번째|개)$/, "") === x);
}
// 서술형 채점: 키워드별로 표기 중 하나라도 답에 들어 있으면 맞힌 것으로 센다 → { hit: [true/false…], n: 맞힌 수, ok }
function checkEssay(q, input) {
  const a = norm(input || ""), hit = q.points.map(alts => !!a && alts.some(x => a.includes(norm(x))));
  const n = hit.filter(Boolean).length;
  return { hit, n, ok: n >= q.need };
}
const isCorrect = (q, a) => a === null || a === undefined || a === "" ? false : q.type === "essay" ? checkEssay(q, a).ok : isText(q) ? checkSA(q, a) : a === q.ans;
const noteId = q => q.type + "|" + q.q + "|" + q.ctx + "|" + (q.opts ? q.opts.map(o => o.t).sort().join("^") : "");
function reshuffle(q) {
  if (q.type !== "mc" || q.fixed) return q;
  const o = shuffle(q.opts.map((x, i) => ({ x, c: i === q.ans })));
  return Object.assign({}, q, { opts: o.map(y => y.x), ans: o.findIndex(y => y.c) });
}

// ===== 파트(약점 분석 단위): 문제의 key 로 팩에서 파트 번호를 찾는다 =====
function topicOf(q) {
  const k = q.key || ""; let m, x;
  if ((m = k.match(/^(mc|ox|sa)(\d+)$/)) && (x = PACK[m[1]][m[2]])) return x.tp;
  if ((m = k.match(/^(bl|es)(\d+)$/)) && (x = (m[1] === "bl" ? BLANKS : ESSAYS)[m[2]])) return x.tp;
  if ((m = k.match(/^caser?(\d+)$/)) && (x = CASES[m[1]])) return x.tp;
  if ((m = k.match(/^termr?(\d+)$/)) && (x = TERMS[m[1]])) return x.tp;
  if (/^st\d/.test(k) && (x = SEQ[setOf(k)])) return x.tp;
  if ((m = k.match(/^num(\d+)-/)) && (x = FIGS[m[1]])) return x.tp;
  if (/^ch\d/.test(k) && (x = FEATS[setOf(k)])) return x.tp;
  if (/^cpr?\d/.test(k) && (x = PAIRS[setOf(k)])) return x.tp;
  if (/^cb[np]/.test(k) && q.opts && (x = PACK.ox.find(o => o.text === q.opts[q.ans].t))) return x.tp;
  return Number(Object.keys(TOPICS).find(t => TOPICS[t].sec === q.sec) || Object.keys(TOPICS)[0]);
}
// 힌트: 문제별 문구 없이 기존 데이터로 만든다. 1단계는 파트 안내, 2단계는 유형별 (정답을 직접 말하지 않음)
function hintOf(q, step) {
  const t = TOPICS[topicOf(q)];
  if (step === 1) {
    let s = "「" + t.name + "」 파트 문제입니다: " + t.what;
    if (q.type === "sa" || q.type === "blank") q.accepts.forEach(a => {            // 단답형은 힌트 문장 속 정답 글자를 가린다
      const esc = a.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"), mask = "○".repeat(a.length);
      if (/^[\d.]+$/.test(a)) s = s.replace(new RegExp("(^|[^\\dA-Za-z.])" + esc + "(?![\\dA-Za-z.])", "g"), "$1" + mask);
      else if (a.length >= 2) s = s.split(a).join(mask);
    });
    return s;
  }
  if (q.type === "mc" && q.opts.length >= 3) return (pick(q.opts.map((o, i) => i).filter(i => i !== q.ans)) + 1) + "번은 정답이 아닙니다.";
  if (q.type === "essay") return "핵심 키워드 " + q.points.length + "개 중 " + q.need + "개 이상을 넣어 쓰면 됩니다. 키워드 첫 글자: " + q.points.map(p => p[0][0] + "○").join(", ") + ".";
  if (q.type === "sa" || q.type === "blank") {
    const a = q.ansText.replace(/\s/g, "");
    if (/^[\d.]+$/.test(a)) return "정답은 " + a.replace(/\D/g, "").length + "자리 숫자입니다" + (a.includes(".") ? " (소수점 있음)." : ".");
    return "정답은 띄어쓰기를 빼고 " + a.length + "글자이고, '" + a[0] + "'(으)로 시작합니다.";
  }
  return t.fix;
}

if (typeof module !== "undefined") module.exports = { PACK, nextQuestion, buildExam, examMix, examSizes, checkSA, isCorrect, qCombo, qCase, qTerm, qStep, qNum, qChannel, qComp, qStatic, qOX, qSA, qBlank, qEssay, checkEssay, isText, noteId, reshuffle, norm, topicOf, TOPICS, hintOf, can, COMBO_SECS, examTotal };
