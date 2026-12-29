/* ============================================================================
 * exam-admin/reports/transfer/reports-transfer.js
 * تخصيصات وملخصات وضع امتحانات النقل المدرسية [نقل]
 * ============================================================================ */

const TRANSFER_REPORTS_NEW = [
  {
    id: "mixed-committees-summary",
    group: "pack_spatial",
    parts: ["transfer"],
    title: "بيان اللجان الممزوجة (صفّان داخل نفس اللجنة)",
    desc: "ملخص سريع لكل لجنة مشتركة بين صفّين بنطاق أرقام جلوس كل صف وعدد طلابه.",
    render: ctx => {
      const mixed = ctx.committees.filter(c => ctx.segsOf(c));
      const rows = (mixed.length ? mixed : ctx.committees).map(c => {
        const segs = ctx.segsOf(c);
        if (segs) {
          return [`لجنة ${c.number}`, c.place || "", segs.map(s => `${s.grade}: ${s.from}–${s.to} (${s.count})`).join("  +  "), ctx.countOf(c), qf(c.floorNumber)];
        }
        const [f, t] = ctx.rangeOf(c);
        return [`لجنة ${c.number}`, c.place || "", `${c.grade || ""}: ${f}–${t}`, ctx.countOf(c), qf(c.floorNumber)];
      });
      return gf(`${Rf(ctx, mixed.length ? "بيان اللجان الممزوجة (أكثر من صف في لجنة واحدة)" : "بيان توزيع الصفوف على لجان المدرسة")}
        ${Nf({
          cols: [{ h: "اللجنة", w: "12%", c: 1 }, { h: "القاعة", w: "14%", c: 1 }, { h: "الصفوف ونطاقات الجلوس", w: "46%" }, { h: "الإجمالي", w: "12%", c: 1 }, { h: "الدور", w: "16%", c: 1 }],
          rows,
          minRows: rows.length ? 0 : 10,
          rowH: "9.5mm"
        })}
        ${Df(ctx)}`);
    }
  },
  // =========================================================================
  // حزمة كنترول النقل وتقدير الدرجات والمراجعة [نقل فقط]
  // =========================================================================
  {
    id: "control-mirror",
    group: "pack_examday",
    parts: ["transfer"],
    land: true,
    title: "مرآة الكنترول المدرسي (متابعة الصفوف والمواد)",
    desc: "جدول متابعة يومي شامل لكل صف ومادة: العدد المقيد، الدمج، الغياب، تمام التصحيح، المراجعة، والرصد.",
    render: ctx => {
      const totalStu = ctx.committees.reduce((a, c) => a + ctx.countOf(c), 0);
      const totalInc = (ctx.p.students || []).length
        ? ctx.p.students.filter(isMergedStudent).length
        : ctx.committees.reduce((a, c) => a + (Number(c.merged) || 0), 0);
      const rows = [];
      ctx.sessions.forEach(s => {
        if (Array.isArray(s.gradeRows) && s.gradeRows.length) {
          s.gradeRows.forEach(gr => {
            rows.push([gr.grade || s.groupLabel || "", (gr.subjects || []).join(" / "), s.dayLabel || "", bu(s.date), "", "", "", "", "", ""]);
          });
        } else {
          rows.push([s.groupLabel || ctx.exam.grades || "", (s.subjects || []).join(" / "), s.dayLabel || "", bu(s.date), totalStu || "", totalInc || "", "", "", "", ""]);
        }
      });
      return gf(`${Rf(ctx, "مرآة الكنترول المدرسي — متابعة سير الامتحان والتقدير والرصد")}
        ${Nf({
          cols: [
            { h: "م", w: "4%", n: 1 },
            { h: "الصف / الفئة", w: "14%", c: 1 },
            { h: "المادة", w: "18%" },
            { h: "اليوم", w: "9%", c: 1 },
            { h: "التاريخ", w: "10%", c: 1 },
            { h: "المقيد", w: "7%", c: 1 },
            { h: "الدمج", w: "6%", c: 1 },
            { h: "الغياب", w: "7%", c: 1 },
            { h: "تم التصحيح", w: "8%", c: 1 },
            { h: "تم المراجعة", w: "8%", c: 1 },
            { h: "تم الرصد", w: "9%", c: 1 }
          ],
          rows,
          minRows: Math.max(10, rows.length),
          rowH: "9mm"
        })}
        ${_r([["رئيس لجنة النظام والمراقبة (الكنترول)", ctx.exam.controlHead || ""], ["يُعتمد — مدير المدرسة", ctx.head]], { top: 18 })}`, { land: true });
    }
  },
  {
    id: "grading-committee-pack",
    group: "pack_admin",
    parts: ["transfer"],
    title: "حزمة لجنة تقدير الدرجات (التشكيل + التعليمات + دفتر التوقيع)",
    desc: "3 صفحات متكاملة: (1) محضر تشكيل لجنة تقدير الدرجات وتوزيع الأسئلة، (2) تعليمات تقدير الدرجات، (3) دفتر توقيع مقدري الدرجات.",
    opts: [{ key: "subject", type: "text", label: "المادة (اختياري)", def: "" }],
    render: (ctx, opts) => {
      const subj = (opts.subject || "").trim();
      const subjLine = `الصف: ${$(ctx.exam.grades || "") || pf(12)} &nbsp;&nbsp;|&nbsp;&nbsp; المادة: ${subj ? `<b>${$(subj)}</b>` : pf(16)} &nbsp;&nbsp;|&nbsp;&nbsp; اليوم والتاريخ: ${pf(14)}`;
      const matchingTeachers = subj
        ? ctx.staff.filter(w => wf.fold(w.subject || "").includes(wf.fold(subj)))
        : ctx.staff.filter(w => w.subject && !/عامل|خدمات|أمن/.test(w.job || ""));
      const p1 = gf(`${Rf(ctx, "محضر تشكيل لجنة تقدير الدرجات وتوزيع الأسئلة")}
        <div class="rp-info">${subjLine}</div>
        <p class="rp-p big">إنه في اليوم المبين أعلاه، تم تشكيل لجنة تقدير الدرجات للمادة الموضحة وتكليف السادة المعلمين المذكورين بتقدير ومراجعة الأسئلة المحددة قرين كل منهم بكل دقة وأمانة:</p>
        ${Nf({
          cols: [{ h: "م", w: "6%", n: 1 }, { h: "اسم المعلم", w: "30%" }, { h: "التخصص / الوظيفة", w: "18%", c: 1 }, { h: "رقم السؤال", w: "14%", c: 1 }, { h: "المراجع", w: "16%" }, { h: "التوقيع بالعلم", w: "16%" }],
          rows: matchingTeachers.slice(0, 12).map(w => [fmtNameOrBlank(w.fullName, 20), w.subject || w.job, "", "", ""]),
          minRows: Math.max(10, Math.min(12, matchingTeachers.length)),
          rowH: "9.5mm"
        })}
        ${_r([["مشرف المادة / الموجه", ""], ["رئيس الكنترول", ctx.exam.controlHead || ""], ["يُعتمد — مدير المدرسة", ctx.head]], { top: 18 })}`);
      const p2 = gf(`${Rf(ctx, "تعليمات لجنة تقدير الدرجات")}
        <div class="rp-box" style="padding:12px 16px;line-height:1.85;font-size:13px">
          <ol style="margin:0;padding-right:20px">
            <li>الالتزام التام بنموذج الإجابة المعتمد وتوزيع الدرجات على كل جزئية وفرع من السؤال بوضوح.</li>
            <li>التصحيح بالقلم الأحمر والمراجعة بالقلم الأخضر (أو لون مغاير معتمد) مع كتابة الدرجة بالأرقام والحروف وتوقيع المصحح والمراجع ثلاثيًا.</li>
            <li>عدم ترك أي إجابة أو ورقة أو صفحة دون تصحيح، ووضع علامة واضحة على الصفحات البيضاء.</li>
            <li>التحقق من نقل درجة كل سؤال بدقة إلى مرآة الغلاف الخارجي ومراجعة الجمع الرأسي والأفقي مرتين.</li>
            <li>يحظر تمامًا اصطحاب كراسات الإجابة خارج حجرة التقدير أو استخدام الهاتف المحمول داخلها.</li>
            <li>في حالة وجود أي تعديل في درجة، يُشطب بخط واحد خفيف وتُكتب الدرجة الصحيحة ويُوقّع بجانبها من المصحح والمراجع ومشرف المادة.</li>
            <li>تُراجع جميع أوراق الطلاب الراسبين والحالات الحدية مراجعة شاملة قبل تسليمها للكنترول.</li>
          </ol>
        </div>
        ${_r([["رئيس الكنترول", ctx.exam.controlHead || ""], ["مدير المدرسة", ctx.head]], { top: 22 })}`);
      const p3 = gf(`${Rf(ctx, "دفتر توقيع السادة مقدري الدرجات")}
        <div class="rp-info">${subjLine}</div>
        ${Nf({
          cols: [{ h: "م", w: "6%", n: 1 }, { h: "الاسم", w: "30%" }, { h: "المادة / التخصص", w: "18%", c: 1 }, { h: "توقيع الحضور", w: "16%" }, { h: "توقيع الانصراف", w: "16%" }, { h: "ملاحظات", w: "14%" }],
          rows: matchingTeachers.slice(0, 14).map(w => [fmtNameOrBlank(w.fullName, 20), w.subject || "", "", "", ""]),
          minRows: Math.max(12, Math.min(14, matchingTeachers.length)),
          rowH: "8.8mm"
        })}
        ${_r([["مشرف التقدير", ""], ["رئيس الكنترول", ctx.exam.controlHead || ""], ["مدير المدرسة", ctx.head]], { top: 18 })}`);
      return p1 + p2 + p3;
    }
  },
  {
    id: "answer-key-open-minute",
    group: "pack_examday",
    parts: ["transfer"],
    title: "محضر فتح نموذج الإجابة (لجنة التقدير)",
    desc: "محضر رسمي لإثبات فتح مظروف نموذج الإجابة ومراجعة توزيع الدرجات قبل بدء التصحيح.",
    render: ctx => gf(`${Rf(ctx, "محضر فتح مظروف نموذج الإجابة")}
      <div class="rp-info">الصف: ${$(ctx.exam.grades || "") || pf(12)} &nbsp;&nbsp;|&nbsp;&nbsp; المادة: ${pf(16)} &nbsp;&nbsp;|&nbsp;&nbsp; اليوم والتاريخ: ${pf(14)} &nbsp;&nbsp;|&nbsp;&nbsp; الساعة: ${pf(8)}</div>
      <p class="rp-p big">إنه في اليوم والتاريخ المبينين أعلاه، وبحضور السيد رئيس لجنة النظام والمراقبة والسادة أعضاء لجنة تقدير الدرجات، تم فتح مظروف <b>نموذج الإجابة</b> للمادة الموضحة بعد التأكد من سلامة غلقه وأختامه، وتمت قراءة النموذج ومناقشة توزيع الدرجات على جميع الأسئلة والجزئيات والاتفاق على قواعد التقدير قبل البدء الفعلي في التصحيح.</p>
      <p class="rp-p big">ملاحظات فنية على النموذج (إن وجدت): ${pf(42)}</p>
      ${Nf({
        cols: [{ h: "م", w: "6%", n: 1 }, { h: "الاسم", w: "38%" }, { h: "الصفة / التخصص", w: "28%", c: 1 }, { h: "التوقيع", w: "28%" }],
        rows: [],
        minRows: 7,
        rowH: "10.5mm"
      })}
      ${_r([["مشرف المادة", ""], ["رئيس الكنترول", ctx.exam.controlHead || ""], ["يُعتمد — مدير المدرسة", ctx.head]], { top: 20 })}`)
  },
  {
    id: "review-10-percent-minute",
    group: "pack_examday",
    parts: ["transfer"],
    title: "محضر مراجعة نسبة 10% (تقرير الموجّه)",
    desc: "محضر رسمي لمراجعة الموجه لعينة عشوائية 10% من كراسات الإجابة بعد التصحيح.",
    render: ctx => gf(`${Rf(ctx, "محضر مراجعة نسبة 10% من كراسات الإجابة")}
      <div class="rp-info">الصف: ${$(ctx.exam.grades || "") || pf(12)} &nbsp;&nbsp;|&nbsp;&nbsp; المادة: ${pf(16)} &nbsp;&nbsp;|&nbsp;&nbsp; اليوم والتاريخ: ${pf(14)} &nbsp;&nbsp;|&nbsp;&nbsp; الموجّه: ${pf(16)}</div>
      <p class="rp-p big">قام السيد الموجّه بفحص ومراجعة عينة عشوائية لا تقل عن <b>10%</b> من إجمالي كراسات الإجابة المصحّحة (من جميع مستويات الطلاب)، وذلك للتحقق من الالتزام بنموذج الإجابة ودقة التقدير والجمع والنقل للمرآة الخارجية، وأسفرت المراجعة عن النتائج التالية:</p>
      ${Nf({
        cols: [{ h: "م", w: "6%", n: 1 }, { h: "الرقم السري", w: "16%", c: 1 }, { h: "الدرجة قبل المراجعة", w: "18%", c: 1 }, { h: "الدرجة بعد المراجعة", w: "18%", c: 1 }, { h: "الفرق", w: "10%", c: 1 }, { h: "ملاحظات الموجّه", w: "32%" }],
        rows: [],
        minRows: 10,
        rowH: "9.5mm"
      })}
      <p class="rp-p"><b>رأي وتوصية الموجّه:</b> التقدير مطابق لنموذج الإجابة والجمع صحيح / توصيات أخرى: ${pf(34)}</p>
      ${_r([["الموجّه المتابع", ""], ["رئيس الكنترول", ctx.exam.controlHead || ""], ["يُعتمد — مدير المدرسة", ctx.head]], { top: 18 })}`)
  },
  {
    id: "failing-students-review",
    group: "pack_examday",
    parts: ["transfer"],
    title: "كشف ومحضر مراجعة درجات الراسبين (الحالات الحدية)",
    desc: "محضر مراجعة شاملة لأوراق الطلاب الراسبين للتأكد من تصحيح كل الجزئيات وصحة الجمع والرصد.",
    render: ctx => gf(`${Rf(ctx, "كشف ومحضر مراجعة أوراق ودرجات الطلاب الراسبين")}
      <div class="rp-info">الصف: ${$(ctx.exam.grades || "") || pf(12)} &nbsp;&nbsp;|&nbsp;&nbsp; المادة: ${pf(16)} &nbsp;&nbsp;|&nbsp;&nbsp; التاريخ: &nbsp; / &nbsp; / ${pf(6)}</div>
      <p class="rp-p">تُقر لجنة المراجعة والكنترول بإعادة فحص ومراجعة جميع كراسات الإجابة الخاصة بالطلاب الحاصلين على أقل من درجة النجاح للتأكد من عدم ترك أي سؤال أو جزئية دون تقدير وصحة الجمع والنقل:</p>
      ${Nf({
        cols: [{ h: "م", w: "5%", n: 1 }, { h: "الرقم السري", w: "14%", c: 1 }, { h: "رقم الجلوس", w: "13%", c: 1 }, { h: "الدرجة قبل", w: "12%", c: 1 }, { h: "الدرجة بعد", w: "12%", c: 1 }, { h: "نتيجة الفحص", w: "26%" }, { h: "توقيع المراجع", w: "18%" }],
        rows: [],
        minRows: 12,
        rowH: "9.2mm"
      })}
      ${_r([["أعضاء لجنة المراجعة", ""], ["رئيس الكنترول", ctx.exam.controlHead || ""], ["يُعتمد — مدير المدرسة", ctx.head]], { top: 18 })}`)
  },
  {
    id: "eval-file-absence-roster",
    group: "pack_spatial",
    parts: ["transfer"],
    title: "كشف غياب ملف التقييم / المهام الأدائية",
    desc: "كشف خاص بصفوف النقل لحصر الطلاب المتغيبين عن ملف التقييم أو المهام الأدائية وإخطار ولي الأمر.",
    render: ctx => gf(`${Rf(ctx, "كشف حصر غياب الطلاب عن ملف التقييم / المهام الأدائية")}
      <div class="rp-info">الصف: ${$(ctx.exam.grades || "") || pf(14)} &nbsp;&nbsp;|&nbsp;&nbsp; المادة / التقييم: ${pf(18)} &nbsp;&nbsp;|&nbsp;&nbsp; التاريخ: &nbsp; / &nbsp; / ${pf(6)}</div>
      ${Nf({
        cols: [{ h: "م", w: "6%", n: 1 }, { h: "اسم الطالب", w: "30%" }, { h: "الفصل", w: "12%", c: 1 }, { h: "رقم الجلوس", w: "14%", c: 1 }, { h: "سبب الغياب / الموقف", w: "22%" }, { h: "إخطار ولي الأمر", w: "16%", c: 1 }],
        rows: [],
        minRows: 14,
        rowH: "9mm"
      })}
      ${_r([["معلم المادة / مسؤول التقييم", ""], ["رئيس الكنترول", ctx.exam.controlHead || ""], ["يُعتمد — مدير المدرسة", ctx.head]], { top: 18 })}`)
  }
];
