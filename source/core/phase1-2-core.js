/* ============================================================================
 * exam-admin/core/phase1-2-core.js
 * المرحلة 1 والمرحلة 2:
 *  - تفعيل preventHomeSchool افتراضيًا في general (true) وtransfer (false)
 *  - توحيد حقل طلاب الدمج بين incl وmerged في ExamLogic وP0 وUi وR7
 *  - تمرير inclSep, inclCap, ov, sizes من واجهة النقل إلى ExamLogic.distribute
 *  - توسيع ترويسة الامتحان ($i)، الهيكل الوظيفي (Pi)، سجل العامل (na)
 *  - التوافق العكسي الكامل مع بيانات schema: 2 السابقة (It / na)
 *  - ترقية فحص سلامة البيانات والجاهزية (w7) بالكفاية اليومية الفعلية لكل فترة
 *    وبنطاقات مراقبي الأدوار (maxCommitteesPerSupervisor، الافتراضي 4)
 * ============================================================================ */

const DEFAULT_MAX_COM_PER_SUP = 4;

const Qd = {
  defaultInvigilatorsPerCommittee: 2,
  assignFloorSupervisors: true,
  supervisorsPerFloor: 1,
  maxCommitteesPerSupervisor: DEFAULT_MAX_COM_PER_SUP,
  preventSameSubject: true,
  preventHomeSchool: false,
  avoidRepeatCommittee: true,
  avoidRepeatPair: true,
  reserveMode: "all_remaining",
  reserveCount: 4,
  reservePercent: 20,
  strongPerCommittee: "prefer",
  maxAssignmentsPerDay: 0,
  maxConsecutiveWorkDays: 0,
  preventConflictOfInterest: true,
  fairnessMode: "equal",
  supervisorWeight: 1,
  allowConstraintRelaxation: true
};

const Pi = {
  general: [
    "رئيس لجنة",
    "مراقب أول",
    "مراقب دور",
    "ملاحظ",
    "احتياطي",
    "سكرتير اللجنة",
    "عضو شؤون قانونية",
    "عضو تكنولوجي",
    "مندوب استلام أسئلة",
    "أمن وبوابة/تفتيش",
    "الزائرة الصحية/الطبيب",
    "الموجه المقيم",
    "معاون",
    "عامل خدمات",
    "كنترول"
  ],
  transfer: [
    "رئيس لجنة (مدير المدرسة)",
    "مراقب أول",
    "رئيس الكنترول",
    "عضو كنترول",
    "مراقب دور",
    "ملاحظ",
    "احتياطي",
    "مشرف أمن وسلامة",
    "زائرة صحية",
    "معاون",
    "عامل خدمات"
  ]
};

const d7 = ["ملاحظ", "احتياطي", "مراقب دور"];
const e7 = ["منتدب", "ندب محلي"];

const JOB_SYNONYMS = {
  "رئيس لجنة": ["رئيس لجنة", "رئيس لجنة (مدير المدرسة)"],
  "رئيس الكنترول": ["رئيس الكنترول", "رئيس كنترول"],
  "كنترول": ["كنترول", "عضو كنترول", "رئيس الكنترول"],
  "أمن": ["أمن", "أمن وبوابة/تفتيش", "مشرف أمن وسلامة"],
  "الصحة": ["الصحة", "الزائرة الصحية/الطبيب", "زائرة صحية"]
};

function isJobInGroup(job, targets) {
  if (!job || !Array.isArray(targets)) return false;
  if (targets.includes(job)) return true;
  for (const t of targets) {
    const syns = JOB_SYNONYMS[t];
    if (syns && syns.includes(job)) return true;
  }
  return false;
}

function isHeadJob(job) {
  return job === "رئيس لجنة" || job === "رئيس لجنة (مدير المدرسة)";
}

function isControlJob(job) {
  return job === "كنترول" || job === "عضو كنترول" || job === "رئيس الكنترول";
}

function isSecurityJob(job) {
  return job === "أمن" || job === "أمن وبوابة/تفتيش" || job === "مشرف أمن وسلامة";
}

function isHealthJob(job) {
  return job === "الصحة" || job === "الزائرة الصحية/الطبيب" || job === "زائرة صحية";
}

function isMergedStudent(s) {
  if (!s) return false;
  if (s.merged === true) return true;
  if (typeof s.merged === "string" && s.merged.trim() && !/^(لا|0|no|n|false|-|—)$/i.test(wf.fold(s.merged))) return true;
  if (s.incl === true) return true;
  if (typeof s.incl === "string" && s.incl.trim() && !/^(لا|0|no|n|false|-|—)$/i.test(wf.fold(s.incl))) return true;
  return false;
}

function normalizeStudentRecord(s) {
  if (!s || typeof s !== "object") return s;
  const isIncl = isMergedStudent(s);
  const inclVal = typeof s.incl === "string" && s.incl.trim()
    ? s.incl.trim()
    : (isIncl ? (typeof s.merged === "string" && s.merged.trim() ? s.merged.trim() : "دمج") : "");
  return {
    ...s,
    merged: isIncl,
    incl: inclVal,
    inclType: s.inclType || "",
    inclDecisionNo: s.inclDecisionNo || "",
    paperType: s.paperType || "",
    companionName: s.companionName || "",
    cat: s.cat || "",
    lang2: s.lang2 || ""
  };
}

