/* ============================================================================
 * exam-admin/core/phase1-2-ui.js
 * واجهات المراحل 1 و 2:
 *  - S7: بيانات الترويسة والإعدادات (مفصولة تمامًا بين العام والنقل)
 *  - A7: جدول الامتحان مع تحديد اللجان النشطة لكل فترة (activeCommitteeIds)
 *  - D7: اللجان (قفل تعديل نطاقات الجلوس في العام إلا بتفعيل التعديل اليدوي)
 *  - P7: بناء اللجان في النقل مع خيارات فصل الدمج (inclSep, inclCap) وتخصيص السعات (ov)
 *  - U7: العاملون مع الحقول الجديدة (gender, gradeRank, conflictSigned, prepDays, forbiddenGrades)
 *  - R7, _7, I7, M7: المستوردات والمصدّرات المتوافقة
 * ============================================================================ */

function parseStudentsWorkbook(wb, opts = {}) {
  const allSheets = !!opts.allSheets;
  const defaultGrade = String(opts.defaultGrade || "").trim();
  const warnings = [];
  const candidates = [];
  for (const name of (wb.SheetNames || [])) {
    const rows = Vi(wb.Sheets[name]);
    const hi = Gi(rows, [/اسم/]);
    if (hi >= 0 && rows.length - hi > 1) {
      candidates.push({ rows, hi, sheet: name });
    }
  }
  if (!candidates.length) {
    throw new Error("لم أجد عمود «الاسم» في أي ورقة. اجعل الصف الأول عناوين الأعمدة (الاسم، رقم الجلوس، ...).");
  }
  const chosen = allSheets
    ? candidates
    : [candidates.reduce((a, b) => (b.rows.length > a.rows.length ? b : a))];
  const useSheetAsGrade = chosen.length > 1 || !!opts.useSheetNameAsGrade;

  const students = [];
  let noSeat = 0;
  let anyHasSeat = false;
  const sheetsUsed = [];

  chosen.forEach(sh => {
    const hdr = sh.rows[sh.hi];
    const used = new Set();
    const findCol = pats => { const idx = Ji(hdr, pats, used); if (idx >= 0) used.add(idx); return idx; };
    const cName = findCol([/^(ال)?اسم( ال?طالب)?$/, /اسم/]);
    const cSeat = findCol([/جلوس/, /^seat$/]);
    const cGrade = findCol([/^(ال)?صف( الدراسي)?$/, /مرحله/, /^صف/]);
    const cCls = findCol([/^(ال)?فصل$/, /شعبه/, /^فصل/]);
    const cRel = findCol([/ديان/]);
    const cGen = findCol([/^(ال)?نوع$/, /جنس/]);
    const cCom = findCol([/لجن/]);
    const cNid = findCol([/قومي/]);
    const cIncl = findCol([/دمج/]);
    const cInclType = findCol([/نوع.*دمج/, /اعاقه|إعاقة/]);
    const cInclDec = findCol([/قرار.*دمج/, /رقم.*قرار/]);
    const cCat = findCol([/ف[ءئ]ه|قيد|منازل|خدمات/]);
    const cLang2 = findCol([/لغ[هة].*ثان/, /الماني|فرنسي/]);
    const cComp = findCol([/مرافق/]);
    if (cSeat >= 0) anyHasSeat = true;

    let addedHere = 0;
    sh.rows.slice(sh.hi + 1).forEach((row, idx) => {
      const name = lf(row[cName]);
      if (!name) {
        if (row.some(x => lf(x))) warnings.push(`ورقة «${sh.sheet}» صف ${sh.hi + idx + 2}: بلا اسم فتم تخطيه.`);
        return;
      }
      const seat = cSeat >= 0 ? wf.seatText(row[cSeat]) : "";
      if (!seat) noSeat += 1;
      const rawIncl = cIncl >= 0 ? lf(row[cIncl]) : "";
      const parsedIncl = wf.parseIncl(rawIncl);
      const isIncl = !!parsedIncl;
      const rawGrade = cGrade >= 0 ? lf(row[cGrade]) : "";
      const resolvedGrade = rawGrade || defaultGrade || (useSheetAsGrade && !/^sheet\s*\d+$/i.test(sh.sheet) && !/^ورقة\s*\d+$/i.test(sh.sheet) ? sh.sheet.trim() : "");
      students.push(normalizeStudentRecord({
        id: $u("s"),
        name: name.replace(/\s+/g, " "),
        seat,
        grade: resolvedGrade,
        cls: cCls >= 0 ? lf(row[cCls]) : "",
        religion: cRel >= 0 ? (wf.normReligion(row[cRel]) || lf(row[cRel])) : "",
        gender: cGen >= 0 ? (wf.normGender(row[cGen]) || "") : "",
        nid: cNid >= 0 ? lf(row[cNid]) : "",
        merged: isIncl,
        incl: parsedIncl,
        inclType: cInclType >= 0 ? lf(row[cInclType]) : "",
        inclDecisionNo: cInclDec >= 0 ? lf(row[cInclDec]) : "",
        cat: cCat >= 0 ? (wf.normCat(row[cCat]) || lf(row[cCat])) : "",
        lang2: cLang2 >= 0 ? (wf.normLang2(row[cLang2]) || lf(row[cLang2])) : "",
        companionName: cComp >= 0 ? lf(row[cComp]) : "",
        comHint: cCom >= 0 ? lf(row[cCom]) : ""
      }));
      addedHere++;
    });
    if (addedHere > 0) sheetsUsed.push({ name: sh.sheet, count: addedHere });
  });

  const dups = wf.findDupSeats(students);
  if (dups.length) {
    warnings.push(`أرقام جلوس مكررة (${dups.length}): ${dups.slice(0, 6).map(x => x.seat).join("، ")}${dups.length > 6 ? " …" : ""}`);
  }
  return {
    students,
    warnings,
    noSeat,
    hasSeat: anyHasSeat,
    sheet: sheetsUsed.map(x => x.name).join("، ") || chosen[0].sheet,
    sheetsUsed
  };
}

async function R7(file, opts = {}) {
  const wb = await $0(file);
  return parseStudentsWorkbook(wb, opts);
}

function parseFloorVal(raw) {
  const s = ve(raw);
  if (!s) return "";
  if (/ارض/.test(s)) return 0;
  if (/اول/.test(s)) return 1;
  if (/ثان/.test(s)) return 2;
  if (/ثالث/.test(s)) return 3;
  if (/رابع/.test(s)) return 4;
  if (/خامس/.test(s)) return 5;
  const n = Number(s.replace(/[^\d]/g, ""));
  return Number.isFinite(n) && /\d/.test(s) ? n : "";
}

function parseDateList(raw) {
  const txt = lf(raw);
  if (!txt) return [];
  return [...new Set(txt.split(/[،,;؛|\n]+/).map(x => ts(x.trim())).filter(Boolean))];
}

function parseForbComIds(raw, committees) {
  const txt = lf(raw);
  if (!txt || !Array.isArray(committees) || !committees.length) return [];
  const tokens = txt.split(/[،,;؛|\n]+/).map(x => x.trim()).filter(Boolean);
  const ids = [];
  tokens.forEach(tok => {
    const numOnly = tok.replace(/[^\d]/g, "");
    const fTok = wf.fold(tok);
    const hit = committees.find(c =>
      (numOnly && String(c.number) === numOnly) ||
      wf.fold(c.label || "") === fTok ||
      c.id === tok
    );
    if (hit && !ids.includes(hit.id)) ids.push(hit.id);
  });
  return ids;
}

async function _7(file, part, committees = []) {
  const wb = await $0(file);
  const warnings = [];
  let best = null;
  for (const name of wb.SheetNames) {
    const rows = Vi(wb.Sheets[name]);
    const hi = Gi(rows, [/اسم/]);
    if (hi >= 0 && rows.length - hi > 1 && (!best || rows.length > best.rows.length)) {
      best = { rows, hi };
    }
  }
  if (!best) throw new Error("لم أجد عمود «الاسم». اجعل الصف الأول عناوين الأعمدة.");
  const hdr = best.rows[best.hi];
  const used = new Set();
  const findCol = pats => { const idx = Ji(hdr, pats, used); if (idx >= 0) used.add(idx); return idx; };
  const cols = {
    name: findCol([/^(ال)?اسم/]),
    job: findCol([/عمل.*لجن/, /^(ال)?صفه/, /^(ال)?دور$/, /الوظيفه المكلف/]),
    title: findCol([/^(ال)?وظيفه$/, /وظيف/]),
    subject: findCol([/تخصص/, /ماده/]),
    school: findCol([/مدرسه.*اصل/, /محل.*اصل/, /^(ال)?مدرسه/, /جهه.*عمل/]),
    admin: findCol([/اداره.*اصل/]),
    nid: findCol([/قومي/]),
    phone: findCol([/تليفون|هاتف|موبايل|محمول/]),
    code: findCol([/كود/]),
    kind: findCol([/نوع.*ندب|^ندب$|انتداب/]),
    days: findCol([/ايام.*عمل|^ايام$/]),
    prepDays: findCol([/تحضير|تسليم/]),
    absentDays: findCol([/^ايام.*غياب$|^غياب$/]),
    level: findCol([/مستوي|مستوى/]),
    gender: findCol([/^(ال)?نوع$/, /جنس/]),
    gradeRank: findCol([/درج[هة]|كادر|ماليه/]),
    conflictSigned: findCol([/موانع|اقرار/]),
    approved: findCol([/حضور.*معتمد|^معتمد$/]),
    classes: findCol([/صلة|قرابه|فصول/]),
    forbGrades: findCol([/صفوف.*ممنوع|ممنوع.*صف/]),
    groundFloorOnly: findCol([/دور.*ارض|ارض[يی].*فقط/]),
    fullExcuse: findCol([/عذر.*كلي|مستبعد/]),
    excuseReason: findCol([/سبب.*عذر/]),
    unavailableDates: findCol([/غير.*متاح|اجاز[هة]|ايام.*استبعاد/]),
    restDates: findCol([/راح[هة].*مقرر|ايام.*راح[هة]/]),
    workFrom: findCol([/بداي[هة].*عمل|من.*تاريخ/]),
    workTo: findCol([/نهاي[هة].*عمل|الي.*تاريخ|إلى.*تاريخ/]),
    fixedFloor: findCol([/تثبيت.*دور|الدور.*المثبت/]),
    forbComs: findCol([/لجان.*محظور|محظور.*لجن/]),
    notes: findCol([/ملاحظات/])
  };
  const presentCols = new Set(Object.entries(cols).filter(([, idx]) => idx >= 0).map(([k]) => k));
  const isYes = raw => /^(نعم|yes|y|1|true|تم|موقع|✓|x)$/i.test(ve(raw));
  const isNo = raw => /^(لا|no|n|0|false)$/i.test(ve(raw));
  const staff = [];
  best.rows.slice(best.hi + 1).forEach(row => {
    const fullName = lf(row[cols.name]);
    if (!fullName) return;
    const rawJob = cols.job >= 0 ? lf(row[cols.job]) : "";
    const job = Li(rawJob, part) || "ملاحظ";
    if (!rawJob) warnings.push(`«${fullName}»: لا يوجد عمل باللجنة، سُجّل «ملاحظ».`);
    const delTxt = cols.kind >= 0 ? lf(row[cols.kind]) : "";
    const lvlTxt = cols.level >= 0 ? ve(row[cols.level]) : "";
    const genTxt = cols.gender >= 0 ? wf.normGender(row[cols.gender]) : "";
    const nidTxt = cols.nid >= 0 ? lf(row[cols.nid]) : "";
    const autoGen = genTxt || wf.genderFromNid(nidTxt) || "";
    staff.push(na({
      id: $u("st"),
      fullName: fullName.replace(/\s+/g, " "),
      job,
      role: ct(job),
      jobTitle: cols.title >= 0 ? lf(row[cols.title]) : "",
      subject: cols.subject >= 0 ? lf(row[cols.subject]) : "",
      homeSchool: cols.school >= 0 ? lf(row[cols.school]) : "",
      originAdmin: cols.admin >= 0 ? lf(row[cols.admin]) : "",
      nationalId: nidTxt,
      phone: cols.phone >= 0 ? lf(row[cols.phone]) : "",
      empCode: cols.code >= 0 ? lf(row[cols.code]) : "",
      delegation: delTxt || (part === "general" ? "منتدب" : ""),
      delegationType: (/محلي/.test(delTxt) || part === "transfer") ? "internal" : "external",
      gender: autoGen,
      gradeRank: cols.gradeRank >= 0 ? lf(row[cols.gradeRank]) : "",
      conflictSigned: cols.conflictSigned >= 0 ? isYes(row[cols.conflictSigned]) : false,
      approved: cols.approved >= 0 ? !isNo(row[cols.approved]) : true,
      prepDays: cols.prepDays >= 0 ? lf(row[cols.prepDays]) : "",
      workDays: cols.days >= 0 ? row[cols.days] : "",
      absentDays: cols.absentDays >= 0 ? lf(row[cols.absentDays]) : "",
      level: /قوي|ممتاز/.test(lvlTxt) ? "strong" : (/مرافق|يحتاج|ضعيف/.test(lvlTxt) ? "needs_companion" : "suitable"),
      conflictClasses: cols.classes >= 0 ? lf(row[cols.classes]).split(/[،,;؛]+/).map(x => x.trim()).filter(Boolean) : [],
      forbiddenGrades: cols.forbGrades >= 0 ? lf(row[cols.forbGrades]).split(/[،,;؛]+/).map(x => x.trim()).filter(Boolean) : [],
      groundFloorOnly: cols.groundFloorOnly >= 0 ? isYes(row[cols.groundFloorOnly]) : false,
      fullExcuse: cols.fullExcuse >= 0 ? isYes(row[cols.fullExcuse]) : false,
      excuseReason: cols.excuseReason >= 0 ? lf(row[cols.excuseReason]) : "",
      unavailableDates: cols.unavailableDates >= 0 ? parseDateList(row[cols.unavailableDates]) : [],
      restDates: cols.restDates >= 0 ? parseDateList(row[cols.restDates]) : [],
      workFrom: cols.workFrom >= 0 ? (ts(lf(row[cols.workFrom])) || "") : "",
      workTo: cols.workTo >= 0 ? (ts(lf(row[cols.workTo])) || "") : "",
      fixedFloor: cols.fixedFloor >= 0 ? parseFloorVal(row[cols.fixedFloor]) : "",
      forbiddenCommitteeIds: cols.forbComs >= 0 ? parseForbComIds(row[cols.forbComs], committees) : [],
      notes: cols.notes >= 0 ? lf(row[cols.notes]) : ""
    }, part));
  });
  if (!staff.length) throw new Error("لا توجد أسماء تحت عمود الاسم.");
  return { staff, warnings, presentCols };
}

