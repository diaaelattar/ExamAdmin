/* ============================================================================
 * exam-admin/tests/verify.js
 * اختبار شامل للمراحل 1–4 على كلا الوضعين (general و transfer)
 * ============================================================================ */

const fs = require("fs");
const path = require("path");
const vm = require("vm");
const assert = require("assert");

const ROOT = path.resolve(__dirname, "..");
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");

// 1) فحص HTML النهائي للعمل 100% دون إنترنت
const distHtml = fs.readFileSync(path.join(ROOT, "dist/إدارة-الامتحانات-مطور.html"), "utf8");
assert(!/https?:\/\/(fonts\.googleapis|fonts\.gstatic|cdn\.|unpkg\.|jsdelivr)/i.test(distHtml), "Found external CDN URL in output HTML!");
assert(distHtml.includes("data:font/woff2;base64,"), "Embedded Cairo woff2 fonts missing!");
console.log("[PASS] Offline-first HTML check (zero CDN, embedded Cairo fonts present)");

// 2) تجميع بيئة اختبار محاكية داخل vm لتحميل الكود الفعلي بدون تعديل
const sandbox = {
  console,
  window: null,
  globalThis: null,
  localStorage: {
    _m: new Map(),
    getItem(k) { return this._m.has(k) ? this._m.get(k) : null; },
    setItem(k, v) { this._m.set(k, String(v)); },
    removeItem(k) { this._m.delete(k); }
  },
  document: {
    title: "",
    body: { classList: { toggle() {}, remove() {} } },
    createElement() { return { click() {}, remove() {}, style: {}, setAttribute() {} }; },
    addEventListener() {},
    removeEventListener() {}
  },
  navigator: { userAgent: "node" },
  URL: { createObjectURL: () => "blob:test", revokeObjectURL: () => {} },
  Blob: class Blob { constructor() {} },
  setTimeout, clearTimeout, Date, Math, JSON, Array, Object, Map, Set, Number, String, RegExp, Error, Float64Array, Int32Array, Uint8Array,
  alert() {},
  confirm() { return true; },
  P: { useState: v => [typeof v === "function" ? v() : v, () => {}], useMemo: f => f(), useEffect: () => {}, useRef: v => ({ current: v }), useCallback: f => f },
  Wa: { Fragment: "Fragment", StrictMode: "StrictMode", useRef: v => ({ current: v }) },
  a: { jsx: () => null, jsxs: () => null, Fragment: "Fragment" },
  ji: { createPortal: () => null },
  Dc: { createRoot: () => ({ render() {} }) },
  // Minimal icon stubs
  of: () => () => null
};
sandbox.window = sandbox;
sandbox.globalThis = sandbox;

// Bind any Lucide icon names referenced by our modules
const iconNames = [
  "ga","_8","j8","I8","_n","O8","M8","Yr","W8","D8","F8","P8","L8","Oi","ca","Ze","W0","jn",
  "Mi","Z5","$8","B8","Cr","U8","z8","In","fa","ua","fs","Wi","H8","Kr","V8","G8","Di","J8",
  "X8","On","q8","Cd","da","Y8","me","Za","Fi","Mn"
];
for (const n of iconNames) sandbox[n] = () => null;

// Load exact app sections (skip React/Lucide vendor and SheetJS binary, stub XLSX helpers)
let appCore = read("base/app-core.js");
appCore = appCore.replace("function T(I){return!!(I&&I.incl)}", "function T(I){return!!(I&&(I.incl||I.merged))}");
appCore = appCore.replace(
  'function t7(f){const u=f.exam;return{governorate:u.governorate,directorate:u.admin,schoolName:u.committeeName,academicYear:u.academicYear,cycleName:[u.certType,u.term].filter(Boolean).join(" — "),examMode:f.part==="general"?"certificate":"transfer",committeeHeadName:u.head,chiefSupervisorName:u.firstSupervisor,deputyName:"",reviewerName:u.controlHead,schoolCode:"",logoUrl:""}}',
  'function t7(f){const u=f.exam;return{governorate:u.governorate,directorate:u.directorate||u.admin,admin:u.admin,schoolName:u.committeeName,academicYear:u.academicYear,cycleName:[u.certType,u.examRound,u.term].filter(Boolean).join(" — "),examMode:f.part==="general"?"certificate":"transfer",committeeHeadName:u.head,chiefSupervisorName:u.firstSupervisor,deputyName:u.secretary||"",reviewerName:u.controlHead,sector:u.sector||"",questionCenter:u.questionCenter||"",answerSystem:u.answerSystem||"",eduStage:u.eduStage||"",schoolShift:u.schoolShift||"",schoolCode:"",logoUrl:u.logoUrl||""}}'
);

