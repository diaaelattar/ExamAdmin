/* ============================================================================
 * exam-admin/reports/general/reports-general.js
 * نماذج الحزم الرسمية الخاصة بوضع الامتحانات العامة [عام] فقط
 * ============================================================================ */

const GENERAL_REPORTS_NEW = [
  // الحزمة 1: محضر استلام المقر وجاهزية اللجان وغرفة حفظ الأسئلة
  {
    id: "premises-readiness",
    group: "pack_admin",
    parts: ["general"],
    title: "محضر استلام المقر وجاهزية اللجان وغرفة حفظ الأسئلة",
    desc: "بنود معاينة جاهزة (أثاث، إنارة، تهوية، دورات، أسوار، تأمين الكنترول/غرفة الأسئلة).",
    render: ctx => {
      const items = [
        "صلاحية المقاعد والديسكات وتناسبها مع أعداد الطلاب",
        "سلامة الإضاءة والإنارة داخل جميع اللجان والطرقات",
        "جودة التهوية الطبيعية والمراوح والنوافذ",
        "نظافة وصلاحية دورات المياه وتوافر المياه الجارية",
        "سلامة الأسوار والبوابات وإمكانية الإغلاق المحكم",
        "تأمين غرفة حفظ الأسئلة (أبواب حديدية، أقفال، شمع أحمر)",
        "تأمين حجرة الكنترول وطفايات الحريق والإسعافات الأولية",
        "إزالة أي لوحات أو كتابات تساعد على الغش داخل اللجان"
      ];
      return gf(`${Rf(ctx, "محضر استلام المقر وجاهزية اللجان وغرفة حفظ الأسئلة")}
        ${Qr(`إنه في يوم ${pf(12)} الموافق ${bu(ctx.startDate) || pf(12)} تم استلام مقر لجنة السير رقم <b>${$(ctx.exam.committeeNumber || "") || pf(6)}</b> (${$(ctx.exam.committeeName || "") || pf(18)}) بعد معاينة البنود التالية:`,"big")}
        ${Nf({
          cols: [{ h: "م", w: "5%", n: 1 }, { h: "بند المعاينة", w: "50%" }, { h: "جاهز", w: "10%", c: 1 }, { h: "يحتاج إصلاح", w: "12%", c: 1 }, { h: "ملاحظات", w: "23%" }],
          rows: items.map(it => [it, "", "", ""]),
          rowH: "10mm"
        })}
        ${_r([["مدير المدرسة المستضيفة", ""], ["المراقب الأول", ctx.first], ["رئيس اللجنة", ctx.head]], { top: 22 })}`);
    }
  },
  // الحزمة 1: سجل إثبات استلام العمل وإخلاء الطرف (مجمّع + 3 بطاقات/صفحة A4)
  {
    id: "work-start-clearance",
    group: "pack_admin",
    parts: ["general"],
    title: "سجل استلام العمل وإخلاء الطرف (مجمّع + 3 بطاقات/صفحة A4)",
    desc: "سجل إثبات استلام العمل المجمّع أو بطاقات إخلاء طرف فردية 3 بطاقات في الصفحة A4.",
    opts: [
      { key: "view", label: "النموذج", type: "select", options: [["log", "سجل استلام العمل المجمّع"], ["cards3", "إخلاء طرف فردي (3 بطاقات/صفحة A4)"]], def: "cards3" },
      Hu("اقتصر على")
    ],
    render: (ctx, opts) => {
      const people = ud(ctx, opts);
      if ((opts.view || "cards3") === "log") {
        return tu(people, 20).map((chunk, i, all) => gf(`${Rf(ctx, "سجل إثبات استلام العمل للعاملين باللجنة")}
          ${Nf({
            cols: [{ h: "م", w: "5%", n: 1 }, { h: "الاسم", w: "28%" }, { h: "الوظيفة باللجنة", w: "14%", c: 1 }, { h: "المدرسة الأصلية", w: "20%" }, { h: "تاريخ الاستلام", w: "12%", c: 1 }, { h: "ساعة الحضور", w: "9%", c: 1 }, { h: "التوقيع", w: "12%" }],
            rows: chunk.map(w => [fmtNameOrBlank(w.fullName, 18), w.job, fmtNameOrBlank(w.homeSchool, 14), bu(w.workFrom || ctx.startDate), "", ""]),
            minRows: chunk.length ? 0 : 14,
            rowH: "8.8mm",
            start: i * 20
          })}
          ${i === all.length - 1 ? Df(ctx) : ""}`)).join("");
      }
      const cards = people.map(w => `<div class="rp-mini-card">
        <div>
          <div class="mc-title">إخلاء طرف فردي — ${$(ctx.exam.certType || "الامتحانات العامة")} ${$(ctx.exam.examRound || "")}</div>
          <div class="mc-sub">إدارة ${$(ctx.exam.admin || "") || pf(12)} | لجنة ${$(ctx.exam.committeeName || "") || pf(14)} رقم (${$(ctx.exam.committeeNumber || "") || pf(5)})</div>
          <p class="rp-p" style="margin:6px 0">السيد الفاضل مدير مدرسة / <b>${fmtNameOrBlank(w.homeSchool, 20)}</b> ،، تحية طيبة وبعد،،<br>
          نحيط سيادتكم علمًا بأن الأستاذ/ة: <b>${fmtNameOrBlank(w.fullName, 22)}</b> (${$(w.job)}) قد أنهى أعماله باللجنة من <b>${bu(w.workFrom || ctx.startDate) || pf(10)}</b> إلى <b>${bu(w.workTo || ctx.endDate) || pf(10)}</b>، أيام التحضير: <b>${w.prepDays || 0}</b>، أيام الغياب: <b>${w.absentDays || 0}</b>، ويُعدّ هذا إخلاء طرف من اللجنة.</p>
        </div>
        <div class="mc-foot"><span>المراقب الأول: ${fmtNameOrBlank(ctx.first, 14)}</span><span>تاريخ الإخلاء: ${pf(10)}</span><span>رئيس اللجنة: ${fmtNameOrBlank(ctx.head, 14)}</span></div>
      </div>`);
      return tu(cards.length ? cards : [ea("لا يوجد عاملون مسجلون.")], 3).map(chunk => gf(`<div class="rp-grid-3">${chunk.join("")}</div>`)).join("");
    }
  },
  // الحزمة 3: محضر غلق وتشميع مظاريف أوراق الإجابة وتسليمها
  {
    id: "seal-answer-envelope",
    group: "pack_examday",
    parts: ["general"],
    title: "محضر غلق وتشميع مظاريف أوراق الإجابة وتسليمها",
    desc: "مطابقة أعداد الحاضرين والغائبين والأوراق الفارغة وساعة التسليم لمركز التوزيع/الكنترول.",
    opts: [fe],
    render: (ctx, opts) => {
      const list = Rd(ctx, opts);
      const totalReg = ctx.committees.reduce((a, c) => a + ctx.countOf(c), 0);
      return (list.length ? list : [null]).map(ses => gf(`${Rf(ctx, "محضر غلق وتشميع مظاريف أوراق الإجابة وتسليمها")}
        ${Gu(td(ses, ctx))}
        ${Qr(`تم تجميع وفرز ومطابقة أوراق إجابة طلاب لجنة السير رقم <b>${$(ctx.exam.committeeNumber || "") || pf(6)}</b> (${$(ctx.exam.committeeName || "")}) لنظام <b>${$(ctx.exam.answerSystem || "بوكليت")}</b> وبيانها كالتالي:`,"big")}
        ${Nf({
          cols: [{ h: "إجمالي المقيد", w: "20%", c: 1 }, { h: "الحاضرون", w: "20%", c: 1 }, { h: "الغائبون", w: "20%", c: 1 }, { h: "الأوراق الفارغة/الاحتياطي", w: "20%", c: 1 }, { h: "التالف/محاضر", w: "20%", c: 1 }],
          rows: [[PRINT_GLOBAL_STATE.fillNames ? totalReg : "", "", "", "", ""]],
          rowH: "13mm"
        })}
        ${Qr(`تم وضع الأوراق في عدد (${pf(6)}) مظروف، وغُلقَت وشُمِّعَت بالشمع الأحمر بخاتم اللجنة، وتُسلِّمَت إلى مركز توزيع الأسئلة / الكنترول (${$(ctx.exam.questionCenter || ctx.exam.sector || "") || pf(22)}) في تمام الساعة ${pf(10)}.`,"big")}
        ${_r([["مندوب التسليم", ""], ["رئيس الكنترول", ctx.exam.controlHead || ""], ["رئيس اللجنة", ctx.head]], { top: 24 })}`)).join("");
    }
  },
  // الحزمة 5: خطاب إخطار غرفة العمليات
  {
    id: "ops-room-letter",
    group: "pack_security",
    parts: ["general"],
    title: "خطاب إخطار غرفة العمليات بالإدارة التعليمية",
    desc: "خطاب رسمي لغرفة العمليات مرفق ببيانات اللجنة وجدول مواعيد الامتحان.",
    render: ctx => gf(`${Rf(ctx, "خطاب إخطار غرفة العمليات")}
      <p class="rp-p big"><b>السيد / ${$(ctx.exam.opsRoomAuthority || "مدير غرفة العمليات بالإدارة التعليمية")}</b> &nbsp;&nbsp; تحية طيبة وبعد،،</p>
      <p class="rp-p big">نحيط سيادتكم علمًا ببيانات ومواعيد عمل لجنة السير رقم <b>${$(ctx.exam.committeeNumber || "") || pf(6)}</b> بمقر <b>${$(ctx.exam.committeeName || "") || pf(18)}</b> التابعة لـ <b>${$(ctx.exam.sector || "") || pf(18)}</b> — مركز توزيع الأسئلة: <b>${$(ctx.exam.questionCenter || "") || pf(16)}</b>.</p>
      ${Nf({
        cols: [{ h: "اليوم", w: "14%", c: 1 }, { h: "التاريخ", w: "16%", c: 1 }, { h: "الفترة", w: "12%", c: 1 }, { h: "المادة", w: "34%" }, { h: "التوقيت", w: "24%", c: 1 }],
        rows: ctx.sessions.map(s => [s.dayLabel, bu(s.date), formatSessionPeriodBadge(s), (s.subjects || []).join(" / "), s.startTime && s.endTime ? `${ad(s.startTime)} – ${ad(s.endTime)}` : ""]),
        minRows: 4,
        rowH: "8mm"
      })}
      <div class="rp-info">رئيس اللجنة: <b>${fmtNameOrBlank(ctx.head, 18)}</b> — المراقب الأول: <b>${fmtNameOrBlank(ctx.first, 18)}</b> — عدد اللجان: <b>${ctx.committees.length}</b> — عدد الطلاب: <b>${ctx.committees.reduce((a, c) => a + ctx.countOf(c), 0)}</b></div>
      ${Df(ctx)}`)
  },
  // الحزمة 5: سجل بوابة الأمن والمتابعين والزائرين
  {
    id: "gate-visitors-log",
    group: "pack_security",
    parts: ["general"],
    land: true,
    title: "سجل بوابة الأمن والموجهين والمتابعين والزائرين",
    desc: "تسجيل الموجهين والمتابعين والزائرين ووقت الدخول والخروج والتوصيات.",
    render: ctx => gf(`${Rf(ctx, "سجل بوابة الأمن والمتابعين والزائرين")}
      ${Nf({
        cols: [{ h: "م", w: "4%", n: 1 }, { h: "التاريخ", w: "10%", c: 1 }, { h: "الاسم", w: "19%" }, { h: "الصفة / جهة المتابعة", w: "16%" }, { h: "وقت الدخول", w: "8%", c: 1 }, { h: "وقت الخروج", w: "8%", c: 1 }, { h: "التوصيات والملاحظات", w: "25%" }, { h: "التوقيع", w: "10%" }],
        rows: [],
        minRows: 16,
        rowH: "8.8mm"
      })}
      ${Df(ctx)}`, { land: true })
  },
  // الحزمة 5: كشف حصر أيام العمل الفعلية واستحقاق المكافآت + تصدير Excel
  {
    id: "rewards-workdays",
    group: "pack_security",
    parts: ["general"],
    land: true,
    excelExport: "rewards",
    title: "كشف حصر أيام العمل الفعلية واستحقاق المكافآت (مع Excel)",
    desc: "يحسب تلقائيًا: (أيام التحضير + أيام الامتحان الفعلية − أيام الغياب = صافي الأيام المستحقة) مع الدرجة الوظيفية والرقم القومي.",
    render: ctx => {
      const rows = computeRewardsRows(ctx);
      return gf(`${Rf(ctx, "كشف حصر أيام العمل الفعلية واستحقاق المكافآت")}
        ${Nf({
          cols: [
            { h: "م", w: "4%", n: 1 },
            { h: "الاسم", w: "21%" },
            { h: "الرقم القومي", w: "14%", c: 1 },
            { h: "الدرجة / الكادر", w: "12%", c: 1 },
            { h: "العمل المسند", w: "12%", c: 1 },
            { h: "تحضير", w: "6%", c: 1 },
            { h: "امتحان فعلي", w: "8%", c: 1 },
            { h: "غياب", w: "6%", c: 1 },
            { h: "صافي الأيام", w: "8%", c: 1 },
            { h: "التوقيع", w: "9%" }
          ],
          rows: rows.map(r => [fmtNameOrBlank(r.fullName, 18), fmtNameOrBlank(r.nationalId, 14), r.gradeRank, r.job, r.prep, r.examDays, r.absent, PRINT_GLOBAL_STATE.fillNames ? r.net : "", ""]),
          minRows: rows.length ? 0 : 12,
          rowH: "8mm"
        })}
        ${_r([["سكرتير اللجنة", ctx.exam.secretary || ""], ["المراقب الأول", ctx.first], ["رئيس اللجنة", ctx.head]], { top: 18 })}`, { land: true });
    }
  }
];