function I7(part) {
  const isGen = part === "general";
  const cols = isGen
    ? ["الاسم", "النوع", "الدرجة الوظيفية", "الوظيفة", "العمل باللجنة", "التخصص", "المدرسة الأصلية", "الإدارة الأصلية", "الرقم القومي", "رقم التليفون", "كود الموظف", "نوع الندب", "أيام التحضير", "توقيع الموانع", "المستوى", "دور أرضي فقط", "عذر كلي / مستبعد", "سبب العذر", "أيام غير متاح (إجازة)", "أيام الراحة المقررة", "ملاحظات"]
    : ["الاسم", "النوع", "الدرجة الوظيفية", "الوظيفة", "العمل باللجنة", "التخصص", "الرقم القومي", "رقم التليفون", "صفوف ممنوعة", "توقيع الموانع", "المستوى", "دور أرضي فقط", "عذر كلي / مستبعد", "سبب العذر", "أيام غير متاح (إجازة)", "أيام الراحة المقررة", "ملاحظات"];
  const sample = isGen
    ? [["اسم العامل رباعيًا", "ذكر", "معلم أول أ", "معلم", "ملاحظ", "رياضيات", "مدرسة كذا", "إدارة كذا", "", "", "", "منتدب", "1", "نعم", "مناسب", "لا", "لا", "", "", "", ""]]
    : [["اسم العامل رباعيًا", "أنثى", "معلم أول", "معلم", "ملاحظ", "رياضيات", "", "", "", "نعم", "مناسب", "لا", "لا", "", "", "", ""]];
  Zd(lt("العاملون", cols, sample, cols.map((_, i) => i === 0 ? 32 : 16)), "قالب-العاملين.xlsx");
}

function M7(project) {
  const isGen = project.part === "general";
  const comMap = new Map((project.committees || []).map(c => [c.id, c]));
  const lvlLabel = lv => lv === "strong" ? "قوي" : (lv === "needs_companion" ? "يحتاج مرافقاً قوياً" : "مناسب");
  const constraintHdr = [
    "المستوى",
    "دور أرضي فقط",
    "عذر كلي / مستبعد",
    "سبب العذر",
    "أيام غير متاح (إجازة)",
    "أيام الراحة المقررة",
    "بداية العمل",
    "نهاية العمل",
    "تثبيت الدور",
    "لجان محظورة",
    "فصول الصلة",
    "ملاحظات"
  ];
  const hdr = isGen
    ? ["م", "الاسم", "النوع", "الدرجة الوظيفية", "الوظيفة", "العمل باللجنة", "التخصص", "المدرسة الأصلية", "الإدارة الأصلية", "الرقم القومي", "رقم التليفون", "كود الموظف", "نوع الندب", "أيام التحضير", "أيام العمل", "أيام الغياب", "إقرار الموانع", "حضور معتمد", ...constraintHdr]
    : ["م", "الاسم", "النوع", "الدرجة الوظيفية", "الوظيفة", "العمل باللجنة", "التخصص", "الرقم القومي", "رقم التليفون", "الصفوف الممنوعة", "أيام العمل", "أيام الغياب", "إقرار الموانع", "حضور معتمد", ...constraintHdr];
  const constraintRow = w => [
    lvlLabel(w.level),
    w.groundFloorOnly ? "نعم" : "لا",
    w.fullExcuse ? "نعم" : "لا",
    w.excuseReason || "",
    (w.unavailableDates || []).join("، "),
    (w.restDates || []).join("، "),
    w.workFrom || "",
    w.workTo || "",
    w.fixedFloor !== "" && w.fixedFloor != null ? qf(w.fixedFloor) : "",
    (w.forbiddenCommitteeIds || []).map(id => {
      const c = comMap.get(id);
      return c ? String(c.number) : id;
    }).join("، "),
    (w.conflictClasses || []).join("، "),
    w.notes || ""
  ];
  const rows = project.staff.map((w, i) => isGen
    ? [i + 1, w.fullName, w.gender || "", w.gradeRank || "", w.jobTitle, w.job, w.subject, w.homeSchool, w.originAdmin, w.nationalId, w.phone, w.empCode, w.delegation, w.prepDays || "", w.workDays, w.absentDays || "", w.conflictSigned ? "نعم" : "لا", w.approved === false ? "لا" : "نعم", ...constraintRow(w)]
    : [i + 1, w.fullName, w.gender || "", w.gradeRank || "", w.jobTitle, w.job, w.subject, w.nationalId, w.phone, (w.forbiddenGrades || []).join("، "), w.workDays, w.absentDays || "", w.conflictSigned ? "نعم" : "لا", w.approved === false ? "لا" : "نعم", ...constraintRow(w)]
  );
  Zd(lt("العاملون", hdr, rows, hdr.map((_, i) => i === 1 ? 34 : 16)), "العاملون.xlsx");
}

function S7({ project, update }) {
  const ex = project.exam;
  const isGen = project.part === "general";
  const set = key => val => update({ ...project, exam: { ...ex, [key]: val } });
  const field = (label, key, props = {}) => a.jsx(g7, { label, value: ex[key], onChange: set(key), ...props });

  return a.jsxs("div", {
    children: [
      a.jsxs("div", {
        className: "card",
        children: [
          a.jsxs("div", {
            className: "card-header",
            children: [
              a.jsxs("h2", {
                className: "card-title",
                children: [
                  a.jsx(W0, { size: 18 }), " ",
                  isGen ? "بيانات لجنة سير الامتحان العام (الترويسة الرسمية)" : "بيانات المدرسة وامتحانات النقل (الترويسة الرسمية)"
                ]
              }),
              a.jsx("span", {
                className: `mode-pill mode-${project.part}`,
                children: isGen ? "وضع: الامتحانات العامة" : "وضع: امتحانات النقل"
              })
            ]
          }),
          a.jsx("div", {
            className: "grid-3",
            children: isGen ? a.jsxs(a.Fragment, {
              children: [
                field("اسم المديرية", "directorate", { placeholder: "مديرية التربية والتعليم بـ…" }),
                field("اسم الإدارة التعليمية", "admin", { placeholder: "مثال: أجا" }),
                field("القطاع / لجنة النظام والمراقبة (الكنترول)", "sector", { placeholder: "مثال: كنترول قطاع المنصورة" }),
                field("اسم لجنة السير (المقر)", "committeeName"),
                field("رقم لجنة السير", "committeeNumber"),
                field("مركز توزيع الأسئلة", "questionCenter", { placeholder: "اسم مركز التوزيع التابع له" }),
                field("الشهادة", "certType", { placeholder: "الشهادة الإعدادية / الثانوية العامة" }),
                a.jsx(lu, {
                  label: "الدور",
                  children: a.jsxs("select", {
                    className: "select",
                    value: ex.examRound || "الدور الأول",
                    onChange: e => set("examRound")(e.target.value),
                    children: [
                      a.jsx("option", { value: "الدور الأول", children: "الدور الأول" }),
                      a.jsx("option", { value: "الدور الثاني", children: "الدور الثاني" })
                    ]
                  })
                }),
                field("العام الدراسي", "academicYear", { placeholder: "2026 / 2027" }),
                field("الفصل الدراسي", "term", { placeholder: "الفصل الدراسي الأول" }),
                a.jsx(lu, {
                  label: "نظام الإجابة",
                  children: a.jsxs("select", {
                    className: "select",
                    value: ex.answerSystem || "بوكليت",
                    onChange: e => set("answerSystem")(e.target.value),
                    children: [
                      a.jsx("option", { value: "بوكليت", children: "بوكليت" }),
                      a.jsx("option", { value: "بابل شيت", children: "بابل شيت" }),
                      a.jsx("option", { value: "تقليدي", children: "تقليدي (كراسة إجابة)" })
                    ]
                  })
                }),
                field("رئيس اللجنة", "head"),
                field("المراقب الأول", "firstSupervisor"),
                field("سكرتير اللجنة", "secretary"),
                field("عضو الشؤون القانونية", "legalMember"),
                field("العضو التكنولوجي", "techMember"),
                field("الموجه المقيم", "residentSupervisor"),
                field("رئيس الكنترول / لجنة الإدارة", "controlHead")
              ]
            }) : a.jsxs(a.Fragment, {
              children: [
                field("المحافظة", "governorate"),
                field("الإدارة التعليمية", "admin"),
                field("اسم المدرسة", "committeeName"),
                a.jsx(lu, {
                  label: "المرحلة التعليمية",
                  children: a.jsxs("select", {
                    className: "select",
                    value: ex.eduStage || "",
                    onChange: e => set("eduStage")(e.target.value),
                    children: [
                      a.jsx("option", { value: "", children: "— اختر المرحلة —" }),
                      a.jsx("option", { value: "المرحلة الابتدائية", children: "المرحلة الابتدائية" }),
                      a.jsx("option", { value: "المرحلة الإعدادية", children: "المرحلة الإعدادية" }),
                      a.jsx("option", { value: "المرحلة الثانوية", children: "المرحلة الثانوية" }),
                      a.jsx("option", { value: "التعليم الفني", children: "التعليم الفني" })
                    ]
                  })
                }),
                a.jsx(lu, {
                  label: "الفترة الدراسية",
                  children: a.jsxs("select", {
                    className: "select",
                    value: ex.schoolShift || "صباحي",
                    onChange: e => set("schoolShift")(e.target.value),
                    children: [
                      a.jsx("option", { value: "صباحي", children: "صباحي" }),
                      a.jsx("option", { value: "مسائي", children: "مسائي" })
                    ]
                  })
                }),
                field("العام الدراسي", "academicYear", { placeholder: "2026 / 2027" }),
                field("الفصل الدراسي", "term", { placeholder: "الفصل الدراسي الأول" }),
                field("اسم الامتحان", "certType", { placeholder: "امتحانات نهاية الفصل الدراسي" }),
                field("الصفوف المشمولة", "grades", { placeholder: "الأول والثاني الإعدادي" }),
                field("مدير المدرسة (رئيس اللجنة)", "head"),
                field("وكيل المدرسة (المراقب الأول)", "firstSupervisor"),
                field("رئيس الكنترول المدرسي", "controlHead")
              ]
            })
          })
        ]
      }),
      a.jsxs("div", {
        className: "card",
        children: [
          a.jsx("div", {
            className: "card-header",
            children: a.jsx("h2", { className: "card-title", children: "إعدادات المطبوعات والمواعيد" })
          }),
          a.jsxs("div", {
            className: "grid-3",
            children: [
              isGen && field("جهة الأمن (المخاطَب في الخطاب)", "securityAuthority"),
              isGen && field("جهة الصحة (المخاطَب في الخطاب)", "healthAuthority"),
              isGen && field("جهة غرفة العمليات", "opsRoomAuthority"),
              isGen && field("تاريخ خطاب تأمين اللجنة", "securityLetterDate", { type: "date" }),
              field("دقائق دخول الطلاب قبل البداية", "studentsEntryMin", { type: "number", min: 0 }),
              field(isGen ? "دقائق توزيع البوكليت قبل البداية" : "دقائق توزيع الأسئلة قبل البداية", "bookletMin", { type: "number", min: 0 }),
              field("تاريخ بدء العمل (إن اختلف عن أول امتحان)", "startDate", { type: "date" }),
              field("تاريخ انتهاء العمل (إن اختلف عن آخر امتحان)", "endDate", { type: "date" })
            ]
          }),
          a.jsx("div", {
            className: "hint",
            style: { marginTop: 8 },
            children: isGen
              ? "تظهر هذه البيانات في ترويسة كل نموذج وخطابات الأمن والصحة وغرفة العمليات. الحقول الفارغة تُطبع نقاطًا للتعبئة اليدوية."
              : "تظهر بيانات المدرسة والمرحلة والفترة الدراسية في ترويسة كافة نماذج النقل. الحقول الخاصة بالندب والشرطة والصحة ومركز الأسئلة مخفية تلقائيًا في وضع النقل."
          })
        ]
      })
    ]
  });
}