function Li(raw, part) {
  const u = wf.fold(raw || "");
  if (!u) return "";
  if (/رئيس.*كنترول/.test(u)) return part === "transfer" ? "رئيس الكنترول" : "كنترول";
  if (/عضو.*كنترول/.test(u)) return part === "transfer" ? "عضو كنترول" : "كنترول";
  if (/رئيس.*لجن/.test(u)) return part === "transfer" ? "رئيس لجنة (مدير المدرسة)" : "رئيس لجنة";
  if (/مراقب.*اول/.test(u)) return "مراقب أول";
  if (/مراقب/.test(u)) return "مراقب دور";
  if (/احتياط/.test(u)) return "احتياطي";
  if (/ملاحظ/.test(u)) return "ملاحظ";
  if (/ش[وؤ]ون.*قانون|قانوني/.test(u)) return "عضو شؤون قانونية";
  if (/تكنولوج|it|حاسب.*لجن/.test(u)) return "عضو تكنولوجي";
  if (/مندوب.*اس[ءئ]ل|استلام.*اس[ءئ]ل/.test(u)) return "مندوب استلام أسئلة";
  if (/معاون/.test(u)) return "معاون";
  if (/كنترول/.test(u)) return part === "transfer" ? "عضو كنترول" : "كنترول";
  if (/عامل|خدمات|نظافه|فراش/.test(u)) return "عامل خدمات";
  if (/امن|شرط|حراس|تفتيش|بوابه|سلامه/.test(u)) return part === "transfer" ? "مشرف أمن وسلامة" : "أمن وبوابة/تفتيش";
  if (/صح|طبي|زائر|تمريض/.test(u)) return part === "transfer" ? "زائرة صحية" : "الزائرة الصحية/الطبيب";
  if (/موجه/.test(u)) return "الموجه المقيم";
  if (/سكرتير/.test(u)) return "سكرتير اللجنة";
  return String(raw).trim();
}

function $i(part) {
  const isGeneral = part === "general";
  if (isGeneral) {
    return {
      governorate: "",
      directorate: "",
      admin: "",
      sector: "",             // القطاع / لجنة النظام والمراقبة (الكنترول)
      committeeName: "",
      committeeNumber: "",
      questionCenter: "",     // مركز توزيع الأسئلة
      certType: "",
      examRound: "الدور الأول", // الدور الأول / الدور الثاني
      academicYear: "",
      term: "",
      answerSystem: "بوكليت", // بوكليت / بابل شيت / تقليدي
      head: "",
      firstSupervisor: "",
      secretary: "",
      controlHead: "",
      legalMember: "",        // عضو الشؤون القانونية
      techMember: "",         // العضو التكنولوجي
      residentSupervisor: "", // الموجه المقيم
      healthAuthority: "مدير الإدارة الصحية",
      securityAuthority: "مأمور مركز الشرطة",
      opsRoomAuthority: "مدير غرفة العمليات بالإدارة التعليمية",
      studentsEntryMin: 15,
      bookletMin: 0,
      securityLetterDate: "",
      startDate: "",
      endDate: "",
      grades: "",
      logoUrl: ""
    };
  }
  return {
    governorate: "",
    directorate: "",
    admin: "",
    committeeName: "",        // اسم المدرسة
    committeeNumber: "",
    eduStage: "",             // المرحلة التعليمية (ابتدائي / إعدادي / ثانوي)
    schoolShift: "صباحي",     // الفترة الدراسية (صباحي / مسائي)
    academicYear: "",
    term: "",
    certType: "امتحانات النقل",
    grades: "",
    head: "",                 // مدير المدرسة (رئيس اللجنة)
    firstSupervisor: "",      // وكيل المدرسة (المراقب الأول)
    controlHead: "",          // رئيس الكنترول المدرسي
    secretary: "",
    healthAuthority: "",
    securityAuthority: "",
    studentsEntryMin: 15,
    bookletMin: 0,
    securityLetterDate: "",
    startDate: "",
    endDate: "",
    logoUrl: ""
  };
}

function defaultRulesForPart(part) {
  return {
    ...Qd,
    preventHomeSchool: part === "general",
    reserveMode: "fixed",
    reserveCount: 3,
    supervisorsPerFloor: 1,
    maxCommitteesPerSupervisor: DEFAULT_MAX_COM_PER_SUP,
    allowConstraintRelaxation: true
  };
}

function Ma(part) {
  return {
    ...dd(),
    schema: Wn,
    version: "2.2.0",
    part,
    exam: $i(part),
    students: [],
    seatPlan: {
      start: 1,
      step: 1,
      gradeBlock: 0,
      gradeStarts: {},
      blockBy: "",
      classBlock: 100,
      sortGender: "none",
      keepSeats: false,
      mergeMap: {},
      mixMode: "seq",
      mixSizes: {},
      method: "cap",
      cap: 20,
      count: 0,
      balance: true,
      sortByClass: true,
      inclSep: false,
      inclCap: 12,
      ov: {},
      sizes: ""
    },
    notes: "",
    manualSeatEdit: false,
    rules: defaultRulesForPart(part),
    changeLog: [],
    incidentLog: [],
    gateLog: [],
    readinessChecks: {}
  };
}

function It(raw, part) {
  const base = Ma(part);
  if (!raw || typeof raw !== "object") return base;
  // ترقية ذكية متوافقة عكسيًا لقاعدة preventHomeSchool فقط إذا لم يحددها المستخدم صراحةً في الإصدار القديم (schema <= 2 بدون flag)
  const rawRules = raw.rules || {};
  const hasExplicitHomeSchoolRule = raw.rulesVersion >= 3 || rawRules.preventHomeSchool === true;
  const mergedRules = {
    ...base.rules,
    ...rawRules,
    preventHomeSchool: hasExplicitHomeSchoolRule
      ? !!rawRules.preventHomeSchool
      : (part === "general" ? true : !!rawRules.preventHomeSchool),
    maxCommitteesPerSupervisor: Math.max(1, Number(rawRules.maxCommitteesPerSupervisor) || DEFAULT_MAX_COM_PER_SUP),
    allowConstraintRelaxation: rawRules.allowConstraintRelaxation !== false
  };
  const merged = {
    ...base,
    ...raw,
    schema: Wn,
    rulesVersion: Math.max(3, Number(raw.rulesVersion) || 3),
    part,
    exam: { ...base.exam, ...(raw.exam || {}) },
    rules: mergedRules,
    seatPlan: {
      ...base.seatPlan,
      ...(raw.seatPlan || {}),
      ov: (raw.seatPlan && raw.seatPlan.ov && typeof raw.seatPlan.ov === "object") ? raw.seatPlan.ov : {}
    },
    institution: { ...base.institution, ...(raw.institution || {}) },
    committees: Array.isArray(raw.committees) ? raw.committees : [],
    staff: Array.isArray(raw.staff) ? raw.staff.map(w => na(w, part)) : [],
    sessions: Array.isArray(raw.sessions) ? raw.sessions.map(s => ({
      ...s,
      shift: s.shift || "",
      groupLabel: s.groupLabel || "",
      activeCommitteeIds: Array.isArray(s.activeCommitteeIds) ? s.activeCommitteeIds : []
    })) : [],
    students: Array.isArray(raw.students) ? raw.students.map(normalizeStudentRecord) : [],
    pins: Array.isArray(raw.pins) ? raw.pins : [],
    changeLog: Array.isArray(raw.changeLog) ? raw.changeLog : [],
    incidentLog: Array.isArray(raw.incidentLog) ? raw.incidentLog : [],
    gateLog: Array.isArray(raw.gateLog) ? raw.gateLog : [],
    readinessChecks: (raw.readinessChecks && typeof raw.readinessChecks === "object") ? raw.readinessChecks : {}
  };
  return merged;
}

