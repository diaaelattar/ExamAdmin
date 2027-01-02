/* ============================================================================
 * exam-admin/ui/reports-hub.js
 * مركز التقارير والنماذج المطوّر (5 حزم رسمية، شارات [عام]/[نقل]/[مشترك]،
 * فلترة تلقائية، شريط إعدادات طباعة ذكي، مقاس A4/A3، والطباعة المجمّعة)
 * ============================================================================ */

const PACK_MAP_LEGACY = {
  // الحزمة 1: التشكيل الإداري والموانع
  "staff-meeting": "pack_admin",
  "clearance": "pack_admin",
  "no-impediments": "pack_admin",
  "pledge-phone": "pack_admin",
  "control-team": "pack_admin",
  "sorting-team": "pack_admin",
  "callout-match": "pack_admin",
  "seat-team": "pack_admin",
  "workers-origin": "pack_admin",
  "staff-all": "pack_admin",
  "id-cards": "pack_admin",
  "excused": "pack_admin",
  "substitutes": "pack_admin",
  "instr-invigilators": "pack_admin",
  "instr-supervisors": "pack_admin",
  "instr-workers": "pack_admin",
  "workers-assign": "pack_admin",
  "helpers-assign": "pack_admin",
  "night-guard": "pack_admin",

  // الحزمة 2: اللجان والطلاب والتنظيم المكاني
  "committee-guide": "pack_spatial",
  "committee-cover": "pack_spatial",
  "booklet-cover": "pack_spatial",
  "door-number": "pack_spatial",
  "file-covers": "pack_spatial",
  "signboards": "pack_spatial",
  "callout-religion": "pack_spatial",
  "callout": "pack_spatial",
  "id-verify": "pack_spatial",
  "id-verify-staff": "pack_spatial",
  "seat-cards": "pack_spatial",
  "desk-labels": "pack_spatial",
  "bell": "pack_spatial",
  "schedule-sheet": "pack_spatial",

  // الحزمة 3: محاضر يوم الامتحان والكنترول
  "open-envelope": "pack_examday",
  "control-minutes": "pack_examday",
  "envelopes": "pack_examday",
  "form114": "pack_examday",
  "replace-observer": "pack_examday",
  "swap-log": "pack_examday",
  "head-rounds": "pack_examday",
  "files-index": "pack_examday",
  "booklet-log": "pack_examday",
  "attendance-stats": "pack_examday",
  "absence": "pack_examday",
  "absence-names": "pack_examday",

  // الحزمة 4: التوزيع والمراقبة والطوارئ والعدالة
  "att-delegated": "pack_dist",
  "att-local": "pack_dist",
  "att-staff": "pack_dist",

  // الحزمة 5: الأمن والصحة والشؤون المالية
  "health-letter": "pack_security",
  "security-letter": "pack_security",
  "security-officer": "pack_security",
  "gate-security": "pack_security",
  "gate-log": "pack_security"
};

// النماذج التي تخص وضع الامتحانات العامة فقط من الكتالوج القديم
const LEGACY_GENERAL_ONLY = new Set([
  "health-letter",
  "security-letter",
  "security-officer",
  "gate-security",
  "gate-log",
  "form114",
  "night-guard",
  "att-delegated",
  "att-local",
  "workers-origin"
]);

const to = [
  { id: "pack_admin", title: "1. التشكيل الإداري والموانع (ما قبل الامتحان)" },
  { id: "pack_spatial", title: "2. اللجان والطلاب والتنظيم المكاني" },
  { id: "pack_examday", title: "3. محاضر يوم الامتحان والكنترول (التفتيش)" },
  { id: "pack_dist", title: "4. التوزيع والمراقبة والطوارئ والعدالة" },
  { id: "pack_security", title: "5. الأمن والصحة والشؤون المالية" }
];

const ALL_LEGACY_TAGGED = [...J7, ...Q7, ...ao].map(r => {
  const parts = r.parts
    ? r.parts
    : (LEGACY_GENERAL_ONLY.has(r.id) ? ["general"] : ["general", "transfer"]);
  return {
    opts: [],
    ...r,
    parts,
    group: PACK_MAP_LEGACY[r.id] || "pack_admin",
    legacy: true
  };
});

const ro = [
  ...SHARED_REPORTS_NEW,
  ...GENERAL_REPORTS_NEW,
  ...TRANSFER_REPORTS_NEW,
  ...ALL_LEGACY_TAGGED
].map(r => ({
  parts: ["general", "transfer"],
  opts: [],
  ...r
}));