function A7({ project, update }) {
  const [pasteTxt, setPasteTxt] = P.useState("");
  const [showPaste, setShowPaste] = P.useState(false);
  const [showClone, setShowClone] = P.useState(false);
  const [cloneShift, setCloneShift] = P.useState("مسائي");
  const [cloneGroup, setCloneGroup] = P.useState("منازل");
  const [cloneStart, setCloneStart] = P.useState("13:00");
  const [cloneEnd, setCloneEnd] = P.useState("15:00");
  const [tagSourceMorning, setTagSourceMorning] = P.useState(true);
  const [shiftFilter, setShiftFilter] = P.useState("all");
  const [groupFilter, setGroupFilter] = P.useState("all");
  const [openGradesId, setOpenGradesId] = P.useState("");
  const [openComId, setOpenComId] = P.useState("");
  const isTransfer = project.part === "transfer";
  const allGrades = [...new Set(project.students.map(s => s.grade).filter(Boolean))].sort(wf.cmpCls);
  const activeCommittees = project.committees.filter(c => c.isActive !== false).sort((a, b) => Number(a.number) - Number(b.number));
  const sessions = project.sessions;

  const setSessions = list => update({ ...project, sessions: list, distribution: null });
  const patchSes = (id, patch) => setSessions(sessions.map(s => {
    if (s.id !== id) return s;
    const next = { ...s, ...patch };
    if (patch.date !== undefined) next.dayLabel = nt(patch.date);
    if (patch.periodNumber !== undefined) {
      next.periodNumber = Number(patch.periodNumber) || 1;
      next.periodLabel = `الفترة ${Tr(next.periodNumber)}`;
    }
    return patch.gradeRows !== undefined ? i7(next) : next;
  }));

  const toggleCom = (ses, comId) => {
    const cur = Array.isArray(ses.activeCommitteeIds) ? ses.activeCommitteeIds : [];
    let base = cur.length ? [...cur] : activeCommittees.map(c => c.id);
    if (base.includes(comId)) base = base.filter(id => id !== comId);
    else base.push(comId);
    if (base.length === activeCommittees.length) base = []; // كل اللجان = افتراضي فارغ
    patchSes(ses.id, { activeCommitteeIds: base });
  };

  const setSpecialComs = (ses, pred) => {
    const ids = activeCommittees.filter(pred).map(c => c.id);
    if (!ids.length) {
      window.alert("لم يُعثر على لجان مطابقة لهذا التصنيف. تأكد من بيانات الطلاب أو اختر اللجان يدويًا.");
      return;
    }
    patchSes(ses.id, { activeCommitteeIds: ids });
  };

  const patchGradeRow = (ses, idx, patch) => patchSes(ses.id, {
    gradeRows: (ses.gradeRows || []).map((r, i) => i === idx ? { ...r, ...patch } : r)
  });
  const addGradeRow = ses => patchSes(ses.id, {
    gradeRows: [...(ses.gradeRows || []), {
      grade: allGrades[(ses.gradeRows || []).length] || "",
      subjects: (ses.gradeRows || []).length ? [] : [...(ses.subjects || [])],
      startTime: ses.startTime || "",
      endTime: ses.endTime || ""
    }]
  });
  const delGradeRow = (ses, idx) => patchSes(ses.id, {
    gradeRows: (ses.gradeRows || []).filter((_, i) => i !== idx)
  });

  const addSes = () => {
    const last = ie(sessions).at(-1);
    setSessions([...sessions, Ve({
      date: (last && last.date) || "",
      periodNumber: last ? last.periodNumber + 1 : 1,
      shift: shiftFilter !== "all" ? shiftFilter : "",
      groupLabel: groupFilter !== "all" ? groupFilter : "",
      startTime: "",
      endTime: ""
    })]);
  };
  const dupSes = s => setSessions([...sessions, Ve({
    date: s.date,
    periodNumber: s.periodNumber,
    shift: s.shift || "",
    groupLabel: s.groupLabel || "",
    startTime: s.startTime,
    endTime: s.endTime,
    subjects: [...(s.subjects || [])],
    activeCommitteeIds: [...(s.activeCommitteeIds || [])]
  })]);

  const applyCloneShift = () => {
    const baseSrc = sessions.filter(s =>
      (shiftFilter === "all" || (s.shift || "") === shiftFilter) &&
      (groupFilter === "all" || (s.groupLabel || "") === groupFilter)
    );
    if (!baseSrc.length) {
      window.alert("لا توجد فترات لنسخها. أضف جدول الفترة الأولى أولًا.");
      return;
    }
    const updatedOriginal = tagSourceMorning
      ? sessions.map(s => baseSrc.includes(s) && !s.shift ? { ...s, shift: "صباحي", groupLabel: s.groupLabel || "منتظمين" } : s)
      : sessions;
    const cloned = baseSrc.map(s => Ve({
      date: s.date,
      periodNumber: s.periodNumber,
      shift: cloneShift,
      groupLabel: cloneGroup.trim(),
      subjects: [...(s.subjects || [])],
      startTime: cloneStart || s.startTime || "",
      endTime: cloneEnd || s.endTime || "",
      activeCommitteeIds: [...(s.activeCommitteeIds || [])]
    }));
    setSessions(ie([...updatedOriginal, ...cloned]));
    setShowClone(false);
  };

  const applyPaste = () => {
    const lines = pasteTxt.split(/\r?\n/).map(l => l.split("\t").map(x => x.trim())).filter(l => l.some(Boolean));
    const added = [];
    lines.forEach(cols => {
      const di = cols.findIndex(c => ts(c));
      if (di < 0) return;
      const date = ts(cols[di]);
      const rest = cols.filter((_, i) => i !== di);
      const times = rest.filter(c => /\d{1,2}:\d{2}/.test(c)).map(C7);
      const pTxt = rest.find(c => /^(الأولى|الاولى|الثانية|الثالثة|الرابعة|1|2|3|4)$/.test(c.replace(/\s/g, "")));
      const pNum = pTxt ? ({ "الأولى": 1, "الاولى": 1, "الثانية": 2, "الثالثة": 3, "الرابعة": 4 }[pTxt] || Number(pTxt)) : 1;
      const subj = rest.find(c => c && c !== pTxt && !/\d{1,2}:\d{2}/.test(c) && !/^(الأحد|الاثنين|الثلاثاء|الأربعاء|الخميس|الجمعة|السبت)$/.test(c)) || "";
      added.push(Ve({
        date,
        periodNumber: pNum,
        shift: shiftFilter !== "all" ? shiftFilter : "",
        groupLabel: groupFilter !== "all" ? groupFilter : "",
        subjects: subj ? [subj] : [],
        startTime: times[0] || "",
        endTime: times[1] || ""
      }));
    });
    if (!added.length) {
      window.alert("لم أتعرف على أي صف. الصق أعمدة: التاريخ، الفترة، المادة، من، إلى (من Excel).");
      return;
    }
    setSessions([...sessions, ...added]);
    setPasteTxt("");
    setShowPaste(false);
  };

  const sorted = ie(sessions);
  const distinctShifts = [...new Set(sorted.map(s => s.shift).filter(Boolean))];
  const distinctGroups = [...new Set(sorted.map(s => s.groupLabel).filter(Boolean))];
  const dlGroupOpts = Ft(["منتظمين", "منازل", "الصف الأول", "الصف الثاني", "الصف الثالث", "الصف الرابع", "الصف الخامس", "الصف السادس", ...allGrades], distinctGroups);
  const visibleSessions = sorted.filter(s =>
    (shiftFilter === "all" || (s.shift || "") === shiftFilter) &&
    (groupFilter === "all" || (s.groupLabel || "") === groupFilter)
  );
  const { map: stuByCom } = P.useMemo(() => Bi(project), [project.committees, project.students, project.part]);

  return a.jsxs("div", {
    className: "card",
    children: [
      a.jsx("datalist", { id: "dl-ses-group", children: dlGroupOpts.map(x => a.jsx("option", { value: x }, x)) }),
      a.jsxs("div", {
        className: "card-header",
        children: [
          a.jsxs("h2", { className: "card-title", children: [a.jsx(_n, { size: 18 }), " جدول الامتحان (", sessions.length, " فترة)"] }),
          a.jsxs("div", {
            style: { display: "flex", gap: 8, flexWrap: "wrap" },
            children: [
              sessions.length > 0 && a.jsxs("button", { type: "button", className: "btn btn-accent btn-sm", onClick: () => setShowClone(!showClone), title: "نسخ نفس الجدول لفترة مسائية (منازل) أو صف آخر بنفس الملاحظين", children: [a.jsx(L8, { size: 15 }), " إضافة فترة مسائية / صف آخر"] }),
              a.jsxs("button", { type: "button", className: "btn btn-secondary btn-sm", onClick: () => setShowPaste(!showPaste), children: [a.jsx(P8, { size: 15 }), " لصق من Excel"] }),
              sessions.length > 1 && a.jsx("button", { type: "button", className: "btn btn-secondary btn-sm", onClick: () => setSessions(ie(sessions)), children: "ترتيب زمني" }),
              a.jsxs("button", { type: "button", className: "btn btn-primary btn-sm", onClick: addSes, children: [a.jsx(fa, { size: 15 }), " إضافة فترة"] })
            ]
          })
        ]
      }),
      showClone && a.jsxs("div", {
        className: "paste-box",
        style: { background: "#f0f9ff", borderColor: "#93c5fd" },
        children: [
          a.jsx("strong", { style: { fontSize: 13.5, color: "#0f4c81", display: "block", marginBottom: 6 }, children: "نسخ الجدول لفترة مسائية (منازل) أو صف ثانٍ بنفس الملاحظين" }),
          a.jsx("div", { className: "hint", style: { marginBottom: 8 }, children: "سيتم إنشاء فترات جديدة لنفس الأيام والمواد مع إمكانية تعديل التوقيت أو اللجان النشطة لكل فترة، وسيُوزَّع عليها نفس قائمة العاملين والملاحظين بعدالة." }),
          a.jsxs("div", {
            className: "grid-4",
            style: { marginBottom: 8 },
            children: [
              a.jsxs("div", {
                className: "field",
                children: [
                  a.jsx("label", { children: "الفترة / الشفت الجديد" }),
                  a.jsxs("select", {
                    className: "select",
                    value: cloneShift,
                    onChange: e => setCloneShift(e.target.value),
                    children: [
                      a.jsx("option", { value: "مسائي", children: "مسائي" }),
                      a.jsx("option", { value: "صباحي", children: "صباحي" }),
                      a.jsx("option", { value: "", children: "بدون تحديد" })
                    ]
                  })
                ]
              }),
              a.jsxs("div", {
                className: "field",
                children: [
                  a.jsx("label", { children: "الصف / الفئة (مثال: منازل / الصف الثاني)" }),
                  a.jsx("input", { className: "input", list: "dl-ses-group", value: cloneGroup, onChange: e => setCloneGroup(e.target.value), placeholder: "منازل / الصف الثاني" })
                ]
              }),
              a.jsxs("div", {
                className: "field",
                children: [
                  a.jsx("label", { children: "بداية التوقيت (اختياري)" }),
                  a.jsx("input", { className: "input", type: "time", value: cloneStart, onChange: e => setCloneStart(e.target.value) })
                ]
              }),
              a.jsxs("div", {
                className: "field",
                children: [
                  a.jsx("label", { children: "نهاية التوقيت (اختياري)" }),
                  a.jsx("input", { className: "input", type: "time", value: cloneEnd, onChange: e => setCloneEnd(e.target.value) })
                ]
              })
            ]
          }),
          a.jsxs("div", {
            style: { display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: 8 },
            children: [
              a.jsxs("label", {
                className: "checkbox-row",
                style: { margin: 0 },
                children: [
                  a.jsx("input", { type: "checkbox", checked: tagSourceMorning, onChange: e => setTagSourceMorning(e.target.checked) }),
                  " تمييز الفترات الحالية غير المصنفة تلقائيًا كـ «صباحي — منتظمين»"
                ]
              }),
              a.jsxs("div", {
                style: { display: "flex", gap: 6 },
                children: [
                  a.jsx("button", { type: "button", className: "btn btn-secondary btn-sm", onClick: () => setShowClone(false), children: "إلغاء" }),
                  a.jsx("button", { type: "button", className: "btn btn-primary btn-sm", onClick: applyCloneShift, children: "إنشاء الفترات المنسوخة" })
                ]
              })
            ]
          })
        ]
      }),
      showPaste && a.jsxs("div", {
        className: "paste-box",
        children: [
          a.jsx("div", { className: "hint", children: "انسخ من Excel الأعمدة: التاريخ، الفترة (الأولى/الثانية)، المادة، من الساعة، إلى الساعة — ثم الصقها هنا." }),
          a.jsx("textarea", { className: "input", rows: 6, value: pasteTxt, onChange: e => setPasteTxt(e.target.value), placeholder: "2027/01/14\tالأولى\tالتربية الدينية\t09:00\t10:30" }),
          a.jsx("button", { type: "button", className: "btn btn-accent btn-sm", onClick: applyPaste, disabled: !pasteTxt.trim(), children: "إضافة الصفوف" })
        ]
      }),
      (distinctShifts.length > 0 || distinctGroups.length > 0) && a.jsxs("div", {
        className: "toolbar",
        style: { marginBottom: 8 },
        children: [
          a.jsxs("div", {
            className: "chips",
            children: [
              a.jsx("span", { className: "hint", style: { alignSelf: "center", fontWeight: 700 }, children: "تبديل العرض:" }),
              a.jsxs("button", { type: "button", className: `chip chip-btn ${shiftFilter === "all" && groupFilter === "all" ? "on" : ""}`, onClick: () => { setShiftFilter("all"); setGroupFilter("all"); }, children: ["الكل ", a.jsx("b", { children: sorted.length })] }),
              distinctShifts.map(sh => a.jsxs("button", { type: "button", className: `chip chip-btn ${shiftFilter === sh ? "on" : ""}`, onClick: () => setShiftFilter(shiftFilter === sh ? "all" : sh), children: [sh, " ", a.jsx("b", { children: sorted.filter(s => s.shift === sh).length })] }, "sh_" + sh)),
              distinctGroups.map(gr => a.jsxs("button", { type: "button", className: `chip chip-btn ${groupFilter === gr ? "on" : ""}`, onClick: () => setGroupFilter(groupFilter === gr ? "all" : gr), children: [gr, " ", a.jsx("b", { children: sorted.filter(s => s.groupLabel === gr).length })] }, "gr_" + gr))
            ]
          })
        ]
      }),
      visibleSessions.length ? a.jsx("div", {
        className: "table-wrap",
        children: a.jsxs("table", {
          className: "data-table",
          children: [
            a.jsx("thead", {
              children: a.jsxs("tr", {
                children: [
                  a.jsx("th", { children: "#" }),
                  a.jsx("th", { children: "التاريخ" }),
                  a.jsx("th", { children: "اليوم" }),
                  a.jsx("th", { children: "الشفت" }),
                  a.jsx("th", { children: "الفئة / الصف" }),
                  a.jsx("th", { children: "الفترة" }),
                  a.jsx("th", { children: "المادة (أو عدة مواد بفاصلة)" }),
                  a.jsx("th", { children: "من" }),
                  a.jsx("th", { children: "إلى" }),
                  a.jsx("th", { children: "الزمن" }),
                  a.jsx("th", { children: "اللجان النشطة" }),
                  a.jsx("th", {})
                ]
              })
            }),
            a.jsx("tbody", {
              children: visibleSessions.map((ses, idx) => {
                const isNewDay = idx === 0 || visibleSessions[idx - 1].date !== ses.date;
                const hasGradeRows = (ses.gradeRows || []).length > 0;
                const badTime = ses.startTime && ses.endTime && ses.endTime <= ses.startTime;
                const customIds = Array.isArray(ses.activeCommitteeIds) ? ses.activeCommitteeIds : [];
                const isCustomCom = customIds.length > 0;
                return a.jsxs(Wa.Fragment, {
                  children: [
                    a.jsxs("tr", {
                      className: isNewDay ? "schedule-day" : "",
                      children: [
                        a.jsx("td", { className: "cell-center", children: idx + 1 }),
                        a.jsx("td", { children: a.jsx("input", { className: "input", type: "date", value: ses.date, onChange: e => patchSes(ses.id, { date: e.target.value }) }) }),
                        a.jsx("td", { className: "cell-center", children: isNewDay ? a.jsx("b", { children: ses.dayLabel }) : a.jsx("span", { className: "hint", children: "نفس اليوم" }) }),
                        a.jsx("td", {
                          children: a.jsxs("select", {
                            className: "select",
                            value: ses.shift || "",
                            onChange: e => patchSes(ses.id, { shift: e.target.value }),
                            children: [
                              a.jsx("option", { value: "", children: "—" }),
                              a.jsx("option", { value: "صباحي", children: "صباحي" }),
                              a.jsx("option", { value: "مسائي", children: "مسائي" })
                            ]
                          })
                        }),
                        a.jsx("td", { children: a.jsx("input", { className: "input w-sm", list: "dl-ses-group", placeholder: "منتظمين / منازل / صف", value: ses.groupLabel || "", onChange: e => patchSes(ses.id, { groupLabel: e.target.value }) }) }),
                        a.jsx("td", { children: a.jsx("select", { className: "select", value: ses.periodNumber, onChange: e => patchSes(ses.id, { periodNumber: e.target.value }), children: [1, 2, 3, 4, 5].map(p => a.jsx("option", { value: p, children: Tr(p) }, p)) }) }),
                        a.jsx("td", { children: a.jsx("input", { className: "input", disabled: hasGradeRows, value: (ses.subjects || []).join("، "), onChange: e => patchSes(ses.id, { subjects: e.target.value.split(/[,،/]+/).map(x => x.trim()).filter(Boolean) }) }) }),
                        a.jsx("td", { children: a.jsx("input", { className: "input", type: "time", disabled: hasGradeRows, value: ses.startTime || "", onChange: e => patchSes(ses.id, { startTime: e.target.value }) }) }),
                        a.jsx("td", { children: a.jsx("input", { className: "input", type: "time", disabled: hasGradeRows, value: ses.endTime || "", onChange: e => patchSes(ses.id, { endTime: e.target.value }), style: badTime ? { borderColor: "var(--danger)" } : undefined }) }),
                        a.jsx("td", { className: "cell-center", children: Fn(ses) }),
                        a.jsx("td", {
                          className: "cell-center",
                          children: a.jsxs("button", {
                            type: "button",
                            className: `btn btn-sm ${isCustomCom ? "btn-accent" : "btn-secondary"}`,
                            onClick: () => setOpenComId(openComId === ses.id ? "" : ses.id),
                            title: "تحديد اللجان المشاركة في هذه الفترة",
                            children: [isCustomCom ? `${customIds.length} من ${activeCommittees.length}` : "كل اللجان"]
                          })
                        }),
                        a.jsxs("td", {
                          className: "cell-center",
                          style: { whiteSpace: "nowrap" },
                          children: [
                            isTransfer && a.jsxs("button", {
                              type: "button",
                              className: `btn btn-sm ${hasGradeRows ? "btn-accent" : "btn-secondary"}`,
                              title: "مواد وتوقيت كل صف في هذه الفترة",
                              onClick: () => {
                                setOpenGradesId(openGradesId === ses.id ? "" : ses.id);
                                if (!hasGradeRows && openGradesId !== ses.id) addGradeRow(ses);
                              },
                              children: ["الصفوف", hasGradeRows ? ` (${ses.gradeRows.length})` : ""]
                            }), " ",
                            a.jsx("button", { type: "button", className: "btn btn-secondary btn-sm", title: "نسخ الفترة", onClick: () => dupSes(ses), children: a.jsx(L8, { size: 14 }) }), " ",
                            a.jsx("button", { type: "button", className: "btn btn-danger btn-sm", title: "حذف", onClick: () => setSessions(sessions.filter(x => x.id !== ses.id)), children: a.jsx(Cd, { size: 14 }) })
                          ]
                        })
                      ]
                    }),
                    openComId === ses.id && a.jsx("tr", {
                      children: a.jsxs("td", {
                        colSpan: 12,
                        style: { background: "#eff6ff", borderBottom: "2px solid #93c5fd" },
                        children: [
                          a.jsxs("div", {
                            style: { display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 8 },
                            children: [
                              a.jsx("b", { style: { fontSize: 13 }, children: "اللجان النشطة في هذه الفترة:" }),
                              a.jsx("button", { type: "button", className: `btn btn-sm ${!isCustomCom ? "btn-primary" : "btn-secondary"}`, onClick: () => patchSes(ses.id, { activeCommitteeIds: [] }), children: "كل اللجان (الافتراضي)" }),
                              a.jsx("button", { type: "button", className: "btn btn-sm btn-secondary", onClick: () => setSpecialComs(ses, c => (Number(c.christian) || 0) > 0 || (stuByCom.get(c.id) || []).some(s => wf.normReligion(s.religion) === "مسيحي")), children: "لجان التربية الدينية المسيحية فقط" }),
                              a.jsx("button", { type: "button", className: "btn btn-sm btn-secondary", onClick: () => setSpecialComs(ses, c => (stuByCom.get(c.id) || []).some(s => s.lang2)), children: "لجان اللغة الثانية فقط" }),
                              a.jsx("button", { type: "button", className: "btn btn-sm btn-secondary", onClick: () => setSpecialComs(ses, c => (Number(c.merged) || 0) > 0 || c.kind === "incl"), children: "لجان الدمج فقط" })
                            ]
                          }),
                          activeCommittees.length ? a.jsx("div", {
                            className: "chips",
                            children: activeCommittees.map(c => {
                              const on = !isCustomCom || customIds.includes(c.id);
                              return a.jsxs("button", {
                                type: "button",
                                className: `chip chip-btn ${on ? "on" : ""}`,
                                onClick: () => toggleCom(ses, c.id),
                                children: ["لجنة ", c.number, c.classLabel ? ` (${c.classLabel})` : ""]
                              }, c.id);
                            })
                          }) : a.jsx("div", { className: "hint", children: "لا توجد لجان مسجلة بعد. أضف اللجان أولًا من تبويب اللجان." }),
                          a.jsx("div", {
                            className: "hint",
                            style: { marginTop: 6 },
                            children: "سيُوزَّع الملاحظون ومراقبو الأدوار في هذه الفترة على اللجان المفعَّلة فقط، ويُحوَّل الفائض تلقائيًا إلى الاحتياطي أو الراحة بعدالة."
                          })
                        ]
                      })
                    }),
                    isTransfer && openGradesId === ses.id && a.jsx("tr", {
                      children: a.jsxs("td", {
                        colSpan: 12,
                        style: { background: "var(--brass-soft, #fbf3e2)" },
                        children: [
                          a.jsx("div", { className: "hint", style: { marginBottom: 6 }, children: "مواد وتوقيت كل صف في هذه الفترة. تُملأ بها خانات المادة والتوقيت أعلاه تلقائيًا (أول بداية وآخر نهاية)." }),
                          a.jsxs("table", {
                            className: "data-table",
                            children: [
                              a.jsx("thead", { children: a.jsxs("tr", { children: [a.jsx("th", { children: "الصف" }), a.jsx("th", { children: "المادة" }), a.jsx("th", { children: "من" }), a.jsx("th", { children: "إلى" }), a.jsx("th", { children: "المدة" }), a.jsx("th", {})] }) }),
                              a.jsx("tbody", {
                                children: (ses.gradeRows || []).map((gr, gi) => a.jsxs("tr", {
                                  children: [
                                    a.jsx("td", { children: a.jsxs("select", { className: "select", value: gr.grade, onChange: e => patchGradeRow(ses, gi, { grade: e.target.value }), children: [a.jsx("option", { value: "", children: "كل الصفوف" }), allGrades.map(g => a.jsx("option", { value: g, children: g }, g))] }) }),
                                    a.jsx("td", { children: a.jsx("input", { className: "input", value: (gr.subjects || []).join("، "), onChange: e => patchGradeRow(ses, gi, { subjects: e.target.value.split(/[,،/]+/).map(x => x.trim()).filter(Boolean) }) }) }),
                                    a.jsx("td", { children: a.jsx("input", { className: "input", type: "time", value: gr.startTime || "", onChange: e => patchGradeRow(ses, gi, { startTime: e.target.value }) }) }),
                                    a.jsx("td", { children: a.jsx("input", { className: "input", type: "time", value: gr.endTime || "", onChange: e => patchGradeRow(ses, gi, { endTime: e.target.value }) }) }),
                                    a.jsx("td", { className: "cell-center", children: Fn(gr) }),
                                    a.jsx("td", { children: a.jsx("button", { type: "button", className: "btn btn-danger btn-sm", onClick: () => delGradeRow(ses, gi), children: a.jsx(Cd, { size: 14 }) }) })
                                  ]
                                }, gi))
                              })
                            ]
                          }),
                          a.jsxs("button", { type: "button", className: "btn btn-secondary btn-sm", style: { marginTop: 6 }, onClick: () => addGradeRow(ses), children: [a.jsx(fa, { size: 14 }), " إضافة صف"] })
                        ]
                      })
                    })
                  ]
                }, ses.id);
              })
            })
          ]
        })
      }) : a.jsx(it, { icon: _n, title: "لا توجد فترات", children: "أضف فترة، أو الصق الجدول من Excel، أو استورد شيت الإدارة من تبويب «البيانات والنسخ»." }),
      a.jsx("div", { className: "hint", style: { marginTop: 8 }, children: "يمكنك تسجيل فترات صباحية (منتظمين) ومسائية (منازل) أو صفوف متعددة في نفس اليوم وسيتشارك عليها نفس الملاحظين تلقائيًا. تغيير الجدول أو اللجان النشطة يُلغي التوزيع الحالي ليُعاد حسابه بدقة." })
    ]
  });
}