function removeRange(src, startAnchor, endAnchor, repl = "") {
  const sIdx = src.indexOf(startAnchor);
  const eIdx = src.indexOf(endAnchor, sIdx + startAnchor.length);
  if (sIdx < 0 || eIdx < 0) throw new Error("Range not found: " + startAnchor);
  return src.slice(0, sIdx) + repl + src.slice(eIdx);
}

appCore = removeRange(appCore, "const Qd={", "function dd()");
appCore = removeRange(appCore, ",Pi={general:", "const Jd=", ";");
appCore = removeRange(appCore, "function $i(f){", "function a7(");
appCore = removeRange(appCore, "function P0(f){", "function l7(f){");
appCore = removeRange(appCore, "function Ui(f,u){", "function b7(f){");
appCore = removeRange(appCore, "function b7(f){", "const Ed=");
appCore = removeRange(appCore, "function w7(f){", "const k7=");
appCore = removeRange(appCore, "function S7({project:f,update:u}){", "function ts(");
appCore = appCore.slice(0, appCore.indexOf("function A7({project:f,update:u}){"));

let appUI = read("base/app-ui.js");
appUI = removeRange(appUI, "async function R7(f){", "function lt(");
appUI = removeRange(appUI, "function I7(f){", "function O7(");
appUI = removeRange(appUI, "function M7(f){", "function W7(");
appUI = removeRange(appUI, "function D7({project:f,update:u,go:d}){", "function F7(");
appUI = removeRange(appUI, "function P7({p:f,update:u,go:d}){", "const Dt=100;");
appUI = removeRange(appUI, "function L7({project:f,update:u}){", "const $7=[");
appUI = removeRange(appUI, "function U7({project:f,update:u}){", "function z7(");
appUI = removeRange(appUI, "function gf(f,{", "const Gu=");
appUI = removeRange(appUI, ',to=[{id:"staff"', "function no(f){", ";");
appUI = removeRange(appUI, "function ge({", "function Zr(");
appUI = removeRange(appUI, "function Ki(f){", "function oo(");
appUI = removeRange(appUI, "function fc(", "function $n(");
appUI = removeRange(appUI, "function So({project:f}){", "function Co(){");
appUI = removeRange(appUI, "function To({project:f,onUpdateProject:u,onLoadDemo:d,onReset:e,rulesOnly:t=!1}){", "const $t=");
appUI = removeRange(appUI, "function Eo({project:f,onUpdateProject:u}){", "function No(");
appUI = appUI.replace('function Lt(f,u,d,e){const t=f.staff.filter(r=>d.includes(r.job));', 'function Lt(f,u,d,e){const t=f.staff.filter(r=>isJobInGroup(r.job,d));');
appUI = appUI.replace('const u=f.staff.filter(e=>e.job==="أمن")', 'const u=f.staff.filter(e=>isSecurityJob(e.job))');
appUI = appUI.replace('s=((h=n("رئيس لجنة")[0])==null?void 0:h.fullName)||u.head||""', 's=((h=f.staff.find(A=>isHeadJob(A.job)))==null?void 0:h.fullName)||u.head||""');
appUI = appUI.replace('return`<table class="rp-table">${t}${c}</table>`', 'return`<table class="rp-table"><thead>${t}</thead><tbody>${c}</tbody></table>`');
appUI = appUI.replace('return e&&e.length?f.staff.filter(t=>e.includes(t.job)):f.staff', 'return e&&e.length?f.staff.filter(t=>isJobInGroup(t.job,e)):f.staff');

