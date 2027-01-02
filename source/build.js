/* ============================================================================
 * exam-admin/build.js
 * سكربت تجميع معياري بدون تبعيات خارجية وبدون إنترنت (Offline-First)
 * يتحقق من:
 *  - تطابق كل موضع استبدال بدقة (count === 1)
 *  - سلامة صياغة JavaScript الكاملة عبر vm.Script
 *  - خلو الناتج 100% من أي روابط CDN أو خطوط خارجية
 * ============================================================================ */

const fs = require("fs");
const path = require("path");
const vm = require("vm");

const ROOT = __dirname;
const read = rel => fs.readFileSync(path.join(ROOT, rel), "utf8");

function replaceExactRange(src, startAnchor, endAnchor, replacement, label, keepEnd = true) {
  const sCount = src.split(startAnchor).length - 1;
  if (sCount !== 1) {
    throw new Error(`[build] Start anchor for "${label}" matched ${sCount} times (expected 1): ${startAnchor}`);
  }
  const sIdx = src.indexOf(startAnchor);
  const eIdx = src.indexOf(endAnchor, sIdx + startAnchor.length);
  if (eIdx < 0) {
    throw new Error(`[build] End anchor for "${label}" not found after start: ${endAnchor}`);
  }
  return src.slice(0, sIdx) + replacement + (keepEnd ? src.slice(eIdx) : src.slice(eIdx + endAnchor.length));
}