function QuickCountCommitteesCard({ project, update }) {
  const [mode, setMode] = P.useState("byCount"); // byCount | byStudents
  const [comCount, setComCount] = P.useState(project.committees.length || 8);
  const [totalStu, setTotalStu] = P.useState(200);
  const [cap, setCap] = P.useState(20);
  const [perFloor, setPerFloor] = P.useState(Math.max(1, Number((project.rules || {}).maxCommitteesPerSupervisor) || 4));
  const [invPerCom, setInvPerCom] = P.useState(Math.max(1, Number((project.rules || {}).defaultInvigilatorsPerCommittee) || 2));

  const calcCount = mode === "byStudents"
    ? Math.max(0, Math.ceil((Math.max(0, Number(totalStu) || 0)) / Math.max(1, Number(cap) || 20)))
    : Math.max(0, Number(comCount) || 0);

  const createNow = countOverride => {
    const n = Math.max(1, Number(countOverride ?? calcCount) || 0);
    if (!n) return;
    if (project.committees.length && !window.confirm(`سيتم استبدال اللجان الحالية (${project.committees.length}) بـ ${n} لجنة جاهزة للتوزيع دون الحاجة لأسماء الطلاب. متابعة؟`)) return;
    const stuTotal = mode === "byStudents" ? Math.max(0, Number(totalStu) || 0) : 0;
    const base = stuTotal ? Math.floor(stuTotal / n) : 0;
    const rem = stuTotal ? stuTotal % n : 0;
    const list = Array.from({ length: n }, (_, i) => {
      const fn = Math.floor(i / Math.max(1, Number(perFloor) || 4));
      const cnt = stuTotal ? (base + (i < rem ? 1 : 0)) : "";
      return st(
        { ...project, committees: [] },
        {
          number: i + 1,
          label: `لجنة ${i + 1}`,
          floorNumber: fn,
          floorLabel: qf(fn),
          place: "",
          seatFrom: "",
          seatTo: "",
          studentCount: cnt,
          requiredInvigilators: Math.max(1, Number(invPerCom) || 2),
          isActive: true
        }
      );
    });
    update({ ...project, committees: list, distribution: null });
  };

  return a.jsxs("div", {
    className: "card",
    style: { borderRight: "4px solid #0f766e" },
    children: [
      a.jsxs("div", {
        className: "card-header",
        style: { marginBottom: 8 },
        children: [
          a.jsxs("h2", { className: "card-title", children: [a.jsx(Fi, { size: 18 }), " إنشاء سريع للجان من أعداد الطلاب فقط (للتوزيع بدون أسماء)"] }),
          a.jsxs("div", {
            style: { display: "flex", gap: 6, flexWrap: "wrap" },
            children: [
              [8, 10, 12].map(n => a.jsxs("button", {
                type: "button",
                className: "btn btn-secondary btn-sm",
                onClick: () => { setMode("byCount"); setComCount(n); createNow(n); },
                children: [n, " لجان"]
              }, n))
            ]
          })
        ]
      }),
      a.jsxs("div", {
        className: "hint",
        style: { marginBottom: 10 },
        children: ["يمكنك تشغيل التوزيع الآلي للملاحظين ومراقبي الأدوار مباشرةً دون استيراد أسماء الطلاب؛ حدّد عدد اللجان أو إجمالي أعداد الطلاب وسعة اللجنة فقط."]
      }),
      a.jsxs("div", {
        className: "grid-4",
        style: { alignItems: "end" },
        children: [
          a.jsx(lu, {
            label: "طريقة الحساب",
            children: a.jsxs("select", {
              className: "select",
              value: mode,
              onChange: e => setMode(e.target.value),
              children: [
                a.jsx("option", { value: "byCount", children: "تحديد عدد اللجان مباشرةً" }),
                a.jsx("option", { value: "byStudents", children: "من إجمالي الطلاب ÷ سعة اللجنة" })
              ]
            })
          }),
          mode === "byCount"
            ? a.jsx(lu, { label: "عدد اللجان", children: a.jsx("input", { className: "input", type: "number", min: "1", max: "200", value: comCount, onChange: e => setComCount(e.target.value) }) })
            : a.jsxs(a.Fragment, {
              children: [
                a.jsx(lu, { label: "إجمالي عدد الطلاب", children: a.jsx("input", { className: "input", type: "number", min: "1", value: totalStu, onChange: e => setTotalStu(e.target.value) }) }),
                a.jsx(lu, { label: "سعة اللجنة", children: a.jsx("input", { className: "input", type: "number", min: "1", value: cap, onChange: e => setCap(e.target.value) }) })
              ]
            }),
          a.jsx(lu, { label: "لجان في كل دور", children: a.jsx("input", { className: "input", type: "number", min: "1", max: "20", value: perFloor, onChange: e => setPerFloor(e.target.value) }) }),
          a.jsx(lu, { label: "ملاحظون لكل لجنة", children: a.jsx("input", { className: "input", type: "number", min: "1", max: "6", value: invPerCom, onChange: e => setInvPerCom(e.target.value) }) }),
          a.jsxs("button", {
            type: "button",
            className: "btn btn-accent",
            disabled: calcCount < 1,
            onClick: () => createNow(),
            children: [a.jsx(Mi, { size: 15 }), " إنشاء ", calcCount || "", " لجنة للتوزيع"]
          })
        ]
      })
    ]
  });
}