const co = part => ro.filter(r => r.parts.includes(part));

function badgeForReport(r) {
  const hasG = r.parts.includes("general");
  const hasT = r.parts.includes("transfer");
  if (hasG && hasT) return { cls: "both", txt: "مشترك" };
  if (hasG) return { cls: "general", txt: "عام" };
  return { cls: "transfer", txt: "نقل" };
}

function So({ project }) {
  const [selectedId, setSelectedId] = P.useState("");
  const [search, setSearch] = P.useState("");
  const optsKey = `exam_admin_report_opts_${project.part}`;
  const [allOpts, setAllOpts] = P.useState(() => {
    try { return JSON.parse(window.localStorage.getItem(optsKey) || "{}"); } catch { return {}; }
  });
  const [fillNames, setFillNames] = P.useState(true);
  const [showSigns, setShowSigns] = P.useState(true);
  const [fontSize, setFontSize] = P.useState("medium");
  const [paperSize, setPaperSize] = P.useState("A4");
  const [blankCount, setBlankCount] = P.useState(0);
  const [batchPack, setBatchPack] = P.useState("");
  const [batchSesId, setBatchSesId] = P.useState((project.sessions[0] && project.sessions[0].id) || "all");
  const [scopeShift, setScopeShift] = P.useState(() => {
    const has = x => (project.sessions || []).some(s => s.shift === x);
    return has("صباحي") && has("مسائي") ? "صباحي" : "all";
  });
  const [scopeGroup, setScopeGroup] = P.useState("all");

  const distinctShifts = P.useMemo(() => [...new Set((project.sessions || []).map(s => s.shift).filter(Boolean))], [project.sessions]);
  const distinctGroups = P.useMemo(() => [...new Set((project.sessions || []).map(s => s.groupLabel).filter(Boolean))], [project.sessions]);

  const scopedProject = P.useMemo(() => {
    if (scopeShift === "all" && scopeGroup === "all") return project;
    const filteredSes = (project.sessions || []).filter(s =>
      (scopeShift === "all" || (s.shift || "") === scopeShift) &&
      (scopeGroup === "all" || (s.groupLabel || "") === scopeGroup)
    );
    const sesIdSet = new Set(filteredSes.map(s => s.id));
    const nextDist = project.distribution
      ? {
          ...project.distribution,
          sessions: (project.distribution.sessions || []).filter(ds => sesIdSet.has(ds.sessionId)),
          substitutions: (project.distribution.substitutions || []).filter(sb => sesIdSet.has(sb.sessionId))
        }
      : null;
    const shiftTitle = [scopeShift !== "all" ? scopeShift : (project.exam.schoolShift || ""), scopeGroup !== "all" ? scopeGroup : ""].filter(Boolean).join(" — ");
    return {
      ...project,
      exam: {
        ...project.exam,
        schoolShift: shiftTitle || project.exam.schoolShift,
        shiftTag: scopeShift !== "all" ? shiftTagOf(scopeShift) : "",
        grades: scopeGroup !== "all" ? scopeGroup : project.exam.grades
      },
      committees: (project.committees || []).filter(c => committeeInShift(c, scopeShift !== "all" ? scopeShift : "")),
      sessions: filteredSes,
      distribution: nextDist
    };
  }, [project, scopeShift, scopeGroup]);

  P.useEffect(() => {
    try { window.localStorage.setItem(optsKey, JSON.stringify(allOpts)); } catch {}
  }, [allOpts, optsKey]);

  const effectiveBlank = blankCount > 0;
  const ctx = P.useMemo(() => effectiveBlank ? buildBlankPrintContext(scopedProject, blankCount) : no(scopedProject), [scopedProject, effectiveBlank, blankCount]);
  const available = P.useMemo(() => co(project.part), [project.part]);
  const selected = available.find(r => r.id === selectedId);
  const isDistEngine = selectedId === vs;
  const isBatch = !!batchPack;
  const curOpts = allOpts[selectedId] || {};
  const setOpt = (k, v) => setAllOpts(prev => ({ ...prev, [selectedId]: { ...(prev[selectedId] || {}), [k]: v } }));

  const renderedHtml = P.useMemo(() => {
    setPrintPrefs({ fillNames: effectiveBlank ? false : fillNames, showSigns, fontSize, paperSize });
    if (isBatch) {
      const ids = getBatchPackIds(project.part, batchPack);
      const chunks = [];
      ids.forEach(id => {
        const rep = available.find(r => r.id === id);
        if (!rep) return;
        try {
          const repOpts = { ...(allOpts[id] || {}) };
          if (batchPack === "exam-day" && batchSesId && batchSesId !== "all") repOpts.session = batchSesId;
          chunks.push(rep.render(ctx, repOpts));
        } catch (err) {
          chunks.push(gf(`<div class="rp-note">تعذر بناء (${rep.title}): ${$(err.message)}</div>`));
        }
      });
      return chunks.join("");
    }
    if (!selected) return "";
    try {
      return selected.render(ctx, curOpts);
    } catch (err) {
      return `<section class="rp-page"><div class="rp-note">تعذر بناء النموذج: ${$(err.message)}</div></section>`;
    }
  }, [selected, ctx, curOpts, fillNames, effectiveBlank, showSigns, fontSize, paperSize, isBatch, batchPack, batchSesId, available, project.part, allOpts]);

  const isLand = !isBatch && selected ? (typeof selected.land === "function" ? !!selected.land(curOpts) : !!selected.land) : false;
  const effPaper = (!isBatch && selected && curOpts.paper) ? curOpts.paper : paperSize;

  P.useEffect(() => {
    const active = (!!selected && !isDistEngine) || isBatch;
    document.body.classList.toggle("portal-print", active);
    return () => document.body.classList.remove("portal-print");
  }, [selected, isDistEngine, isBatch]);

  const matchGroup = g => available.filter(r => r.group === g.id && (!search || r.title.includes(search) || (r.desc || "").includes(search)));
  const needsStuWarn = selected && selected.needsStudents && !project.students.length;

  const openBatch = packId => { setBatchPack(packId); setSelectedId(""); };

  const batchTitle = batchPack === "pre-exam"
    ? "ملف ما قبل الامتحان الكامل"
    : batchPack === "exam-day"
      ? "ملف يوم الامتحان لفترة محددة"
      : "ملف التفتيش والمتابعة الشامل";

  return a.jsxs("div", {
    className: "rc",
    children: [
      a.jsxs("aside", {
        className: "rc-side no-print",
        children: [
          a.jsxs("div", {
            style: { marginBottom: 8, display: "flex", justifyContent: "space-between", alignItems: "center" },
            children: [
              a.jsx("span", { className: `mode-pill mode-${project.part}`, children: project.part === "general" ? "الامتحانات العامة" : "امتحانات النقل" }),
              a.jsxs("span", { className: "hint", children: [available.length, " نموذج"] })
            ]
          }),
          a.jsxs("div", {
            className: "search-box",
            children: [a.jsx(Kr, { size: 15 }), a.jsx("input", { className: "input", placeholder: "ابحث عن نموذج...", value: search, onChange: e => setSearch(e.target.value) })]
          }),
          a.jsxs("button", {
            type: "button",
            className: `rc-item ${isDistEngine && !isBatch ? "on" : ""}`,
            onClick: () => { setBatchPack(""); setSelectedId(vs); },
            children: [a.jsx(Di, { size: 14 }), " كشوف محرك التوزيع (INV-01..07)"]
          }),
          to.map(grp => {
            const list = matchGroup(grp);
            return list.length ? a.jsxs("div", {
              className: "rc-group",
              children: [
                a.jsx("h4", { children: grp.title }),
                list.map(r => {
                  const b = badgeForReport(r);
                  return a.jsxs("button", {
                    type: "button",
                    className: `rc-item ${!isBatch && selectedId === r.id ? "on" : ""}`,
                    onClick: () => { setBatchPack(""); setSelectedId(r.id); },
                    children: [
                      a.jsx(W0, { size: 13 }), " ",
                      a.jsx("span", { children: r.title }), " ",
                      a.jsx("span", { className: `rp-badge ${b.cls}`, children: b.txt })
                    ]
                  }, r.id);
                })
              ]
            }, grp.id) : null;
          })
        ]
      }),
      a.jsxs("section", {
        className: "rc-main",
        children: [
          // شريط الطباعة المجمّعة بضغطة واحدة
          a.jsxs("div", {
            className: "rp-batch-bar no-print",
            children: [
              a.jsx("b", { style: { fontSize: 13 }, children: "الطباعة المجمّعة بضغطة واحدة:" }),
              a.jsxs("button", { type: "button", className: `btn btn-sm ${batchPack === "pre-exam" ? "btn-primary" : "btn-secondary"}`, onClick: () => openBatch("pre-exam"), children: [a.jsx(ua, { size: 14 }), " ملف ما قبل الامتحان الكامل"] }),
              a.jsxs("button", { type: "button", className: `btn btn-sm ${batchPack === "exam-day" ? "btn-primary" : "btn-secondary"}`, onClick: () => openBatch("exam-day"), children: [a.jsx(ua, { size: 14 }), " ملف يوم الامتحان لفترة محددة"] }),
              a.jsxs("button", { type: "button", className: `btn btn-sm ${batchPack === "inspection" ? "btn-primary" : "btn-secondary"}`, onClick: () => openBatch("inspection"), children: [a.jsx(ua, { size: 14 }), " ملف التفتيش والمتابعة الشامل"] })
            ]
          }),
          !selectedId && !isBatch && a.jsxs("div", {
            className: "empty-state no-print",
            children: [
              a.jsx(ua, { size: 34 }),
              a.jsx("h3", { children: "اختر نموذجًا أو حزمة طباعة مجمّعة" }),
              a.jsxs("div", { children: [available.length, " نموذجًا مخصّصًا لهذا الوضع داخل 5 حزم رسمية. جميع النماذج المطبوعة تحافظ على الترويسة الموحّدة وتكرار رأس الجدول ومنع انقسام الصفوف."] })
            ]
          }),
          isDistEngine && !isBatch && a.jsxs(a.Fragment, {
            children: [
              distinctShifts.length > 0 && a.jsxs("div", {
                className: "card no-print chips",
                children: [
                  a.jsx("strong", { children: "طباعة كشوف:" }),
                  [...distinctShifts, "all"].map(sh => a.jsx("button", { type: "button", className: `chip chip-btn ${scopeShift === sh ? "on" : ""}`, onClick: () => setScopeShift(sh), children: sh === "all" ? "الكل معًا" : shiftTagOf(sh) || sh }, sh))
                ]
              }),
              a.jsx(ko, { project: (() => { const d = Dn(scopedProject); return { ...d, institution: { ...d.institution, shiftTag: scopedProject.exam.shiftTag || "" } }; })() }, scopeShift)
            ]
          }),
          (selected || isBatch) && !isDistEngine && a.jsxs(a.Fragment, {
            children: [
              a.jsxs("div", {
                className: "card no-print rc-bar",
                children: [
                  a.jsxs("div", {
                    className: "rc-bar-top",
                    children: [
                      a.jsxs("div", {
                        children: [
                          a.jsxs("h3", { style: { margin: 0 }, children: [isBatch ? batchTitle : selected.title, !isBatch && a.jsx("span", { className: `rp-badge ${badgeForReport(selected).cls}`, children: badgeForReport(selected).txt })] }),
                          a.jsx("div", { className: "hint", children: isBatch ? "يجمع كافة النماذج الأساسية للحزمة بالتسلسل جاهزة للطباعة أو الحفظ PDF." : selected.desc })
                        ]
                      }),
                      a.jsxs("div", {
                        style: { display: "flex", gap: 8, flexWrap: "wrap" },
                        children: [
                          !isBatch && selected.excelExport === "rewards" && a.jsxs("button", { type: "button", className: "btn btn-accent", onClick: () => exportRewardsExcel(ctx), children: [a.jsx(Ze, { size: 16 }), " تصدير Excel"] }),
                          a.jsxs("button", { type: "button", className: "btn btn-primary", onClick: () => window.print(), children: [a.jsx(ua, { size: 16 }), " طباعة / حفظ PDF"] })
                        ]
                      })
                    ]
                  }),
                  // شريط إعدادات الطباعة الذكي
                  a.jsxs("div", {
                    className: "rp-print-opts",
                    children: [
                      a.jsxs("label", { className: "checkbox-row", children: [a.jsx("input", { type: "checkbox", checked: fillNames, onChange: e => setFillNames(e.target.checked) }), fillNames ? "ملء الأسماء تلقائيًا" : "طباعة نقاط فارغة (..........)"] }),
                      a.jsxs("label", { className: "checkbox-row", children: [a.jsx("input", { type: "checkbox", checked: showSigns, onChange: e => setShowSigns(e.target.checked) }), "إظهار صف التوقيعات"] }),
                      a.jsxs("label", { style: { display: "flex", alignItems: "center", gap: 5 }, children: ["حجم الخط:", a.jsxs("select", { value: fontSize, onChange: e => setFontSize(e.target.value), children: [a.jsx("option", { value: "normal", children: "عادي" }), a.jsx("option", { value: "medium", children: "متوسط" }), a.jsx("option", { value: "compact", children: "مضغوط" })] })] }),
                      a.jsxs("label", { style: { display: "flex", alignItems: "center", gap: 5 }, children: ["المقاس:", a.jsxs("select", { value: paperSize, onChange: e => setPaperSize(e.target.value), children: [a.jsx("option", { value: "A4", children: "A4" }), a.jsx("option", { value: "A3", children: "A3" })] })] }),
                      a.jsxs("label", {
                        style: { display: "flex", alignItems: "center", gap: 5 },
                        title: "توليد كشوف فارغة جاهزة للتعبئة اليدوية دون التأثير على البيانات المحفوظة",
                        children: [
                          "قالب فارغ:",
                          a.jsxs("select", {
                            value: blankCount,
                            onChange: e => setBlankCount(Number(e.target.value) || 0),
                            children: [
                              a.jsx("option", { value: 0, children: "البيانات الفعلية" }),
                              a.jsx("option", { value: 8, children: "فارغ (8 لجان)" }),
                              a.jsx("option", { value: 10, children: "فارغ (10 لجان)" }),
                              a.jsx("option", { value: 12, children: "فارغ (12 لجنة)" })
                            ]
                          })
                        ]
                      }),
                      (distinctShifts.length > 0 || distinctGroups.length > 0) && a.jsxs("label", {
                        style: { display: "flex", alignItems: "center", gap: 5 },
                        title: "تبديل نطاق الطباعة بين الفترة الصباحية والمسائية أو بين الصفوف والفئات",
                        children: [
                          "نطاق الشفت:",
                          a.jsxs("select", {
                            value: scopeShift,
                            onChange: e => setScopeShift(e.target.value),
                            children: [
                              a.jsx("option", { value: "all", children: "الكل" }),
                              distinctShifts.map(sh => a.jsx("option", { value: sh, children: sh }, sh))
                            ]
                          })
                        ]
                      }),
                      distinctGroups.length > 0 && a.jsxs("label", {
                        style: { display: "flex", alignItems: "center", gap: 5 },
                        children: [
                          "الفئة / الصف:",
                          a.jsxs("select", {
                            value: scopeGroup,
                            onChange: e => setScopeGroup(e.target.value),
                            children: [
                              a.jsx("option", { value: "all", children: "الكل" }),
                              distinctGroups.map(gr => a.jsx("option", { value: gr, children: gr }, gr))
                            ]
                          })
                        ]
                      }),
                      isBatch && batchPack === "exam-day" && a.jsxs("label", {
                        style: { display: "flex", alignItems: "center", gap: 5 },
                        children: [
                          "الفترة:",
                          a.jsxs("select", {
                            value: batchSesId,
                            onChange: e => setBatchSesId(e.target.value),
                            children: [
                              a.jsx("option", { value: "all", children: "كل الفترات" }),
                              scopedProject.sessions.map(s => a.jsx("option", { value: s.id, children: formatSessionLabel(s) }, s.id))
                            ]
                          })
                        ]
                      })
                    ]
                  }),
                  !isBatch && selected.opts.length > 0 && a.jsx("div", { className: "rc-opts", children: selected.opts.map(o => a.jsx(xo, { o, ctx, val: curOpts, set: setOpt }, o.key)) }),
                  needsStuWarn && a.jsxs("div", { className: "alert alert-warning", style: { marginTop: 8 }, children: [a.jsx(da, { size: 15 }), " هذا النموذج يحتاج أسماء الطلاب. استوردها من تبويب «الطلاب»."] })
                ]
              }),
              a.jsx("style", { children: `@media print { @page { size: ${effPaper} ${isLand ? "landscape" : "portrait"}; margin: 8mm; } }` }),
              a.jsx("div", { className: `rp-preview ${isLand ? "land" : ""} no-print`, dangerouslySetInnerHTML: { __html: renderedHtml } }),
              ji.createPortal(a.jsx("div", { id: "print-root", dangerouslySetInnerHTML: { __html: renderedHtml } }), document.body)
            ]
          })
        ]
      })
    ]
  });
}