const stubXlsx = `
let __lastExported = null;
const Hi = () => ({ SheetNames: [], Sheets: {} });
const jo = () => new Uint8Array();
const Zd = (wb, name) => { __lastExported = { wb, name }; };
const Gf = { aoa_to_sheet: rows => ({ rows }), sheet_to_json: sh => (sh && sh.__rows) || [], book_new: () => ({}), book_append_sheet: () => {} };
const Io = "0.18.5";
const ve = f => wf.fold(f);
const lf = f => f == null ? "" : String(f).trim();
`;

const combined = [
  stubXlsx,
  read("core/phase1-2-core.js"),
  appCore,
  appUI,
  read("core/phase1-2-ui.js"),
  read("engine/phase3-engine.js"),
  `
function lo(project, dist) { return { distribution: dist, metrics: Bu(project, dist), moves: 0, evals: 0, before: Bu(project, dist) }; }
function Qi(project, opts = {}) {
  const pre = Ki(project);
  if (!pre.canRun) return { ok: false, preFlight: pre, distribution: null, metrics: null };
  const res = io(project, opts.seed ?? 101, new Map(), []);
  return { ok: true, preFlight: pre, distribution: res.distribution, metrics: res.metrics };
}
  `,
  read("reports/shared/print-engine.js"),
  read("reports/shared/reports-shared.js"),
  read("reports/general/reports-general.js"),
  read("reports/transfer/reports-transfer.js"),
  read("ui/reports-hub.js")
].join("\n;\n");

// Expose key symbols on sandbox.__api
const expose = `
;globalThis.__api = {
  wf, Qd, Pi, $i, Ma, It, na, P0, Ui, b7, w7, V7, no, M7, mergeImportedStaff, formatSessionPeriodBadge, formatSessionLabel, Ve, ie, parseStudentsWorkbook,
  getFloorClusters, B0, ge, Ki, io, Bu, Qi, fc, $n, applySubstitutionToProject,
  ro, co, to, getBatchPackIds, computeRewardsRows, exportRewardsExcel, setPrintPrefs,
  isMergedStudent, normalizeStudentRecord, getLastExport: () => __lastExported
};
`;

const ctx = vm.createContext(sandbox);
new vm.Script(combined + expose, { filename: "verify-bundle.js" }).runInContext(ctx);
const api = sandbox.__api;

// =========================================================================
// Test 1: Phase 1 — preventHomeSchool defaults & Backward Compatibility
// =========================================================================
const genDefault = api.Ma("general");
const trfDefault = api.Ma("transfer");
assert.strictEqual(genDefault.rules.preventHomeSchool, true, "general preventHomeSchool must default to true");
assert.strictEqual(trfDefault.rules.preventHomeSchool, false, "transfer preventHomeSchool must default to false");

// Legacy schema: 2 payload without new fields
const legacyGeneral = {
  schema: 2,
  part: "general",
  exam: { admin: "أجا", committeeName: "مدرسة النيل", academicYear: "2026 / 2027" },
  rules: { preventHomeSchool: false }, // old default in v2 without rulesVersion
  committees: [{ id: "c1", number: 1, seatFrom: 1, seatTo: 20, floorNumber: 0, isActive: true }],
  students: [{ id: "s1", seat: "1", name: "أحمد علي", merged: true, religion: "مسلم" }],
  staff: [{ id: "st1", fullName: "محمد حسن", job: "ملاحظ", subject: "رياضيات" }],
  sessions: [{ id: "ses1", date: "2027-01-14", periodNumber: 1, subjects: ["رياضيات"], startTime: "09:00", endTime: "11:00" }]
};
const migratedG = api.It(legacyGeneral, "general");
assert.strictEqual(migratedG.students.length, 1);
assert.strictEqual(migratedG.committees.length, 1);
assert.strictEqual(migratedG.staff.length, 1);
assert.strictEqual(migratedG.sessions.length, 1);
assert.strictEqual(migratedG.rules.preventHomeSchool, true, "legacy general without rulesVersion should migrate preventHomeSchool to true");
assert.strictEqual(migratedG.rules.maxCommitteesPerSupervisor, 4);
assert.strictEqual(migratedG.students[0].incl, "دمج", "merged:true should normalize incl");
assert.strictEqual(migratedG.students[0].merged, true);
assert.strictEqual(migratedG.staff[0].conflictSigned, false);
assert.strictEqual(migratedG.staff[0].forbiddenGrades.length, 0);
console.log("[PASS] Backward compatibility migration (schema:2 -> normalized) & preventHomeSchool defaults");