function na(w, part) {
  const src = w && typeof w === "object" ? w : {};
  const job = src.job || (src.role === "supervisor" ? "مراقب دور" : "ملاحظ");
  const fg = Array.isArray(src.forbiddenGrades)
    ? src.forbiddenGrades.filter(Boolean)
    : (typeof src.forbiddenGrades === "string" && src.forbiddenGrades.trim()
      ? src.forbiddenGrades.split(/[،,;؛]+/).map(x => x.trim()).filter(Boolean)
      : []);
  return {
    unavailableDates: [],
    restDates: [],
    excludedSessionIds: [],
    forbiddenCommitteeIds: [],
    forbiddenGrades: fg,
    conflictClasses: [],
    level: "suitable",
    delegationType: part === "general" ? "external" : "internal",
    notes: "",
    jobTitle: "",
    homeSchool: "",
    originAdmin: "",
    nationalId: "",
    phone: "",
    empCode: "",
    delegation: "",
    gender: "",            // ذكر / أنثى
    gradeRank: "",         // الدرجة الوظيفية / الكادر
    conflictSigned: false, // موقف توقيع إقرار الموانع
    prepDays: "",          // أيام التحضير والتسليم الفعلية (للعام)
    workDays: "",
    absentDays: "",
    approved: true,
    fixedFloor: "",
    workFrom: "",
    workTo: "",
    ...src,
    forbiddenGrades: fg,
    job,
    role: src.role || ct(job)
  };
}

// لجنة بلا فترة محددة تعمل صباحًا ومساءً
function committeeInShift(c, shift) {
  return !c.shift || !shift || c.shift === shift;
}

function shiftTagOf(shift) {
  return shift === "صباحي" ? "الفترة الصباحية" : shift === "مسائي" ? "الفترة المسائية" : "";
}

function formatSessionPeriodBadge(s) {
  if (!s) return "";
  const base = s.periodLabel || (`الفترة ${Tr(s.periodNumber || 1)}`);
  const meta = [s.shift, s.groupLabel].filter(Boolean).join(" • ");
  return meta ? `${base} (${meta})` : base;
}

function formatSessionLabel(s, includeSubjects = true) {
  if (!s) return "";
  const day = s.dayLabel || (typeof nt === "function" ? nt(s.date) : "") || "يوم";
  const datePart = s.date ? ` (${s.date})` : "";
  const periodPart = formatSessionPeriodBadge(s);
  const subjPart = includeSubjects && Array.isArray(s.subjects) && s.subjects.length
    ? ` — ${s.subjects.join("، ")}`
    : "";
  return `${day}${datePart} — ${periodPart}${subjPart}`;
}

