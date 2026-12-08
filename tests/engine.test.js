// 엔진·팩 검사 (브라우저 없이):  node tests/engine.test.js [팩 파일]
// 1) 팩 형식 검사 0건  2) 무한 모드 2만 문항 이상 없음  3) 모의고사 구성  4) 팩을 바꿔도(extras 없음·범위 2개·아주 작음) 돌아감  5) 틀린 팩을 잡아냄
const fs = require("fs"), vm = require("vm"), path = require("path");
const root = path.join(__dirname, ".."), rd = f => fs.readFileSync(path.join(root, f), "utf8"), cut = s => s.split("if (typeof module")[0];
const packFile = process.argv[2] || "packs/pack-ch11.js";
function load(packSrc) {
  const src = packSrc + "\n" + cut(rd("src/validate.js")) + "\n" + cut(rd("src/engine.js")) +
    "\n;({ PACK, PACK_CHECK, nextQuestion, buildExam, examMix, examSizes, qStatic, qOX, qSA, qCombo, noteId, topicOf, hintOf, can, TOPICS })";
  return vm.runInNewContext(src, { console: { error() {}, warn() {} } });
}
const wrap = P => "/* PACK-BEGIN */\nconst PACK = " + JSON.stringify(P, null, 1) + ";\n/* PACK-END */\n";
const src = fs.readFileSync(path.isAbsolute(packFile) ? packFile : path.join(root, packFile), "utf8"), base = () => JSON.parse(JSON.stringify(load(src).PACK));
let bad = 0; const ck = (n, ok, x) => { console.log((ok ? "PASS " : "FAIL ") + n + (x ? " — " + x : "")); if (!ok) bad++; };
const run = (E, n) => {
  for (let i = 0; i < 4000; i++) {
    const q = E.nextQuestion(i % 3 ? 0 : E.PACK.ox[i % E.PACK.ox.length].sec, ["all", "mc", "ox", "sa"][i % 4]);
    E.topicOf(q); E.hintOf(q, 1); E.hintOf(q, 2); if (/undefined/.test(JSON.stringify(q))) throw new Error("undefined in " + q.key);
  }
  return E.buildExam(n).length;
};

// --- 지정한 팩
const E = load(src), P = E.PACK;
ck("팩 형식 검사 오류 0건", E.PACK_CHECK.errors.length === 0, E.PACK_CHECK.errors.slice(0, 5).join(" / ") || ("주의 " + E.PACK_CHECK.warnings.length + "건"));
console.log("     문항: 객관식 " + P.mc.length + " / OX " + P.ox.length + " / 단답형 " + P.sa.length + " / 사례 " + (P.cases || []).length + " / 용어 " + (P.terms || []).length);
let err = 0, tpBad = 0; const kinds = {}, secs = Object.keys(P.sections).map(Number);
for (let i = 0; i < 20000; i++) {
  const want = [0].concat(secs)[i % (secs.length + 1)], q = E.nextQuestion(want, ["all", "mc", "ox", "sa"][(i >> 2) % 4]);
  kinds[q.key.replace(/[\d-].*/, "")] = 1;
  if (q.type === "mc") { const t = q.opts.map(o => o.t); if (new Set(t).size !== t.length || q.ans < 0) { err++; if (err < 4) console.log(q); } }
  if (/undefined/.test(q.q + q.exp + q.ctx)) err++;
  const t = E.TOPICS[E.topicOf(q)]; if (!t || t.sec !== q.sec) tpBad++;
  E.hintOf(q, 1); E.hintOf(q, 2);
}
ck("무한 모드 2만 문항: 보기 중복·빈 값·파트 불일치 없음", err === 0 && tpBad === 0, "유형 " + Object.keys(kinds).sort().join(","));
ck("모의고사: 고를 수 있는 문항 수대로 중복 없이 구성", E.examSizes().every(n => { for (let k = 0; k < 20; k++) { const qs = E.buildExam(n); if (qs.length !== n || new Set(qs.map(q => q.key)).size !== n) return false; } return true; }), "선택지 " + JSON.stringify(E.examSizes()));
for (let i = 0; i < 3000; i++) { if (!E.can(0).combo) break; const q = E.qCombo(0, i % 2), o = q.opts.map(x => P.ox.find(y => y.text === x.t)); if (new Set(o.map(x => x.key)).size !== 4 || o.filter(x => !!x.truth === !!(i % 2)).length !== 3) { ck("조합형: 같은 key 진술이 한 문제에 같이 안 나옴", false, q.key); break; } }

// --- 팩을 바꿔도 돌아가는지 (지정한 팩을 변형해서 확인)
let V = base(); delete V.extras; delete V.cases; delete V.terms;
let EV = load(wrap(V)); ck("extras·사례·용어 없는 팩: 20문항 시험", EV.PACK_CHECK.errors.length === 0 && run(EV, 20) === 20, "구성 " + JSON.stringify(EV.examMix(20)));
if (secs.length >= 2) {
  V = base(); const drop = secs[secs.length - 1]; delete V.sections[drop];
  Object.keys(V.topics).forEach(t => { if (V.topics[t].sec === drop) delete V.topics[t]; });
  ["ox", "mc", "sa", "cases", "terms"].forEach(k => { if (V[k]) V[k] = V[k].filter(x => x.sec !== drop); });
  Object.keys(V.extras || {}).forEach(k => { V.extras[k] = V.extras[k].filter(x => x.sec !== drop); });
  EV = load(wrap(V)); const n = EV.examSizes()[0]; ck("마지막 범위를 뺀 팩: 검사 통과·시험 구성", EV.PACK_CHECK.errors.length === 0 && run(EV, n) === n, n + "문항");
}
V = base(); delete V.extras; delete V.cases; delete V.terms; const s0 = secs[0];
secs.slice(1).forEach(s => delete V.sections[s]); Object.keys(V.topics).forEach(t => { if (V.topics[t].sec !== s0) delete V.topics[t]; });
V.mc = V.mc.filter(x => x.sec === s0).slice(0, 4); V.sa = V.sa.filter(x => x.sec === s0).slice(0, 2);
const o1 = V.ox.filter(x => x.sec === s0); V.ox = o1.filter(o => o.truth).slice(0, 4).concat(o1.filter(o => !o.truth).slice(0, 4));
EV = load(wrap(V)); let n = 0, msg = ""; try { n = run(EV, 20); } catch (e) { msg = e.message; }
ck("아주 작은 팩: 멈추지 않고 만들 수 있는 만큼 출제", !msg && n > 0, n + "문항 " + msg);

// --- 틀린 팩을 잡아내는지
V = base(); V.mc[0].wrongs[1] = V.mc[0].wrongs[0];
ck("검사: 보기 중복", load(wrap(V)).PACK_CHECK.errors.some(m => /mc\[0\].*보기 중복/.test(m)));
V = base(); V.ox[0].tp = 9999;
ck("검사: 없는 tp", load(wrap(V)).PACK_CHECK.errors.some(m => /ox\[0\].*없는 tp 9999/.test(m)));
V = base(); V.mc[0].wrongs[2] = V.mc[0].answer; delete V.sa[0].accepts;
ck("검사: 정답이 오답에 포함, accepts 누락", load(wrap(V)).PACK_CHECK.errors.length >= 2);
console.log(bad ? "\n실패 " + bad + "건" : "\n모두 통과");
process.exit(bad ? 1 : 0);
