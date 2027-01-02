/* ============================================================================
 * exam-admin/reports/shared/print-engine.js
 * محرك الطباعة الرسمية الموحّد (Offline-First، إطار أحادي نظيف، A4/A3،
 * ترويسة 3 أعمدة، تبديل تعبئة الأسماء/نقاط فارغة، إخفاء التوقيعات، حجم الخط)
 * ============================================================================ */

const PRINT_GLOBAL_STATE = {
  fillNames: true,
  showSigns: true,
  fontSize: "medium", // compact | medium | normal
  paperSize: "A4"     // A4 | A3
};

function setPrintPrefs(prefs) {
  Object.assign(PRINT_GLOBAL_STATE, prefs || {});
}

// إنشاء سياق طباعة فارغ مؤقت (8 أو 10 أو 12 لجنة) دون المساس بالبيانات المحفوظة
function buildBlankPrintContext(project, comCount) {
  const n = Math.max(1, Number(comCount) || 8);
  const maxPerFloor = Math.max(1, Number((project.rules || {}).maxCommitteesPerSupervisor) || 4);
  const committees = Array.from({ length: n }, (_, i) => {
    const num = i + 1;
    const fn = Math.floor(i / maxPerFloor);
    return {
      id: `blank_com_${num}`,
      number: num,
      label: `لجنة ${num}`,
      floorNumber: fn,
      floorLabel: qf(fn),
      place: "",
      seatFrom: "",
      seatTo: "",
      studentCount: 20,
      requiredInvigilators: Number((project.rules || {}).defaultInvigilatorsPerCommittee) || 2,
      muslim: "",
      christian: "",
      merged: "",
      grade: "",
      classLabel: "",
      isActive: true
    };
  });
  const supCount = Math.ceil(n / maxPerFloor);
  const invCount = n * 2;
  const staff = [];
  for (let i = 0; i < invCount; i++) {
    staff.push(na({ id: `blank_inv_${i + 1}`, fullName: "", job: "ملاحظ", role: "invigilator" }, project.part));
  }
  for (let i = 0; i < supCount; i++) {
    staff.push(na({ id: `blank_sup_${i + 1}`, fullName: "", job: "مراقب دور", role: "supervisor" }, project.part));
  }
  for (let i = 0; i < 3; i++) {
    staff.push(na({ id: `blank_res_${i + 1}`, fullName: "", job: "احتياطي", role: "invigilator" }, project.part));
  }
  const sessions = project.sessions && project.sessions.length
    ? project.sessions
    : [{
      id: "blank_ses_1",
      date: "",
      dayLabel: "",
      periodNumber: 1,
      periodLabel: "الفترة الأولى",
      subjects: [],
      startTime: "",
      endTime: "",
      activeCommitteeIds: []
    }];
  const blankProject = {
    ...project,
    committees,
    students: [],
    staff,
    sessions,
    distribution: null
  };
  const ctx = no(blankProject);
  // override countOf so blank sheets show empty cell instead of hardcoded 20
  ctx.countOf = () => "";
  ctx.rangeOf = () => ["", ""];
  ctx.segsOf = () => null;
  return ctx;
}

function fmtNameOrBlank(val, dots = 22) {
  if (!PRINT_GLOBAL_STATE.fillNames) return pf(dots);
  return (val == null || String(val).trim() === "") ? pf(dots) : $(val);
}

function gf(innerHtml, { land = false, cls = "", paper = "" } = {}) {
  const isFramed = cls.includes("framed");
  const corners = isFramed ? '<i class="fc a"></i><i class="fc b"></i><i class="fc c"></i><i class="fc d"></i>' : "";
  const effectivePaper = (paper || PRINT_GLOBAL_STATE.paperSize || "A4").toLowerCase();
  const fontCls = `rp-font-${PRINT_GLOBAL_STATE.fontSize || "medium"}`;
  const hideSignsCls = PRINT_GLOBAL_STATE.showSigns === false ? "rp-hide-signs" : "";
  return `<section class="rp-page ${land ? "land" : ""} ${effectivePaper === "a3" ? "a3" : ""} ${fontCls} ${hideSignsCls} ${cls}">${corners}${innerHtml}</section>`;
}