function mergeImportedStaff(existingStaff, importedStaff, presentCols, mode = "merge", part = "general") {
  const existing = Array.isArray(existingStaff) ? existingStaff : [];
  const imported = Array.isArray(importedStaff) ? importedStaff : [];
  const cols = presentCols instanceof Set ? presentCols : new Set(Array.isArray(presentCols) ? presentCols : []);

  // بناء فهارس المطابقة: الرقم القومي -> كود الموظف -> الاسم المطبع
  const byNid = new Map();
  const byCode = new Map();
  const byName = new Map();
  existing.forEach(w => {
    const nid = String(w.nationalId || "").replace(/\s+/g, "");
    const code = String(w.empCode || "").replace(/\s+/g, "");
    const nameKey = wf.fold(w.fullName || "");
    if (nid && !byNid.has(nid)) byNid.set(nid, w);
    if (code && !byCode.has(code)) byCode.set(code, w);
    if (nameKey && !byName.has(nameKey)) byName.set(nameKey, w);
  });

  const findMatch = imp => {
    const nid = String(imp.nationalId || "").replace(/\s+/g, "");
    const code = String(imp.empCode || "").replace(/\s+/g, "");
    const nameKey = wf.fold(imp.fullName || "");
    if (nid && byNid.has(nid)) return byNid.get(nid);
    if (code && byCode.has(code)) return byCode.get(code);
    if (nameKey && byName.has(nameKey)) return byName.get(nameKey);
    return null;
  };

  if (mode === "append") {
    const added = imported.filter(imp => !findMatch(imp));
    return {
      staff: [...existing, ...added],
      updatedCount: 0,
      addedCount: added.length,
      preservedConstraintsCount: existing.length
    };
  }

  // خريطة الحقول المرتبطة بكل عمود في الإكسل: إن لم يوجد العمود في الملف نُبقي القيمة القديمة كاملة
  const colFieldMap = [
    ["job", "job"],
    ["title", "jobTitle"],
    ["subject", "subject"],
    ["school", "homeSchool"],
    ["admin", "originAdmin"],
    ["nid", "nationalId"],
    ["phone", "phone"],
    ["code", "empCode"],
    ["kind", "delegation"],
    ["days", "workDays"],
    ["prepDays", "prepDays"],
    ["absentDays", "absentDays"],
    ["level", "level"],
    ["gender", "gender"],
    ["gradeRank", "gradeRank"],
    ["conflictSigned", "conflictSigned"],
    ["approved", "approved"],
    ["classes", "conflictClasses"],
    ["forbGrades", "forbiddenGrades"],
    ["groundFloorOnly", "groundFloorOnly"],
    ["fullExcuse", "fullExcuse"],
    ["excuseReason", "excuseReason"],
    ["unavailableDates", "unavailableDates"],
    ["restDates", "restDates"],
    ["workFrom", "workFrom"],
    ["workTo", "workTo"],
    ["fixedFloor", "fixedFloor"],
    ["forbComs", "forbiddenCommitteeIds"],
    ["notes", "notes"]
  ];

  const combineRecord = (prev, imp) => {
    const merged = {
      ...prev,
      fullName: imp.fullName || prev.fullName,
      id: prev.id, // الحفاظ على نفس المعرف حتى لا تنكسر التثبيتات (pins) ولا الاستبعادات
      excludedSessionIds: Array.isArray(prev.excludedSessionIds) ? prev.excludedSessionIds : []
    };
    colFieldMap.forEach(([colKey, field]) => {
      if (cols.has(colKey)) {
        merged[field] = imp[field];
      }
    });
    if (cols.has("job")) {
      merged.role = ct(merged.job);
    }
    if (cols.has("kind")) {
      merged.delegationType = (/محلي/.test(merged.delegation || "") || part === "transfer") ? "internal" : "external";
    }
    if (!cols.has("gender") && cols.has("nid") && !merged.gender) {
      merged.gender = wf.genderFromNid(merged.nationalId) || "";
    }
    return na(merged, part);
  };

  let updatedCount = 0;
  let addedCount = 0;
  let preservedConstraintsCount = 0;
  const hasAnyConstraint = w => !!(
    w.fullExcuse ||
    w.groundFloorOnly ||
    (w.unavailableDates && w.unavailableDates.length) ||
    (w.restDates && w.restDates.length) ||
    (w.excludedSessionIds && w.excludedSessionIds.length) ||
    (w.forbiddenCommitteeIds && w.forbiddenCommitteeIds.length) ||
    (w.forbiddenGrades && w.forbiddenGrades.length) ||
    (w.conflictClasses && w.conflictClasses.length) ||
    w.workFrom ||
    w.workTo ||
    (w.fixedFloor !== "" && w.fixedFloor != null)
  );

  if (mode === "replace") {
    const nextList = imported.map(imp => {
      const prev = findMatch(imp);
      if (!prev) {
        addedCount++;
        return imp;
      }
      updatedCount++;
      if (hasAnyConstraint(prev)) preservedConstraintsCount++;
      return combineRecord(prev, imp);
    });
    return { staff: nextList, updatedCount, addedCount, preservedConstraintsCount };
  }

  // mode === "merge" (الافتراضي الذكي: تحديث الموجودين + إضافة الجدد + الإبقاء على من لم يرد في الملف)
  const matchedIds = new Set();
  const updatedById = new Map();
  const brandNew = [];
  imported.forEach(imp => {
    const prev = findMatch(imp);
    if (prev && !matchedIds.has(prev.id)) {
      matchedIds.add(prev.id);
      updatedCount++;
      if (hasAnyConstraint(prev)) preservedConstraintsCount++;
      updatedById.set(prev.id, combineRecord(prev, imp));
    } else if (!prev) {
      addedCount++;
      brandNew.push(imp);
    }
  });
  const nextList = [
    ...existing.map(w => updatedById.has(w.id) ? updatedById.get(w.id) : w),
    ...brandNew
  ];
  return { staff: nextList, updatedCount, addedCount, preservedConstraintsCount };
}

function P0(project) {
  if (!project.students.length) return project;
  const { map: byCom } = Bi(project);
  const nextCommittees = project.committees.map(com => {
    const list = byCom.get(com.id) || [];
    const normRel = s => wf.normReligion(s.religion);
    const patch = { studentCount: list.length };
    if (project.part === "transfer" && list.length) {
      const rng = wf.seatRange(list);
      if (rng) { patch.seatFrom = rng.min; patch.seatTo = rng.max; }
    }
    const mergedCount = list.filter(isMergedStudent).length;
    if (list.some(s => normRel(s))) {
      patch.muslim = list.filter(s => !isMergedStudent(s) && normRel(s) === "مسلم").length || "";
      patch.christian = list.filter(s => !isMergedStudent(s) && normRel(s) === "مسيحي").length || "";
    }
    if (mergedCount > 0) {
      patch.merged = mergedCount;
    } else if (project.part === "transfer" || list.some(s => s.incl !== undefined || s.merged !== undefined)) {
      patch.merged = "";
    }
    if (project.part === "transfer") {
      const classes = [...new Set(list.map(s => s.cls).filter(Boolean))];
      patch.classLabel = classes.join("، ");
      patch.grade = [...new Set(list.map(s => s.grade).filter(Boolean))].join("، ");
      const segs = l7(list);
      patch.seatSegs = segs.length > 1 ? segs : null;
    }
    return { ...com, ...patch };
  });
  return { ...project, committees: nextCommittees };
}

function parseOvMap(rawOv) {
  if (!rawOv || typeof rawOv !== "object") return undefined;
  const clean = {};
  let any = false;
  for (const [k, v] of Object.entries(rawOv)) {
    const arr = Array.isArray(v)
      ? v.map(x => parseInt(String(x || ""), 10)).filter(x => x > 0)
      : String(v || "").replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 1632)).split(/[،,;؛\s]+/).map(Number).filter(x => x > 0);
    if (arr.length) { clean[k] = arr; any = true; }
  }
  return any ? clean : undefined;
}