function P7({ p: project, update, go }) {
  const plan = project.seatPlan;
  const [issues, setIssues] = P.useState([]);
  const set = (k, v) => update({ ...project, seatPlan: { ...plan, [k]: v } });

  const gradeStats = P.useMemo(() => {
    const m = new Map();
    project.students.forEach(s => m.set(s.grade || "بلا صف", (m.get(s.grade || "بلا صف") || 0) + 1));
    return [...m.entries()].sort((a, b) => wf.cmpCls(a[0], b[0]));
  }, [project.students]);

  const inclCount = P.useMemo(() => project.students.filter(isMergedStudent).length, [project.students]);

  const hasMergedGroups = P.useMemo(() => {
    const c = {};
    gradeStats.forEach(([g]) => {
      const k = (plan.mergeMap || {})[g];
      if (k) c[k] = (c[k] || 0) + 1;
    });
    return Object.values(c).some(v => v > 1);
  }, [gradeStats, plan.mergeMap]);

  const buildNow = () => {
    if (project.committees.length && !window.confirm("سيُعاد ترقيم الطلاب وبناء اللجان من جديد، وتُستبدل اللجان الحالية (ويُلغى التوزيع). متابعة؟")) return;
    const res = Ui(project, { ...plan });
    setIssues(res.issues);
    update(res.project);
  };

  if (!project.students.length) {
    return a.jsxs("div", {
      children: [
        a.jsx(QuickCountCommitteesCard, { project, update }),
        a.jsx("div", {
          className: "card",
          children: a.jsxs(it, {
            icon: Cr,
            title: "اختياري: استيراد أسماء الطلاب لترقيم الجلوس",
            children: [
              "إن أردت طباعة كشوف المناداة وبطاقات الجلوس بالأسماء لاحقًا، استورد الطلاب من تبويب «الطلاب». أمّا لتوزيع الملاحظين والمراقبين فقط، فالأداة أعلاه تكفي تمامًا.",
              a.jsx("div", {
                style: { marginTop: 10 },
                children: a.jsx("button", { type: "button", className: "btn btn-primary", onClick: () => go("students"), children: "الذهاب إلى الطلاب (اختياري)" })
              })
            ]
          })
        })
      ]
    });
  }

  return a.jsxs("div", {
    className: "card",
    children: [
      a.jsx("div", {
        className: "card-header",
        children: a.jsxs("h2", { className: "card-title", children: [a.jsx(Fi, { size: 18 }), " ترقيم الطلاب وبناء لجان المدرسة"] })
      }),
      a.jsx("div", {
        className: "table-wrap",
        style: { marginBottom: 12 },
        children: a.jsxs("table", {
          className: "table",
          children: [
            a.jsx("thead", { children: a.jsxs("tr", { children: [a.jsx("th", { children: "الصف" }), a.jsx("th", { children: "العدد" }), a.jsx("th", { children: "بداية أرقام الجلوس" }), a.jsx("th", { children: "دمج مع صف آخر (مجموعة)" })] }) }),
            a.jsx("tbody", {
              children: gradeStats.map(([g, cnt]) => a.jsxs("tr", {
                children: [
                  a.jsx("td", { children: a.jsx("b", { children: g }) }),
                  a.jsx("td", { className: "cell-center", children: cnt }),
                  a.jsx("td", { children: a.jsx("input", { className: "input w-sm", type: "number", placeholder: "تلقائي", value: (plan.gradeStarts || {})[g] || "", onChange: e => set("gradeStarts", { ...(plan.gradeStarts || {}), [g]: e.target.value }) }) }),
                  a.jsx("td", {
                    children: a.jsxs("select", {
                      className: "select",
                      value: (plan.mergeMap || {})[g] || "",
                      onChange: e => set("mergeMap", { ...(plan.mergeMap || {}), [g]: e.target.value }),
                      children: [
                        a.jsx("option", { value: "", children: "مستقل" }),
                        a.jsx("option", { value: "A", children: "مجموعة أ" }),
                        a.jsx("option", { value: "B", children: "مجموعة ب" }),
                        a.jsx("option", { value: "C", children: "مجموعة ج" })
                      ]
                    })
                  })
                ]
              }, g))
            })
          ]
        })
      }),
      hasMergedGroups && a.jsxs("div", {
        className: "alert alert-info",
        style: { marginBottom: 12, display: "block" },
        children: [
          a.jsxs("div", {
            className: "grid-2",
            children: [
              a.jsx(lu, {
                label: "طريقة مزج الصفوف في المجموعة المشتركة",
                children: a.jsxs("select", {
                  className: "select",
                  value: plan.mixMode || "seq",
                  onChange: e => set("mixMode", e.target.value),
                  children: [
                    a.jsx("option", { value: "seq", children: "متتابع (صف بعد صف)" }),
                    a.jsx("option", { value: "mix", children: "مزج متوازن (كل لجنة من كل صف)" }),
                    a.jsx("option", { value: "custom", children: "أعداد مخصّصة لكل صف في كل لجنة" })
                  ]
                })
              }),
              plan.mixMode === "custom" && a.jsx("div", {
                className: "hint",
                children: "اكتب أعداد الطلاب مفصولة بفواصل بترتيب اللجان (مثال: 20,18,18)."
              })
            ]
          }),
          plan.mixMode === "custom" && a.jsx("div", {
            className: "grid-4",
            style: { marginTop: 8 },
            children: gradeStats.filter(([g]) => (plan.mergeMap || {})[g]).map(([g, cnt]) => a.jsx(lu, {
              label: `${g} (${cnt} طالبًا)`,
              children: a.jsx("input", { className: "input", dir: "ltr", placeholder: "20,18,18", value: (plan.mixSizes || {})[g] || "", onChange: e => set("mixSizes", { ...(plan.mixSizes || {}), [g]: e.target.value }) })
            }, g))
          })
        ]
      }),
      a.jsxs("div", {
        className: "grid-4",
        style: { marginBottom: 10 },
        children: [
          a.jsx(lu, { label: "يبدأ رقم الجلوس من", children: a.jsx("input", { className: "input", type: "number", min: "0", value: plan.start, onChange: e => set("start", e.target.value) }) }),
          a.jsx(lu, { label: "الفارق بين الأرقام", children: a.jsx("input", { className: "input", type: "number", min: "1", value: plan.step, onChange: e => set("step", e.target.value) }) }),
          a.jsx(lu, { label: "كتلة أرقام لكل صف", hint: "0 = متصل. مثال 1000", children: a.jsx("input", { className: "input", type: "number", min: "0", value: plan.gradeBlock, onChange: e => set("gradeBlock", e.target.value) }) }),
          a.jsx(lu, {
            label: "طريقة توزيع الطلاب على اللجان",
            children: a.jsxs("select", {
              className: "select",
              value: plan.method || "cap",
              onChange: e => set("method", e.target.value),
              children: wf.METHODS.map(([id, lbl]) => a.jsx("option", { value: id, children: lbl }, id))
            })
          }),
          plan.method === "custom" ? a.jsx(lu, {
            label: "أعداد اللجان المخصّصة",
            hint: "مثال: 30,25,20 أو 20×4",
            children: a.jsx("input", { className: "input", dir: "ltr", value: plan.sizes || "", onChange: e => set("sizes", e.target.value), placeholder: "20,20,18" })
          }) : (plan.method === "count" || plan.method === "rr") ? a.jsx(lu, {
            label: "عدد اللجان المطلوب",
            children: a.jsx("input", { className: "input", type: "number", min: "1", value: plan.count || "", onChange: e => set("count", e.target.value) })
          }) : a.jsx(lu, {
            label: "سعة اللجنة (طالب/لجنة)",
            children: a.jsx("input", { className: "input", type: "number", min: "1", value: plan.cap || 20, onChange: e => set("cap", e.target.value) })
          }),
          a.jsx(lu, {
            label: "ترتيب الأسماء",
            children: a.jsxs("select", {
              className: "select",
              value: plan.sortByClass ? "cls" : "name",
              onChange: e => set("sortByClass", e.target.value === "cls"),
              children: [
                a.jsx("option", { value: "cls", children: "بالفصل ثم أبجديًا" }),
                a.jsx("option", { value: "name", children: "أبجديًا للصف كله" })
              ]
            })
          }),
          a.jsx(lu, {
            label: "البنون والبنات",
            children: a.jsxs("select", {
              className: "select",
              value: plan.sortGender || "none",
              onChange: e => set("sortGender", e.target.value),
              children: [
                a.jsx("option", { value: "none", children: "دون فصل" }),
                a.jsx("option", { value: "m", children: "البنون أولًا" }),
                a.jsx("option", { value: "f", children: "البنات أولًا" })
              ]
            })
          }),
          a.jsx(lu, {
            label: "كتل الأرقام داخل الصف",
            children: a.jsxs("select", {
              className: "select",
              value: plan.blockBy || "",
              onChange: e => set("blockBy", e.target.value),
              children: [
                a.jsx("option", { value: "", children: "ترقيم متصل" }),
                a.jsx("option", { value: "cls", children: "كتلة لكل فصل" })
              ]
            })
          }),
          plan.blockBy === "cls" && a.jsx(lu, { label: "حجم كتلة الفصل", children: a.jsx("input", { className: "input", type: "number", min: "1", value: plan.classBlock || 100, onChange: e => set("classBlock", e.target.value) }) }),
          plan.method !== "custom" && a.jsx(lu, {
            label: "تخصيص سعة لجان (ov) — اختياري",
            hint: "مثال: 18,18,14 يُطبَّق على كل مجموعة (آخر لجنة تأخذ الباقي)",
            children: a.jsx("input", {
              className: "input",
              dir: "ltr",
              placeholder: "18,18,14",
              value: (plan.ov && (plan.ov["|"] || []).join(",")) || "",
              onChange: e => {
                const raw = e.target.value;
                const nums = raw.replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 1632)).split(/[،,;؛\s]+/).map(Number).filter(n => n > 0);
                set("ov", nums.length ? { ...(plan.ov || {}), "|": nums } : {});
              }
            })
          })
        ]
      }),
      // خيارات الدمج الجديدة المتصلة مباشرةً بمحرك ExamLogic
      a.jsxs("div", {
        className: "alert alert-info",
        style: { marginBottom: 10, display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center" },
        children: [
          a.jsxs("label", {
            className: "checkbox-row",
            children: [
              a.jsx("input", { type: "checkbox", checked: !!plan.inclSep, onChange: e => set("inclSep", e.target.checked) }),
              a.jsxs("span", { children: ["فصل طلاب الدمج في لجان مستقلة (المسجَّل حاليًا: ", a.jsx("b", { children: inclCount }), " طالب دمج)"] })
            ]
          }),
          plan.inclSep && a.jsx("label", {
            className: "rc-opt",
            style: { flexDirection: "row", alignItems: "center", gap: 6 },
            children: [
              "سعة لجنة الدمج:",
              a.jsx("input", { className: "input w-xs", type: "number", min: "1", max: "40", value: plan.inclCap || 12, onChange: e => set("inclCap", Math.max(1, Number(e.target.value) || 12)) })
            ]
          })
        ]
      }),
      a.jsxs("div", {
        style: { display: "flex", gap: 16, flexWrap: "wrap", alignItems: "center" },
        children: [
          a.jsxs("label", { className: "checkbox-row", children: [a.jsx("input", { type: "checkbox", checked: !!plan.keepSeats, onChange: e => set("keepSeats", e.target.checked) }), " الاحتفاظ بالأرقام الحالية وملء الفارغ فقط"] }),
          a.jsxs("label", { className: "checkbox-row", children: [a.jsx("input", { type: "checkbox", checked: plan.balance !== false, onChange: e => set("balance", e.target.checked) }), " توازن الأعداد بين اللجان"] }),
          a.jsxs("button", { type: "button", className: "btn btn-accent", onClick: buildNow, children: [a.jsx(Mi, { size: 15 }), " ترقيم وبناء اللجان"] })
        ]
      }),
      issues.length > 0 && a.jsx("div", { className: "alert alert-warning", style: { marginTop: 8 }, children: issues.map((x, i) => a.jsx("div", { children: "• " + x }, i)) })
    ]
  });
}

function D7({ project, update, go }) {
  const isGen = project.part === "general";
  const allowManual = isGen ? !!project.manualSeatEdit : true;
  const setCommittees = list => update({ ...project, committees: list, distribution: null });
  const patchCom = (id, patch) => setCommittees(project.committees.map(c => {
    if (c.id !== id) return c;
    const next = { ...c, ...patch };
    if (patch.number !== undefined) next.label = `لجنة ${patch.number}`;
    if (patch.floorNumber !== undefined) {
      next.floorNumber = Number(patch.floorNumber) || 0;
      next.floorLabel = qf(next.floorNumber);
    }
    return next;
  }));
  const delCom = id => setCommittees(project.committees.filter(c => c.id !== id));
  const maxPerSup = Math.max(1, Number((project.rules || {}).maxCommitteesPerSupervisor) || DEFAULT_MAX_COM_PER_SUP);
  const clusters = P.useMemo(() => getFloorClusters(project.committees, maxPerSup), [project.committees, maxPerSup]);

  return a.jsxs("div", {
    children: [
      !isGen && a.jsx(P7, { p: project, update, go }),
      isGen && a.jsxs("div", {
        className: "card",
        children: [
          a.jsxs("div", {
            className: "card-header",
            style: { marginBottom: 6 },
            children: [
              a.jsxs("h2", { className: "card-title", children: [a.jsx(G8, { size: 18 }), " حماية نطاقات أرقام الجلوس الواردة من الكنترول"] }),
              a.jsxs("label", {
                className: "checkbox-row",
                children: [
                  a.jsx("input", {
                    type: "checkbox",
                    checked: !!project.manualSeatEdit,
                    onChange: e => update({ ...project, manualSeatEdit: e.target.checked })
                  }),
                  a.jsx("span", { children: project.manualSeatEdit ? "التعديل اليدوي مُفعَّل (احذر)" : "تفعيل التعديل اليدوي لنطاقات الجلوس" })
                ]
              })
            ]
          }),
          a.jsx("div", {
            className: "hint",
            children: "في الامتحانات العامة تُستورد نطاقات أرقام الجلوس من لجنة النظام والمراقبة (الكنترول)، لذا تُقفل تلقائيًا منعًا للتغيير بالخطأ وتُخفى أدوات الترقيم التلقائي وبناء اللجان المدمجة. فعّل الخيار أعلاه فقط إذا احتجت تعديل النطاقات يدويًا."
          })
        ]
      }),
      isGen && allowManual && a.jsx(F7, { p: project, update }),
      isGen && !project.students.length && !project.committees.length && a.jsx(QuickCountCommitteesCard, { project, update }),
      a.jsxs("div", {
        className: "card",
        children: [
          a.jsxs("div", {
            className: "card-header",
            children: [
              a.jsxs("h2", { className: "card-title", children: [a.jsx(Cr, { size: 18 }), " ", isGen ? "اللجان الفرعية" : "لجان المدرسة", " (", project.committees.length, ")"] }),
              a.jsxs("div", {
                style: { display: "flex", gap: 8, flexWrap: "wrap" },
                children: [
                  project.committees.length > 0 && a.jsxs("button", { type: "button", className: "btn btn-secondary btn-sm", onClick: () => W7(project), children: [a.jsx(ca, { size: 15 }), " تصدير Excel"] }),
                  isGen && allowManual && a.jsxs("button", {
                    type: "button",
                    className: "btn btn-primary btn-sm",
                    onClick: () => {
                      const last = [...project.committees].sort((a, b) => Number(a.number) - Number(b.number)).at(-1);
                      const rng = last && Hd(last);
                      setCommittees([...project.committees, st(project, rng ? { seatFrom: rng[1] + 1, seatTo: rng[1] + 20 } : {})]);
                    },
                    children: [a.jsx(fa, { size: 15 }), " إضافة لجنة"]
                  }),
                  project.committees.length > 0 && a.jsxs("button", { type: "button", className: "btn btn-danger btn-sm", onClick: () => { if (window.confirm("حذف كل اللجان؟")) setCommittees([]); }, children: [a.jsx(Cd, { size: 15 }), " حذف الكل"] })
                ]
              })
            ]
          }),
          clusters.length > 0 && a.jsxs("div", {
            className: "chips",
            style: { marginBottom: 10 },
            children: [
              a.jsxs("span", { className: "hint", style: { alignSelf: "center" }, children: ["نطاقات مراقبي الأدوار (حتى ", maxPerSup, " لجان/مراقب):"] }),
              clusters.map(cl => a.jsx("span", { className: "chip", children: cl.label }, cl.id))
            ]
          }),
          project.committees.length ? a.jsx("div", {
            className: "table-wrap",
            children: a.jsxs("table", {
              className: "data-table",
              children: [
                a.jsx("thead", {
                  children: a.jsxs("tr", {
                    children: [
                      a.jsx("th", { children: "رقم اللجنة" }),
                      a.jsx("th", { children: isGen ? "من رقم جلوس" : "أول جلوس" }),
                      a.jsx("th", { children: isGen ? "إلى رقم جلوس" : "آخر جلوس" }),
                      a.jsx("th", { children: "العدد" }),
                      !isGen && a.jsx("th", { children: "الصف" }),
                      !isGen && a.jsx("th", { children: "الفصول" }),
                      a.jsx("th", { children: "المكان / القاعة" }),
                      a.jsx("th", { children: "صباحي / مسائي" }),
                      isGen && a.jsxs(a.Fragment, { children: [a.jsx("th", { children: "مسلم" }), a.jsx("th", { children: "مسيحي" }), a.jsx("th", { children: "دمج" })] }),
                      a.jsx("th", { children: "ملاحظون" }),
                      a.jsx("th", { children: "الدور" }),
                      a.jsx("th", { children: "نشطة" }),
                      a.jsx("th", {})
                    ]
                  })
                }),
                a.jsx("tbody", {
                  children: project.committees.map(c => {
                    const rng = Hd(c);
                    const cnt = D0(c);
                    const seatLocked = !isGen || !allowManual;
                    return a.jsxs("tr", {
                      className: c.isActive === false ? "row-off" : "",
                      children: [
                        a.jsx("td", { children: a.jsx("input", { className: "input w-xs", type: "number", value: c.number, onChange: e => patchCom(c.id, { number: Wt(e.target.value) }) }) }),
                        a.jsx("td", { children: a.jsx("input", { className: "input w-sm", type: "number", value: c.seatFrom, readOnly: seatLocked, title: seatLocked && isGen ? "مقفل — فعّل «التعديل اليدوي» بالأعلى" : "", onChange: e => patchCom(c.id, { seatFrom: Wt(e.target.value) }), style: seatLocked && isGen ? { background: "#f1f5f9" } : undefined }) }),
                        a.jsx("td", { children: a.jsx("input", { className: "input w-sm", type: "number", value: c.seatTo, readOnly: seatLocked, title: seatLocked && isGen ? "مقفل — فعّل «التعديل اليدوي» بالأعلى" : "", onChange: e => patchCom(c.id, { seatTo: Wt(e.target.value) }), style: (c.seatFrom !== "" && c.seatTo !== "" && !rng) ? { borderColor: "var(--danger)" } : (seatLocked && isGen ? { background: "#f1f5f9" } : undefined) }) }),
                        a.jsx("td", { className: "cell-center", children: a.jsx("b", { children: cnt || "" }) }),
                        !isGen && a.jsx("td", { className: "cell-center", children: c.grade }),
                        !isGen && a.jsx("td", { className: "cell-center", children: c.classLabel }),
                        a.jsx("td", { children: a.jsxs("select", { className: "select", value: c.shift || "", onChange: e => patchCom(c.id, { shift: e.target.value }), children: [a.jsx("option", { value: "", children: "الاثنان" }), a.jsx("option", { value: "صباحي", children: "صباحي" }), a.jsx("option", { value: "مسائي", children: "مسائي" })] }) }),
                        a.jsx("td", { children: a.jsx("input", { className: "input w-md", value: c.place, onChange: e => patchCom(c.id, { place: e.target.value }), placeholder: isGen ? "فصل / قاعة" : "قاعة" }) }),
                        isGen && ["muslim", "christian", "merged"].map(k => a.jsx("td", { children: a.jsx("input", { className: "input w-xs", type: "number", min: "0", value: c[k], onChange: e => patchCom(c.id, { [k]: Wt(e.target.value) }) }) }, k)),
                        a.jsx("td", { children: a.jsx("input", { className: "input w-xs", type: "number", min: "1", max: "6", value: c.requiredInvigilators, onChange: e => patchCom(c.id, { requiredInvigilators: Math.max(1, Number(e.target.value) || 1) }) }) }),
                        a.jsx("td", { children: a.jsx("input", { className: "input w-xs", type: "number", min: "0", max: "9", value: c.floorNumber, onChange: e => patchCom(c.id, { floorNumber: e.target.value }), title: qf(c.floorNumber) }) }),
                        a.jsx("td", { className: "cell-center", children: a.jsx("input", { type: "checkbox", checked: c.isActive !== false, onChange: e => patchCom(c.id, { isActive: e.target.checked }) }) }),
                        a.jsx("td", { className: "cell-center", children: a.jsx("button", { type: "button", className: "btn btn-danger btn-sm", onClick: () => delCom(c.id), children: a.jsx(Cd, { size: 14 }) }) })
                      ]
                    }, c.id);
                  })
                })
              ]
            })
          }) : a.jsx(it, { icon: Cr, title: "لا توجد لجان", children: isGen ? "استورد شيت الإدارة من «البيانات والنسخ» أو فعّل «التعديل اليدوي» لإضافة اللجان." : "استورد الطلاب ثم ابنِ اللجان من لوحة الترقيم أعلاه." }),
          a.jsx("div", { className: "hint", style: { marginTop: 8 }, children: "«الدور» رقم الطابق (0 أرضي) ويحدد تقسيم نطاقات مراقبي الأدوار آليًا." })
        ]
      })
    ]
  });
}