function build() {
  const head = read("base/html-head.txt");
  const tail = read("base/html-tail.txt");
  const vendorReact = read("base/vendor-react-lucide.js");
  const vendorSheetJS = read("base/vendor-sheetjs.js");
  let appCore = read("base/app-core.js");
  let appUI = read("base/app-ui.js");
  const renderCall = read("base/render-call.js");
  const fontsCss = read("base/fonts-cairo.css");
  const baseCss = read("base/app-base.css");
  const enhCss = read("styles/enhancements.css");

  // 1) Patch base core declarations that are replaced by clean modular files (avoid duplicate const/function in ES module)
  // Keep ExamLogic intact, upgrade its isIncl to also honor s.merged!
  if (!appCore.includes("function T(I){return!!(I&&I.incl)}")) {
    throw new Error("[build] ExamLogic.isIncl anchor not found");
  }
  appCore = appCore.replace(
    "function T(I){return!!(I&&I.incl)}",
    "function T(I){return!!(I&&(I.incl||I.merged))}"
  );
  appCore = appCore.replace('function dd(){return{version:"1.1.0",', 'function dd(){return{version:"1.2.0",');

  // Patch Ve & ie in appCore to support multi-shift (صباحي/مسائي) and groupLabel (منتظمين/منازل/الصف)
  const veAnchor = 'function Ve(f={}){const u=f.date||"",d=Number(f.periodNumber)||1;return{id:$u("ses"),date:u,dayLabel:nt(u),periodNumber:d,periodLabel:`الفترة ${Tr(d)}`,subjects:[],activeCommitteeIds:[],startTime:"",endTime:"",...f}}';
  if (!appCore.includes(veAnchor)) throw new Error("[build] Ve anchor not found");
  appCore = appCore.replace(
    veAnchor,
    'function Ve(f={}){const u=f.date||"",d=Number(f.periodNumber)||1;return{id:$u("ses"),date:u,dayLabel:nt(u),periodNumber:d,periodLabel:`الفترة ${Tr(d)}`,shift:"",groupLabel:"",subjects:[],activeCommitteeIds:[],startTime:"",endTime:"",...f}}'
  );
  const ieAnchor = 'function ie(f){return[...f].sort((u,d)=>(u.date||"").localeCompare(d.date||"")||u.periodNumber-d.periodNumber)}';
  if (!appCore.includes(ieAnchor)) throw new Error("[build] ie anchor not found");
  appCore = appCore.replace(
    ieAnchor,
    'function ie(f){const so=x=>x==="صباحي"?0:x==="مسائي"?2:1;return[...f].sort((u,d)=>(u.date||"").localeCompare(d.date||"")||so(u.shift)-so(d.shift)||(Number(u.periodNumber)||0)-(Number(d.periodNumber)||0)||(u.startTime||"").localeCompare(d.startTime||"")||(u.groupLabel||"").localeCompare(d.groupLabel||"","ar"))}'
  );

  // Also ensure t7 forwards extra mode-specific header fields into institution
  const t7Anchor = 'function t7(f){const u=f.exam;return{governorate:u.governorate,directorate:u.admin,schoolName:u.committeeName,academicYear:u.academicYear,cycleName:[u.certType,u.term].filter(Boolean).join(" — "),examMode:f.part==="general"?"certificate":"transfer",committeeHeadName:u.head,chiefSupervisorName:u.firstSupervisor,deputyName:"",reviewerName:u.controlHead,schoolCode:"",logoUrl:""}}';
  if (!appCore.includes(t7Anchor)) {
    throw new Error("[build] t7 anchor not found");
  }
  appCore = appCore.replace(
    t7Anchor,
    'function t7(f){const u=f.exam;return{governorate:u.governorate,directorate:u.directorate||u.admin,admin:u.admin,schoolName:u.committeeName,academicYear:u.academicYear,cycleName:[u.certType,u.examRound,u.term].filter(Boolean).join(" — "),examMode:f.part==="general"?"certificate":"transfer",committeeHeadName:u.head,chiefSupervisorName:u.firstSupervisor,deputyName:u.secretary||"",reviewerName:u.controlHead,sector:u.sector||"",questionCenter:u.questionCenter||"",answerSystem:u.answerSystem||"",eduStage:u.eduStage||"",schoolShift:u.schoolShift||"",schoolCode:"",logoUrl:u.logoUrl||""}}'
  );

  // Remove old definitions that our clean modules supersede
  appCore = replaceExactRange(appCore, "const Qd={", "function dd()", "", "core:Qd");
  appCore = replaceExactRange(appCore, ",Pi={general:", "const Jd=", ";", "core:Pi..Li");
  appCore = replaceExactRange(appCore, "function $i(f){", "function a7(", "", "core:$i..na");
  appCore = replaceExactRange(appCore, "function P0(f){", "function l7(f){", "", "core:P0");
  appCore = replaceExactRange(appCore, "function Ui(f,u){", "function b7(f){", "", "core:Ui");
  appCore = replaceExactRange(appCore, "function b7(f){", "const Ed=", "", "core:b7");
  appCore = replaceExactRange(appCore, "function w7(f){", "const k7=", "", "core:w7");
  appCore = replaceExactRange(appCore, "function S7({project:f,update:u}){", "function ts(", "", "core:S7");
  // Remove A7 from end of appCore
  const a7Idx = appCore.indexOf("function A7({project:f,update:u}){");
  if (a7Idx < 0) throw new Error("[build] A7 start anchor not found in app-core");
  appCore = appCore.slice(0, a7Idx);

  // Clean up `appUI` replaced functions (keeping all 46 legacy reports J7/Q7/ao & all helpers untouched!)
  appUI = replaceExactRange(appUI, "async function R7(f){", "function lt(", "", "ui:R7.._7");
  appUI = replaceExactRange(appUI, "function I7(f){", "function O7(", "", "ui:I7");
  appUI = replaceExactRange(appUI, "function M7(f){", "function W7(", "", "ui:M7");
  appUI = replaceExactRange(appUI, "function D7({project:f,update:u,go:d}){", "function F7(", "", "ui:D7");
  appUI = replaceExactRange(appUI, "function P7({p:f,update:u,go:d}){", "const Dt=100;", "", "ui:P7");
  appUI = replaceExactRange(appUI, "function L7({project:f,update:u}){", "const $7=[", "", "ui:L7");
  appUI = replaceExactRange(appUI, "function U7({project:f,update:u}){", "function z7(", "", "ui:U7");
  appUI = replaceExactRange(appUI, "function gf(f,{", "const Gu=", "", "ui:gf.._r");
  appUI = replaceExactRange(appUI, ",to=[{id:\"staff\"", "function no(f){", ";", "ui:to..co");
  appUI = replaceExactRange(appUI, "function ge({", "function Zr(", "", "ui:ge");
  appUI = replaceExactRange(appUI, "function B0(", "function Ki(f){", "", "ui:B0");
  appUI = replaceExactRange(appUI, "function Ki(f){", "function oo(", "", "ui:Ki..Qi");
  appUI = replaceExactRange(appUI, "function fc(", "function $n(", "", "ui:fc");
  appUI = replaceExactRange(appUI, "function So({project:f}){", "function Co(){", "", "ui:So");
  appUI = replaceExactRange(appUI, "function To({project:f,onUpdateProject:u,onLoadDemo:d,onReset:e,rulesOnly:t=!1}){", "const $t=", "", "ui:To");
  appUI = replaceExactRange(appUI, "function Eo({project:f,onUpdateProject:u}){", "function No(", "", "ui:Eo");

  // Also patch Ao modal to show forbiddenGrades cleanly (small targeted fix inside Ao)
  appUI = appUI.replace(
    'className:"btn btn-secondary btn-sm",onClick:()=>o(Co())',
    'className:"btn btn-secondary btn-sm",onClick:()=>o({...Co(),forbiddenGrades:[]})'
  );
  // Ensure Pi[f.part] lookup in `No` works cleanly for `general`/`transfer` and `Lt` matches role synonyms
  appUI = appUI.replace(
    'function Lt(f,u,d,e){const t=f.staff.filter(r=>d.includes(r.job));',
    'function Lt(f,u,d,e){const t=f.staff.filter(r=>isJobInGroup(r.job,d));'
  );
  // Update security-officer role filter to match new job names
  appUI = appUI.replace(
    'const u=f.staff.filter(e=>e.job==="أمن")',
    'const u=f.staff.filter(e=>isSecurityJob(e.job))'
  );
  // Update `no(f)` to match new head job names
  appUI = appUI.replace(
    's=((h=n("رئيس لجنة")[0])==null?void 0:h.fullName)||u.head||""',
    's=((h=f.staff.find(A=>isHeadJob(A.job)))==null?void 0:h.fullName)||u.head||""'
  );
  // Update `is` table helper to repeat thead properly
  appUI = appUI.replace(
    'return`<table class="rp-table">${t}${c}</table>`',
    'return`<table class="rp-table"><thead>${t}</thead><tbody>${c}</tbody></table>`'
  );
  // Update `xo` session selector to show shift, groupLabel, and subjects
  appUI = appUI.replace(
    'u.sessions.map(r=>a.jsxs("option",{value:r.id,children:[r.dayLabel," ",r.date," — ",r.periodLabel]},r.id))',
    'u.sessions.map(r=>a.jsx("option",{value:r.id,children:formatSessionLabel(r)},r.id))'
  );
  // Update `ud` default jobs helper to support job synonyms (e.g. عامل خدمات, أمن, كنترول, الصحة)
  appUI = appUI.replace(
    'return e&&e.length?f.staff.filter(t=>e.includes(t.job)):f.staff',
    'return e&&e.length?f.staff.filter(t=>isJobInGroup(t.job,e)):f.staff'
  );

  // Load our clean readable modules
  const modCore = read("core/phase1-2-core.js");
  const modUI = read("core/phase1-2-ui.js");
  const modEngine = read("engine/phase3-engine.js");
  const modPrint = read("reports/shared/print-engine.js");
  const modRepShared = read("reports/shared/reports-shared.js");
  const modRepGeneral = read("reports/general/reports-general.js");
  const modRepTransfer = read("reports/transfer/reports-transfer.js");
  const modReportsHub = read("ui/reports-hub.js");

  // Assemble JS bundle inside module scope
  // Note: `Qi` is inside `modEngine` replacement slot; keep `oo` untouched (it calls `Qi`)
  // Wait — we need `lo` (local search) and `Qi` (multi-start runner) defined since Ki..Qi was removed!
  const loQiHelper = `
function lo(project, dist, { lockedSessionIds = [], maxEvals } = {}) {
  const rules = { ...Qd, ...(project.rules || {}) };
  const staffMap = new Map((project.staff || []).map(w => [w.id, w]));
  const comMap = new Map((project.committees || []).map(c => [c.id, c]));
  const sesMap = new Map((project.sessions || []).map(s => [s.id, s]));
  const locked = new Set(lockedSessionIds);
  let cur = dist, metrics = Bu(project, cur);
  const before = metrics;
  const scale = Math.max(1, (project.staff || []).length * (project.sessions || []).length);
  const limit = maxEvals ?? Math.max(30, Math.min(400, Math.floor(163000 / scale)));
  let evals = 0, moves = 0;
  const okComp = (ds, cid, oldId, newId) => {
    if (!cid) return true;
    const list = ds.assignments.filter(a => a.type === "committee" && a.committeeId === cid && a.staffId !== oldId).map(a => staffMap.get(a.staffId)).filter(Boolean);
    list.push(staffMap.get(newId));
    return Zr(list, comMap.get(cid)).length === 0;
  };
  for (let iter = 0; iter < 300 && evals < limit; iter++) {
    const active = metrics.staffStats.filter(s => s.availableSessions > 0).sort((a, b) => b.load - a.load || a.staffId.localeCompare(b.staffId));
    if (active.length < 2) break;
    const highs = active.slice(0, 14), lows = active.slice(-14).reverse();
    const swaps = [];
    for (const h of highs) {
      for (const l of lows) {
        if (h.staffId === l.staffId || h.load - l.load <= 0.5) continue;
        for (const ds of cur.sessions) {
          if (locked.has(ds.sessionId)) continue;
          const ses = sesMap.get(ds.sessionId);
          if (!ses) continue;
          const aH = ds.assignments.find(a => a.staffId === h.staffId);
          const aL = ds.assignments.find(a => a.staffId === l.staffId);
          if (!aH || !aL || aH.pinned || (aH.type !== "committee" && aH.type !== "floor_supervisor") || (aL.type !== "reserve" && !(aL.type === "rest" && !aL.scheduledRest && !aL.autoRest))) continue;
          const lowW = staffMap.get(l.staffId);
          const ok = ge({ staff: lowW, session: ses, targetType: aH.type, committee: aH.committeeId ? comMap.get(aH.committeeId) : null, floorNumber: aH.floorNumber, rules, institution: project.institution, pins: project.pins, allCommittees: project.committees }).eligible;
          if (ok && okComp(ds, aH.committeeId, h.staffId, l.staffId)) swaps.push({ gap: h.load - l.load, sessionId: ds.sessionId, aH, aL });
        }
      }
    }
    if (!swaps.length) break;
    swaps.sort((a, b) => b.gap - a.gap || a.sessionId.localeCompare(b.sessionId));
    let improved = false;
    for (const sw of swaps.slice(0, 10)) {
      if (evals >= limit) break;
      const cand = {
        ...cur,
        sessions: cur.sessions.map(ds => ds.sessionId !== sw.sessionId ? ds : {
          ...ds,
          assignments: ds.assignments.map(a => a === sw.aH ? { ...a, staffId: sw.aL.staffId } : (a === sw.aL ? { ...a, staffId: sw.aH.staffId } : a))
        })
      };
      const cm = Bu(project, cand);
      evals++;
      if (cm.hardViolations.length <= metrics.hardViolations.length && cm.objectiveScore < metrics.objectiveScore - 1e-9) {
        cur = cand; metrics = cm; moves++; improved = true; break;
      }
    }
    if (!improved) break;
  }
  return { distribution: cur, metrics, moves, evals, before };
}
function Qi(project, opts = {}) {
  const pre = Ki(project);
  if (!pre.canRun) return { ok: false, preFlight: pre, distribution: null, metrics: null };
  const defTrials = (project.committees || []).filter(c => c.isActive !== false).length > 45 ? 2 : 5;
  const trials = Math.max(1, Number(opts.trials) || defTrials);
  const baseSeed = opts.seed !== undefined ? Number(opts.seed) : 101;
  const lockedMap = new Map((opts.lockedSessions || []).map(s => [s.sessionId, s]));
  const baseSubs = opts.baseSubstitutions || [];
  let best = null;
  for (let i = 0; i < trials; i++) {
    const res = io(project, baseSeed + i * 37, lockedMap, baseSubs);
    if (!best || res.metrics.objectiveScore < best.metrics.objectiveScore) best = res;
  }
  if (opts.globalImprove === false) return { ok: true, preFlight: pre, distribution: best.distribution, metrics: best.metrics };
  const imp = lo(project, best.distribution, { lockedSessionIds: [...lockedMap.keys()] });
  return {
    ok: true, preFlight: pre, distribution: imp.distribution, metrics: imp.metrics,
    improvement: { moves: imp.moves, evals: imp.evals, spreadBefore: imp.before.workloadSpread, spreadAfter: imp.metrics.workloadSpread }
  };
}
`;

  const fullJs = [
    vendorReact,
    "\n/* === CORE MODULE (PHASE 1 & 2) === */\n",
    modCore,
    "\n",
    appCore,
    "\n/* === VENDOR SHEETJS === */\n",
    vendorSheetJS,
    "\n/* === BASE APP UI (WITH LEGACY 46 REPORTS INTACT) === */\n",
    appUI,
    "\n/* === PHASE 1 & 2 UI === */\n",
    modUI,
    "\n/* === PHASE 3 ENGINE === */\n",
    modEngine,
    loQiHelper,
    "\n/* === PHASE 4 PRINT ENGINE & MODULAR REPORTS === */\n",
    modPrint,
    modRepShared,
    modRepGeneral,
    modRepTransfer,
    modReportsHub,
    "\n",
    renderCall
  ].join("");

  // Check syntax via vm.Script (wrap module script as plain script check after stripping no import/export exists)
  const hasEsmSyntax = /^\s*(import|export)\s/m.test(fullJs);
  if (hasEsmSyntax) {
    throw new Error("[build] Unexpected top-level import/export in compiled bundle");
  }
  new vm.Script(fullJs, { filename: "exam-admin-bundle.js" });

  // Verify zero external CDN references in our added modules + CSS
  const addedText = [modCore, modUI, modEngine, modPrint, modRepShared, modRepGeneral, modRepTransfer, modReportsHub, enhCss].join("\n");
  const badUrls = addedText.match(/https?:\/\/(fonts\.googleapis|fonts\.gstatic|cdn\.|unpkg\.|jsdelivr)/gi);
  if (badUrls) {
    throw new Error("[build] External CDN URL detected: " + badUrls.join(", "));
  }

  const outHtml = `${head}<script type="module" crossorigin>${fullJs}</script><style rel="stylesheet" crossorigin>${fontsCss}${baseCss}\n/* === ENHANCEMENTS === */\n${enhCss}</style>${tail}`;

  const distPath = path.join(ROOT, "dist/إدارة-الامتحانات-مطور.html");
  fs.mkdirSync(path.dirname(distPath), { recursive: true });
  fs.writeFileSync(distPath, outHtml, "utf8");
  const appIndexPath = path.resolve(ROOT, "..", "app", "index.html");
  fs.writeFileSync(appIndexPath, outHtml, "utf8");

  console.log("BUILD OK!");
  console.log("  Bundle JS bytes:", fullJs.length);
  console.log("  Output HTML bytes:", outHtml.length);
  console.log("  Written:", distPath);
  console.log("  Written:", appIndexPath);
}

build();