function Ui(project, plan) {
  const students = project.students.map(s => normalizeStudentRecord({ ...s }));
  if (!students.length) return { project, issues: ["لا يوجد طلاب. استورد أسماء الطلاب أولًا."] };
  const issues = [];
  const byGrade = new Map();
  students.forEach(s => {
    const g = s.grade || "";
    if (!byGrade.has(g)) byGrade.set(g, []);
    byGrade.get(g).push(s);
  });
  const grades = [...byGrade.keys()].sort(wf.cmpCls);
  let gIdx = 0;
  let nextSeat = Math.max(0, Math.floor(+plan.start || 1));
  const step = Math.max(1, Math.floor(+plan.step || 1));
  const seatedByGrade = new Map();

  grades.forEach(g => {
    const sorted = wf.sortStudents(byGrade.get(g), {
      byClass: !!plan.sortByClass,
      gender: (plan.sortGender === "m" || plan.sortGender === "f") ? plan.sortGender : ""
    });
    const manualStart = Math.floor(+((plan.gradeStarts || {})[g]) || 0);
    const startVal = manualStart > 0
      ? manualStart
      : (plan.gradeBlock > 0 ? Math.floor(+plan.start || 1) + gIdx * Math.floor(+plan.gradeBlock) : nextSeat);
    const res = wf.assignSeats(sorted, {
      start: startVal,
      step,
      mode: plan.keepSeats ? "fill" : "all",
      blockBy: plan.blockBy || "",
      blockSize: plan.classBlock || 100
    });
    issues.push(...res.issues);
    sorted.forEach(s => { if (res.seats[s.id] !== undefined) s.seat = res.seats[s.id]; });
    const nums = sorted.map(s => wf.seatNum(s)).filter(n => n !== null);
    nextSeat = (nums.length ? Math.max(...nums) : startVal) + step;
    seatedByGrade.set(g, wf.sortBySeat(sorted));
    gIdx += 1;
  });

  // تجميع الصفوف المشتركة في لجان مدمجة
  const groups = [];
  const mergeIdx = new Map();
  grades.forEach(g => {
    const key = (plan.mergeMap || {})[g] || "";
    if (!key) { groups.push([g]); return; }
    if (!mergeIdx.has(key)) { mergeIdx.set(key, groups.length); groups.push([]); }
    groups[mergeIdx.get(key)].push(g);
  });

  // تمرير خيارات الدمج والتخصيص الكاملة إلى ExamLogic.distribute
  const distOpts = {
    method: plan.method || "cap",
    cap: plan.cap,
    count: plan.count,
    balance: plan.balance !== false,
    inclSep: !!plan.inclSep,
    inclCap: Math.max(1, Number(plan.inclCap) || 12)
  };
  if (plan.sizes && distOpts.method === "custom") {
    const parsedSizes = typeof plan.sizes === "string" ? wf.parseSizes(plan.sizes) : { sizes: plan.sizes, bad: [] };
    if (parsedSizes.bad && parsedSizes.bad.length) {
      issues.push("قيم غير صالحة في أعداد اللجان المخصّصة: " + parsedSizes.bad.join("، "));
    }
    distOpts.sizes = parsedSizes.sizes;
  }
  const ovMap = parseOvMap(plan.ov);
  if (ovMap) distOpts.ov = ovMap;

  const builtCommittees = [];
  const studentToCom = new Map();

  groups.forEach(gList => {
    let slices = [];
    if (gList.length === 1) {
      const distRes = wf.distribute(seatedByGrade.get(gList[0]), distOpts);
      issues.push(...distRes.issues);
      slices = distRes.committees.map(c => ({ ids: c.ids, tag: c.tag, kind: c.kind }));
    } else {
      const allStudents = gList.flatMap(g => seatedByGrade.get(g));
      // فصل طلاب الدمج عند تفعيل inclSep حتى في اللجان المشتركة بين صفّين
      const inclStudents = distOpts.inclSep ? allStudents.filter(isMergedStudent) : [];
      const regStudents = distOpts.inclSep ? allStudents.filter(s => !isMergedStudent(s)) : allStudents;
      const distRes = wf.distribute(regStudents, distOpts);
      issues.push(...distRes.issues);
      const count = distRes.committees.length;
      if (plan.mixMode === "custom") {
        const perGrade = gList.map(g => {
          const list = distOpts.inclSep ? seatedByGrade.get(g).filter(s => !isMergedStudent(s)) : seatedByGrade.get(g);
          const sizes = String((plan.mixSizes || {})[g] || "")
            .replace(/[٠-٩]/g, d => String(d.charCodeAt(0) - 1632))
            .split(/[^0-9]+/).map(Number).filter(n => n > 0);
          if (!sizes.length) {
            issues.push(`اكتب أعداد «${g}» في كل لجنة (أرقامًا مفصولة بفواصل).`);
            return [list];
          }
          const out = [];
          let pos = 0;
          sizes.forEach(sz => { if (pos < list.length) { out.push(list.slice(pos, pos + sz)); pos += sz; } });
          if (pos < list.length) {
            const last = sizes[sizes.length - 1];
            const rem = list.length - pos;
            let extra = 0;
            while (pos < list.length) { out.push(list.slice(pos, pos + last)); pos += last; extra += 1; }
            issues.push(`مجموع أعداد «${g}» أقل من طلابه، فأُضيف ${rem} طالبًا في ${extra} لجنة بعدد آخر لجنة (${last}).`);
          }
          return out;
        });
        const maxLen = Math.max(0, ...perGrade.map(arr => arr.length));
        slices = Array.from({ length: maxLen }, (_, idx) => ({
          ids: perGrade.flatMap(arr => (arr[idx] || []).map(s => s.id)),
          tag: "",
          kind: ""
        })).filter(sl => sl.ids.length);
      } else if (plan.mixMode === "mix" && ["cap", "count", "rr"].includes(distOpts.method) && count > 0) {
        const chunksByGrade = gList.map(g => {
          const list = distOpts.inclSep ? seatedByGrade.get(g).filter(s => !isMergedStudent(s)) : seatedByGrade.get(g);
          return o7(list, count);
        });
        slices = Array.from({ length: count }, (_, idx) => ({
          ids: gList.flatMap((_, gi) => (chunksByGrade[gi][idx] || []).map(s => s.id)),
          tag: (distRes.committees[idx] && distRes.committees[idx].tag) || "",
          kind: ""
        }));
      } else {
        if (plan.mixMode === "mix") {
          issues.push("المزج المتوازن يعمل مع طرق «بالسعة» و«بعدد اللجان» و«الدائري» فقط؛ استُعمل الترتيب المتتابع.");
        }
        slices = distRes.committees.map(c => ({ ids: c.ids, tag: c.tag, kind: c.kind }));
      }
      if (inclStudents.length) {
        const inclRes = wf.distribute(inclStudents, { method: "cap", cap: distOpts.inclCap, balance: distOpts.balance });
        issues.push(...inclRes.issues);
        inclRes.committees.forEach(c => slices.push({ ids: c.ids, tag: "دمج", kind: "incl" }));
      }
    }

    slices.forEach(sl => {
      const no = builtCommittees.length + 1;
      const com = st(
        { ...project, committees: builtCommittees },
        {
          number: no,
          label: `لجنة ${no}`,
          place: "",
          requiredInvigilators: project.rules.defaultInvigilatorsPerCommittee || 2,
          grade: gList.join("، "),
          classLabel: sl.tag,
          kind: sl.kind || ""
        }
      );
      builtCommittees.push(com);
      sl.ids.forEach(id => studentToCom.set(id, com.id));
    });
  });

  students.forEach(s => { s.committeeId = studentToCom.get(s.id) || ""; });
  let nextProj = { ...project, students, committees: builtCommittees, distribution: null };
  nextProj = P0(nextProj);
  return { project: nextProj, issues };
}