const GRADE_SUGGESTIONS = [
  "الصف الأول الابتدائي", "الصف الثاني الابتدائي", "الصف الثالث الابتدائي",
  "الصف الرابع الابتدائي", "الصف الخامس الابتدائي", "الصف السادس الابتدائي",
  "الصف الأول الإعدادي", "الصف الثاني الإعدادي", "الصف الثالث الإعدادي",
  "الصف الأول الثانوي", "الصف الثاني الثانوي", "الصف الثالث الثانوي"
];

function L7({ project, update }) {
  const isGen = project.part === "general";
  const [search, setSearch] = P.useState("");
  const [gradeFilter, setGradeFilter] = P.useState("all");
  const [page, setPage] = P.useState(1);
  const [notice, setNotice] = P.useState(null);
  const [importMode, setImportMode] = P.useState(() => project.students.length ? "append" : "replace");
  const [allSheets, setAllSheets] = P.useState(true);
  const [defaultGrade, setDefaultGrade] = P.useState("");
  const [bulkGrade, setBulkGrade] = P.useState("");
  const [busy, setBusy] = P.useState(false);
  const fileRef = P.useRef(null);

  const handleFiles = async fileList => {
    const files = Array.from(fileList || []);
    if (!files.length) return;
    setBusy(true);
    try {
      let combined = [];
      const allWarnings = [];
      const sheetSummary = [];
      let anyHasSeat = false;
      for (const file of files) {
        const res = await R7(file, {
          allSheets,
          defaultGrade: defaultGrade.trim(),
          useSheetNameAsGrade: allSheets
        });
        if (res.hasSeat) anyHasSeat = true;
        combined.push(...res.students);
        allWarnings.push(...res.warnings);
        sheetSummary.push(`${file.name} (${res.sheetsUsed.map(x => `${x.name}: ${x.count}`).join("، ") || res.students.length})`);
      }
      if (isGen && !anyHasSeat) {
        setNotice({ kind: "danger", text: "الملف بلا عمود «رقم الجلوس». في الامتحانات العامة أرقام الجلوس أساسية لربط الطالب باللجنة." });
        return;
      }
      let nextList = combined;
      if (importMode === "append") {
        const existing = new Set(project.students.map(s => `${wf.fold(s.name)}|${s.seat}|${wf.fold(s.grade || "")}`));
        nextList = [...project.students, ...combined.filter(s => !existing.has(`${wf.fold(s.name)}|${s.seat}|${wf.fold(s.grade || "")}`))];
      } else if (project.students.length && !window.confirm(`سيُستبدل ${project.students.length} طالبًا حاليًا بـ ${combined.length} من ${files.length > 1 ? `${files.length} ملفات` : "الملف"}. متابعة؟`)) {
        return;
      }
      update({
        ...project,
        students: nextList,
        distribution: null,
        committees: isGen || importMode === "append" ? project.committees : []
      });
      if (!isGen && !anyHasSeat) allWarnings.push("لا يوجد رقم جلوس في الملف — سيُولَّد عند «بناء اللجان».");
      setNotice({
        kind: allWarnings.length ? "warning" : "success",
        text: `تم استيراد ${combined.length} طالبًا من ${sheetSummary.join(" + ")}.`,
        list: allWarnings.slice(0, 8)
      });
      setPage(1);
    } catch (err) {
      setNotice({ kind: "danger", text: err.message || "تعذر قراءة الملف." });
    } finally {
      setBusy(false);
    }
  };

  const gradeCounts = P.useMemo(() => {
    const m = new Map();
    let empty = 0;
    project.students.forEach(s => {
      const g = (s.grade || "").trim();
      if (!g) empty++;
      else m.set(g, (m.get(g) || 0) + 1);
    });
    return { entries: [...m.entries()].sort((a, b) => wf.cmpCls(a[0], b[0])), empty };
  }, [project.students]);

  const dlGrades = P.useMemo(() => Ft(GRADE_SUGGESTIONS, gradeCounts.entries.map(([g]) => g)), [gradeCounts]);

  const filtered = P.useMemo(() => {
    const sorted = wf.sortBySeat(project.students);
    const q = wf.fold(search);
    return sorted.filter(s => {
      if (gradeFilter === "__empty__" && (s.grade || "").trim() !== "") return false;
      if (gradeFilter !== "all" && gradeFilter !== "__empty__" && (s.grade || "").trim() !== gradeFilter) return false;
      if (q && !wf.fold(s.name).includes(q) && !String(s.seat || "").includes(q) && !wf.fold(s.grade || "").includes(q) && !wf.fold(s.cls || "").includes(q)) return false;
      return true;
    });
  }, [project.students, search, gradeFilter]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / Dt));
  const curPage = Math.min(page, totalPages);
  const slice = filtered.slice((curPage - 1) * Dt, curPage * Dt);
  const patchStudent = (id, patch) => update({ ...project, students: project.students.map(s => s.id === id ? { ...s, ...patch } : s) });

  const applyBulkGrade = onlyEmpty => {
    const val = bulkGrade.trim();
    if (!val) {
      window.alert("اكتب اسم الصف المطلوب أولًا (مثلاً: الصف الأول الإعدادي).");
      return;
    }
    const targetIds = new Set(
      onlyEmpty
        ? project.students.filter(s => !(s.grade || "").trim()).map(s => s.id)
        : filtered.map(s => s.id)
    );
    if (!targetIds.size) {
      window.alert("لا يوجد طلاب مطابقون لتطبيق التعديل عليهم.");
      return;
    }
    if (!window.confirm(`سيتم تعيين الصف «${val}» لـ ${targetIds.size} طالبًا. متابعة؟`)) return;
    update({
      ...project,
      students: project.students.map(s => targetIds.has(s.id) ? { ...s, grade: val } : s)
    });
    setNotice({ kind: "success", text: `تم تعيين الصف «${val}» لـ ${targetIds.size} طالبًا بنجاح.` });
  };

  const relCounts = project.students.reduce((m, s) => {
    const r = wf.normReligion(s.religion) || "غير محدد";
    m[r] = (m[r] || 0) + 1;
    return m;
  }, {});

  return a.jsxs("div", {
    className: "card",
    children: [
      a.jsx("datalist", { id: "dl-student-grades", children: dlGrades.map(g => a.jsx("option", { value: g }, g)) }),
      a.jsx("input", {
        ref: fileRef,
        type: "file",
        accept: ".xlsx,.xls,.xlsm,.csv",
        multiple: true,
        style: { display: "none" },
        onChange: e => {
          const fl = e.target.files;
          if (fl && fl.length) handleFiles(fl);
          e.target.value = "";
        }
      }),
      a.jsxs("div", {
        className: "card-header",
        children: [
          a.jsxs("h2", { className: "card-title", children: [a.jsx(jn, { size: 18 }), " أسماء الطلاب (", project.students.length, ")"] }),
          a.jsxs("div", {
            style: { display: "flex", gap: 8, flexWrap: "wrap" },
            children: [
              a.jsxs("button", { type: "button", className: "btn btn-secondary btn-sm", onClick: () => j7(project.part), children: [a.jsx(Ze, { size: 15 }), " قالب الاستيراد"] }),
              project.students.length > 0 && a.jsxs("button", { type: "button", className: "btn btn-secondary btn-sm", onClick: () => O7(project), children: [a.jsx(ca, { size: 15 }), " تصدير Excel"] }),
              a.jsxs("button", { type: "button", className: "btn btn-primary btn-sm", onClick: () => fileRef.current && fileRef.current.click(), disabled: busy, children: [a.jsx(me, { size: 15 }), " ", busy ? "جارٍ القراءة…" : "استيراد من Excel (ملف أو عدة ملفات)"] })
            ]
          })
        ]
      }),
      a.jsxs("div", {
        className: "alert alert-info",
        children: [
          isGen
            ? "الأعمدة المطلوبة: «رقم الجلوس» و«الاسم» (والديانة وعمود «دمج» اختياريًا). يُربط كل طالب بلجنته تلقائيًا من نطاقات أرقام الجلوس."
            : "يمكنك استيراد أكثر من صف دفعة واحدة: إمّا باختيار عدة ملفات Excel معًا، أو استيراد ملف واحد يحتوي على عدة أوراق (Sheets) بحيث يأخذ كل صف اسم ورقته تلقائيًا، أو تكرار الاستيراد مع تفعيل «الإضافة إلى الموجود»."
        ]
      }),
      // خيارات الاستيراد المتعددة
      a.jsxs("div", {
        style: { display: "flex", gap: 12, flexWrap: "wrap", alignItems: "center", marginBottom: 10, padding: "8px 12px", background: "#f8fafc", border: "1px solid var(--border)", borderRadius: 8 },
        children: [
          a.jsxs("label", {
            className: "checkbox-row",
            style: { margin: 0 },
            children: [
              a.jsx("input", { type: "checkbox", checked: importMode === "append", onChange: e => setImportMode(e.target.checked ? "append" : "replace") }),
              " الاستيراد بالإضافة إلى الموجود (لإدراج أكثر من صف أو ملف)"
            ]
          }),
          a.jsxs("label", {
            className: "checkbox-row",
            style: { margin: 0 },
            children: [
              a.jsx("input", { type: "checkbox", checked: allSheets, onChange: e => setAllSheets(e.target.checked) }),
              " قراءة جميع الأوراق (Sheets) داخل الملف وتسمية الصف باسم الورقة"
            ]
          }),
          !isGen && a.jsxs("label", {
            style: { display: "flex", alignItems: "center", gap: 6, fontSize: 12.5 },
            children: [
              a.jsx("strong", { children: "الصف الافتراضي للاستيراد:" }),
              a.jsx("input", {
                className: "input w-md",
                list: "dl-student-grades",
                placeholder: "اختياري (مثال: الصف الأول الإعدادي)",
                value: defaultGrade,
                onChange: e => setDefaultGrade(e.target.value)
              })
            ]
          })
        ]
      }),
      notice && a.jsxs("div", {
        className: `alert alert-${notice.kind}`,
        children: [notice.text, (notice.list || []).map((t, i) => a.jsxs("div", { children: ["• ", t] }, i))]
      }),
      project.students.length ? a.jsxs(a.Fragment, {
        children: [
          // شريط التصفية حسب الصف + تعديل الصف جماعيًا (للكل أو للمعروضين)
          !isGen && a.jsxs("div", {
            style: { display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", marginBottom: 10, padding: "8px 12px", background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: 8 },
            children: [
              a.jsxs("div", {
                className: "chips",
                children: [
                  a.jsx("span", { style: { fontSize: 12.5, fontWeight: 700, color: "#0f4c81", alignSelf: "center" }, children: "الصفوف:" }),
                  a.jsxs("button", { type: "button", className: `chip chip-btn ${gradeFilter === "all" ? "on" : ""}`, onClick: () => { setGradeFilter("all"); setPage(1); }, children: ["الكل ", a.jsx("b", { children: project.students.length })] }),
                  gradeCounts.empty > 0 && a.jsxs("button", { type: "button", className: `chip chip-btn ${gradeFilter === "__empty__" ? "on" : ""}`, onClick: () => { setGradeFilter(gradeFilter === "__empty__" ? "all" : "__empty__"); setPage(1); }, children: ["بلا صف ", a.jsx("b", { children: gradeCounts.empty })] }),
                  gradeCounts.entries.map(([g, cnt]) => a.jsxs("button", { type: "button", className: `chip chip-btn ${gradeFilter === g ? "on" : ""}`, onClick: () => { setGradeFilter(gradeFilter === g ? "all" : g); setPage(1); }, children: [g, " ", a.jsx("b", { children: cnt })] }, g))
                ]
              }),
              a.jsxs("div", {
                style: { display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" },
                children: [
                  a.jsx("strong", { style: { fontSize: 12.5, color: "#0f4c81" }, children: "تعديل الصف للكل:" }),
                  a.jsx("input", {
                    className: "input w-md",
                    list: "dl-student-grades",
                    placeholder: "اكتب أو اختر الصف...",
                    value: bulkGrade,
                    onChange: e => setBulkGrade(e.target.value)
                  }),
                  a.jsxs("button", {
                    type: "button",
                    className: "btn btn-accent btn-sm",
                    onClick: () => applyBulkGrade(false),
                    title: "تطبيق الصف المكتوب على كل الطلاب المعروضين حاليًا حسب التصفية",
                    children: ["تطبيق على ", gradeFilter === "all" && !search ? "الكل" : "المعروضين", " (", filtered.length, ")"]
                  }),
                  gradeCounts.empty > 0 && a.jsxs("button", {
                    type: "button",
                    className: "btn btn-secondary btn-sm",
                    onClick: () => applyBulkGrade(true),
                    children: ["تطبيق على «بلا صف» (", gradeCounts.empty, ")"]
                  })
                ]
              })
            ]
          }),
          a.jsxs("div", {
            className: "toolbar",
            children: [
              a.jsxs("div", { className: "search-box", children: [a.jsx(Kr, { size: 15 }), a.jsx("input", { className: "input", placeholder: "بحث بالاسم أو رقم الجلوس أو الصف أو الفصل", value: search, onChange: e => { setSearch(e.target.value); setPage(1); } })] }),
              a.jsxs("div", {
                className: "chips",
                children: [
                  project.students.some(s => s.merged) && a.jsxs("span", { className: "chip", children: ["دمج ", a.jsx("b", { children: project.students.filter(s => s.merged).length })] }),
                  Object.entries(relCounts).map(([r, cnt]) => a.jsxs("span", { className: "chip", children: [r, " ", a.jsx("b", { children: cnt })] }, r))
                ]
              }),
              a.jsxs("button", {
                type: "button",
                className: "btn btn-secondary btn-sm",
                onClick: () => update({ ...project, students: [...project.students, { id: $u("s"), name: "", seat: "", grade: gradeFilter !== "all" && gradeFilter !== "__empty__" ? gradeFilter : defaultGrade.trim(), cls: "", religion: "", gender: "" }] }),
                children: [a.jsx(fa, { size: 14 }), " طالب"]
              }),
              a.jsxs("button", {
                type: "button",
                className: "btn btn-danger btn-sm",
                onClick: () => { if (window.confirm("حذف كل الطلاب؟")) update({ ...project, students: [], committees: isGen ? project.committees : [], distribution: null }); },
                children: [a.jsx(Cd, { size: 14 }), " حذف الكل"]
              })
            ]
          }),
          a.jsx("div", {
            className: "table-wrap",
            children: a.jsxs("table", {
              className: "data-table",
              children: [
                a.jsx("thead", {
                  children: a.jsxs("tr", {
                    children: [
                      a.jsx("th", { children: "#" }),
                      a.jsx("th", { children: "رقم الجلوس" }),
                      a.jsx("th", { children: "الاسم" }),
                      !isGen && a.jsx("th", { children: "الصف" }),
                      !isGen && a.jsx("th", { children: "الفصل" }),
                      a.jsx("th", { children: "الديانة" }),
                      a.jsx("th", { children: "دمج" }),
                      a.jsx("th", { children: "اللجنة" }),
                      a.jsx("th", {})
                    ]
                  })
                }),
                a.jsx("tbody", {
                  children: slice.map((s, idx) => {
                    const com = F0(project, s);
                    return a.jsxs("tr", {
                      children: [
                        a.jsx("td", { className: "cell-center", children: (curPage - 1) * Dt + idx + 1 }),
                        a.jsx("td", { children: a.jsx("input", { className: "input w-sm", value: s.seat || "", onChange: e => patchStudent(s.id, { seat: e.target.value }) }) }),
                        a.jsx("td", { children: a.jsx("input", { className: "input w-lg", value: s.name || "", onChange: e => patchStudent(s.id, { name: e.target.value }) }) }),
                        !isGen && a.jsx("td", { children: a.jsx("input", { className: "input w-md", list: "dl-student-grades", value: s.grade || "", onChange: e => patchStudent(s.id, { grade: e.target.value }) }) }),
                        !isGen && a.jsx("td", { children: a.jsx("input", { className: "input w-sm", value: s.cls || "", onChange: e => patchStudent(s.id, { cls: e.target.value }) }) }),
                        a.jsx("td", {
                          children: a.jsxs("select", {
                            className: "select",
                            value: wf.normReligion(s.religion) || "",
                            onChange: e => patchStudent(s.id, { religion: e.target.value }),
                            children: [a.jsx("option", { value: "", children: "—" }), a.jsx("option", { value: "مسلم", children: "مسلم" }), a.jsx("option", { value: "مسيحي", children: "مسيحي" })]
                          })
                        }),
                        a.jsx("td", { className: "cell-center", children: a.jsx("input", { type: "checkbox", checked: isMergedStudent(s), onChange: e => patchStudent(s.id, { merged: e.target.checked, incl: e.target.checked ? (s.incl || "دمج") : "" }) }) }),
                        a.jsx("td", { className: "cell-center", children: com ? a.jsx("span", { className: "badge badge-blue", children: com.label || `لجنة ${com.number}` }) : a.jsx("span", { className: "hint", children: "—" }) }),
                        a.jsx("td", { className: "cell-center", children: a.jsx("button", { type: "button", className: "btn btn-danger btn-sm", onClick: () => update({ ...project, students: project.students.filter(x => x.id !== s.id) }), children: a.jsx(Cd, { size: 14 }) }) })
                      ]
                    }, s.id);
                  })
                })
              ]
            })
          }),
          totalPages > 1 && a.jsxs("div", {
            style: { display: "flex", justifyContent: "center", gap: 8, alignItems: "center", marginTop: 10 },
            children: [
              a.jsx("button", { type: "button", className: "btn btn-secondary btn-sm", disabled: curPage <= 1, onClick: () => setPage(curPage - 1), children: "السابق" }),
              a.jsxs("span", { className: "hint", children: ["صفحة ", curPage, " من ", totalPages, " (", filtered.length, " طالبًا)"] }),
              a.jsx("button", { type: "button", className: "btn btn-secondary btn-sm", disabled: curPage >= totalPages, onClick: () => setPage(curPage + 1), children: "التالي" })
            ]
          })
        ]
      }) : a.jsx(it, { icon: jn, title: "لم تُستورد أسماء بعد", children: "استورد ملف Excel (أو عدة ملفات / عدة أوراق داخل نفس الملف) بأسماء الطلاب لتُملأ بها كشوف المناداة وبطاقات الجلوس وكشوف الغياب." })
    ]
  });
}

function U7({ project, update }) {
  const isGen = project.part === "general";
  const jobsList = Pi[project.part];
  const [search, setSearch] = P.useState("");
  const [jobFilter, setJobFilter] = P.useState("");
  const [notice, setNotice] = P.useState(null);
  const [importMode, setImportMode] = P.useState("merge");
  const [editWorkerId, setEditWorkerId] = P.useState(null);

  const floors = P.useMemo(() => [...new Set(project.committees.map(c => Number(c.floorNumber) || 0))].sort((a, b) => a - b), [project.committees]);
  const allGrades = P.useMemo(() => [...new Set(project.students.map(s => s.grade).filter(Boolean))].sort(wf.cmpCls), [project.students]);

  const setStaff = (list, resetDist = true) => update({ ...project, staff: list, ...(resetDist ? { distribution: null } : {}) });
  const patchWorker = (id, patch) => {
    const cur = project.staff.find(w => w.id === id);
    if (!cur) return;
    const next = { ...cur, ...patch };
    if (patch.job !== undefined) next.role = ct(patch.job);
    if (patch.delegation !== undefined) next.delegationType = /محلي/.test(patch.delegation) ? "internal" : "external";
    const invalidate = patch.job !== undefined || patch.fullName !== undefined || patch.fixedFloor !== undefined || patch.workFrom !== undefined || patch.workTo !== undefined || patch.forbiddenGrades !== undefined || patch.forbiddenCommitteeIds !== undefined;
    update({ ...project, staff: project.staff.map(w => w.id === id ? next : w), ...(invalidate ? { distribution: null } : {}) });
  };

  const [triggerImport, importInput] = Nr(".xlsx,.xls,.xlsm,.csv", async file => {
    try {
      const res = await _7(file, project.part, project.committees);
      if (importMode === "replace" && project.staff.length && !window.confirm(`سيُستبدل ${project.staff.length} عاملًا بـ ${res.staff.length} من الملف (مع الاحتفاظ تلقائيًا بقيود ضوابط التوزيع للأسماء المطابقة). متابعة؟`)) {
        return;
      }
      const mRes = mergeImportedStaff(project.staff, res.staff, res.presentCols, importMode, project.part);
      setStaff(mRes.staff);
      const summary = mRes.updatedCount || mRes.preservedConstraintsCount
        ? `تم استيراد ${res.staff.length} عاملًا (تحديث ${mRes.updatedCount}، إضافة ${mRes.addedCount}${mRes.preservedConstraintsCount ? `، مع الحفاظ الكامل على قيود ${mRes.preservedConstraintsCount} عاملًا` : ""}).`
        : `تم استيراد ${res.staff.length} عاملًا.`;
      setNotice({ kind: res.warnings.length ? "warning" : "success", text: summary, list: res.warnings.slice(0, 8) });
    } catch (err) {
      setNotice({ kind: "danger", text: err.message || "تعذر قراءة الملف." });
    }
  });

  const jobCounts = P.useMemo(() => project.staff.reduce((m, w) => m.set(w.job, (m.get(w.job) || 0) + 1), new Map()), [project.staff]);
  const filtered = P.useMemo(() => {
    const q = wf.fold(search);
    return project.staff.filter(w => (!jobFilter || w.job === jobFilter) && (!q || wf.fold(`${w.fullName} ${w.homeSchool} ${w.subject} ${w.gradeRank || ""}`).includes(q)));
  }, [project.staff, search, jobFilter]);

  const dlSubject = P.useMemo(() => Ft($7, project.staff.map(w => w.subject)), [project.staff]);
  const dlTitle = P.useMemo(() => Ft(B7, project.staff.map(w => w.jobTitle)), [project.staff]);
  const dlSchool = P.useMemo(() => Ft([], project.staff.map(w => w.homeSchool)), [project.staff]);
  const dlAdmin = P.useMemo(() => Ft([], project.staff.map(w => w.originAdmin)), [project.staff]);
  const dlRank = P.useMemo(() => Ft(["كبير معلمين", "معلم خبير", "معلم أول أ", "معلم أول", "معلم", "إداري", "كاتب", "عامل خدمات"], project.staff.map(w => w.gradeRank)), [project.staff]);

  const editWorker = editWorkerId ? project.staff.find(w => w.id === editWorkerId) : null;

  return a.jsxs("div", {
    className: "card",
    children: [
      a.jsx("datalist", { id: "dl-subject", children: dlSubject.map(x => a.jsx("option", { value: x }, x)) }),
      a.jsx("datalist", { id: "dl-title", children: dlTitle.map(x => a.jsx("option", { value: x }, x)) }),
      a.jsx("datalist", { id: "dl-school", children: dlSchool.map(x => a.jsx("option", { value: x }, x)) }),
      a.jsx("datalist", { id: "dl-admin", children: dlAdmin.map(x => a.jsx("option", { value: x }, x)) }),
      a.jsx("datalist", { id: "dl-rank", children: dlRank.map(x => a.jsx("option", { value: x }, x)) }),
      a.jsxs("div", {
        className: "card-header",
        children: [
          a.jsxs("h2", { className: "card-title", children: [a.jsx(Za, { size: 18 }), " العاملون (", project.staff.length, ")"] }),
          a.jsxs("div", {
            style: { display: "flex", gap: 8, flexWrap: "wrap" },
            children: [
              a.jsxs("button", { type: "button", className: "btn btn-secondary btn-sm", onClick: () => I7(project.part), children: [a.jsx(Ze, { size: 15 }), " قالب"] }),
              project.staff.length > 0 && a.jsxs("button", { type: "button", className: "btn btn-secondary btn-sm", onClick: () => M7(project), children: [a.jsx(ca, { size: 15 }), " تصدير Excel"] }),
              a.jsxs("button", { type: "button", className: "btn btn-secondary btn-sm", onClick: triggerImport, children: [a.jsx(me, { size: 15 }), " استيراد"] }),
              importInput,
              a.jsxs("button", { type: "button", className: "btn btn-primary btn-sm", onClick: () => setStaff([...project.staff, na(a7(project.part, { job: "ملاحظ" }), project.part)], false), children: [a.jsx(fa, { size: 15 }), " إضافة عامل"] })
            ]
          })
        ]
      }),
      a.jsxs("div", {
        className: "alert alert-info",
        children: [
          "الوظائف والأعمدة مخصّصة تلقائيًا لوضع ", a.jsx("b", { children: isGen ? "الامتحانات العامة (بما فيها الندب وأيام التحضير والدرجة الوظيفية)" : "امتحانات النقل (بدون حقول الندب الخارجي)" }),
          ". يمكنك النقر على زر ", a.jsx("b", { children: "«موانع»" }), " بجانب أي عامل لربط اللجان والصفوف الممنوعة (قرابة حتى الدرجة الرابعة)."
        ]
      }),
      a.jsxs("div", {
        style: { display: "flex", gap: 10, flexWrap: "wrap", alignItems: "center", marginBottom: 10, padding: "8px 12px", background: "#f8fafc", border: "1px solid var(--border)", borderRadius: 8 },
        children: [
          a.jsx("strong", { style: { fontSize: 12.5, color: "#0f4c81" }, children: "وضع الاستيراد:" }),
          a.jsxs("label", {
            className: "checkbox-row",
            style: { margin: 0 },
            children: [
              a.jsx("input", { type: "radio", name: "staffImportMode", checked: importMode === "merge", onChange: () => setImportMode("merge") }),
              " تحديث بيانات الموجودين وإضافة الجدد (يحفظ كافة قيود ضوابط التوزيع والتثبيتات)"
            ]
          }),
          a.jsxs("label", {
            className: "checkbox-row",
            style: { margin: 0 },
            children: [
              a.jsx("input", { type: "radio", name: "staffImportMode", checked: importMode === "append", onChange: () => setImportMode("append") }),
              " إضافة الجدد فقط"
            ]
          }),
          a.jsxs("label", {
            className: "checkbox-row",
            style: { margin: 0 },
            children: [
              a.jsx("input", { type: "radio", name: "staffImportMode", checked: importMode === "replace", onChange: () => setImportMode("replace") }),
              " استبدال القائمة بالملف (مع حفظ قيود الأسماء المطابقة)"
            ]
          })
        ]
      }),
      notice && a.jsxs("div", {
        className: `alert alert-${notice.kind}`,
        children: [notice.text, (notice.list || []).map((t, i) => a.jsxs("div", { children: ["• ", t] }, i))]
      }),
      project.staff.length ? a.jsxs(a.Fragment, {
        children: [
          a.jsxs("div", {
            className: "toolbar",
            children: [
              a.jsxs("div", { className: "search-box", children: [a.jsx(Kr, { size: 15 }), a.jsx("input", { className: "input", placeholder: "بحث بالاسم أو التخصص أو الدرجة", value: search, onChange: e => setSearch(e.target.value) })] }),
              a.jsxs("div", {
                className: "chips",
                children: [
                  a.jsxs("button", { type: "button", className: `chip chip-btn ${jobFilter ? "" : "on"}`, onClick: () => setJobFilter(""), children: ["الكل ", a.jsx("b", { children: project.staff.length })] }),
                  [...jobCounts.entries()].map(([j, c]) => a.jsxs("button", { type: "button", className: `chip chip-btn ${jobFilter === j ? "on" : ""}`, onClick: () => setJobFilter(jobFilter === j ? "" : j), children: [j, " ", a.jsx("b", { children: c })] }, j))
                ]
              })
            ]
          }),
          a.jsx("div", {
            className: "table-wrap",
            children: a.jsxs("table", {
              className: "data-table staff-table",
              children: [
                a.jsx("thead", {
                  children: a.jsxs("tr", {
                    children: [
                      a.jsx("th", { children: "#" }),
                      a.jsx("th", { children: "الاسم" }),
                      a.jsx("th", { children: "النوع" }),
                      a.jsx("th", { children: "العمل باللجنة" }),
                      a.jsx("th", { children: "الدرجة / الكادر" }),
                      a.jsx("th", { children: "التخصص" }),
                      isGen && a.jsx("th", { children: "المدرسة الأصلية" }),
                      isGen && a.jsx("th", { children: "الإدارة الأصلية" }),
                      a.jsx("th", { children: "الرقم القومي" }),
                      a.jsx("th", { children: "التليفون" }),
                      isGen && a.jsx("th", { children: "كود" }),
                      isGen && a.jsx("th", { children: "نوع الندب" }),
                      a.jsx("th", { children: "إقرار الموانع" }),
                      a.jsx("th", { children: "تثبيت الدور" }),
                      isGen && a.jsx("th", { children: "أيام تحضير" }),
                      a.jsx("th", { children: "أيام عمل" }),
                      a.jsx("th", { children: "غياب" }),
                      a.jsx("th", { children: "موانع" }),
                      a.jsx("th", { children: "معتمد" }),
                      a.jsx("th", {})
                    ]
                  })
                }),
                a.jsx("tbody", {
                  children: filtered.map((w, idx) => {
                    const confCount = (w.forbiddenCommitteeIds || []).length + (w.forbiddenGrades || []).length;
                    return a.jsxs("tr", {
                      className: Jd(w) ? "" : "row-other",
                      children: [
                        a.jsx("td", { className: "cell-center", children: idx + 1 }),
                        a.jsx("td", { children: a.jsx("input", { className: "input w-lg", value: w.fullName, onChange: e => patchWorker(w.id, { fullName: e.target.value }) }) }),
                        a.jsx("td", {
                          children: a.jsxs("select", {
                            className: "select",
                            value: w.gender || "",
                            onChange: e => patchWorker(w.id, { gender: e.target.value }),
                            children: [a.jsx("option", { value: "", children: "—" }), a.jsx("option", { value: "ذكر", children: "ذكر" }), a.jsx("option", { value: "أنثى", children: "أنثى" })]
                          })
                        }),
                        a.jsx("td", {
                          children: a.jsx("select", {
                            className: "select",
                            value: w.job,
                            onChange: e => patchWorker(w.id, { job: e.target.value }),
                            children: [...new Set([...jobsList, w.job])].map(j => a.jsx("option", { value: j, children: j }, j))
                          })
                        }),
                        a.jsx("td", { children: a.jsx("input", { className: "input w-sm", list: "dl-rank", placeholder: "الكادر", value: w.gradeRank || "", onChange: e => patchWorker(w.id, { gradeRank: e.target.value }) }) }),
                        a.jsxs("td", { children: [a.jsx("input", { className: "input w-md", list: "dl-subject", value: w.subject, onChange: e => patchWorker(w.id, { subject: e.target.value }) }), a.jsxs("select", { className: "select", value: "", title: "إضافة مادة ثانية للمعلم", onChange: e => e.target.value && patchWorker(w.id, { subject: [w.subject, e.target.value].filter(Boolean).join("، ") }), children: [a.jsx("option", { value: "", children: "+ مادة أخرى" }), Ft($7, project.staff.map(x => x.subject).flatMap(x => String(x || "").split(/[،,]/).map(y => y.trim()))).filter(x => x && !/[،,]/.test(x)).map(x => a.jsx("option", { value: x, children: x }, x))] })] }),
                        isGen && a.jsx("td", { children: a.jsx("input", { className: "input w-lg", list: "dl-school", value: w.homeSchool, onChange: e => patchWorker(w.id, { homeSchool: e.target.value }) }) }),
                        isGen && a.jsx("td", { children: a.jsx("input", { className: "input w-sm", list: "dl-admin", value: w.originAdmin, onChange: e => patchWorker(w.id, { originAdmin: e.target.value }) }) }),
                        a.jsx("td", { children: a.jsx("input", { className: "input w-md", value: w.nationalId, onChange: e => patchWorker(w.id, { nationalId: e.target.value }), inputMode: "numeric" }) }),
                        a.jsx("td", { children: a.jsx("input", { className: "input w-md", value: w.phone, onChange: e => patchWorker(w.id, { phone: e.target.value }) }) }),
                        isGen && a.jsx("td", { children: a.jsx("input", { className: "input w-sm", value: w.empCode, onChange: e => patchWorker(w.id, { empCode: e.target.value }) }) }),
                        isGen && a.jsx("td", { children: a.jsxs("select", { className: "select", value: w.delegation, onChange: e => patchWorker(w.id, { delegation: e.target.value }), children: [a.jsx("option", { value: "", children: "" }), [...new Set([...e7, w.delegation].filter(Boolean))].map(x => a.jsx("option", { value: x, children: x }, x))] }) }),
                        a.jsx("td", { className: "cell-center", children: a.jsx("input", { type: "checkbox", checked: !!w.conflictSigned, title: "وقّع إقرار عدم وجود موانع", onChange: e => patchWorker(w.id, { conflictSigned: e.target.checked }) }) }),
                        a.jsx("td", {
                          children: w.job === "مراقب دور"
                            ? a.jsxs("select", { className: "select", value: w.fixedFloor ?? "", onChange: e => patchWorker(w.id, { fixedFloor: e.target.value === "" ? "" : Number(e.target.value) }), children: [a.jsx("option", { value: "", children: "آلي" }), floors.map(fn => a.jsxs("option", { value: fn, children: [qf(fn)] }, fn))] })
                            : a.jsx("span", { className: "hint", children: "—" })
                        }),
                        isGen && a.jsx("td", { children: a.jsx("input", { className: "input w-xs", type: "number", min: "0", value: w.prepDays ?? "", onChange: e => patchWorker(w.id, { prepDays: e.target.value }) }) }),
                        a.jsx("td", { children: a.jsx("input", { className: "input w-xs", type: "number", min: "0", value: w.workDays, onChange: e => patchWorker(w.id, { workDays: e.target.value }) }) }),
                        a.jsx("td", { children: a.jsx("input", { className: "input w-xs", type: "number", min: "0", value: w.absentDays ?? "", onChange: e => patchWorker(w.id, { absentDays: e.target.value }) }) }),
                        a.jsx("td", {
                          className: "cell-center",
                          children: a.jsxs("button", {
                            type: "button",
                            className: `btn btn-sm ${confCount > 0 ? "btn-danger" : "btn-secondary"}`,
                            onClick: () => setEditWorkerId(w.id),
                            title: "ربط اللجان أو الصفوف الممنوعة (قرابة حتى الدرجة الرابعة) وتواريخ العمل",
                            children: [confCount > 0 ? `موانع (${confCount})` : "موانع"]
                          })
                        }),
                        a.jsx("td", { className: "cell-center", children: a.jsx("input", { type: "checkbox", checked: w.approved !== false, onChange: e => patchWorker(w.id, { approved: e.target.checked }) }) }),
                        a.jsx("td", { className: "cell-center", children: a.jsx("button", { type: "button", className: "btn btn-danger btn-sm", onClick: () => setStaff(project.staff.filter(x => x.id !== w.id)), children: a.jsx(Cd, { size: 14 }) }) })
                      ]
                    }, w.id);
                  })
                })
              ]
            })
          })
        ]
      }) : a.jsx(it, { icon: Za, title: "لا يوجد عاملون", children: "أضف العاملين يدويًا أو استوردهم من Excel." }),
      editWorker && a.jsx("div", {
        className: "modal-backdrop",
        onClick: () => setEditWorkerId(null),
        children: a.jsxs("div", {
          className: "modal-box",
          onClick: e => e.stopPropagation(),
          children: [
            a.jsxs("div", {
              className: "card-header",
              children: [
                a.jsxs("h3", { className: "card-title", children: [a.jsx(V8, { size: 18 }), " موانع القرابة وفترة عمل: ", editWorker.fullName] }),
                a.jsx("button", { type: "button", className: "btn btn-secondary btn-sm", onClick: () => setEditWorkerId(null), children: a.jsx(Mn, { size: 15 }) })
              ]
            }),
            a.jsxs("div", {
              className: "grid-2",
              style: { marginBottom: 12 },
              children: [
                a.jsx(lu, { label: "الوظيفة الفعلية (قبل الندب)", children: a.jsx("input", { className: "input", list: "dl-title", value: editWorker.jobTitle || "", onChange: e => patchWorker(editWorker.id, { jobTitle: e.target.value }) }) }),
                a.jsx(lu, {
                  label: "مستوى الملاحظة",
                  children: a.jsxs("select", {
                    className: "select",
                    value: editWorker.level || "suitable",
                    onChange: e => patchWorker(editWorker.id, { level: e.target.value }),
                    children: Ar.map(lv => a.jsx("option", { value: lv.id, children: lv.label }, lv.id))
                  })
                }),
                a.jsx(lu, { label: "يبدأ العمل من تاريخ", children: a.jsx("input", { className: "input", type: "date", value: editWorker.workFrom || "", onChange: e => patchWorker(editWorker.id, { workFrom: e.target.value }) }) }),
                a.jsx(lu, { label: "ينتهي العمل في تاريخ", children: a.jsx("input", { className: "input", type: "date", value: editWorker.workTo || "", onChange: e => patchWorker(editWorker.id, { workTo: e.target.value }) }) })
              ]
            }),
            a.jsxs("div", {
              className: "field",
              style: { marginBottom: 12 },
              children: [
                a.jsx("label", { children: "لجان محظورة (قرابة حتى الدرجة الرابعة — يُمنع من اللجنة ومن الإشراف على دورها/نطاقها بالكامل)" }),
                project.committees.length ? a.jsx("div", {
                  className: "chips",
                  children: project.committees.map(c => {
                    const on = (editWorker.forbiddenCommitteeIds || []).includes(c.id);
                    return a.jsxs("button", {
                      type: "button",
                      className: `btn btn-sm ${on ? "btn-danger" : "btn-secondary"}`,
                      onClick: () => {
                        const cur = editWorker.forbiddenCommitteeIds || [];
                        patchWorker(editWorker.id, { forbiddenCommitteeIds: on ? cur.filter(id => id !== c.id) : [...cur, c.id] });
                      },
                      children: [c.label, " (", qf(c.floorNumber), ")"]
                    }, c.id);
                  })
                }) : a.jsx("div", { className: "hint", children: "لا توجد لجان مسجلة بعد." })
              ]
            }),
            !isGen && a.jsxs("div", {
              className: "field",
              style: { marginBottom: 12 },
              children: [
                a.jsx("label", { children: "الصفوف الممنوع مراقبتها (وجود قرابة في النقل)" }),
                allGrades.length ? a.jsx("div", {
                  className: "chips",
                  children: allGrades.map(g => {
                    const on = (editWorker.forbiddenGrades || []).includes(g);
                    return a.jsx("button", {
                      type: "button",
                      className: `btn btn-sm ${on ? "btn-danger" : "btn-secondary"}`,
                      onClick: () => {
                        const cur = editWorker.forbiddenGrades || [];
                        patchWorker(editWorker.id, { forbiddenGrades: on ? cur.filter(x => x !== g) : [...cur, g] });
                      },
                      children: g
                    }, g);
                  })
                }) : a.jsx("input", {
                  className: "input",
                  placeholder: "اكتب الصفوف مفصولة بفاصلة",
                  value: (editWorker.forbiddenGrades || []).join("، "),
                  onChange: e => patchWorker(editWorker.id, { forbiddenGrades: e.target.value.split(/[،,;؛]+/).map(x => x.trim()).filter(Boolean) })
                })
              ]
            }),
            a.jsxs("div", {
              className: "grid-2",
              style: { marginBottom: 12 },
              children: [
                a.jsxs("label", { className: "checkbox-row", children: [a.jsx("input", { type: "checkbox", checked: !!editWorker.groundFloorOnly, onChange: e => patchWorker(editWorker.id, { groundFloorOnly: e.target.checked }) }), " عذر صحي: الدور الأرضي فقط"] }),
                a.jsxs("label", { className: "checkbox-row", children: [a.jsx("input", { type: "checkbox", checked: !!editWorker.fullExcuse, onChange: e => patchWorker(editWorker.id, { fullExcuse: e.target.checked }) }), " عذر كلي / استبعاد"] })
              ]
            }),
            a.jsx("div", {
              style: { display: "flex", justifyContent: "flex-end" },
              children: a.jsx("button", { type: "button", className: "btn btn-primary", onClick: () => setEditWorkerId(null), children: "حفظ وإغلاق" })
            })
          ]
        })
      })
    ]
  });
}