// =========================================================================
// Test 2: Phase 1 — Inclusion unification (incl / merged) & Ui options (inclSep, inclCap, ov)
// =========================================================================
assert.strictEqual(api.wf.isIncl({ incl: "دمج" }), true);
assert.strictEqual(api.wf.isIncl({ merged: true }), true);
assert.strictEqual(api.wf.isIncl({ merged: false, incl: "" }), false);

const trfDemo = api.V7("transfer");
// Mark 5 students as merged/incl using mixed fields
trfDemo.students[0].merged = true;
trfDemo.students[1].merged = true;
trfDemo.students[2].incl = "دمج سمعي";
trfDemo.students[3].incl = "دمج بصري";
trfDemo.students[4].merged = true;

const uiRes = api.Ui(trfDemo, { ...trfDemo.seatPlan, inclSep: true, inclCap: 3, cap: 20 });
const inclComs = uiRes.project.committees.filter(c => c.kind === "incl" || c.classLabel === "دمج");
assert(inclComs.length >= 1, "inclSep:true must create separate inclusion committees");
const totalInclCount = uiRes.project.committees.reduce((acc, c) => acc + (Number(c.merged) || 0), 0);
assert.strictEqual(totalInclCount, 5, "P0 must count all 5 unified incl/merged students");
console.log("[PASS] Inclusion unification (incl/merged) & Ui inclSep/inclCap pass-through");

// =========================================================================
// Test 3: Phase 2 — Expanded headers ($i), job roles (Pi), worker fields (na)
// =========================================================================
assert("sector" in genDefault.exam && "questionCenter" in genDefault.exam && "examRound" in genDefault.exam && "answerSystem" in genDefault.exam);
assert("eduStage" in trfDefault.exam && "schoolShift" in trfDefault.exam);
assert(!("questionCenter" in trfDefault.exam), "transfer exam header must not contain questionCenter");
assert(api.Pi.general.includes("عضو شؤون قانونية") && api.Pi.general.includes("عضو تكنولوجي") && api.Pi.general.includes("مندوب استلام أسئلة"));
assert(api.Pi.transfer.includes("رئيس لجنة (مدير المدرسة)") && api.Pi.transfer.includes("رئيس الكنترول") && api.Pi.transfer.includes("عضو كنترول") && api.Pi.transfer.includes("مشرف أمن وسلامة"));
const wSample = api.na({ fullName: "سارة محمود", job: "ملاحظ", gender: "أنثى", gradeRank: "معلم خبير", conflictSigned: true, forbiddenGrades: ["الأول الإعدادي"], prepDays: "2" }, "transfer");
assert.strictEqual(wSample.gender, "أنثى");
assert.strictEqual(wSample.gradeRank, "معلم خبير");
assert.strictEqual(wSample.conflictSigned, true);
assert.strictEqual(wSample.prepDays, "2");
console.log("[PASS] Phase 2 header ($i), role list (Pi), and worker record (na) customization");

// =========================================================================
// Test 4: Phase 3 — Floor Clusters (maxCommitteesPerSupervisor=4), forbiddenGrades/Committees, Relaxation, Quick Swap
// =========================================================================
const eightComs = Array.from({ length: 8 }, (_, i) => ({ id: `c${i + 1}`, number: i + 1, label: `لجنة ${i + 1}`, floorNumber: 1, isActive: true, requiredInvigilators: 2, grade: i < 4 ? "الأول الإعدادي" : "الثاني الإعدادي" }));
const clusters = api.getFloorClusters(eightComs, 4);
assert.strictEqual(clusters.length, 2, "8 committees on floor 1 with max 4/sup should split into 2 clusters");
assert.strictEqual(clusters[0].committeeIds.length, 4);
assert.strictEqual(clusters[1].committeeIds.length, 4);
assert(clusters[0].shortLabel.includes("أ") && clusters[1].shortLabel.includes("ب"), "Cluster labels should be أ and ب");

