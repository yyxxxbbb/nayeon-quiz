// ===== 팩 검사: 형식이 맞는지 확인하고 { errors, warnings } 를 돌려준다 =====
function validatePack(P) {
  const errors = [], warnings = [], E = m => errors.push(m), W = m => warnings.push(m);
  ["id", "brand", "title"].forEach(k => { if (!P[k] || typeof P[k] !== "string") E("필수 항목 누락: " + k); });
  ["sections", "topics"].forEach(k => { if (!P[k] || !Object.keys(P[k]).length) E("필수 항목 누락: " + k); });
  ["ox", "mc", "sa"].forEach(k => { if (!Array.isArray(P[k])) E("필수 항목 누락: " + k + " (배열)"); });
  if (errors.length) return { errors, warnings };
  const secs = Object.keys(P.sections).map(Number), tps = Object.keys(P.topics).map(Number);
  secs.forEach(s => { if (!P.sections[s].name) E("sections[" + s + "]: name 누락"); });
  tps.forEach(t => { const x = P.topics[t]; ["name", "what", "fix"].forEach(k => { if (!x[k]) E("topics[" + t + "]: " + k + " 누락"); }); if (!secs.includes(x.sec)) E("topics[" + t + "]: 없는 sec " + x.sec); });
  const where = (name, i, x, need) => {
    need.forEach(k => { if (x[k] === undefined || x[k] === "" || x[k] === null) E(name + "[" + i + "]: " + k + " 누락"); });
    if (!secs.includes(x.sec)) E(name + "[" + i + "]: 없는 sec " + x.sec);
    if (!tps.includes(x.tp)) E(name + "[" + i + "]: 없는 tp " + x.tp);
    else if (P.topics[x.tp].sec !== x.sec) E(name + "[" + i + "]: tp " + x.tp + " 는 sec " + P.topics[x.tp].sec + " 소속인데 문항은 sec " + x.sec);
  };
  const seenKey = {};
  P.ox.forEach((o, i) => {
    where("ox", i, o, ["key", "text", "exp"]);
    if (o.truth !== 0 && o.truth !== 1 && o.truth !== true && o.truth !== false) E("ox[" + i + "]: truth 는 1 또는 0");
    const id = o.key + "|" + (o.truth ? 1 : 0), first = seenKey[o.key];
    if (seenKey[id] !== undefined) E("ox[" + i + "]: key '" + o.key + "' 에 " + (o.truth ? "참" : "거짓") + " 진술이 2개 이상 (ox[" + seenKey[id] + "] 와 중복)");
    seenKey[id] = i;
    if (first && (first.sec !== o.sec || first.tp !== o.tp)) E("ox[" + i + "]: key '" + o.key + "' 가 서로 다른 sec/tp 에 쓰임");
    seenKey[o.key] = seenKey[o.key] || o;
  });
  secs.forEach(s => { const t = P.ox.filter(o => o.sec === s && o.truth).length, f = P.ox.filter(o => o.sec === s && !o.truth).length; if (t < 3 || f < 3) E("sec " + s + ": OX 참 " + t + "개·거짓 " + f + "개 (각 3개 이상 필요)"); });
  P.mc.forEach((m, i) => {
    where("mc", i, m, ["q", "answer", "exp"]);
    if (!Array.isArray(m.wrongs) || !m.wrongs.length) return E("mc[" + i + "]: wrongs 누락");
    if (m.wrongs.includes(m.answer)) E("mc[" + i + "]: 정답이 오답 목록에 들어 있음");
    if (new Set(m.wrongs).size !== m.wrongs.length) E("mc[" + i + "]: 보기 중복");
    if (m.wrongs.length !== 3) W("mc[" + i + "]: 오답이 " + m.wrongs.length + "개 (3개 권장)");
  });
  P.sa.forEach((s, i) => { where("sa", i, s, ["q", "exp"]); if (!Array.isArray(s.accepts) || !s.accepts.length) E("sa[" + i + "]: accepts 누락"); else if (s.accepts.length < 2) W("sa[" + i + "]: 허용 답이 1개뿐"); });
  (P.blank || []).forEach((b, i) => {
    where("blank", i, b, ["text", "exp"]);
    if (!Array.isArray(b.accepts) || !b.accepts.length) E("blank[" + i + "]: accepts 누락");
    if (b.text && !/\(\s*\)/.test(b.text)) W("blank[" + i + "]: 문장에 빈 괄호 ( ) 가 없음");
  });
  (P.essay || []).forEach((s, i) => {
    where("essay", i, s, ["q", "answer"]);
    if (!Array.isArray(s.points) || s.points.length < 2) return E("essay[" + i + "]: points(핵심 키워드) 2개 이상 필요");
    if (s.points.some(p => ![].concat(p).every(x => typeof x === "string" && x.trim()))) E("essay[" + i + "]: points 에 빈 키워드");
    if (s.need !== undefined && !(s.need >= 1 && s.need <= s.points.length)) E("essay[" + i + "]: need 는 1 ~ points 개수");
  });
  (P.cases || []).forEach((c, i) => where("cases", i, c, ["case", "concept"]));
  if ((P.cases || []).length && new Set(P.cases.map(c => c.concept)).size < 4) W("cases: 서로 다른 개념이 4개 미만이라 사례 문제를 만들지 않음");
  (P.terms || []).forEach((t, i) => where("terms", i, t, ["term", "def"]));
  if ((P.terms || []).length && P.terms.length < 4) W("terms: 4개 미만이라 용어 문제를 만들지 않음");
  const ex = P.extras || {};
  (ex.sequences || []).forEach((s, i) => { where("extras.sequences", i, s, ["name", "label"]); if (!Array.isArray(s.steps) || s.steps.length < 4) E("extras.sequences[" + i + "]: steps 4개 이상 필요"); else s.steps.forEach((x, j) => { if (!x.text) E("extras.sequences[" + i + "].steps[" + j + "]: text 누락"); }); });
  (ex.figures || []).forEach((f, i) => { where("extras.figures", i, f, ["label"]); if (!Array.isArray(f.rows) || new Set(f.rows.map(r => r.value)).size < 2) E("extras.figures[" + i + "]: 서로 다른 값이 2개 이상 필요"); });
  (ex.features || []).forEach((f, i) => { where("extras.features", i, f, []); if (!Array.isArray(f.categories) || f.categories.length < 2) return E("extras.features[" + i + "]: categories 2개 이상 필요"); (f.items || []).forEach((x, j) => { if (!(x.cat >= 0 && x.cat < f.categories.length) || !x.text) E("extras.features[" + i + "].items[" + j + "]: cat/text 확인"); }); });
  (ex.pairs || []).forEach((p, i) => { where("extras.pairs", i, p, ["label"]); if (!Array.isArray(p.items) || p.items.length < 3) E("extras.pairs[" + i + "]: items 3개 이상 필요"); });
  return { errors, warnings };
}
// 검사 결과: 콘솔에 목록, 오류가 있으면 처음 화면 맨 위에 한 줄
const PACK_CHECK = validatePack(PACK);
if (typeof console !== "undefined" && (PACK_CHECK.errors.length || PACK_CHECK.warnings.length)) {
  PACK_CHECK.errors.forEach(m => console.error("[팩 오류] " + m));
  PACK_CHECK.warnings.forEach(m => console.warn("[팩 주의] " + m));
}
if (typeof document !== "undefined" && PACK_CHECK.errors.length) {
  const w = document.getElementById("h-warn");
  if (w) { w.hidden = false; w.textContent = "문제 팩에 오류 " + PACK_CHECK.errors.length + "건이 있습니다. 첫 번째: " + PACK_CHECK.errors[0] + " (전체 목록은 개발자 도구 콘솔)"; }
}
if (typeof module !== "undefined") module.exports = { validatePack };