function getFloorClusters(committees, maxPerSup) {
  const limit = Math.max(1, Number(maxPerSup) || DEFAULT_MAX_COM_PER_SUP);
  const byFloor = new Map();
  committees
    .filter(c => c.isActive !== false)
    .sort((a, b) => Number(a.number) - Number(b.number))
    .forEach(c => {
      const fn = Number(c.floorNumber) || 0;
      if (!byFloor.has(fn)) byFloor.set(fn, []);
      byFloor.get(fn).push(c);
    });
  const letters = ["أ", "ب", "ج", "د", "هـ", "و", "ز", "ح", "ط", "ي"];
  const clusters = [];
  const floors = [...byFloor.keys()].sort((a, b) => a - b);
  for (const fn of floors) {
    const list = byFloor.get(fn);
    if (list.length <= limit) {
      clusters.push({
        id: `f${fn}_0`,
        floorNumber: fn,
        clusterIndex: 0,
        label: qf(fn),
        shortLabel: `${qf(fn)}`,
        committeeIds: list.map(c => c.id),
        committeeNumbers: list.map(c => c.number),
        committees: list
      });
    } else {
      const numClusters = Math.ceil(list.length / limit);
      const baseSize = Math.floor(list.length / numClusters);
      const rem = list.length % numClusters;
      let start = 0;
      for (let i = 0; i < numClusters; i++) {
        const size = baseSize + (i < rem ? 1 : 0);
        const chunk = list.slice(start, start + size);
        start += size;
        const suffix = letters[i] || String(i + 1);
        const rangeTxt = chunk.length > 1 ? `لجان ${chunk[0].number}–${chunk[chunk.length - 1].number}` : `لجنة ${chunk[0].number}`;
        clusters.push({
          id: `f${fn}_${i}`,
          floorNumber: fn,
          clusterIndex: i,
          label: `${qf(fn)} (${suffix}) — ${rangeTxt}`,
          shortLabel: `${qf(fn)} (${suffix})`,
          committeeIds: chunk.map(c => c.id),
          committeeNumbers: chunk.map(c => c.number),
          committees: chunk
        });
      }
    }
  }
  return clusters;
}

function b7(project) {
  const ex = project.exam;
  const activeCom = project.committees.filter(c => c.isActive !== false);
  const distStaff = project.staff.filter(Jd);
  const maxPerSup = Math.max(1, Number((project.rules || {}).maxCommitteesPerSupervisor) || DEFAULT_MAX_COM_PER_SUP);
  // المطلوب لأكبر فترة على حدة (لا تُجمع لجان الصباحي مع المسائي)
  const needOf = list => list.reduce((acc, c) => acc + (Number(c.requiredInvigilators) || 2), 0);
  const peakCom = ["صباحي", "مسائي"].map(sh => activeCom.filter(c => committeeInShift(c, sh))).sort((x, y) => needOf(y) - needOf(x))[0];
  const reqInv = needOf(peakCom);
  const clusters = getFloorClusters(peakCom, maxPerSup);
  const reqSup = project.rules.assignFloorSupervisors !== false
    ? clusters.length * Math.max(1, Number(project.rules.supervisorsPerFloor) || 1)
    : 0;
  const checks = [];
  const push = (key, label, ok, hint, tab, warn) => checks.push({ key, label, ok, hint, tab, warn });

  push("info", "بيانات الامتحان والترويسة", !!(ex.admin && ex.committeeName && ex.academicYear), "أكمل الإدارة والاسم والعام الدراسي", "info");
  push("sched", "جدول الامتحان", project.sessions.length > 0, "أضف أيام وفترات الامتحان", "schedule");
  push("com", project.part === "general" ? "اللجان الفرعية ونطاقات الجلوس" : "لجان المدرسة", activeCom.length > 0, project.part === "general" ? "أدخل اللجان وأرقام الجلوس" : "استورد الطلاب ثم ابنِ اللجان", "committees");
  push("stu", "أسماء الطلاب (اختياري للتوزيع)", project.students.length > 0, "يمكنك التوزيع مباشرةً من أعداد الطلاب واللجان فقط", "students", true);
  push("staff", "العاملون", project.staff.length > 0, "أضف العاملين أو استوردهم", "workers");
  push("cap", `كفاية الملاحظين والمراقبين (المطلوب ${reqInv + reqSup} لكل فترة كاملة)`, distStaff.length >= (reqInv + reqSup) && reqInv > 0, `المتاح ${distStaff.length} (${reqInv} ملاحظ + ${reqSup} مراقب دور)`, "workers", true);
  push("dist", "توزيع الملاحظين والمراقبين", !!project.distribution, "شغّل التوزيع الآلي", "distribution");
  if (project.part === "general") {
    push("head", "رئيس اللجنة والمراقب الأول", !!(project.staff.find(w => isHeadJob(w.job)) || ex.head), "سمِّ رئيس اللجنة", "workers", true);
    const unsigned = project.staff.filter(w => !w.conflictSigned).length;
    push("conflict", "توقيع إقرارات الموانع", project.staff.length > 0 && unsigned === 0, `${unsigned} عامل لم يُوثّق توقيعه بعد`, "workers", true);
  }
  return checks;
}