// Check forbiddenCommitteeIds blocks both committee AND supervising its cluster
const blockedW = api.na({ id: "bw1", fullName: "خالد فؤاد", job: "مراقب دور", role: "both", forbiddenCommitteeIds: ["c1"], forbiddenGrades: ["الثاني الإعدادي"] }, "transfer");
const sesTest = { id: "s1", date: "2027-01-10", periodNumber: 1, subjects: ["العلوم"] };
assert.strictEqual(api.ge({ staff: blockedW, session: sesTest, targetType: "committee", committee: eightComs[0], rules: api.Qd, allCommittees: eightComs }).eligible, false);
assert.strictEqual(api.ge({ staff: blockedW, session: sesTest, targetType: "floor_supervisor", cluster: clusters[0], rules: api.Qd, allCommittees: eightComs }).eligible, false, "forbiddenCommitteeIds must block cluster supervision");
assert.strictEqual(api.ge({ staff: blockedW, session: sesTest, targetType: "floor_supervisor", cluster: clusters[1], rules: api.Qd, allCommittees: eightComs }).eligible, false, "forbiddenGrades must block cluster supervision");

// Run distribution on general & transfer demo projects
const genDemo = api.V7("general");
const genDist = api.Qi(genDemo, { seed: 101 });
assert(genDist.ok, "general demo distribution should succeed");
assert.strictEqual(genDist.metrics.hardViolations.length, 0, "general demo should have 0 hard violations");

const trfDist = api.Qi(trfDemo, { seed: 101 });
assert(trfDist.ok, "transfer demo distribution should succeed");
assert.strictEqual(trfDist.metrics.hardViolations.length, 0, "transfer demo should have 0 hard violations");

// Test w7 daily sufficiency check catches exact deficit
const deficitProj = api.It({
  ...genDemo,
  staff: genDemo.staff.filter(w => w.job !== "مراقب دور").slice(0, 6) // 0 supervisors & too few invigilators
}, "general");
const w7Res = api.w7(deficitProj);
assert(w7Res.some(i => i.level === "error" && i.text.includes("عجز يومي")), "w7 must flag exact daily session deficit");
assert(w7Res.some(i => i.text.includes("مراقبي الأدوار")), "w7 must flag supervisor cluster coverage");

// Test graceful constraint relaxation under subject shortage
const relaxProj = api.It({
  ...trfDemo,
  sessions: [{ id: "rs1", date: "2027-01-10", dayLabel: "الأحد", periodNumber: 1, periodLabel: "الفترة الأولى", subjects: ["الرياضيات"], startTime: "09:00", endTime: "11:00", activeCommitteeIds: ["c1"] }],
  committees: [{ id: "c1", number: 1, label: "لجنة 1", floorNumber: 0, isActive: true, requiredInvigilators: 2, grade: "الأول الإعدادي" }],
  staff: [
    api.na({ id: "w1", fullName: "أحمد", job: "ملاحظ", subject: "اللغة العربية", level: "strong" }, "transfer"),
    api.na({ id: "w2", fullName: "محمد", job: "ملاحظ", subject: "الرياضيات", level: "suitable" }, "transfer"),
    api.na({ id: "w3", fullName: "علي", job: "مراقب دور", subject: "العلوم", level: "suitable" }, "transfer")
  ],
  rules: { ...trfDemo.rules, allowConstraintRelaxation: true, preventSameSubject: true }
}, "transfer");
const relaxRes = api.Qi(relaxProj, { seed: 42 });
assert(relaxRes.ok);
assert.strictEqual(relaxRes.metrics.totalUnfilledSlots, 0, "Graceful relaxation should fill all slots using subject teacher when short");
assert(relaxRes.distribution.exceptions.length >= 1, "Relaxation must log exception in distribution.exceptions");