function Rf(ctx, title, sub = "") {
  const ex = ctx.exam || {};
  if (ex.shiftTag) title = `${title} — ${ex.shiftTag}`;
  const adminTxt = ex.admin
    ? `إدارة ${$(ex.admin.replace(/^إدارة\s*/, "").replace(/\s*التعليمية$/, ""))} التعليمية`
    : `إدارة ${pf(12)} التعليمية`;
  let rightLines, leftLines;
  if (ctx.g) {
    rightLines = [
      ex.directorate ? $(ex.directorate) : `مديرية التربية والتعليم ${pf(8)}`,
      adminTxt,
      ex.sector ? $(ex.sector) : "",
      `لجنة ${ex.committeeName ? $(ex.committeeName) : pf(12)}${ex.committeeNumber ? ` رقم (${$(ex.committeeNumber)})` : ""}`
    ];
    leftLines = [
      ex.certType ? `${$(ex.certType)}${ex.examRound ? ` — ${$(ex.examRound)}` : ""}` : "",
      ex.academicYear ? `العام الدراسي ${$(ex.academicYear)}` : `العام الدراسي ${pf(8)}`,
      [ex.term, ex.answerSystem ? `نظام: ${ex.answerSystem}` : ""].filter(Boolean).map($).join(" | "),
      `تاريخ الطباعة: ${new Date().toLocaleDateString("ar-EG")}`
    ];
  } else {
    rightLines = [
      `محافظة ${ex.governorate ? $(ex.governorate) : pf(10)}`,
      adminTxt,
      `مدرسة ${ex.committeeName ? $(ex.committeeName) : pf(12)}`,
      [ex.eduStage, ex.schoolShift ? `فترة: ${ex.schoolShift}` : ""].filter(Boolean).map($).join(" — ")
    ];
    leftLines = [
      ex.certType ? $(ex.certType) : "",
      ex.academicYear ? `العام الدراسي ${$(ex.academicYear)}` : `العام الدراسي ${pf(8)}`,
      ex.term ? $(ex.term) : "",
      `تاريخ الطباعة: ${new Date().toLocaleDateString("ar-EG")}`
    ];
  }
  const logoHtml = ex.logoUrl
    ? `<img class="rp-logo-img" src="${$(ex.logoUrl)}" alt="شعار" />`
    : `<div class="rp-logo-seal">${ctx.g ? "لجنة سير" : "كنترول"}</div>`;
  const titleStr = String(title || "");
  const titleLen = titleStr.length;
  const titleSizeCls = titleLen > 48 ? "rp-title-xlong" : (titleLen > 34 ? "rp-title-long" : "");
  return `<div class="rp-hdr">
    <div class="rp-hdr-r">${rightLines.filter(Boolean).map(l => `<div>${l}</div>`).join("")}</div>
    <div class="rp-hdr-c">${logoHtml}<div class="rp-title ${titleSizeCls}">${$(titleStr)}</div>${sub ? `<div class="rp-sub">${sub}</div>` : ""}</div>
    <div class="rp-hdr-l">${leftLines.filter(Boolean).map(l => `<div>${l}</div>`).join("")}</div>
  </div>`;
}

function _r(pairs, { top = 14 } = {}) {
  if (PRINT_GLOBAL_STATE.showSigns === false) return "";
  return `<div class="rp-signs rp-sign-keep" style="margin-top:${top}px">${pairs.map(([lbl, name]) => `<div><b>${$(lbl)}</b><div class="nm">${fmtNameOrBlank(name, 22)}</div></div>`).join("")}</div>`;
}

function getBatchPackIds(part, packId) {
  if (packId === "pre-exam") {
    return part === "general"
      ? ["impediments-combo", "committee-opening-pack", "premises-readiness", "work-start-clearance", "inclusion-roster", "guide-board", "security-letter", "health-letter", "ops-room-letter"]
      : ["impediments-combo", "committee-opening-pack", "inclusion-roster", "specialized-committees", "guide-board", "committee-croquis"];
  }
  if (packId === "exam-day") {
    return part === "general"
      ? ["daily-dist-enhanced", "absence-card-4up", "open-envelope-v2", "seal-answer-envelope", "booklet-log-v2", "daily-ops-stats"]
      : ["daily-dist-enhanced", "absence-card-4up", "open-envelope-v2", "booklet-log-v2", "daily-ops-stats"];
  }
  if (packId === "inspection") {
    return part === "general"
      ? ["daily-dist-enhanced", "fairness-transparency", "personal-card-4up", "att-job-grouped", "incident-pack", "gate-visitors-log", "rewards-workdays"]
      : ["daily-dist-enhanced", "fairness-transparency", "personal-card-4up", "att-job-grouped", "incident-pack", "committee-croquis"];
  }
  return [];
}

function computeRewardsRows(ctx) {
  const prepDefault = ctx.g ? 1 : 0;
  return ctx.staff.map((w, idx) => {
    const prep = w.prepDays !== "" && w.prepDays != null ? Math.max(0, Number(w.prepDays) || 0) : prepDefault;
    let examDays = 0;
    if (w.workDays !== "" && w.workDays != null) {
      examDays = Math.max(0, Number(w.workDays) || 0);
    } else if (ctx.p.distribution) {
      const worked = new Set();
      ctx.p.distribution.sessions.forEach(ds => {
        const ses = ctx.sessions.find(s => s.id === ds.sessionId);
        const asg = ds.assignments.find(a => a.staffId === w.id);
        if (ses && asg && (asg.type === "committee" || asg.type === "floor_supervisor" || asg.type === "reserve")) {
          worked.add(ses.date);
        }
      });
      examDays = worked.size || ctx.dates.length;
    } else {
      examDays = ctx.dates.length;
    }
    const absent = Math.max(0, Number(w.absentDays) || 0);
    const net = Math.max(0, prep + examDays - absent);
    return {
      idx: idx + 1,
      fullName: w.fullName,
      nationalId: w.nationalId || "",
      empCode: w.empCode || "",
      gradeRank: w.gradeRank || w.jobTitle || "",
      job: w.job || "",
      homeSchool: w.homeSchool || "",
      prep,
      examDays,
      absent,
      net
    };
  });
}

