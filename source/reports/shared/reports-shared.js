/* ============================================================================
 * exam-admin/reports/shared/reports-shared.js
 * الحزم الـ5 الرسمية — النماذج المشتركة الجديدة والمطوّرة [مشترك]
 *  - الحزمة 1: pack_admin     (التشكيل الإداري والموانع — ما قبل الامتحان)
 *  - الحزمة 2: pack_spatial   (اللجان والطلاب والتنظيم المكاني)
 *  - الحزمة 3: pack_examday   (محاضر يوم الامتحان والكنترول)
 *  - الحزمة 4: pack_dist      (التوزيع والمراقبة والطوارئ والعدالة)
 *  - الحزمة 5: pack_security  (الأمن والصحة والشؤون المالية)
 * ============================================================================ */

const SHARED_REPORTS_NEW = [
  // ---------- الحزمة 1: التشكيل الإداري والموانع ----------
  {
    id: "impediments-combo",
    group: "pack_admin",
    parts: ["general", "transfer"],
    title: "إقرار عدم وجود موانع (جماعي + فردي)",
    desc: "صيغة قانونية مخصّصة تلقائيًا للعام (قرابة حتى الدرجة الرابعة) أو النقل (قرابة بالصف واللجنة)، مع اختيار جماعي أو فردي.",
    opts: [
      { key: "mode", label: "شكل النموذج", type: "select", options: [["group", "إقرار جماعي بجدول التوقيع"], ["single", "إقرار فردي لكل عامل (بطاقتان/صفحة)"]], def: "group" },
      Hu("اقتصر على")
    ],
    render: (ctx, opts) => {
      const people = ud(ctx, opts);
      const legalText = ctx.g
        ? "أقر أنا/نحن الموقع أدناه والمنتدب للعمل بلجنة سير الامتحان العام بأنه لا توجد لي/لنا أي صلة قرابة حتى <b>الدرجة الرابعة</b> بأي طالب متقدم للامتحان بهذه اللجنة، ولم يصدر ضدي/ضدنا أي قرار حرمان أو إحالة للتحقيق بأعمال الامتحانات، ولا أعمل/نعمل بإعطاء دروس خصوصية لطلاب هذه الشهادة، وأتعهد بالالتزام الكامل بكافة التعليمات وعدم اصطحاب الهاتف المحمول. وهذا إقرار مني/منا بذلك."
        : "أقر أنا/نحن الموقع أدناه من العاملين بالمدرسة بأنه لا توجد لي/لنا أي صلة قرابة حتى الدرجة الرابعة بأي طالب في <b>الصفوف واللجان المكلّف بمراقبتها</b>، ولم يصدر ضدي/ضدنا أي قرار حرمان من أعمال الامتحانات، ولا أشارك في إعطاء دروس خصوصية، وألتزم بالإخطار الفوري حال وجود أي مانع. وهذا إقرار مني/منا بذلك.";
      if ((opts.mode || "group") === "single") {
        const list = people.length ? people : [{ fullName: "", job: "", nationalId: "", homeSchool: "" }];
        return tu(list, 2).map(chunk => gf(`<div class="rp-half">${chunk.map(p => `<div class="rp-mini-card" style="min-height:118mm;margin-bottom:6mm">
          ${Rf(ctx, "إقرار فردي بعدم وجود موانع")}
          ${Qr(legalText, "big")}
          <div class="rp-info">الاسم: <b>${fmtNameOrBlank(p.fullName, 24)}</b> — العمل: <b>${fmtNameOrBlank(p.job, 12)}</b> — الرقم القومي: <b>${fmtNameOrBlank(p.nationalId, 16)}</b></div>
          ${ctx.g ? `<div class="rp-info">المدرسة الأصلية: <b>${fmtNameOrBlank(p.homeSchool, 24)}</b></div>` : ""}
          <div class="mc-foot"><span>التاريخ: ${pf(14)}</span><span>توقيع المُقرّ: ${pf(22)}</span></div>
        </div>`).join("")}</div>`)).join("");
      }
      return tu(people, 20).map((chunk, pi, all) => gf(`${Rf(ctx, "إقرار جماعي بعدم وجود موانع")}
        ${pi === 0 ? Qr(legalText, "big") : ""}
        ${Nf({
          cols: [{ h: "م", w: "5%", n: 1 }, { h: "الاسم", w: "30%" }, { h: "العمل باللجنة", w: "17%", c: 1 }, { h: "الرقم القومي", w: "20%", c: 1 }, { h: "تم التوقيع", w: "8%", c: 1 }, { h: "التوقيع", w: "20%" }],
          rows: chunk.map(p => [fmtNameOrBlank(p.fullName, 18), p.job || "", fmtNameOrBlank(p.nationalId, 14), p.conflictSigned ? "نعم" : "", ""]),
          minRows: Math.max(8, chunk.length === 0 ? 12 : 0),
          rowH: "8.2mm",
          start: pi * 20
        })}
        ${pi === all.length - 1 ? Df(ctx) : ""}`)).join("");
    }
  },
  {
    id: "committee-opening-pack",
    group: "pack_admin",
    parts: ["general", "transfer"],
    title: "محضر فتح اللجنة وقرار تشكيل اللجان الداخلية",
    desc: "يتضمن تشكيل لجنة الإدارة، فتح المظاريف الثلاثية، الأمن والتفتيش، استلام أوراق الإجابة، ولجنة الطوارئ.",
    render: ctx => {
      const subRow = (title, jobs) => {
        const names = ctx.staff.filter(w => isJobInGroup(w.job, jobs)).map(w => w.fullName);
        return [title, PRINT_GLOBAL_STATE.fillNames && names.length ? names.slice(0, 5).join(" / ") : pf(30), pf(16)];
      };
      const rows = [
        ["لجنة الإدارة والتسيير", PRINT_GLOBAL_STATE.fillNames ? [ctx.head, ctx.first, ctx.exam.secretary].filter(Boolean).join(" / ") || pf(30) : pf(30), pf(16)],
        subRow("لجنة فتح المظاريف الثلاثية", ["رئيس لجنة", "مراقب أول", "سكرتير اللجنة", "الموجه المقيم", "رئيس الكنترول"]),
        subRow("لجنة الأمن والتفتيش والبوابة", ["أمن"]),
        subRow("لجنة استلام وفرز أوراق الإجابة", ["كنترول"]),
        subRow("لجنة الطوارئ والإسعافات الأولية", ["الصحة", "رئيس لجنة", "معاون"])
      ];
      return gf(`${Rf(ctx, "محضر فتح اللجنة وقرار تشكيل اللجان الداخلية")}
        ${Qr(`إنه في يوم <b>${bu(ctx.startDate) ? nt(ctx.startDate) : pf(10)}</b> الموافق <b>${bu(ctx.startDate) || pf(12)}</b> تقرّر فتح أعمال اللجنة وتشكيل اللجان الفرعية الداخلية التالية لضمان حسن سير الامتحان:`,"big")}
        ${Nf({ cols: [{ h: "م", w: "5%", n: 1 }, { h: "اللجنة الداخلية", w: "28%" }, { h: "الأعضاء المكلفون", w: "45%" }, { h: "التوقيع بالعلم", w: "22%" }], rows, rowH: "14mm" })}
        ${Qr("يلتزم أعضاء كل لجنة بتنفيذ مهامهم طبقًا للقرارات الوزارية المنظمة لأعمال الامتحانات، ويُعمل بهذا القرار من تاريخه.","big")}
        ${_r([["المراقب الأول", ctx.first], ["رئيس الكنترول", ctx.exam.controlHead], ["رئيس اللجنة", ctx.head]], { top: 20 })}`);
    }
  },

  // ---------- الحزمة 2: اللجان والطلاب والتنظيم المكاني ----------
  {
    id: "committee-croquis",
    group: "pack_spatial",
    parts: ["general", "transfer"],
    title: "كروكي اللجنة ودليل توزيع المقاعد",
    desc: "رسم تخطيطي لترتيب الديسكات داخل اللجنة، ويدعم اللجان الممزوجة (صفّان داخل نفس اللجنة) في النقل.",
    opts: [hd],
    render: (ctx, opts) => {
      const list = ae(ctx, opts);
      return list.length ? list.map(c => renderCroquisForCommittee(ctx, c)).join("") : gf(`${Rf(ctx, "كروكي اللجنة")}${ea("لا توجد لجان مسجلة بعد.")}`);
    }
  },
  {
    id: "inclusion-roster",
    group: "pack_spatial",
    parts: ["general", "transfer"],
    title: "كشف حالات الدمج واللجان الخاصة والمرافقين",
    desc: "رقم الجلوس، الاسم، الصف، نوع الدمج، رقم القرار، نوع الورقة الامتحانية، والمرافق القانوني.",
    render: ctx => {
      const list = ctx.students.filter(isMergedStudent);
      return tu(list, 20).map((chunk, i, all) => gf(`${Rf(ctx, "كشف طلاب الدمج واللجان الخاصة والمرافقين")}
        ${Nf({
          cols: [{ h: "م", w: "5%", n: 1 }, { h: "رقم الجلوس", w: "10%", c: 1 }, { h: "اسم الطالب", w: "24%" }, { h: "الصف", w: "12%", c: 1 }, { h: "نوع الدمج", w: "12%", c: 1 }, { h: "رقم القرار", w: "11%", c: 1 }, { h: "نوع الورقة", w: "11%", c: 1 }, { h: "المرافق القانوني", w: "15%" }],
          rows: chunk.map(s => [s.seat, fmtNameOrBlank(s.name, 16), s.grade || "", s.inclType || s.incl || "دمج", s.inclDecisionNo || "", s.paperType || "", s.companionName || ""]),
          minRows: chunk.length ? 0 : 12,
          rowH: "9mm",
          start: i * 20
        })}
        ${i === all.length - 1 ? Df(ctx) : ""}`)).join("");
    }
  },
  {
    id: "specialized-committees",
    group: "pack_spatial",
    parts: ["general", "transfer"],
    title: "كشف اللجان التخصصية (مسيحي / لغة ثانية / منازل / خدمات)",
    desc: "تجميع طلاب الديانة المسيحية واللغة الأجنبية الثانية والمنازل والخدمات لفترات الامتحان الخاصة.",
    opts: [
      { key: "kind", label: "التخصص", type: "select", options: [["christian", "التربية الدينية المسيحية"], ["lang2", "اللغة الأجنبية الثانية"], ["cat", "المنازل والخدمات"]], def: "christian" }
    ],
    render: (ctx, opts) => {
      const kind = opts.kind || "christian";
      let list = [], title = "كشف طلاب التربية الدينية المسيحية";
      if (kind === "christian") {
        list = ctx.students.filter(s => wf.normReligion(s.religion) === "مسيحي");
        title = "كشف اللجان التخصصية — التربية الدينية المسيحية";
      } else if (kind === "lang2") {
        list = ctx.students.filter(s => s.lang2 && String(s.lang2).trim());
        title = "كشف اللجان التخصصية — اللغة الأجنبية الثانية";
      } else {
        list = ctx.students.filter(s => { const c = wf.normCat(s.cat); return c === "منازل" || c === "خدمات"; });
        title = "كشف اللجان التخصصية — المنازل والخدمات";
      }
      return tu(list, 24).map((chunk, i, all) => gf(`${Rf(ctx, title)}
        ${Nf({
          cols: [{ h: "م", w: "6%", n: 1 }, { h: "رقم الجلوس", w: "12%", c: 1 }, { h: "اسم الطالب", w: "34%" }, { h: "الصف / الفصل", w: "16%", c: 1 }, { h: "التصنيف", w: "16%", c: 1 }, { h: "اللجنة الأساسية", w: "16%", c: 1 }],
          rows: chunk.map(s => {
            const com = F0(ctx.p, s);
            const tag = kind === "christian" ? "مسيحي" : (kind === "lang2" ? s.lang2 : s.cat);
            return [s.seat, fmtNameOrBlank(s.name, 16), [s.grade, s.cls].filter(Boolean).join(" / "), tag, com ? `لجنة ${com.number}` : ""];
          }),
          minRows: chunk.length ? 0 : 12,
          rowH: "8.2mm",
          start: i * 24
        })}
        ${i === all.length - 1 ? Df(ctx) : ""}`)).join("");
    }
  },
  {
    id: "guide-board",
    group: "pack_spatial",
    parts: ["general", "transfer"],
    land: true,
    title: "اللوحة الإرشادية لدليل اللجان (دعم A4 و A3)",
    desc: "لوحة كبيرة بخط عريض للبوابة والأدوار تبين رقم اللجنة والدور والمكان ونطاق الجلوس والصفوف.",
    opts: [{ key: "paper", label: "مقاس الورق", type: "select", options: [["A4", "A4 (أفقي)"], ["A3", "A3 (بوستر كبير للبوابة)"]], def: "A3" }],
    render: (ctx, opts) => {
      const cards = ctx.committees.map(c => {
        const [f, t] = ctx.rangeOf(c);
        return `<div class="rp-guide-card">
          <div class="gc-num">لجنة ${$(c.number)}</div>
          <div class="gc-fl">${$(qf(c.floorNumber))}${c.place ? ` — ${$(c.place)}` : ""}</div>
          <div class="gc-range">الجلوس: ${$(f)} إلى ${$(t)}</div>
          <div class="gc-meta">${!ctx.g && c.grade ? $(c.grade) + " | " : ""}العدد: <b>${ctx.countOf(c)}</b>${c.classLabel ? ` | ${$(c.classLabel)}` : ""}</div>
        </div>`;
      }).join("");
      return gf(`${Rf(ctx, "اللوحة الإرشادية لدليل اللجان")}
        <div class="rp-guide-board">${cards || ea("لا توجد لجان مسجلة بعد.")}</div>`, { land: true, paper: opts.paper || "A3" });
    }
  },

  // ---------- الحزمة 3: محاضر يوم الامتحان والكنترول ----------
  {
    id: "open-envelope-v2",
    group: "pack_examday",
    parts: ["general", "transfer"],
    title: "محضر فتح مظاريف الأسئلة",
    desc: "فحص سلامة الأختام وتطابق المادة والصف والوقت وعدد الأوراق وتوقيع لجنة الفتح الثلاثية + الموجه المقيم + رئيس اللجنة.",
    opts: [fe],
    render: (ctx, opts) => {
      const list = Rd(ctx, opts);
      return (list.length ? list : [null]).map(ses => gf(`${Rf(ctx, "محضر فتح مظاريف الأسئلة")}
        ${Gu(td(ses, ctx))}
        ${Nf({
          cols: [{ h: "م", w: "6%", n: 1 }, { h: "بند الفحص والتحقق", w: "52%" }, { h: "نعم / سليم", w: "14%", c: 1 }, { h: "ملاحظات", w: "28%" }],
          rows: [
            ["سلامة الأختام والشمع الأحمر قبل الفتح", "", ""],
            ["تطابق المادة مع جدول الامتحان المعتمد", "", ""],
            ["تطابق الصف / الشعبة مع اليوم والفترة", "", ""],
            ["تطابق الزمن المقرر على الورقة مع الجدول", "", ""],
            ["مطابقة عدد الأظرف والأوراق مع أعداد الطلاب", "", ""],
            ["خلو المظروف من أي تلف أو فتح مسبق", "", ""]
          ],
          rowH: "10mm"
        })}
        <div class="rp-info">إجمالي الأوراق المستلمة: <b>${pf(10)}</b> — وقت الفتح الفعلي: <b>${ses && ses.startTime ? ad(_c(ses.startTime, -(Number(ctx.exam.bookletMin) || 0))) : pf(10)}</b> — عدد المظاريف: <b>${pf(8)}</b></div>
        ${_r([
          ["عضو الفتح (1)", ""],
          ["عضو الفتح (2)", ""],
          ["الموجه المقيم", ctx.exam.residentSupervisor || ""],
          ["رئيس اللجنة", ctx.head]
        ], { top: 20 })}`)).join("");
    }
  },
  {
    id: "absence-card-4up",
    group: "pack_examday",
    parts: ["general", "transfer"],
    title: "بطاقة الغياب اليومي لكل لجنة (4 بطاقات/صفحة A4)",
    desc: "مهيأة للتوقيع الفوري من الملاحظين ومراقب الدور وتسليمها للكنترول بعد 30 دقيقة من البداية.",
    opts: [fe, hd],
    render: (ctx, opts) => {
      const sesList = Rd(ctx, opts);
      const ses = sesList[0] || null;
      const coms = ae(ctx, opts);
      const cards = coms.map(c => {
        const [f, t] = ctx.rangeOf(c);
        return `<div class="rp-mini-card">
          <div>
            <div class="mc-title">بطاقة غياب — لجنة (${$(c.number)})</div>
            <div class="mc-sub">${ses ? `${$(ses.dayLabel)} ${bu(ses.date)} | ${$((ses.subjects || []).join(" / "))}` : `التاريخ: ${pf(10)} | المادة: ${pf(10)}`}</div>
            <div class="mc-sub">الجلوس: ${$(f)}–${$(t)} | المقيد: <b>${ctx.countOf(c)}</b> | حاضر: ${pf(4)} | غائب: ${pf(4)}</div>
            ${Nf({ cols: [{ h: "رقم جلوس الغائب", w: "30%", c: 1 }, { h: "اسم الطالب الغائب", w: "70%" }], rows: [["", ""], ["", ""], ["", ""], ["", ""], ["", ""]], rowH: "6.8mm" })}
          </div>
          <div class="mc-foot"><span>ملاحظ (1): ${pf(10)}</span><span>ملاحظ (2): ${pf(10)}</span><span>مراقب الدور: ${pf(10)}</span></div>
        </div>`;
      });
      return tu(cards.length ? cards : [ea("لا توجد لجان مسجلة بعد.")], 4).map(chunk => gf(`<div class="rp-grid-4">${chunk.join("")}</div>`)).join("");
    }
  },
  {
    id: "daily-ops-stats",
    group: "pack_examday",
    parts: ["general", "transfer"],
    land: true,
    title: "كشف الإحصاء اليومي الشامل (تقرير غرفة العمليات)",
    desc: "المقيد، الحاضر، الغائب، نسبة الحضور، الدمج، محاضر الغش والحالات المرضية لكل يوم وفترة.",
    render: ctx => {
      const totalReg = ctx.committees.reduce((a, c) => a + ctx.countOf(c), 0);
      const totalIncl = ctx.students.length ? ctx.students.filter(isMergedStudent).length : ctx.committees.reduce((a, c) => a + (Number(c.merged) || 0), 0);
      const rows = ctx.sessions.map(s => {
        const active = B0(ctx.committees, s);
        const reg = active.reduce((a, c) => a + ctx.countOf(c), 0) || totalReg;
        return [`${s.dayLabel} ${bu(s.date)}`, formatSessionPeriodBadge(s), (s.subjects || []).join(" / "), active.length, reg, "", "", "", totalIncl || "", "", ""];
      });
      return gf(`${Rf(ctx, "كشف الإحصاء اليومي الشامل — تقرير غرفة العمليات")}
        ${Nf({
          cols: [{ h: "اليوم والتاريخ", w: "14%" }, { h: "الفترة", w: "8%", c: 1 }, { h: "المادة", w: "17%" }, { h: "اللجان النشطة", w: "7%", c: 1 }, { h: "المقيد", w: "7%", c: 1 }, { h: "الحاضر", w: "7%", c: 1 }, { h: "الغائب", w: "7%", c: 1 }, { h: "النسبة %", w: "8%", c: 1 }, { h: "الدمج", w: "6%", c: 1 }, { h: "محاضر غش", w: "9%", c: 1 }, { h: "حالات مرضية", w: "10%", c: 1 }],
          rows,
          minRows: Math.max(8, rows.length),
          rowH: "9mm"
        })}
        ${Df(ctx)}`, { land: true });
    }
  },
  {
    id: "incident-pack",
    group: "pack_examday",
    parts: ["general", "transfer"],
    title: "حزمة محاضر إثبات الحالة الرسمية الجاهزة",
    desc: "محاضر جاهزة (فارغة أو قابلة للتعبئة): غش/هاتف، تأخر طالب، حالة مرضية/إسعاف، عجز/خطأ مطبعي أو تلف بوكليت مع الباركود.",
    opts: [
      { key: "kind", label: "نوع المحضر", type: "select", options: [
        ["all", "طباعة الحزمة الكاملة (4 محاضر)"],
        ["cheat", "محضر غش أو حيازة هاتف محمول"],
        ["late", "محضر تأخر طالب عن الموعد"],
        ["medical", "محضر حالة مرضية / إسعاف / انقطاع"],
        ["booklet", "محضر عجز / خطأ مطبعي / استبدال بوكليت تالف"]
      ], def: "all" },
      { key: "studentName", label: "اسم الطالب (اختياري)", type: "text", def: "" },
      { key: "seat", label: "رقم الجلوس (اختياري)", type: "text", def: "" },
      { key: "barcode", label: "رقم الباركود (لتلف البوكليت)", type: "text", def: "" }
    ],
    render: (ctx, opts) => {
      const k = opts.kind || "all";
      const sName = fmtNameOrBlank(opts.studentName, 26);
      const sSeat = fmtNameOrBlank(opts.seat, 12);
      const bc = fmtNameOrBlank(opts.barcode, 18);
      const pages = [];
      const hdrLine = `<div class="rp-info">التاريخ: ${pf(12)} | الفترة: ${pf(10)} | المادة: ${pf(14)} | لجنة رقم: ${pf(6)} | الساعة: ${pf(8)}</div>`;
      if (k === "all" || k === "cheat") {
        pages.push(gf(`${Rf(ctx, "محضر إثبات حالة غش أو حيازة هاتف محمول")}${hdrLine}
          ${Qr(`إنه في اليوم والتاريخ الموضَّح أعلاه وأثناء سير الامتحان تم ضبط الطالب / <b>${sName}</b> — رقم جلوس: <b>${sSeat}</b> بحالة: <br>☐ غش فعلي بأوراق/مذكرات &nbsp;&nbsp; ☐ حيازة هاتف محمول (مغلق / مفتوح) &nbsp;&nbsp; ☐ شغب/إخلال بنظام اللجنة`,"big")}
          ${Qr(`وصف الواقعة بالتفصيل: ${pf(90)}<br>${pf(95)}<br>تم تحريز المضبوطات واستكمال الإجراءات القانونية بمعرفة الشؤون القانونية.`,"big")}
          ${_r([["الملاحظان", ""], ["عضو الشؤون القانونية", ctx.exam.legalMember || ""], ["رئيس اللجنة", ctx.head]], { top: 26 })}`));
      }
      if (k === "all" || k === "late") {
        pages.push(gf(`${Rf(ctx, "محضر تأخر طالب عن موعد الامتحان")}${hdrLine}
          ${Qr(`حضر الطالب / <b>${sName}</b> — رقم جلوس: <b>${sSeat}</b> متأخرًا عن موعد بدء الامتحان في تمام الساعة ${pf(10)} أي بعد مرور (${pf(6)}) دقيقة من بدء الزمن المقرر.`,"big")}
          ${Qr(`القرار: ☐ السماح له بالدخول (تأخر غير متجاوز للحد القانوني) &nbsp;&nbsp; ☐ عدم السماح بالدخول وإبلاغ ولي الأمر/الكنترول.<br>سبب التأخر كما أفاد الطالب: ${pf(80)}`,"big")}
          ${_r([["توقيع الطالب", ""], ["المراقب الأول", ctx.first], ["رئيس اللجنة", ctx.head]], { top: 26 })}`));
      }
      if (k === "all" || k === "medical") {
        pages.push(gf(`${Rf(ctx, "محضر حالة مرضية أو نقل بالإسعاف أو انقطاع")}${hdrLine}
          ${Qr(`تعرض الطالب / <b>${sName}</b> — رقم جلوس: <b>${sSeat}</b> لعارض صحي أثناء الامتحان وهو: ${pf(75)}<br>تم توقيع الكشف الطبي بمعرفة الطبيب / الزائرة الصحية وتقرر:<br>☐ استكمال الامتحان بمقر اللجنة &nbsp;&nbsp; ☐ نقله إلى لجنة خاصة / العيادة &nbsp;&nbsp; ☐ نقله بسيارة الإسعاف إلى مستشفى ${pf(22)}.`,"big")}
          ${_r([["الطبيب / الزائرة الصحية", ""], ["مراقب الدور", ""], ["رئيس اللجنة", ctx.head]], { top: 26 })}`));
      }
      if (k === "all" || k === "booklet") {
        pages.push(gf(`${Rf(ctx, "محضر عجز / خطأ مطبعي / استبدال كراسة بوكليت تالفة")}${hdrLine}
          ${Qr(`نوع الحالة: ☐ عجز في عدد أوراق الأسئلة &nbsp;&nbsp; ☐ خطأ مطبعي/صفحة بيضاء &nbsp;&nbsp; ☐ تلف كراسة البوكليت<br>الطالب المتأثر (إن وجد): <b>${sName}</b> — رقم جلوس: <b>${sSeat}</b><br>رقم باركود الكراسة التالفة/القديمة: <b>${bc}</b> — رقم باركود الكراسة البديلة: <b>${pf(18)}</b><br>تم استبدال الكراسة وإرفاق التالفة داخل مظروف مستقل مختوم.`,"big")}
          ${_r([["رئيس الكنترول", ctx.exam.controlHead || ""], ["الموجه المقيم", ctx.exam.residentSupervisor || ""], ["رئيس اللجنة", ctx.head]], { top: 26 })}`));
      }
      return pages.join("");
    }
  },
  {
    id: "booklet-log-v2",
    group: "pack_examday",
    parts: ["general", "transfer"],
    land: true,
    title: "سجل تسليم واستلام كراسات الإجابة / البوكليت اليومي",
    desc: "يتتبع المسلَّم والمرتجع (مستخدم + غياب + تالف + متبقي) بين الكنترول ومراقب الدور والملاحظين.",
    opts: [fe],
    render: (ctx, opts) => {
      const list = Rd(ctx, opts);
      return (list.length ? list : [null]).map(ses => gf(`${Rf(ctx, "سجل تسليم واستلام كراسات الإجابة / البوكليت اليومي")}
        ${Gu(td(ses, ctx))}
        ${Nf({
          cols: [{ h: "اللجنة", w: "8%", c: 1 }, { h: "المقيد", w: "8%", c: 1 }, { h: "المسلَّم", w: "9%", c: 1 }, { h: "مستخدم", w: "9%", c: 1 }, { h: "غياب", w: "8%", c: 1 }, { h: "تالف", w: "8%", c: 1 }, { h: "متبقي", w: "9%", c: 1 }, { h: "توقيع مراقب الدور", w: "15%" }, { h: "توقيع الملاحظ المستلم", w: "14%" }, { h: "توقيع الكنترول", w: "12%" }],
          rows: ctx.committees.map(c => [c.number, ctx.countOf(c), "", "", "", "", "", "", "", ""]),
          minRows: 10,
          rowH: "8.2mm"
        })}
        ${Df(ctx)}`, { land: true })).join("");
    }
  },

  // ---------- الحزمة 4: التوزيع والمراقبة والطوارئ والعدالة ----------
  {
    id: "daily-dist-enhanced",
    group: "pack_dist",
    parts: ["general", "transfer"],
    land: true,
    title: "سجل التوزيع اليومي للملاحظين ومراقبي الأدوار",
    desc: "يعرض الملاحظين ومراقبي الأدوار حسب النطاقات مع عمود «البديل الطارئ / التعديل» والتوقيع.",
    opts: [fe],
    render: (ctx, opts) => {
      const dist = ctx.p.distribution;
      const sesList = Rd(ctx, opts);
      const staffMap = new Map(ctx.staff.map(w => [w.id, w]));
      const rules = { ...Qd, ...(ctx.p.rules || {}) };
      const maxPerSup = Math.max(1, Number(rules.maxCommitteesPerSupervisor) || DEFAULT_MAX_COM_PER_SUP);
      return (sesList.length ? sesList : [null]).map(ses => {
        const ds = dist && ses ? dist.sessions.find(x => x.sessionId === ses.id) : null;
        const active = ses ? B0(ctx.committees, ses) : ctx.committees;
        const clusters = (ds && ds.clusters) || getFloorClusters(active, maxPerSup);
        const rows = active.map(c => {
          const comAsg = ds ? ds.assignments.filter(a => a.type === "committee" && a.committeeId === c.id).sort((a, b) => (a.slotIndex || 0) - (b.slotIndex || 0)) : [];
          const invNames = comAsg.map(a => (staffMap.get(a.staffId) || {}).fullName).filter(Boolean);
          const cl = clusters.find(x => x.committeeIds.includes(c.id));
          const supAsg = ds && cl ? ds.assignments.find(a => a.type === "floor_supervisor" && (a.clusterId === cl.id || (!a.clusterId && Number(a.floorNumber) === Number(c.floorNumber)))) : null;
          const supName = supAsg ? ((staffMap.get(supAsg.staffId) || {}).fullName || "") : "";
          const subTxt = dist && ses ? (dist.substitutions || []).filter(sb => sb.sessionId === ses.id && sb.committeeId === c.id).map(sb => `بديل: ${(staffMap.get(sb.replacementStaffId) || {}).fullName || ""}`).join(" / ") : "";
          return [
            `لجنة ${c.number}`,
            cl ? cl.shortLabel : qf(c.floorNumber),
            fmtNameOrBlank(invNames[0], 16),
            fmtNameOrBlank(invNames[1], 16),
            fmtNameOrBlank(supName, 16),
            PRINT_GLOBAL_STATE.fillNames ? subTxt : pf(12),
            ""
          ];
        });
        return gf(`${Rf(ctx, "سجل التوزيع اليومي للملاحظين ومراقبي الأدوار")}
          ${Gu(td(ses, ctx))}
          ${Nf({
            cols: [{ h: "اللجنة", w: "8%", c: 1 }, { h: "الدور / النطاق", w: "14%", c: 1 }, { h: "ملاحظ (1)", w: "18%" }, { h: "ملاحظ (2)", w: "18%" }, { h: "مراقب الدور / النطاق", w: "17%" }, { h: "البديل الطارئ / التعديل", w: "14%" }, { h: "التوقيع", w: "11%" }],
            rows,
            minRows: 10,
            rowH: "8.4mm"
          })}
          ${Df(ctx)}`, { land: true });
      }).join("");
    }
  },
  {
    id: "fairness-transparency",
    group: "pack_dist",
    parts: ["general", "transfer"],
    land: true,
    title: "تقرير العدالة والشفافية وتوزيع الأعباء والاستثناءات",
    desc: "إحصاء لكل عضو: عدد الملاحظات، الاحتياطي، المراقبة، الأدوار واللجان التي زارها، والاستثناءات.",
    render: ctx => {
      const dist = ctx.p.distribution;
      const metrics = dist ? Bu(Dn(ctx.p), dist) : null;
      const rows = metrics
        ? metrics.staffStats.filter(s => Jd(ctx.staff.find(w => w.id === s.staffId) || {})).map(s => [
          fmtNameOrBlank(s.fullName, 18), s.subject || "", s.committeeCount, s.supervisorCount, s.totalWork, s.reserveCount,
          (s.visitedFloors || []).join("، "), (s.visitedCommittees || []).join("، "), s.exceptionsCount || 0
        ])
        : ctx.distributable.map(w => [fmtNameOrBlank(w.fullName, 18), w.subject || "", "", "", "", "", "", "", ""]);
      return gf(`${Rf(ctx, "تقرير العدالة والشفافية وتوزيع الأعباء")}
        ${Nf({
          cols: [{ h: "م", w: "4%", n: 1 }, { h: "الاسم", w: "22%" }, { h: "التخصص", w: "12%" }, { h: "ملاحظة", w: "7%", c: 1 }, { h: "مراقبة", w: "7%", c: 1 }, { h: "إجمالي", w: "7%", c: 1 }, { h: "احتياطي", w: "7%", c: 1 }, { h: "الأدوار", w: "13%" }, { h: "اللجان التي زارها", w: "14%" }, { h: "استثناء", w: "7%", c: 1 }],
          rows,
          minRows: rows.length ? 0 : 12,
          rowH: "7.8mm"
        })}
        ${Df(ctx)}`, { land: true });
    }
  },
  {
    id: "personal-card-4up",
    group: "pack_dist",
    parts: ["general", "transfer"],
    title: "بطاقة جدول العمل الشخصي للملاحظ (4 بطاقات/صفحة A4)",
    desc: "جدول فردي بمواعيد حضور وعمل كل ملاحظ ومراقب دور طوال أيام الامتحان.",
    opts: [Hu("اقتصر على")],
    render: (ctx, opts) => {
      const dist = ctx.p.distribution;
      const comMap = new Map(ctx.committees.map(c => [c.id, c]));
      const people = ud(ctx, opts, d7);
      const cards = people.map(w => {
        const sRows = ctx.sessions.map(s => {
          const ds = dist ? dist.sessions.find(x => x.sessionId === s.id) : null;
          const a = ds ? ds.assignments.find(x => x.staffId === w.id) : null;
          let duty = pf(10);
          if (PRINT_GLOBAL_STATE.fillNames && a) {
            if (a.type === "committee") duty = (comMap.get(a.committeeId) || {}).label || "لجنة";
            else if (a.type === "floor_supervisor") duty = a.clusterShort || qf(a.floorNumber);
            else if (a.type === "reserve") duty = "احتياطي";
            else if (a.type === "rest") duty = "راحة";
            else duty = "مستبعد";
          }
          return [s.dayLabel || "", bu(s.date).slice(5), String(formatSessionPeriodBadge(s) || "").replace("الفترة ", ""), duty];
        });
        return `<div class="rp-mini-card">
          <div>
            <div class="mc-title">بطاقة جدول عمل — ${fmtNameOrBlank(w.fullName, 18)}</div>
            <div class="mc-sub">${$(w.job)}${w.subject ? ` | ${$(w.subject)}` : ""}</div>
            ${Nf({ cols: [{ h: "اليوم", w: "22%", c: 1 }, { h: "التاريخ", w: "20%", c: 1 }, { h: "الفترة", w: "18%", c: 1 }, { h: "التكليف", w: "40%", c: 1 }], rows: sRows.slice(0, 10), rowH: "6.4mm" })}
          </div>
          <div class="mc-foot"><span>${ctx.g ? `لجنة ${$(ctx.exam.committeeNumber || "")}` : $(ctx.exam.committeeName || "")}</span><span>توقيع بالعلم: ${pf(12)}</span></div>
        </div>`;
      });
      return tu(cards.length ? cards : [ea("لا يوجد عاملون مطابقون.")], 4).map(chunk => gf(`<div class="rp-grid-4">${chunk.join("")}</div>`)).join("");
    }
  },
  {
    id: "att-job-grouped",
    group: "pack_dist",
    parts: ["general", "transfer"],
    land: true,
    title: "دفتر توقيع الحضور والانصراف اليومي المصنّف حسب الوظيفة",
    desc: "خانتا حضور وانصراف منفصلتان لكل يوم، مرتّب حسب العمل باللجنة.",
    render: ctx => {
      const order = Pi[ctx.part] || [];
      const sorted = [...ctx.staff].sort((a, b) => {
        const ia = order.indexOf(a.job), ib = order.indexOf(b.job);
        return (ia < 0 ? 99 : ia) - (ib < 0 ? 99 : ib) || wf.cmpAr(a.fullName, b.fullName);
      });
      return jc(ctx, {
        title: "دفتر توقيع الحضور والانصراف اليومي المصنّف حسب الوظيفة",
        staff: sorted,
        extraCols: [
          { h: "الاسم", w: "24%", f: w => PRINT_GLOBAL_STATE.fillNames ? w.fullName : "" },
          { h: "العمل باللجنة", w: "13%", f: w => w.job }
        ]
      });
    }
  },
  // =========================================================================
  // نماذج إضافية رسمية (الطلاب + تأمين الأسئلة + الكنترول + الأمن والصحة)
  // =========================================================================
  {
    id: "student-schedule-cards",
    group: "pack_spatial",
    parts: ["general", "transfer"],
    title: "بطاقات جداول امتحانات الطلاب (4 بطاقات/صفحة A4)",
    desc: "بطاقة لكل طالب تحمل اسمه ورقم جلوسه واللجنة وجدول الامتحان الخاص به لتسليمها قبل الامتحان.",
    opts: [{ key: "com", type: "committee", label: "اللجنة" }],
    render: (ctx, opts) => {
      const { map: byCom } = Bi(ctx.p);
      const coms = opts.com && opts.com !== "all" ? ctx.committees.filter(c => c.id === opts.com) : ctx.committees;
      const cards = [];
      coms.forEach(c => {
        const list = byCom.get(c.id) || [];
        const items = list.length ? list : Array.from({ length: 4 }, () => ({ name: "", seat: "", grade: c.grade || "" }));
        items.forEach(st => {
          const stGrade = st.grade || c.grade || "";
          const sesRows = ctx.sessions.map(s => {
            const gr = stGrade && Array.isArray(s.gradeRows) && s.gradeRows.length
              ? s.gradeRows.find(r => !r.grade || wf.fold(r.grade) === wf.fold(stGrade))
              : null;
            const subj = gr ? (gr.subjects || []).join(" / ") : (s.subjects || []).join(" / ");
            const tFrom = (gr && gr.startTime) || s.startTime || "";
            const tTo = (gr && gr.endTime) || s.endTime || "";
            return [s.dayLabel || "", bu(s.date).slice(5), subj, tFrom && tTo ? `${ad(tFrom)}–${ad(tTo)}` : ""];
          });
          cards.push(`<div class="rp-mini-card">
            <div>
              <div class="mc-title">جدول امتحانات — ${$(ctx.exam.committeeName || "المدرسة")}</div>
              <div class="mc-sub">الطالب: <b>${fmtNameOrBlank(st.name, 18)}</b> | الجلوس: <b>${PRINT_GLOBAL_STATE.fillNames && st.seat ? $(st.seat) : pf(6)}</b> | ${$(c.label || `لجنة ${c.number}`)}${stGrade ? ` | ${$(stGrade)}` : ""}</div>
              ${Nf({ cols: [{ h: "اليوم", w: "18%", c: 1 }, { h: "التاريخ", w: "18%", c: 1 }, { h: "المادة", w: "38%" }, { h: "الوقت", w: "26%", c: 1 }], rows: sesRows.slice(0, 8), minRows: sesRows.length ? 0 : 5, rowH: "6.2mm" })}
            </div>
            <div class="mc-foot"><span>${$(ctx.exam.academicYear || "")}</span><span>بالتوفيق والنجاح</span></div>
          </div>`);
        });
      });
      return tu(cards.length ? cards : [ea("أضف لجانًا أو طلابًا لتوليد بطاقات الجداول.")], 4).map(chunk => gf(`<div class="rp-grid-4">${chunk.join("")}</div>`)).join("");
    }
  },
  {
    id: "applicants-summary",
    group: "pack_spatial",
    parts: ["general", "transfer"],
    title: "كشف إجمالي المتقدمين (ملخص عددي لكل صف)",
    desc: "حصر عددي تلقائي للمتقدمين حسب الصف: بنين، بنات، مسلم، مسيحي، دمج، منازل، والإجمالي.",
    render: ctx => {
      const students = ctx.p.students || [];
      const grades = [...new Set(students.map(s => s.grade || "عام"))].sort(wf.cmpCls);
      let totAll = 0, totM = 0, totF = 0, totMus = 0, totChr = 0, totInc = 0, totHome = 0;
      const rows = grades.map(g => {
        const list = students.filter(s => (s.grade || "عام") === g);
        const m = list.filter(s => wf.normGender(s.gender) === "ذكر").length;
        const f = list.filter(s => wf.normGender(s.gender) === "أنثى").length;
        const mus = list.filter(s => wf.normReligion(s.religion) === "مسلم").length;
        const chr = list.filter(s => wf.normReligion(s.religion) === "مسيحي").length;
        const inc = list.filter(isMergedStudent).length;
        const home = list.filter(s => /منازل/.test(String(s.status || s.enrollment || s.cls || ""))).length;
        totAll += list.length; totM += m; totF += f; totMus += mus; totChr += chr; totInc += inc; totHome += home;
        return [g, m || "", f || "", mus || "", chr || "", inc || "", home || "", list.length];
      });
      if (rows.length) {
        rows.push(["الإجمالي الكلي", totM || "", totF || "", totMus || "", totChr || "", totInc || "", totHome || "", totAll]);
      }
      return gf(`${Rf(ctx, "كشف إجمالي الطلاب المتقدمين للامتحان")}
        ${Nf({
          cols: [
            { h: "م", w: "5%", n: 1 },
            { h: "الصف / الفئة", w: "25%" },
            { h: "بنين", w: "10%", c: 1 },
            { h: "بنات", w: "10%", c: 1 },
            { h: "مسلم", w: "10%", c: 1 },
            { h: "مسيحي", w: "10%", c: 1 },
            { h: "دمج", w: "10%", c: 1 },
            { h: "منازل", w: "10%", c: 1 },
            { h: "الإجمالي", w: "10%", c: 1 }
          ],
          rows,
          minRows: rows.length ? 0 : 8,
          rowH: "9.5mm"
        })}
        ${Df(ctx)}`);
    }
  },
  {
    id: "special-status-rosters",
    group: "pack_spatial",
    parts: ["general", "transfer"],
    title: "كشوف الحالات الخاصة للطلاب (المعيدون / المنقطعون / المنازل)",
    desc: "استخراج كشوف مستقلة للطلاب المعيدين (باقٍ للإعادة) والمنقطعين وطلاب المنازل مع أرقام الجلوس واللجان.",
    opts: [{
      key: "kind",
      type: "select",
      label: "نوع الكشف",
      def: "all",
      options: [["all", "كل الكشوف (3 صفحات)"], ["repeaters", "كشف المعيدين فقط"], ["dropouts", "كشف المنقطعين فقط"], ["home", "كشف طلاب المنازل فقط"]]
    }],
    render: (ctx, opts) => {
      const kind = opts.kind || "all";
      const allStu = ctx.students || [];
      const defs = [
        { k: "repeaters", title: "كشف أسماء الطلاب المعيدين (باقٍ للإعادة)", re: /معيد|باق|اعاد|إعاد/ },
        { k: "dropouts", title: "كشف أسماء الطلاب المنقطعين", re: /منقطع|انقطاع|غائب.*مستمر/ },
        { k: "home", title: "كشف أسماء طلاب المنازل", re: /منازل/ }
      ].filter(d => kind === "all" || kind === d.k);
      return defs.map(d => {
        const list = allStu.filter(s => d.re.test(`${s.status || ""} ${s.enrollment || ""} ${s.cat || ""} ${s.notes || ""} ${s.cls || ""}`));
        const rows = list.map(s => {
          const c = F0(ctx.p, s);
          return [fmtNameOrBlank(s.name, 22), s.grade || "", s.seat || "", c ? `لجنة ${c.number}` : "", s.religion || "", s.status || s.enrollment || s.cat || "", ""];
        });
        return gf(`${Rf(ctx, d.title)}
          ${Nf({
            cols: [{ h: "م", w: "5%", n: 1 }, { h: "اسم الطالب", w: "28%" }, { h: "الصف", w: "14%", c: 1 }, { h: "رقم الجلوس", w: "12%", c: 1 }, { h: "اللجنة", w: "11%", c: 1 }, { h: "الديانة", w: "10%", c: 1 }, { h: "حالة القيد", w: "10%", c: 1 }, { h: "ملاحظات", w: "10%" }],
            rows,
            minRows: Math.max(10, rows.length),
            rowH: "8.8mm"
          })}
          ${Df(ctx)}`);
      }).join("");
    }
  },
  {
    id: "questions-room-log",
    group: "pack_examday",
    parts: ["general", "transfer"],
    land: true,
    title: "محضر فتح وغلق حجرة حفظ الأسئلة",
    desc: "سجل يومي رسمي لتوثيق فتح وغلق حجرة حفظ مظاريف الأسئلة وسلامة الأقفال والأختام.",
    render: ctx => {
      const days = [...new Set(ctx.sessions.map(s => s.date).filter(Boolean))];
      const rows = days.map(d => [nt(d), bu(d), "", "", "", "", "", ""]);
      return gf(`${Rf(ctx, "محضر فتح وغلق حجرة حفظ الأسئلة")}
        <p class="rp-p">تُثبت اللجنة الثلاثية أدناه توقيت فتح وغلق حجرة حفظ الأسئلة يوميًا، بعد التأكد التام من سلامة الأقفال والأختام وعدم وجود أي عبث بالمظاريف.</p>
        ${Nf({
          cols: [
            { h: "م", w: "4%", n: 1 },
            { h: "اليوم", w: "10%", c: 1 },
            { h: "التاريخ", w: "11%", c: 1 },
            { h: "ساعة الفتح", w: "10%", c: 1 },
            { h: "حالة الأختام عند الفتح", w: "15%", c: 1 },
            { h: "ساعة الغلق", w: "10%", c: 1 },
            { h: "توقيع أعضاء اللجنة (فتح)", w: "20%" },
            { h: "توقيع أعضاء اللجنة (غلق)", w: "20%" }
          ],
          rows,
          minRows: Math.max(8, rows.length),
          rowH: "10mm"
        })}
        ${_r([["أمين الحجرة / عضو اللجنة", ""], ["عضو اللجنة", ""], ["المراقب الأول", ctx.first], ["رئيس اللجنة", ctx.head]], { top: 18 })}`, { land: true });
    }
  },
  {
    id: "questions-cabinet-log",
    group: "pack_examday",
    parts: ["general", "transfer"],
    title: "محضرا دولاب الأسئلة وحفظ وصندقة المظاريف",
    desc: "صفحتان رسميتان: (1) محضر فتح وغلق دولاب الأسئلة، (2) محضر حفظ وصندقة وتشميع مظاريف الأسئلة.",
    render: ctx => {
      const p1 = gf(`${Rf(ctx, "محضر فتح وغلق دولاب الأسئلة")}
        <p class="rp-p big">تم فتح / غلق دولاب حفظ مظاريف الأسئلة بمقر اللجنة بعد التأكد من سلامة الأختام وترتيب المظاريف وفق جدول الامتحانات المعتمد، وذلك على النحو التالي:</p>
        ${Nf({
          cols: [{ h: "م", w: "5%", n: 1 }, { h: "اليوم والتاريخ", w: "18%", c: 1 }, { h: "الفترة / المادة", w: "22%" }, { h: "ساعة الفتح", w: "11%", c: 1 }, { h: "ساعة الغلق", w: "11%", c: 1 }, { h: "حالة الأختام", w: "13%", c: 1 }, { h: "توقيع اللجنة", w: "20%" }],
          rows: ctx.sessions.map(s => [`${s.dayLabel} ${bu(s.date)}`, `${formatSessionPeriodBadge(s)} — ${(s.subjects || []).join(" / ")}`, "", "", "سليمة", ""]),
          minRows: Math.max(8, ctx.sessions.length),
          rowH: "9.5mm"
        })}
        ${_r([["عضو اللجنة", ""], ["رئيس الكنترول", ctx.exam.controlHead || ""], ["المراقب الأول", ctx.first], ["رئيس اللجنة", ctx.head]], { top: 18 })}`);
      const p2 = gf(`${Rf(ctx, "محضر استلام وحفظ وصندقة مظاريف الأسئلة")}
        <p class="rp-p big">إنه في يوم ${pf(12)} الموافق &nbsp; / &nbsp; / ${pf(6)} في تمام الساعة ${pf(8)}، اجتمعت لجنة استلام وحفظ وصندقة الأسئلة المشكلة بقرار رئيس اللجنة، وتم استلام مظاريف الأسئلة ومراجعة أعدادها وموادها وتواريخها وحفظها داخل الصندوق/الدولاب المؤمَّن وتشميعها بالشمع الأحمر:</p>
        ${Nf({
          cols: [{ h: "م", w: "6%", n: 1 }, { h: "الصف / الفئة", w: "18%", c: 1 }, { h: "المادة", w: "26%" }, { h: "عدد المظاريف", w: "14%", c: 1 }, { h: "حالة المظاريف", w: "16%", c: 1 }, { h: "ملاحظات", w: "20%" }],
          rows: ctx.sessions.map(s => [s.groupLabel || ctx.exam.grades || "", (s.subjects || []).join(" / "), "", "مغلقة وسليمة", ""]),
          minRows: Math.max(8, ctx.sessions.length),
          rowH: "9.5mm"
        })}
        <p class="rp-p">وبعد التأكد من مطابقة جميع المظاريف لجدول الامتحان، تم وضعها داخل الدولاب المؤمَّن وتشميعه وغلق الحجرة بالأقفال المخصصة، وتحرر هذا المحضر للعرض والاعتماد.</p>
        ${_r([["عضو اللجنة (1)", ""], ["عضو اللجنة (2)", ""], ["رئيس الكنترول", ctx.exam.controlHead || ""], ["يُعتمد — رئيس اللجنة", ctx.head]], { top: 20 })}`);
      return p1 + p2;
    }
  },
  {
    id: "anti-cheat-law-poster",
    group: "pack_security",
    parts: ["general", "transfer"],
    title: "لوحة قانون مكافحة أعمال الإخلال بالامتحانات (قانون 205 / قرار 101)",
    desc: "لوحة رسمية واضحة للتعليق على بوابة اللجنة وداخل اللجان الفرعية للتنبيه بعقوبات الغش والهاتف المحمول.",
    render: ctx => gf(`${Rf(ctx, "تنبيه هام — قانون مكافحة أعمال الإخلال بالامتحانات", "القانون رقم 205 لسنة 2020 (تعديل القرار بقانون رقم 101 لسنة 2015) والقرار الوزاري رقم 34 لسنة 2018")}
      <div class="rp-box" style="padding:12px 16px;line-height:1.85;font-size:13px">
        <p class="rp-p big"><b>أولًا — عقوبة طبع أو نشر أو ترويج أسئلة أو أجوبة الامتحانات:</b> يُعاقب بالحبس مدة لا تقل عن سنتين ولا تزيد على سبع سنوات، وبغرامة لا تقل عن <b>100 ألف جنيه</b> ولا تزيد على <b>200 ألف جنيه</b>، كل من طبع أو نشر أو أذاع أو روّج بأي وسيلة أسئلة الامتحانات أو أجوبتها بقصد الغش أو الإخلال بالنظام العام للامتحانات، وتُضاعف العقوبة في حالة العود.</p>
        <p class="rp-p big"><b>ثانيًا — حيازة الهاتف المحمول أو أي وسيلة إلكترونية داخل اللجنة:</b> يُحظر نهائيًا على الطلاب والملاحظين اصطحاب الهاتف المحمول أو السماعات أو الساعات الذكية أو أي أجهزة إلكترونية داخل لجان الامتحان (حتى لو كانت مغلقة)، ويُعاقب الطالب المخالف بالحرمان من الامتحان والغرامة المقررة قانونًا مع مصادرة الجهاز المضبوط.</p>
        <p class="rp-p big"><b>ثالثًا — إلغاء الامتحان:</b> يُلغى امتحان الطالب في المادة أو في جميع المواد (ويُعتبر راسبًا فيها) إذا ثبت قيامه بالغش أو الشروع فيه أو تصوير ورقة الأسئلة أو الإخلال بنظام اللجنة أو الاعتداء بالقول أو الفعل على أحد القائمين بأعمال الامتحانات.</p>
        <p class="rp-p big" style="margin-bottom:0"><b>رابعًا — التزام الجميع بالهدوء والانضباط:</b> يُمنع دخول غير المصرح لهم إلى مقر اللجنة، ويلتزم جميع الطلاب بالتواجد قبل موعد الامتحان بوقت كافٍ وإحضار الأدوات الشخصية كاملة.</p>
      </div>
      ${Df(ctx)}`)
  },
  {
    id: "health-visitor-daily",
    group: "pack_security",
    parts: ["general", "transfer"],
    title: "التقرير اليومي للزائرة الصحية / الطبيب",
    desc: "نموذج متابعة يومي للحالات المرضية والإسعافات الأولية داخل اللجنة أثناء سير الامتحان.",
    opts: [{ key: "session", type: "session", label: "الفترة" }],
    render: (ctx, opts) => {
      const ses = opts.session && opts.session !== "all" ? ctx.sessions.find(s => s.id === opts.session) : null;
      const sub = ses ? formatSessionLabel(ses) : `اليوم: ${pf(10)} — الموافق: &nbsp; / &nbsp; / ${pf(6)}`;
      return gf(`${Rf(ctx, "التقرير اليومي للزائرة الصحية / الطبيب المقيم", sub)}
        <div class="rp-info">حالة العيادة والإسعافات الأولية: <b>جاهزة</b> — عدد اللجان الفعّالة: <b>${ctx.committees.length}</b> — ملاحظات عامة على التهوية والنظافة: ${pf(22)}</div>
        ${Nf({
          cols: [{ h: "م", w: "5%", n: 1 }, { h: "اسم الطالب / العامل", w: "24%" }, { h: "الصف / اللجنة", w: "14%", c: 1 }, { h: "وقت الحضور", w: "10%", c: 1 }, { h: "الشكوى / الحالة", w: "20%" }, { h: "الإجراء الطبي المتخذ", w: "17%" }, { h: "العودة للجنة", w: "10%", c: 1 }],
          rows: [],
          minRows: 12,
          rowH: "10mm"
        })}
        <p class="rp-p"><b>ملخص اليوم:</b> لا توجد حالات معدية أو طارئة تعيق سير الامتحان / بيان الحالات المحوّلة للمستشفى: ${pf(30)}</p>
        ${_r([["الزائرة الصحية / الطبيب", ""], ["المراقب الأول", ctx.first], ["رئيس اللجنة", ctx.head]], { top: 18 })}`);
    }
  },
  {
    id: "security-instructions-board",
    group: "pack_security",
    parts: ["general", "transfer"],
    title: "تعليمات أمن اللجنة والبوابة",
    desc: "لوحة تعليمات رسمية لمسؤولي أمن البوابة والتأمين الداخلي للجنة الامتحانات.",
    render: ctx => gf(`${Rf(ctx, "تعليمات أمن اللجنة وتأمين مقر الامتحان")}
      <div class="rp-box" style="padding:12px 16px;line-height:1.85;font-size:13px">
        <ol style="margin:0;padding-right:20px">
          <li>التواجد على بوابة اللجنة قبل بدء الامتحان بساعة على الأقل وعدم مغادرة البوابة إلا بعد انصراف آخر طالب وتسليم أوراق الإجابة.</li>
          <li>التحقق من هوية جميع المترددين والزائرين والموجهين والمتابعين وإثبات بياناتهم في <b>دفتر أمن البوابة</b> فور الدخول والخروج.</li>
          <li>منع دخول أولياء الأمور أو أي شخص غير مكلَّف رسميًا إلى فناء المدرسة أو طرقات اللجان أثناء سير الامتحان.</li>
          <li>غلق البوابة الرئيسية فور بدء الامتحان وعدم السماح بخروج أي طالب قبل انقضاء نصف الوقت المحدد للمادة إلا بعذر طبي معتمد من رئيس اللجنة.</li>
          <li>التنسيق الفوري مع رئيس اللجنة والمراقب الأول عند حدوث أي طارئ أو تجمهر خارج أسوار المدرسة.</li>
          <li>التأكد يوميًا من سلامة طفايات الحريق ومصادر الكهرباء والمياه وأقفال الحجرات والكنترول قبل المغادرة.</li>
        </ol>
      </div>
      ${_r([["مسؤول أمن اللجنة", ""], ["المراقب الأول", ctx.first], ["رئيس اللجنة", ctx.head]], { top: 22 })}`)
  },
  {
    id: "control-head-order",
    group: "pack_admin",
    parts: ["general", "transfer"],
    title: "أمر تكليف رئيس لجنة النظام والمراقبة (الكنترول)",
    desc: "خطاب/أمر تكليف رسمي من رئيس اللجنة بتكليف رئيس الكنترول وتحديد مسؤولياته.",
    render: ctx => gf(`${Rf(ctx, "أمر تكليف بالعمل رئيسًا للجنة النظام والمراقبة (الكنترول)")}
      <div class="rp-info">رقم القرار / النشرة: ${pf(10)} &nbsp;&nbsp;|&nbsp;&nbsp; التاريخ: &nbsp; / &nbsp; / ${pf(6)} &nbsp;&nbsp;|&nbsp;&nbsp; العام الدراسي: <b>${$(ctx.exam.academicYear || "")}</b></div>
      <p class="rp-p big"><b>السيد الأستاذ / ${fmtNameOrBlank(ctx.exam.controlHead || "", 28)}</b> &nbsp;&nbsp;&nbsp;&nbsp; تحية طيبة وبعد،،</p>
      <p class="rp-p big">نظرًا لثقة إدارة ${ctx.g ? "اللجنة" : "المدرسة"} فيكم وخبرتكم وكفاءتكم في أعمال الامتحانات، تقرر تكليف سيادتكم بالعمل <b>رئيسًا للجنة النظام والمراقبة (الكنترول)</b> لـ <b>${$(ctx.exam.certType || "الامتحانات")}</b> — ${$(ctx.exam.term || "")} للعام الدراسي <b>${$(ctx.exam.academicYear || "")}</b>، على أن تتولوا كافة المهام المنوطة بكم وفق القرارات واللوائح الوزارية المنظمة، وفي مقدمتها:</p>
      <ol class="rp-p big" style="padding-right:22px;line-height:1.9">
        <li>تشكيل وتوزيع مهام أعضاء الكنترول والتأكد من توقيع إقرارات عدم وجود موانع للجميع.</li>
        <li>استلام وتجهيز كشوف المناداة وأرقام الجلوس والأرقام السرية ومظاريف الأسئلة وأوراق الإجابة.</li>
        <li>الإشراف الكامل على استلام أوراق الإجابة يوميًا ومطابقة الغياب وتأمين غرفة الكنترول.</li>
        <li>متابعة أعمال التقدير والمراجعة والرصد واستخراج النتائج في المواعيد المحددة بسرية تامة.</li>
      </ol>
      <p class="rp-p big">ويُعمل بهذا التكليف من تاريخه، وعلى سيادتكم استلام العمل والتوقيع بالعلم،،</p>
      ${_r([["توقيع المكلف بالعلم والاستلام", ctx.exam.controlHead || ""], ["يُعتمد — مدير المدرسة / رئيس اللجنة", ctx.head]], { top: 28 })}`)
  },
  {
    id: "control-tasks-plan",
    group: "pack_admin",
    parts: ["general", "transfer"],
    title: "خطة توزيع المهام داخل غرفة الكنترول",
    desc: "توزيع واضح للمهام والمسؤوليات داخل غرفة الكنترول على الأعضاء وتوقيع كل عضو بالعلم.",
    render: ctx => {
      const ctrlStaff = ctx.staff.filter(w => /كنترول|نظام|مراقب.*اول|سكرتير/.test(w.job || ""));
      const defaultTasks = [
        "الإشراف العام على غرفة الكنترول واعتماد المحاضر والنتائج",
        "إعداد كشوف المناداة وأرقام الجلوس ودليل اللجان",
        "تنظيم وترقيم الأرقام السرية وحفظها في سرية تامة",
        "استلام ومطابقة أوراق الإجابة والغياب اليومي من المراقبين",
        "تجهيز وتسليم أوراق الإجابة للجان تقدير الدرجات واستلامها",
        "المراجعة الفنية والعددية للدرجات ورصد الشيتات",
        "مراجعة نسبة 10% وحصر حالات الدور الثاني والراسبين",
        "حفظ وتأمين غرفة الكنترول وسجلات الفتح والغلق اليومي"
      ];
      const rows = defaultTasks.map((t, i) => [t, ctrlStaff[i] ? fmtNameOrBlank(ctrlStaff[i].fullName, 20) : "", ctrlStaff[i] ? ctrlStaff[i].job : "", ""]);
      return gf(`${Rf(ctx, "خطة توزيع المهام والمسؤوليات داخل غرفة الكنترول")}
        ${Nf({
          cols: [{ h: "م", w: "5%", n: 1 }, { h: "المهمة / الاختصاص", w: "45%" }, { h: "المسؤول المكلف", w: "24%" }, { h: "الصفة", w: "13%", c: 1 }, { h: "التوقيع بالعلم", w: "13%" }],
          rows,
          minRows: 10,
          rowH: "10.5mm"
        })}
        ${_r([["رئيس الكنترول", ctx.exam.controlHead || ""], ["رئيس اللجنة", ctx.head]], { top: 20 })}`);
    }
  },
  {
    id: "workers-shift-roster",
    group: "pack_admin",
    parts: ["general", "transfer"],
    title: "كشف نوبتجية العمال للجنة والكنترول",
    desc: "توزيع أيام نوبتجية عمال الخدمات المعاونة على أيام الامتحانات وتوقيعهم.",
    render: ctx => {
      const workers = ctx.staff.filter(w => /عامل|خدمات|نوبتج|فراش/.test(w.job || ""));
      const days = [...new Set(ctx.sessions.map(s => s.date).filter(Boolean))];
      const rows = days.length
        ? days.map((d, i) => {
            const w = workers.length ? workers[i % workers.length] : null;
            return [w ? fmtNameOrBlank(w.fullName, 22) : "", `${nt(d)} — ${bu(d)}`, "من / إلى", ""];
          })
        : workers.map(w => [fmtNameOrBlank(w.fullName, 22), "", "", ""]);
      return gf(`${Rf(ctx, "كشف نوبتجية العمال للجنة والكنترول")}
        ${Nf({
          cols: [{ h: "م", w: "6%", n: 1 }, { h: "اسم العامل", w: "34%" }, { h: "اليوم والتاريخ", w: "24%", c: 1 }, { h: "فترة النوبتجية", w: "18%", c: 1 }, { h: "التوقيع", w: "18%" }],
          rows,
          minRows: Math.max(10, rows.length),
          rowH: "9.5mm"
        })}
        ${_r([["رئيس الكنترول", ctx.exam.controlHead || ""], ["المراقب الأول", ctx.first], ["رئيس اللجنة", ctx.head]], { top: 20 })}`);
    }
  },
  {
    id: "pre-post-audit-committees",
    group: "pack_admin",
    parts: ["general", "transfer"],
    title: "تشكيل لجنتي الفرز قبل الامتحان والفحص بعد الامتحان",
    desc: "قراران رسميان: (1) لجنة الفرز قبل الامتحان لمراجعة الكراسات والأوراق، (2) لجنة الفحص بعد الامتحان لمراجعة أوراق الإجابة.",
    render: ctx => {
      const makePage = (title, body) => gf(`${Rf(ctx, title)}
        <p class="rp-p big">${body}</p>
        ${Nf({
          cols: [{ h: "م", w: "6%", n: 1 }, { h: "اسم العضو", w: "34%" }, { h: "الوظيفة / التخصص", w: "24%" }, { h: "الدور في اللجنة", w: "18%", c: 1 }, { h: "التوقيع بالعلم", w: "18%" }],
          rows: [],
          minRows: 8,
          rowH: "10.5mm"
        })}
        ${_r([["رئيس الكنترول", ctx.exam.controlHead || ""], ["المراقب الأول", ctx.first], ["يُعتمد — رئيس اللجنة", ctx.head]], { top: 22 })}`);
      return makePage(
        "قرار تشكيل لجنة الفرز قبل الامتحان",
        "تُشكَّل لجنة الفرز قبل بدء الامتحانات لفحص أوراق الإجابة الفارغة ومطابقة أعدادها وسلامتها وخلوها من أي عيوب طباعية وختمها بختم اللجنة/المدرسة قبل تسليمها للجان:"
      ) + makePage(
        "قرار تشكيل لجنة الفحص بعد الامتحان",
        "تُشكَّل لجنة الفحص بعد انتهاء الامتحان لمراجعة أوراق الإجابة الواردة من اللجان والتأكد من تمام استيفاء بيانات الغلاف ومطابقة أعداد الحاضرين والغائبين قبل التسليم للكنترول:"
      );
    }
  },
  {
    id: "answer-sheets-receipt",
    group: "pack_examday",
    parts: ["general", "transfer"],
    title: "إقرار استلام أوراق الإجابة (للكونترول والتقدير)",
    desc: "إقرار رسمي بتسليم واستلام كراسات الإجابة بالعدد والمادة وتوقيع المُسلِّم والمُستلِم.",
    opts: [{ key: "session", type: "session", label: "الفترة" }],
    render: (ctx, opts) => {
      const ses = opts.session && opts.session !== "all" ? ctx.sessions.find(s => s.id === opts.session) : null;
      const sub = ses ? formatSessionLabel(ses) : "";
      const rows = ctx.sessions.map(s => [`${s.dayLabel} ${bu(s.date)}`, formatSessionPeriodBadge(s), (s.subjects || []).join(" / "), "", "", "", ""]);
      return gf(`${Rf(ctx, "إقرار تسليم واستلام أوراق الإجابة", sub)}
        <p class="rp-p">أقر أنا الموقع أدناه باستلام أوراق إجابة المواد الموضحة بالجدول التالي كاملةً وسليمةً ومطابقةً لكشوف الغياب، وأتعهد بالمحافظة عليها وسريتها وإعادتها فور الانتهاء:</p>
        ${Nf({
          cols: [{ h: "م", w: "5%", n: 1 }, { h: "اليوم والتاريخ", w: "16%", c: 1 }, { h: "الفترة / الفئة", w: "15%", c: 1 }, { h: "المادة", w: "20%" }, { h: "العدد", w: "8%", c: 1 }, { h: "اسم المستلم", w: "18%" }, { h: "توقيع الاستلام", w: "9%" }, { h: "توقيع الرد", w: "9%" }],
          rows,
          minRows: Math.max(10, rows.length),
          rowH: "9.5mm"
        })}
        ${_r([["رئيس الكنترول", ctx.exam.controlHead || ""], ["رئيس اللجنة", ctx.head]], { top: 18 })}`);
    }
  },
  {
    id: "curriculum-completion-pledge",
    group: "pack_admin",
    parts: ["general", "transfer"],
    title: "إقرار الانتهاء من تدريس المقرر الدراسي",
    desc: "إقرار جماعي يوقّع عليه معلمو المواد بالانتهاء من تدريس المنهج المقرر قبل بدء الامتحانات.",
    render: ctx => {
      const teachers = ctx.staff.filter(w => w.subject && !/عامل|خدمات|أمن|زائر|طبيب/.test(w.job || ""));
      const rows = teachers.map(w => [fmtNameOrBlank(w.fullName, 22), w.subject || "", w.gradeRank || w.jobTitle || "", "تم الانتهاء", ""]);
      return gf(`${Rf(ctx, "إقرار الانتهاء من تدريس المقرر الدراسي")}
        <p class="rp-p big">نقر نحن الموقعين أدناه — معلمو المواد الدراسية بـ <b>${$(ctx.exam.committeeName || "المدرسة")}</b> — بأننا قد انتهينا تمامًا من تدريس كامل المقرر الدراسي المعتمد لـ <b>${$(ctx.exam.term || "الفصل الدراسي")}</b> للعام الدراسي <b>${$(ctx.exam.academicYear || "")}</b> وفق الخطة وتوزيع المنهج الوزاري، وتمت المراجعة مع الطلاب قبل موعد الامتحانات.</p>
        ${Nf({
          cols: [{ h: "م", w: "6%", n: 1 }, { h: "اسم المعلم", w: "30%" }, { h: "المادة / التخصص", w: "20%", c: 1 }, { h: "الوظيفة / الدرجة", w: "18%", c: 1 }, { h: "الموقف", w: "12%", c: 1 }, { h: "التوقيع", w: "14%" }],
          rows,
          minRows: Math.max(12, rows.length),
          rowH: "8.8mm"
        })}
        ${_r([["وكيل شؤون التعليم", ctx.first], ["يُعتمد — مدير المدرسة", ctx.head]], { top: 18 })}`);
    }
  }
];