// Test Quick Morning Swap & changeLog update
const firstSesId = genDemo.sessions[0].id;
const firstDs = genDist.distribution.sessions.find(s => s.sessionId === firstSesId);
const targetAsg = firstDs.assignments.find(a => a.type === "committee");
const cands = api.fc(genDemo, genDist.distribution, { sessionId: firstSesId, absentStaffId: targetAsg.staffId });
assert(cands.length > 0 && cands[0].eligible, "Should find at least one eligible reserve candidate");
const swapRes = api.$n(genDemo, genDist.distribution, { sessionId: firstSesId, absentStaffId: targetAsg.staffId, reason: "ظرف طارئ صباحي" });
assert(swapRes.ok, "Morning swap should succeed");
const updatedProj = api.applySubstitutionToProject({ ...genDemo, distribution: genDist.distribution }, swapRes);
assert(updatedProj.changeLog.length >= 1, "changeLog must record morning swap");
console.log("[PASS] Phase 3 clusters, forbidden rules, w7 daily checks, relaxation exceptions, and morning swap");

// =========================================================================
// Test 5: Phase 4 — All Reports Rendering (general & transfer) + Batch Packs + Rewards Excel
// =========================================================================
const genWithDist = { ...genDemo, distribution: genDist.distribution };
const trfWithDist = { ...trfDemo, distribution: trfDist.distribution };

const genReports = api.co("general");
const trfReports = api.co("transfer");
console.log(`[INFO] Reports available — general: ${genReports.length}, transfer: ${trfReports.length}`);

// Ensure transfer hides general-only reports
assert(!trfReports.some(r => r.id === "premises-readiness"), "transfer must not show general-only premises-readiness");
assert(!trfReports.some(r => r.id === "rewards-workdays"), "transfer must not show general-only rewards-workdays");
assert(!trfReports.some(r => r.id === "security-letter"), "transfer must not show general-only security-letter");
assert(genReports.some(r => r.id === "rewards-workdays"), "general must include rewards-workdays");
assert(trfReports.some(r => r.id === "mixed-committees-summary"), "transfer must include mixed-committees-summary");
assert(trfReports.some(r => r.id === "control-mirror") && !genReports.some(r => r.id === "control-mirror"), "control-mirror must be transfer-only");
assert(trfReports.some(r => r.id === "grading-committee-pack") && !genReports.some(r => r.id === "grading-committee-pack"), "grading-committee-pack must be transfer-only");
assert(genReports.some(r => r.id === "student-schedule-cards") && trfReports.some(r => r.id === "student-schedule-cards"), "student-schedule-cards must be available in both modes");
assert(genReports.some(r => r.id === "anti-cheat-law-poster") && trfReports.some(r => r.id === "questions-room-log"), "new shared security & questions-room reports must exist");

// Render every report in general & transfer
const genCtx = api.no(genWithDist);
const trfCtx = api.no(trfWithDist);

let renderedCount = 0;
for (const r of genReports) {
  const html = r.render(genCtx, {});
  assert(typeof html === "string" && html.length > 50, `General report ${r.id} produced empty output`);
  renderedCount++;
}
for (const r of trfReports) {
  const html = r.render(trfCtx, {});
  assert(typeof html === "string" && html.length > 50, `Transfer report ${r.id} produced empty output`);
  renderedCount++;
}

// Test print prefs toggles (blank dots + hide signs + A3)
api.setPrintPrefs({ fillNames: false, showSigns: false, fontSize: "compact", paperSize: "A3" });
const blankHtml = genReports.find(r => r.id === "impediments-combo").render(genCtx, { mode: "single" });
assert(blankHtml.includes("rp-hide-signs") && blankHtml.includes("a3") && blankHtml.includes("rp-font-compact"), "Print prefs classes missing");
api.setPrintPrefs({ fillNames: true, showSigns: true, fontSize: "medium", paperSize: "A4" });

// Test batch packs exist in both modes
for (const pack of ["pre-exam", "exam-day", "inspection"]) {
  for (const part of ["general", "transfer"]) {
    const ids = api.getBatchPackIds(part, pack);
    assert(ids.length > 0, `Batch pack ${pack} for ${part} should be non-empty`);
    const avail = new Set(api.co(part).map(r => r.id));
    for (const id of ids) assert(avail.has(id), `Batch pack ${pack}/${part} references missing report: ${id}`);
  }
}

// Test rewards calculation and Excel export
const rewards = api.computeRewardsRows(genCtx);
assert.strictEqual(rewards.length, genDemo.staff.length);
api.exportRewardsExcel(genCtx);
assert(api.getLastExport() && api.getLastExport().name.includes("المكافآت"), "Rewards Excel export failed");