function w7(project) {
  const issues = [];
  const push = (level, text, tab) => issues.push({ level, text, tab });
  const rules = { ...Qd, ...(project.rules || {}) };
  const activeCom = project.committees.filter(c => c.isActive !== false);
  const dupNums = project.committees.filter((c, i) => project.committees.some((o, j) => j < i && String(o.number) === String(c.number) && committeeInShift(o, c.shift))).map(c => String(c.number));
  if (dupNums.length) push("error", `أرقام لجان مكررة: ${[...new Set(dupNums)].join("، ")}`, "committees");

  if (project.part === "general") {
    const ranged = activeCom.map(c => ({ c, r: Hd(c) }));
    ranged.filter(x => !x.r && (x.c.seatFrom !== "" || x.c.seatTo !== "")).forEach(x => {
      push("error", `لجنة ${x.c.number}: نطاق الجلوس غير صالح (من ${x.c.seatFrom} إلى ${x.c.seatTo}).`, "committees");
    });
    const sorted = ranged.filter(x => x.r).sort((a, b) => a.r[0] - b.r[0]);
    for (let i = 1; i < sorted.length; i += 1) {
      if (sorted[i].r[0] <= sorted[i - 1].r[1] && committeeInShift(sorted[i - 1].c, sorted[i].c.shift)) {
        push("error", `تداخل أرقام الجلوس بين لجنة ${sorted[i - 1].c.number} (${sorted[i - 1].r.join("–")}) ولجنة ${sorted[i].c.number} (${sorted[i].r.join("–")}).`, "committees");
      } else if (sorted[i].r[0] > sorted[i - 1].r[1] + 1) {
        push("warn", `فجوة في أرقام الجلوس بعد لجنة ${sorted[i - 1].c.number} (من ${sorted[i - 1].r[1] + 1} إلى ${sorted[i].r[0] - 1}).`, "committees");
      }
    }
    activeCom.forEach(c => {
      const rng = Hd(c);
      const sum = (Number(c.muslim) || 0) + (Number(c.christian) || 0) + (Number(c.merged) || 0);
      if (rng && sum && sum !== rng[1] - rng[0] + 1) {
        push("warn", `لجنة ${c.number}: مسلم+مسيحي+دمج (${sum}) لا يساوي عدد الطلاب (${rng[1] - rng[0] + 1}).`, "committees");
      }
    });
  }

  if (project.students.length) {
    const noSeat = project.students.filter(s => !s.seat).length;
    if (noSeat) push("warn", `${noSeat} طالب بلا رقم جلوس.`, "students");
    const dupSeats = wf.findDupSeats(project.students);
    if (dupSeats.length) {
      push("error", `أرقام جلوس مكررة (${dupSeats.length}): ${dupSeats.slice(0, 5).map(x => x.seat).join("، ")}`, "students");
    }
    const orphan = project.students.filter(s => s.seat && !F0(project, s)).length;
    if (orphan) {
      push("error", project.part === "general" ? `${orphan} طالب أرقام جلوسهم خارج نطاقات اللجان.` : `${orphan} طالب غير مسندين للجان. ابنِ اللجان.`, "committees");
    }
    if (project.part === "general") {
      activeCom.forEach(c => {
        const rng = Hd(c);
        if (!rng) return;
        const cnt = project.students.filter(s => {
          const n = Er(s.seat);
          return n !== null && n >= rng[0] && n <= rng[1];
        }).length;
        const cap = rng[1] - rng[0] + 1;
        if (cnt !== cap) push("warn", `لجنة ${c.number}: نطاقها ${cap} مقعدًا والأسماء المستوردة ${cnt}.`, "students");
      });
    }
  }

  project.sessions.forEach(s => {
    const pBadge = formatSessionPeriodBadge(s);
    if (!s.subjects || !s.subjects.length) push("warn", `فترة ${s.date || "؟"} (${pBadge}): بلا مادة.`, "schedule");
    if (!s.startTime || !s.endTime) {
      push("warn", `فترة ${s.date || "؟"} (${pBadge}): توقيت البداية/النهاية ناقص.`, "schedule");
    } else if (s.endTime <= s.startTime) {
      push("error", `فترة ${s.date} (${pBadge}): النهاية قبل البداية.`, "schedule");
    }
  });
  const sessKeys = project.sessions.map(s => `${s.date}|${s.shift || ""}|${s.periodNumber}|${wf.fold(s.groupLabel || "")}`);
  const dupSeen = new Set();
  sessKeys.forEach((k, i) => {
    if (sessKeys.indexOf(k) !== i && !dupSeen.has(k)) {
      dupSeen.add(k);
      const s = project.sessions[i];
      push("error", `فترتان متطابقتان في اليوم والفترة والفئة: ${s.date || "؟"} / ${formatSessionPeriodBadge(s)}`, "schedule");
    }
  });

  const names = project.staff.map(w => wf.fold(w.fullName));
  const dupNames = [...new Set(names.filter((n, i) => n && names.indexOf(n) !== i))];
  if (dupNames.length) push("warn", `أسماء عاملين مكررة (${dupNames.length}). راجع أن كل شخص مسجل مرة واحدة.`, "workers");
  const noJob = project.staff.filter(w => !w.job).length;
  if (noJob) push("error", `${noJob} عامل بلا عمل باللجنة.`, "workers");

  // فحص الكفاية اليومية الفعلية لكل فترة على حدة + تغطية مراقبي الأدوار حسب نطاقات اللجان (Clusters)
  const distStaff = project.staff.filter(Jd);
  const inst = t7(project);
  const maxPerSup = Math.max(1, Number(rules.maxCommitteesPerSupervisor) || DEFAULT_MAX_COM_PER_SUP);

  if (project.sessions.length && activeCom.length && distStaff.length) {
    ie(project.sessions).forEach(ses => {
      const sesCom = (Array.isArray(ses.activeCommitteeIds) && ses.activeCommitteeIds.length > 0)
        ? activeCom.filter(c => ses.activeCommitteeIds.includes(c.id))
        : activeCom;
      const sesLabel = `${ses.dayLabel || nt(ses.date) || "يوم"} (${ses.date || "—"}) — ${formatSessionPeriodBadge(ses)}`;
      if (!sesCom.length) {
        push("warn", `الفترة ${sesLabel}: لا توجد لجان نشطة محددة لهذه الفترة.`, "schedule");
        return;
      }
      const needInv = sesCom.reduce((acc, c) => acc + Math.max(1, Number(c.requiredInvigilators) || rules.defaultInvigilatorsPerCommittee || 2), 0);
      const clusters = getFloorClusters(sesCom, maxPerSup);
      const needSup = rules.assignFloorSupervisors !== false
        ? clusters.length * Math.max(1, Number(rules.supervisorsPerFloor) || 1)
        : 0;

      let exclSubj = 0, exclLeave = 0, exclHome = 0, exclOther = 0;
      let eligibleInv = 0, eligibleSup = 0, eligibleTotal = 0;

      distStaff.forEach(w => {
        if (w.fullExcuse) { exclOther++; return; }
        if (ses.date && ((w.unavailableDates || []).includes(ses.date) || (w.restDates || []).includes(ses.date) || (w.workFrom && ses.date < w.workFrom) || (w.workTo && ses.date > w.workTo))) {
          exclLeave++; return;
        }
        if (ses.id && (w.excludedSessionIds || []).includes(ses.id)) { exclOther++; return; }
        if (rules.preventHomeSchool && w.delegationType === "external") {
          const sn = ft(inst.schoolName || "");
          const hs = ft(w.homeSchool || "");
          if (sn && hs && sn === hs) { exclHome++; return; }
        }
        if (rules.preventSameSubject && u7(w.subject, ses.subjects)) {
          exclSubj++; return;
        }
        eligibleTotal++;
        const r = w.role || ct(w.job);
        if (r === "invigilator" || r === "both") eligibleInv++;
        if ((r === "supervisor" || r === "both") && jf(w) !== "needs_companion") eligibleSup++;
      });

      const totalNeed = needInv + needSup;
      if (eligibleTotal < totalNeed) {
        const deficit = totalNeed - eligibleTotal;
        const details = [
          exclSubj ? `${exclSubj} تخصص المادة` : "",
          exclLeave ? `${exclLeave} إجازة/راحة` : "",
          exclHome ? `${exclHome} مدرسة أصلية` : "",
          exclOther ? `${exclOther} عذر/استبعاد` : ""
        ].filter(Boolean).join("، ");
        push(
          "error",
          `عجز يومي في ${sesLabel}: المطلوب ${totalNeed} (${needInv} ملاحظ + ${needSup} مراقب دور) والمتاح الفعلي ${eligibleTotal} فقط${details ? ` (بعد استبعاد: ${details})` : ""} — مقدار العجز: ${deficit}.`,
          "distribution"
        );
      } else if (eligibleInv < needInv) {
        push(
          "warn",
          `نقص ملاحظين في ${sesLabel}: المطلوب ${needInv} ملاحظًا والمتاح بصفة ملاحظ ${eligibleInv} (عجز ${needInv - eligibleInv}).`,
          "workers"
        );
      }

      if (needSup > 0 && eligibleSup < needSup) {
        push(
          "warn",
          `عجز مراقبي الأدوار في ${sesLabel}: عدد النطاقات ${clusters.length} (بمعدل حتى ${maxPerSup} لجان/مراقب)، المطلوب ${needSup} مراقب دور والمتاح بصلاحية مراقب ${eligibleSup} فقط (عجز ${needSup - eligibleSup}).`,
          "workers"
        );
      }
    });
  } else if (project.sessions.length && distStaff.length) {
    const needInv = activeCom.reduce((acc, c) => acc + (Number(c.requiredInvigilators) || 2), 0);
    if (distStaff.length < needInv) push("error", `الملاحظون (${distStaff.length}) أقل من المطلوب لفترة واحدة (${needInv}).`, "workers");
  }

  // فحص تغطية مراقبي الأدوار على مستوى توزيع اللجان الكلي
  if (activeCom.length && rules.assignFloorSupervisors !== false) {
    const allClusters = getFloorClusters(activeCom, maxPerSup);
    const supPool = distStaff.filter(w => {
      const r = w.role || ct(w.job);
      return (r === "supervisor" || r === "both") && !w.fullExcuse && jf(w) !== "needs_companion";
    });
    const minNeededSup = allClusters.length * Math.max(1, Number(rules.supervisorsPerFloor) || 1);
    if (allClusters.length > 0 && supPool.length < minNeededSup) {
      push(
        "warn",
        `تغطية مراقبي الأدوار: لديك ${activeCom.length} لجنة موزعة على ${allClusters.length} نطاق/دور (مراقب لكل ${maxPerSup} لجان كحد أقصى). المطلوب ${minNeededSup} مراقب دور والمسجل حاليًا ${supPool.length}.`,
        "workers"
      );
    }
  }

  if (project.part === "general") {
    if (project.staff.filter(w => isHeadJob(w.job)).length > 1) {
      push("warn", "أكثر من رئيس لجنة في سجل العاملين.", "workers");
    }
    const noNid = project.staff.filter(w => !w.nationalId).length;
    if (noNid && project.staff.length) {
      push("warn", `${noNid} عامل بلا رقم قومي. لا يمنع ذلك التوزيع، وتظهر خانته فارغة في النماذج لتُكتب يدويًا.`, "workers");
    }
    const noRank = project.staff.filter(w => !w.gradeRank).length;
    if (noRank && project.staff.length) {
      push("warn", `${noRank} عامل بلا درجة وظيفية/كادر (مهم لكشوف استحقاق المكافآت).`, "workers");
    }
  }
  return issues;
}