function exportRewardsExcel(ctx) {
  const rows = computeRewardsRows(ctx);
  const hdr = ["م", "الاسم", "الرقم القومي", "كود الموظف", "الدرجة الوظيفية / الكادر", "العمل المسند", "المدرسة الأصلية", "أيام التحضير", "أيام الامتحان الفعلية", "أيام الغياب", "صافي الأيام المستحقة"];
  const data = rows.map(r => [r.idx, r.fullName, r.nationalId, r.empCode, r.gradeRank, r.job, r.homeSchool, r.prep, r.examDays, r.absent, r.net]);
  Zd(lt("استحقاق المكافآت", hdr, data, [5, 32, 18, 12, 18, 16, 26, 12, 16, 12, 16]), "كشف-أيام-العمل-والمكافآت.xlsx");
}

function renderCroquisForCommittee(ctx, com) {
  const list = ctx.byCom.get(com.id) || [];
  const segs = ctx.segsOf(com);
  const [fSeat, tSeat] = ctx.rangeOf(com);
  let desks = [];
  if (segs && list.length) {
    const byG = new Map();
    list.forEach(s => {
      const g = s.grade || "غير محدد";
      if (!byG.has(g)) byG.set(g, []);
      byG.get(g).push(s);
    });
    const groups = [...byG.values()];
    const maxLen = Math.max(...groups.map(arr => arr.length));
    for (let i = 0; i < maxLen; i++) {
      desks.push({ idx: i + 1, pair: groups.map(arr => arr[i]).filter(Boolean) });
    }
  } else {
    desks = list.map((s, i) => ({ idx: i + 1, pair: [s] }));
  }
  const colsCount = desks.length <= 12 ? 3 : 4;
  const desksHtml = desks.length
    ? desks.map(d => {
      if (d.pair.length > 1) {
        return `<div class="croquis-desk mixed">
          <div class="d-idx">مقعد ${d.idx} (مشترك)</div>
          <div class="d-pair">${d.pair.map(s => `<div><div style="font-size:9px;color:#1d4ed8">${$(s.grade || "")}</div><div class="d-seat">${$(s.seat)}</div><div class="d-name">${fmtNameOrBlank(s.name, 8)}</div></div>`).join("")}</div>
        </div>`;
      }
      const s = d.pair[0];
      const incl = isMergedStudent(s);
      return `<div class="croquis-desk ${incl ? "incl" : ""}">
        <div class="d-idx">مقعد ${d.idx}${incl ? " • دمج" : ""}</div>
        <div class="d-seat">${$(s.seat)}</div>
        <div class="d-name">${fmtNameOrBlank(s.name, 10)}</div>
      </div>`;
    }).join("")
    : Array.from({ length: Math.min(20, Math.max(8, ctx.countOf(com) || 12)) }, (_, i) => `<div class="croquis-desk"><div class="d-idx">مقعد ${i + 1}</div><div class="d-seat">${pf(5)}</div><div class="d-name">${pf(10)}</div></div>`).join("");

  return gf(`${Rf(ctx, `كروكي اللجنة ودليل توزيع المقاعد — لجنة (${com.number})`, `${com.place ? `${$(com.place)} | ` : ""}${qf(com.floorNumber)} | نطاق الجلوس: ${$(fSeat)} إلى ${$(tSeat)} | العدد: ${ctx.countOf(com)}`)}
    ${segs ? `<div class="rp-note">لجنة ممزوجة (صفّان داخل نفس اللجنة): ${segs.map(sg => `<b>${$(sg.grade)}</b> (${sg.from}–${sg.to} / ${sg.count})`).join("  +  ")}</div>` : ""}
    <div class="croquis-board">السبورة / مكان جلوس الملاحظين</div>
    <div class="croquis-grid" style="grid-template-columns:repeat(${colsCount},1fr)">${desksHtml}</div>
    <div class="rp-info">إجمالي المقاعد: <b>${desks.length || ctx.countOf(com)}</b> — دمج: <b>${list.filter(isMergedStudent).length || (Number(com.merged) || 0)}</b> — مسيحي: <b>${list.filter(s => wf.normReligion(s.religion) === "مسيحي").length || (Number(com.christian) || 0)}</b></div>
    ${Df(ctx)}`);
}