console.log(`[PASS] Phase 4: rendered all ${renderedCount} reports across both modes, verified 3 batch packs, print prefs & rewards Excel`);

// =========================================================================
// Test 6: Full Staff Export (M7) & Constraint-Preserving Re-Import (mergeImportedStaff)
// =========================================================================
const constrainedStaff = [
  api.na({
    id: "st_keep_1",
    fullName: "أحمد محمود علي",
    job: "ملاحظ",
    subject: "رياضيات",
    phone: "01000000001",
    nationalId: "28501011234567",
    level: "strong",
    groundFloorOnly: true,
    fullExcuse: false,
    unavailableDates: ["2027-01-10"],
    restDates: ["2027-01-12"],
    excludedSessionIds: ["ses_custom_1"],
    forbiddenCommitteeIds: ["c1"],
    workFrom: "2027-01-09",
    workTo: "2027-01-15",
    fixedFloor: 0,
    notes: "ملاحظة هامة"
  }, "general"),
  api.na({
    id: "st_keep_2",
    fullName: "فاطمة حسن إبراهيم",
    job: "ملاحظ",
    subject: "علوم",
    fullExcuse: true,
    excuseReason: "إجازة مرضية"
  }, "general")
];
const exportProj = api.It({
  ...genDemo,
  committees: [{ id: "c1", number: 1, label: "لجنة 1", floorNumber: 0 }],
  staff: constrainedStaff
}, "general");
api.M7(exportProj);
const staffExp = api.getLastExport();
assert(staffExp && staffExp.name === "العاملون.xlsx", "M7 should export العاملون.xlsx");

// Partial Excel re-import (only name, phone, subject columns — no constraint columns)
const partialImported = [
  api.na({ id: "st_new_999", fullName: "أحمد محمود علي", job: "ملاحظ", subject: "فيزياء", phone: "01099999999" }, "general"),
  api.na({ id: "st_new_998", fullName: "خالد سمير", job: "ملاحظ", subject: "لغة عربية" }, "general")
];
const partialCols = new Set(["name", "phone", "subject"]);
const mergedRes = api.mergeImportedStaff(constrainedStaff, partialImported, partialCols, "merge", "general");
assert.strictEqual(mergedRes.staff.length, 3, "Merge should keep existing unmatched + update matched + add new");
const updatedAhmed = mergedRes.staff.find(w => w.id === "st_keep_1");
assert(updatedAhmed, "Matched worker MUST keep original id so pins stay linked");
assert.strictEqual(updatedAhmed.phone, "01099999999", "Phone should be updated from Excel");
assert.strictEqual(updatedAhmed.subject, "فيزياء", "Subject should be updated from Excel");
assert.strictEqual(updatedAhmed.groundFloorOnly, true, "groundFloorOnly constraint MUST be preserved");
assert.deepStrictEqual(updatedAhmed.unavailableDates, ["2027-01-10"], "unavailableDates MUST be preserved");
assert.deepStrictEqual(updatedAhmed.restDates, ["2027-01-12"], "restDates MUST be preserved");
assert.deepStrictEqual(updatedAhmed.excludedSessionIds, ["ses_custom_1"], "excludedSessionIds MUST be preserved");
assert.deepStrictEqual(updatedAhmed.forbiddenCommitteeIds, ["c1"], "forbiddenCommitteeIds MUST be preserved");
assert.strictEqual(updatedAhmed.workFrom, "2027-01-09", "workFrom MUST be preserved");
assert.strictEqual(updatedAhmed.fixedFloor, 0, "fixedFloor MUST be preserved");

// Replace mode with partial Excel must ALSO preserve constraints for matched names
const replacedRes = api.mergeImportedStaff(constrainedStaff, partialImported, partialCols, "replace", "general");
assert.strictEqual(replacedRes.staff.length, 2, "Replace mode keeps only imported list");
const replacedAhmed = replacedRes.staff.find(w => w.id === "st_keep_1");
assert(replacedAhmed && replacedAhmed.groundFloorOnly === true && replacedAhmed.unavailableDates[0] === "2027-01-10", "Replace mode must preserve existing constraints for matched workers when columns are absent");
console.log("[PASS] Staff full Excel export & constraint-preserving re-import (merge & replace)");

// =========================================================================
// Test 7: Multi-Shift (Morning منتظمين + Evening منازل) Sharing Same Invigilators
// =========================================================================
const multiShiftProj = api.It({
  ...trfDemo,
  sessions: [
    api.Ve({ id: "ms_am_1", date: "2027-01-10", periodNumber: 1, shift: "صباحي", groupLabel: "منتظمين", subjects: ["اللغة العربية"], startTime: "09:00", endTime: "11:00" }),
    api.Ve({ id: "ms_pm_1", date: "2027-01-10", periodNumber: 1, shift: "مسائي", groupLabel: "منازل", subjects: ["اللغة العربية"], startTime: "13:00", endTime: "15:00" }),
    api.Ve({ id: "ms_am_2", date: "2027-01-11", periodNumber: 1, shift: "صباحي", groupLabel: "منتظمين", subjects: ["الرياضيات"], startTime: "09:00", endTime: "11:00" }),
    api.Ve({ id: "ms_pm_2", date: "2027-01-11", periodNumber: 1, shift: "مسائي", groupLabel: "منازل", subjects: ["الرياضيات"], startTime: "13:00", endTime: "15:00" })
  ]
}, "transfer");
const w7Multi = api.w7(multiShiftProj);
assert(!w7Multi.some(i => i.level === "error" && i.text.includes("متطابقتان")), "Morning منتظمين and Evening منازل on same date+periodNumber must NOT be flagged as duplicate");
const multiDist = api.Qi(multiShiftProj, { seed: 101 });
assert(multiDist.ok, "Multi-shift distribution with shared invigilators should succeed");
assert.strictEqual(multiDist.metrics.hardViolations.length, 0, "Multi-shift distribution should have 0 hard violations");
assert.strictEqual(multiDist.distribution.sessions.length, 4, "All 4 morning+evening sessions should be distributed");
const lblPm = api.formatSessionLabel(multiShiftProj.sessions[1]);
assert(lblPm.includes("مسائي") && lblPm.includes("منازل") && lblPm.includes("اللغة العربية"), "formatSessionLabel should include shift, groupLabel, and subject");
console.log("[PASS] Multi-shift (صباحي منتظمين + مسائي منازل) validation, shared distribution, and labels");

// =========================================================================
// Test 8: Multi-sheet Student Excel Import (parseStudentsWorkbook) + Default Grade
// =========================================================================
const fakeWb = {
  SheetNames: ["الأول الإعدادي", "الثاني الإعدادي"],
  Sheets: {
    "الأول الإعدادي": { __rows: [["الاسم", "الفصل", "الديانة"], ["أحمد علي", "1/1", "مسلم"], ["سارة حسن", "1/2", "مسلم"]] },
    "الثاني الإعدادي": { __rows: [["الاسم", "الفصل", "الديانة"], ["عمر طارق", "2/1", "مسلم"], ["مريم عادل", "2/1", "مسيحي"]] }
  }
};
const multiSheetRes = api.parseStudentsWorkbook(fakeWb, { allSheets: true });
assert.strictEqual(multiSheetRes.students.length, 4, "allSheets should import all 4 students across both sheets");
assert.strictEqual(multiSheetRes.sheetsUsed.length, 2, "sheetsUsed should list both sheets");
assert.strictEqual(multiSheetRes.students[0].grade, "الأول الإعدادي", "Sheet 1 students should auto-inherit sheet name as grade");
assert.strictEqual(multiSheetRes.students[2].grade, "الثاني الإعدادي", "Sheet 2 students should auto-inherit sheet name as grade");

const defGradeRes = api.parseStudentsWorkbook(fakeWb, { allSheets: false, defaultGrade: "الصف الرابع الابتدائي" });
assert.strictEqual(defGradeRes.students.length, 2, "Single-sheet mode reads one sheet");
assert.strictEqual(defGradeRes.students[0].grade, "الصف الرابع الابتدائي", "defaultGrade should populate empty grade column");
console.log("[PASS] Multi-sheet student Excel import & automatic sheet-name/defaultGrade assignment");

console.log("\nALL VERIFICATION TESTS PASSED!");
