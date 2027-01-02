/* ============================================================================
 * exam-admin/engine/phase3-engine.js
 * المرحلة 3:
 *  - تقسيم الأدوار إلى نطاقات لمراقبي الأدوار (Committee Clusters) عبر
 *    maxCommitteesPerSupervisor (الافتراضي: 4 لجان لكل مراقب دور)
 *  - احترام اللجان الفعالة (activeCommitteeIds) وربط forbiddenCommitteeIds
 *    وforbiddenGrades لمنع العامل من اللجنة ومن الإشراف على نطاقها/دورها بالكامل
 *  - نظام أولويات القيود والتخفيف المرن (Hard / Medium / Soft) مع إخراج
 *    «تقرير استثناءات التوزيع» بدقة عند وجود عجز
 *  - أداة الإحلال والاستبدال الصباحي السريع (Quick Morning Swap) بضغطة واضحة
 *    «استبدال طارئ / غياب» مع تحديث سجل التغييرات وحصر أيام العمل الفعلية
 * ============================================================================ */

function getWorkerForbiddenGradesSet(worker) {
  const arr = Array.isArray(worker && worker.forbiddenGrades) ? worker.forbiddenGrades : [];
  return new Set(arr.map(g => wf.fold(g)).filter(Boolean));
}

function committeeMatchesForbiddenGrade(worker, committee) {
  if (!committee) return null;
  const fgSet = getWorkerForbiddenGradesSet(worker);
  if (!fgSet.size) return null;
  const comGrades = String(committee.grade || "")
    .split(/[،,;؛/]+/)
    .map(g => wf.fold(g))
    .filter(Boolean);
  for (const g of comGrades) {
    if (fgSet.has(g)) return `مانع قرابة في الصف (${g})`;
  }
  return null;
}

function checkClusterForbidden(worker, cluster, rules, allCommittees) {
  if (!cluster) return null;
  const coms = cluster.committees || (cluster.committeeIds || []).map(id => allCommittees.find(c => c.id === id)).filter(Boolean);
  const fIds = new Set(Xd(worker.forbiddenCommitteeIds));
  for (const c of coms) {
    if (fIds.has(c.id)) return `مانع قرابة في ${c.label || ("لجنة " + c.number)} ضمن النطاق (${cluster.shortLabel || qf(cluster.floorNumber)})`;
    const gBlock = committeeMatchesForbiddenGrade(worker, c);
    if (gBlock) return `${gBlock} ضمن النطاق (${cluster.shortLabel || qf(cluster.floorNumber)})`;
    const ci = Yi(worker, c, rules);
    if (ci) return `${ci} ضمن النطاق (${cluster.shortLabel || qf(cluster.floorNumber)})`;
  }
  return null;
}

function B0(committees, session) {
  const active = committees.filter(c => c.isActive !== false);
  if (session && Array.isArray(session.activeCommitteeIds) && session.activeCommitteeIds.length > 0) {
    const allowed = new Set(session.activeCommitteeIds);
    return active.filter(c => allowed.has(c.id) && committeeInShift(c, session.shift));
  }
  return active.filter(c => committeeInShift(c, session && session.shift));
}

function ge({
  staff: worker,
  session,
  targetType,
  committee = null,
  floorNumber = null,
  cluster = null,
  rules,
  institution,
  ignoreRest = false,
  ignoreSubject = false,
  pins = [],
  allCommittees = []
}) {
  const reasons = [];
  const exRules = ignoreSubject ? { ...rules, preventSameSubject: false } : rules;
  const excl = Ir(worker, session, exRules, institution);
  if (excl.excluded) reasons.push(...excl.reasons);
  if (!ignoreRest) {
    const rest = Or(worker, session);
    if (rest) reasons.push(rest);
  }
  const fn = Number(targetType === "committee" ? (committee && committee.floorNumber) : (cluster ? cluster.floorNumber : floorNumber));
  if (worker.groundFloorOnly && !Number.isNaN(fn) && fn !== 0) {
    reasons.push("عذر صحي: مسموح بالدور الأرضي فقط");
  }
  if (targetType === "committee") {
    if (worker.role === "supervisor") reasons.push("مخصص كمراقب دور فقط");
    if (committee && Xd(worker.forbiddenCommitteeIds).includes(committee.id)) {
      reasons.push(`مانع قرابة/لجنة محدد (${committee.label || committee.number})`);
    }
    const gBlock = committeeMatchesForbiddenGrade(worker, committee);
    if (gBlock) reasons.push(gBlock);
    const ci = Yi(worker, committee, rules);
    if (ci) reasons.push(ci);
    if (committee && so(pins, session.id, worker.id, committee.id)) {
      reasons.push("ممنوع من هذه اللجنة في هذه الفترة (قيد يدوي)");
    }
  } else if (targetType === "floor_supervisor") {
    if (worker.role === "invigilator") reasons.push("مخصص كملاحظ لجنة فقط");
    if (jf(worker) === "needs_companion") reasons.push("يحتاج مرافقاً قوياً: لا يُكلَّف بمراقبة دور");
    if (cluster) {
      const cBlock = checkClusterForbidden(worker, cluster, rules, allCommittees);
      if (cBlock) reasons.push(cBlock);
    } else if (!Number.isNaN(fn) && allCommittees.length) {
      const floorComs = allCommittees.filter(c => Number(c.floorNumber) === fn);
      const cBlock = checkClusterForbidden(worker, { floorNumber: fn, shortLabel: qf(fn), committees: floorComs }, rules, allCommittees);
      if (cBlock) reasons.push(cBlock);
    }
  }
  return { eligible: reasons.length === 0, reasons };
}

function Ki(project) {
  const rules = { ...Qd, ...(project.rules || {}) };
  const maxPerSup = Math.max(1, Number(rules.maxCommitteesPerSupervisor) || DEFAULT_MAX_COM_PER_SUP);
  const committees = project.committees || [];
  const staff = project.staff || [];
  const sessions = project.sessions || [];
  const inst = project.institution || {};
  const issues = [];
  const sessionReports = [];

  if (committees.filter(c => c.isActive !== false).length === 0) {
    issues.push({ severity: "error", message: "لا توجد لجان فعالة. يرجى إضافة لجنة واحدة على الأقل." });
  }
  if (staff.length === 0) {
    issues.push({ severity: "error", message: "قائمة الملاحظين والمراقبين فارغة." });
  }
  if (sessions.length === 0) {
    issues.push({ severity: "error", message: "جدول أيام وفترات الامتحان فارغ." });
  }

  for (const ses of sessions) {
    const active = B0(committees, ses);
    const clusters = getFloorClusters(active, maxPerSup);
    const needInv = active.reduce((acc, c) => acc + rd(c, rules), 0);
    const needSup = rules.assignFloorSupervisors
      ? clusters.length * Math.max(1, Number(rules.supervisorsPerFloor) || 1)
      : 0;

    let eligibleSup = 0, eligibleTotal = 0, groundOnly = 0, excluded = 0, rest = 0, strongPool = 0, needyPool = 0;
    for (const w of staff) {
      if (Ir(w, ses, rules, inst).excluded) { excluded++; continue; }
      if (Or(w, ses)) { rest++; continue; }
      eligibleTotal++;
      if (w.groundFloorOnly) groundOnly++;
      if (w.role === "invigilator" || w.role === "both") {
        if (jf(w) === "strong") strongPool++;
        if (jf(w) === "needs_companion") needyPool++;
      }
      if ((w.role === "supervisor" || w.role === "both") && jf(w) !== "needs_companion") eligibleSup++;
    }
    const totalNeed = needInv + needSup;
    const deficit = Math.max(0, totalNeed - eligibleTotal);
    const g0Need = active.filter(c => Number(c.floorNumber) === 0).reduce((acc, c) => acc + rd(c, rules), 0)
      + (rules.assignFloorSupervisors ? clusters.filter(cl => cl.floorNumber === 0).length * Math.max(1, Number(rules.supervisorsPerFloor) || 1) : 0);
    const upperNeed = totalNeed - g0Need;
    const upperAvail = eligibleTotal - groundOnly;
    const upperDef = Math.max(0, upperNeed - upperAvail);
    const label = `${ses.dayLabel || ses.date} — ${formatSessionPeriodBadge(ses)}`;

    if (deficit > 0) {
      issues.push({
        severity: "warning",
        sessionId: ses.id,
        message: `عجز إجمالي في (${label}): المطلوب ${totalNeed} (${needInv} ملاحظ + ${needSup} مراقب دور على ${clusters.length} نطاق) والمتاح ${eligibleTotal} فقط (استبعاد ${excluded}${rest ? `، راحة ${rest}` : ""}) — عجز ${deficit}.`
      });
    } else if (upperDef > 0) {
      issues.push({
        severity: "warning",
        sessionId: ses.id,
        message: `عجز في الأدوار العليا في (${label}): المطلوب ${upperNeed} والمتاح ${upperAvail} فقط بسبب تخصيص ${groundOnly} للدور الأرضي — عجز ${upperDef}.`
      });
    }
    if (needSup > 0 && eligibleSup < needSup) {
      issues.push({
        severity: "warning",
        sessionId: ses.id,
        message: `عجز مراقبي الأدوار في (${label}): المطلوب ${needSup} مراقب دور (${clusters.length} نطاق، حتى ${maxPerSup} لجان/مراقب) والمتاح ${eligibleSup} فقط.`
      });
    }
    if (needyPool > 0) {
      const slots = active.map(c => rd(c, rules) - 1).filter(x => x > 0).sort((a, b) => b - a);
      const maxSupp = slots.slice(0, Math.min(strongPool, slots.length)).reduce((a, b) => a + b, 0);
      if (needyPool > maxSupp) {
        issues.push({
          severity: "warning",
          sessionId: ses.id,
          message: `(${label}): عدد من يحتاجون مرافقاً قوياً (${needyPool}) يفوق السعة المتاحة (${maxSupp}) مع ${strongPool} ملاحظ قوي.`
        });
      }
    }
    if (rules.strongPerCommittee === "require" && active.length > 0 && strongPool < active.length) {
      issues.push({
        severity: "warning",
        sessionId: ses.id,
        message: `(${label}): اشتراط ملاحظ قوي بكل لجنة غير ممكن بالكامل (${active.length} لجنة / ${strongPool} قوي متاح).`
      });
    }
    sessionReports.push({
      sessionId: ses.id,
      sessionLabel: label,
      activeCommitteesCount: active.length,
      activeFloorsCount: clusters.length,
      clusters,
      neededInvigilators: needInv,
      neededSupervisors: needSup,
      totalNeeded: totalNeed,
      eligibleTotal,
      excludedCount: excluded,
      scheduledRestCount: rest,
      strongPool,
      needyPool,
      deficit: Math.max(deficit, upperDef)
    });
  }
  return { canRun: issues.every(i => i.severity !== "error"), issues, sessionReports };
}

function io(project, seed, lockedMap = new Map(), baseSubs = []) {
  const rules = { ...Qd, ...(project.rules || {}) };
  const maxPerSup = Math.max(1, Number(rules.maxCommitteesPerSupervisor) || DEFAULT_MAX_COM_PER_SUP);
  const committees = project.committees || [];
  const staff = project.staff || [];
  const sessions = project.sessions || [];
  const inst = project.institution || {};
  const strongMode = rules.strongPerCommittee || "prefer";
  const maxPerDay = Math.max(0, Number(rules.maxAssignmentsPerDay) || 0);
  const maxConsec = Math.max(0, Number(rules.maxConsecutiveWorkDays) || 0);
  const allowRelax = rules.allowConstraintRelaxation !== false;

  const totalWork = new Map(), weightedWork = new Map(), comCount = new Map(), supCount = new Map(), resCount = new Map();
  const comHist = new Map(), clusterHist = new Map(), floorHist = new Map(), dayCount = new Map(), workedDates = new Map(), pairHist = new Map(), forbComMap = new Map(), staffById = new Map();

  for (const w of staff) {
    staffById.set(w.id, w);
    totalWork.set(w.id, 0);
    weightedWork.set(w.id, 0);
    comCount.set(w.id, 0);
    supCount.set(w.id, 0);
    resCount.set(w.id, 0);
    comHist.set(w.id, new Map());
    clusterHist.set(w.id, new Map());
    floorHist.set(w.id, new Map());
    dayCount.set(w.id, new Map());
    workedDates.set(w.id, new Set());
    const fSet = new Set(Xd(w.forbiddenCommitteeIds));
    for (const c of committees) {
      if (Yi(w, c, rules) || committeeMatchesForbiddenGrade(w, c)) fSet.add(c.id);
    }
    forbComMap.set(w.id, fSet);
  }

  const comById = new Map(committees.map(c => [c.id, c]));
  const weightOfCom = id => {
    const w = Number((comById.get(id) || {}).weight);
    return Number.isFinite(w) && w > 0 ? w : 1;
  };
  const supWeight = Number(rules.supervisorWeight) > 0 ? Number(rules.supervisorWeight) : 1;

  const availMap = new Map();
  for (const w of staff) {
    let cnt = 0;
    for (const s of sessions) {
      if (!Ir(w, s, rules, inst).excluded && !Or(w, s)) cnt++;
    }
    availMap.set(w.id, cnt);
  }
  const availVals = [...availMap.values()].filter(v => v > 0);
  const avgAvail = availVals.length ? availVals.reduce((a, b) => a + b, 0) / availVals.length : 1;
  const fairnessScale = id => rules.fairnessMode === "availability" ? avgAvail / Math.max(1, availMap.get(id) || 1) : 1;

  const allDates = [];
  for (const s of sessions) if (s.date && !allDates.includes(s.date)) allDates.push(s.date);

  const inc = (m, k, v = 1) => m.set(k, (m.get(k) || 0) + v);
  const recordSession = (ses, assignments) => {
    const byC = new Map();
    for (const a of assignments) {
      if (!staffById.has(a.staffId)) continue;
      if (a.type === "committee") {
        inc(totalWork, a.staffId);
        inc(weightedWork, a.staffId, weightOfCom(a.committeeId));
        inc(comCount, a.staffId);
        inc(comHist.get(a.staffId), a.committeeId);
        inc(floorHist.get(a.staffId), Number(a.floorNumber));
        inc(dayCount.get(a.staffId), ses.date);
        workedDates.get(a.staffId).add(ses.date);
        if (!byC.has(a.committeeId)) byC.set(a.committeeId, []);
        byC.get(a.committeeId).push(a.staffId);
      } else if (a.type === "floor_supervisor") {
        inc(totalWork, a.staffId);
        inc(weightedWork, a.staffId, supWeight);
        inc(supCount, a.staffId);
        inc(floorHist.get(a.staffId), Number(a.floorNumber));
        if (a.clusterId) inc(clusterHist.get(a.staffId), a.clusterId);
        inc(dayCount.get(a.staffId), ses.date);
        workedDates.get(a.staffId).add(ses.date);
      } else if (a.type === "reserve") {
        inc(resCount, a.staffId);
      }
    }
    for (const members of byC.values()) {
      for (let i = 0; i < members.length; i++) {
        for (let j = i + 1; j < members.length; j++) inc(pairHist, ut(members[i], members[j]));
      }
    }
  };

  const consecDays = (staffId, date) => {
    const idx = allDates.indexOf(date);
    let cnt = 0;
    for (let i = idx - 1; i >= 0 && workedDates.get(staffId).has(allDates[i]); i--) cnt++;
    return cnt;
  };

  const distSessions = [];
  const allExceptions = [];

  sessions.forEach((ses, sIdx) => {
    if (lockedMap.has(ses.id)) {
      const locked = lockedMap.get(ses.id);
      distSessions.push(locked);
      recordSession(ses, locked.assignments || []);
      return;
    }
    const active = B0(committees, ses).sort((a, b) => Number(a.number) - Number(b.number));
    const clusters = getFloorClusters(active, maxPerSup);
    const clusterById = new Map(clusters.map(cl => [cl.id, cl]));
    const sesLabel = `${ses.dayLabel || ses.date} — ${formatSessionPeriodBadge(ses)}`;
    const assignments = [];
    const unfilled = [];
    const warnings = [];
    const pool = [];
    const relaxedExcluded = []; // مستبعدون فقط بسبب تخصص المادة (قيد متوسط قابل للتخفيف عند العجز)

    for (const w of staff) {
      const excl = Ir(w, ses, rules, inst);
      if (excl.excluded) {
        // تحقق هل السبب الوحيد هو تخصص المادة (قيد متوسط)
        const exclNoSubj = Ir(w, ses, { ...rules, preventSameSubject: false }, inst);
        if (!exclNoSubj.excluded && !Or(w, ses) && !(maxPerDay > 0 && (dayCount.get(w.id).get(ses.date) || 0) >= maxPerDay)) {
          relaxedExcluded.push(w);
        }
        assignments.push({ sessionId: ses.id, staffId: w.id, type: "excluded", committeeId: null, floorNumber: null, clusterId: null, slotIndex: null, reasons: excl.reasons, isManualOverride: false });
        continue;
      }
      const rest = Or(w, ses);
      if (rest) {
        assignments.push({ sessionId: ses.id, staffId: w.id, type: "rest", committeeId: null, floorNumber: null, clusterId: null, slotIndex: null, reasons: [rest], scheduledRest: true, isManualOverride: false });
        continue;
      }
      if (maxPerDay > 0 && (dayCount.get(w.id).get(ses.date) || 0) >= maxPerDay) {
        assignments.push({ sessionId: ses.id, staffId: w.id, type: "rest", committeeId: null, floorNumber: null, clusterId: null, slotIndex: null, reasons: ["بلغ الحد الأقصى للتكليفات في اليوم"], autoRest: true, isManualOverride: false });
        continue;
      }
      pool.push(w);
    }

    const lvl = w => jf(w);
    const sesPins = Xd(project.pins).filter(p => p.sessionId === ses.id);
    const forbidPins = new Set(sesPins.filter(p => p.kind === "forbid").map(p => `${p.staffId}|${p.committeeId}`));

    let pinnedAssigns = [];
    const usedIds = new Set();
    const comFilled = new Map();
    const supFilled = new Map(); // clusterId -> count
    const poolMap = new Map(pool.map(w => [w.id, w]));
    const supPerCluster = Math.max(1, Number(rules.supervisorsPerFloor) || 1);

    for (const pin of sesPins) {
      if (pin.kind === "forbid") continue;
      const w = staffById.get(pin.staffId);
      if (!w) continue;
      const warnPin = msg => warnings.push(`تعذر تثبيت ${w.fullName}: ${msg}`);
      if (usedIds.has(w.id)) { warnPin("مثبت أكثر من مرة في هذه الفترة"); continue; }
      if (!poolMap.has(w.id)) { warnPin("غير متاح في هذه الفترة (استبعاد أو راحة أو حد يومي)"); continue; }
      if (pin.type === "floor_supervisor") {
        const fn = Number(pin.floorNumber);
        const targetCluster = pin.clusterId
          ? clusterById.get(pin.clusterId)
          : clusters.find(cl => cl.floorNumber === fn && (supFilled.get(cl.id) || 0) < supPerCluster);
        if (!rules.assignFloorSupervisors || !targetCluster) { warnPin("لا يوجد إشراف نطاق متاح لهذا الدور"); continue; }
        const ok = ge({ staff: w, session: ses, targetType: "floor_supervisor", cluster: targetCluster, rules, institution: inst, pins: project.pins, allCommittees: committees });
        if (!ok.eligible) { warnPin(ok.reasons.join("، ")); continue; }
        usedIds.add(w.id);
        supFilled.set(targetCluster.id, (supFilled.get(targetCluster.id) || 0) + 1);
        pinnedAssigns.push({
          sessionId: ses.id, staffId: w.id, type: "floor_supervisor",
          committeeId: null, floorNumber: targetCluster.floorNumber, clusterId: targetCluster.id,
          clusterLabel: targetCluster.label, clusterShort: targetCluster.shortLabel,
          committeeIds: targetCluster.committeeIds, slotIndex: supFilled.get(targetCluster.id),
          reasons: [], isManualOverride: false, pinned: true
        });
      } else {
        const com = active.find(c => c.id === pin.committeeId);
        if (!com) { warnPin("اللجنة غير فعّالة في هذه الفترة"); continue; }
        const cur = comFilled.get(com.id) || [];
        if (cur.length >= rd(com, rules)) { warnPin(`اكتمل عدد ملاحظي ${com.label}`); continue; }
        const ok = ge({ staff: w, session: ses, targetType: "committee", committee: com, rules, institution: inst, pins: project.pins, allCommittees: committees });
        if (!ok.eligible) { warnPin(ok.reasons.join("، ")); continue; }
        cur.push(w);
        comFilled.set(com.id, cur);
        usedIds.add(w.id);
        pinnedAssigns.push({
          sessionId: ses.id, staffId: w.id, type: "committee",
          committeeId: com.id, floorNumber: Number(com.floorNumber), clusterId: null,
          slotIndex: cur.length, reasons: [], isManualOverride: false, pinned: true
        });
      }
    }

    const dropNeedy = (comId, reason) => {
      const cur = comFilled.get(comId) || [];
      for (const w of cur.filter(x => lvl(x) === "needs_companion")) {
        warnings.push(`تعذر تثبيت ${w.fullName}: ${reason}`);
        usedIds.delete(w.id);
        pinnedAssigns = pinnedAssigns.filter(pa => pa.staffId !== w.id);
        if (!pool.some(x => x.id === w.id)) pool.push(w);
      }
      comFilled.set(comId, cur.filter(x => lvl(x) !== "needs_companion"));
    };

    const hasStrongSet = new Set();
    const waitStrongSet = new Set();
    for (const [comId, list] of [...comFilled.entries()]) {
      const com = active.find(c => c.id === comId);
      if (list.some(x => lvl(x) === "strong")) hasStrongSet.add(comId);
      else if (list.some(x => lvl(x) === "needs_companion")) {
        if (rd(com, rules) - list.length <= 0) dropNeedy(comId, "يحتاج مرافقاً قوياً ولا يتسع للجنة ملاحظ آخر");
        else waitStrongSet.add(comId);
      }
    }
    for (let i = pool.length - 1; i >= 0; i--) {
      if (usedIds.has(pool[i].id)) pool.splice(i, 1);
    }

    const strongPool = pool.filter(w => lvl(w) === "strong" && w.role !== "supervisor");
    const needyPool = pool.filter(w => lvl(w) === "needs_companion" && w.role !== "supervisor");
    const preferG0 = needyPool.some(w => w.groundFloorOnly);
    const anchorOrder = [...active].sort((a, b) => {
      if (preferG0) {
        const ga = Number(a.floorNumber) === 0 ? 0 : 1;
        const gb = Number(b.floorNumber) === 0 ? 0 : 1;
        if (ga !== gb) return ga - gb;
      }
      return wa(seed, sIdx, "anc", a.id) - wa(seed, sIdx, "anc", b.id);
    });
    const anchorSet = new Set(waitStrongSet);
    const maxAnchors = strongPool.length;
    const filledCnt = comId => (comFilled.get(comId) || []).length;

    if (needyPool.length > 0) {
      let cap = 0;
      for (const c of active) {
        const rem = rd(c, rules) - filledCnt(c.id);
        if (hasStrongSet.has(c.id)) cap += Math.max(0, rem);
        else if (waitStrongSet.has(c.id)) cap += Math.max(0, rem - 1);
      }
      for (const c of anchorOrder) {
        if (anchorSet.size >= maxAnchors || cap >= needyPool.length) break;
        if (hasStrongSet.has(c.id) || anchorSet.has(c.id)) continue;
        const rem = rd(c, rules) - filledCnt(c.id) - 1;
        if (rem > 0) { anchorSet.add(c.id); cap += rem; }
      }
    }
    if (strongMode === "require") {
      for (const c of anchorOrder) {
        if (anchorSet.size >= maxAnchors) break;
        if (!hasStrongSet.has(c.id) && rd(c, rules) - filledCnt(c.id) > 0) anchorSet.add(c.id);
      }
    }

    const canFit = (w, slot) => {
      if (slot.kind === "floor_supervisor") {
        if (w.role === "invigilator" || lvl(w) === "needs_companion") return false;
        if (w.groundFloorOnly && slot.floor !== 0) return false;
        if (checkClusterForbidden(w, slot.cluster, rules, committees)) return false;
        return true;
      }
      const c = slot.committee;
      if (w.role === "supervisor") return false;
      const fn = Number(c.floorNumber);
      if (w.groundFloorOnly && !Number.isNaN(fn) && fn !== 0) return false;
      if (forbComMap.get(w.id).has(c.id) || forbidPins.has(`${w.id}|${c.id}`)) return false;
      const lv = lvl(w);
      if (slot.variant === "anchor") return lv === "strong";
      if (slot.variant !== "comp_ok" && lv === "needs_companion") return false;
      return true;
    };

    const costOf = (w, slot, key) => {
      const wt = slot.kind === "floor_supervisor" ? supWeight : weightOfCom(slot.committee.id);
      const ww = weightedWork.get(w.id);
      let cost = 500 * fairnessScale(w.id) * (2 * ww * wt + wt * wt);
      if (slot.kind === "floor_supervisor") {
        if (w.role === "supervisor") cost -= 250;
        cost += supCount.get(w.id) * 300;
        cost += (clusterHist.get(w.id).get(slot.cluster.id) || 0) * 480;
        cost += (floorHist.get(w.id).get(slot.floor) || 0) * 140;
        if (slot.floor === 0 && w.groundFloorOnly) cost -= 500;
      } else {
        const c = slot.committee;
        cost += comCount.get(w.id) * 200;
        if (rules.avoidRepeatCommittee) cost += (comHist.get(w.id).get(c.id) || 0) * 420;
        cost += (floorHist.get(w.id).get(Number(c.floorNumber)) || 0) * 20;
        if (Number(c.floorNumber) === 0 && w.groundFloorOnly) cost -= 250;
        if (slot.variant === "soft_anchor" && lvl(w) !== "strong") cost += 700;
      }
      cost -= resCount.get(w.id) * 15;
      cost += (dayCount.get(w.id).get(ses.date) || 0) * 800;
      if (maxConsec > 0 && consecDays(w.id, ses.date) >= maxConsec) cost += 4000;
      cost += wa(seed, sIdx, key, w.id) * 8;
      return cost;
    };

    const buildSlots = aSet => {
      const sl = [];
      if (rules.assignFloorSupervisors) {
        for (const cl of clusters) {
          const need = supPerCluster - (supFilled.get(cl.id) || 0);
          for (let i = 1; i <= need; i++) {
            sl.push({ key: `sup_${cl.id}_${i}`, kind: "floor_supervisor", floor: cl.floorNumber, cluster: cl, slotIndex: i });
          }
        }
      }
      for (const c of active) {
        const need = rd(c, rules) - filledCnt(c.id);
        for (let i = 1; i <= need; i++) {
          let variant = "plain";
          if (hasStrongSet.has(c.id)) variant = "comp_ok";
          else if (aSet.has(c.id)) variant = i === 1 ? "anchor" : "comp_ok";
          else if (strongMode !== "off" && i === 1) variant = "soft_anchor";
          sl.push({ key: `com_${c.id}_${i}`, kind: "committee", committee: c, slotIndex: i, variant });
        }
      }
      return sl;
    };

    const solveSlots = slots => {
      const nS = slots.length, nW = pool.length, dim = Math.max(nS, nW);
      const mat = new Float64Array(nS * dim).fill(jr);
      for (let i = 0; i < nS; i++) {
        for (let j = 0; j < nW; j++) {
          if (canFit(pool[j], slots[i])) mat[i * dim + j] = costOf(pool[j], slots[i], slots[i].key);
        }
      }
      const match = nS > 0 ? qi(mat, nS, dim) : new Int32Array(0);
      return slots.map((slot, i) => {
        const j = match[i];
        const ok = j >= 0 && j < nW && mat[i * dim + j] < jr / 2;
        return { slot, staff: ok ? pool[j] : null };
      });
    };

    let solved = [];
    for (let iter = 0; iter < 6; iter++) {
      solved = solveSlots(buildSlots(anchorSet));
      const failedAnchors = solved.filter(x => !x.staff && x.slot.variant === "anchor").map(x => x.slot.committee.id);
      if (!failedAnchors.length) break;
      failedAnchors.forEach(cid => {
        anchorSet.delete(cid);
        if (waitStrongSet.has(cid)) { waitStrongSet.delete(cid); dropNeedy(cid, "لا يتوفر ملاحظ قوي ليرافقه في اللجنة"); }
      });
    }

    // تحسين الأزواج (Soft constraint)
    if (rules.avoidRepeatPair) {
      const comRows = solved.filter(x => x.staff && x.slot.kind === "committee");
      const assignedSet = new Set(solved.filter(x => x.staff).map(x => x.staff.id));
      const idle = pool.filter(w => !assignedSet.has(w.id));
      const byC = new Map();
      for (const r of comRows) {
        const cid = r.slot.committee.id;
        if (!byC.has(cid)) byC.set(cid, []);
        byC.get(cid).push(r);
      }
      const pairPenalty = (sid, mates) => mates.reduce((acc, m) => acc + (pairHist.get(ut(sid, m)) || 0) * 360, 0);
      const matesOf = (row, exclId) => [
        ...(comFilled.get(row.slot.committee.id) || []).map(w => w.id),
        ...(byC.get(row.slot.committee.id) || []).filter(r => r !== row && r.staff.id !== exclId).map(r => r.staff.id)
      ];
      for (let pass = 0; pass < 3; pass++) {
        let changed = false;
        for (const r of comRows) {
          const mates = matesOf(r, null);
          const curP = pairPenalty(r.staff.id, mates);
          if (curP === 0) continue;
          const curC = costOf(r.staff, r.slot, r.slot.key);
          let best = null, bestDelta = -1e-6;
          for (const w of idle) {
            if (!canFit(w, r.slot)) continue;
            const d = costOf(w, r.slot, r.slot.key) - curC + pairPenalty(w.id, mates) - curP;
            if (d < bestDelta) { bestDelta = d; best = { type: "idle", w }; }
          }
          for (const r2 of comRows) {
            if (r2 === r || r2.slot.committee.id === r.slot.committee.id || !canFit(r2.staff, r.slot) || !canFit(r.staff, r2.slot)) continue;
            const mates2 = matesOf(r2, null);
            const curP2 = pairPenalty(r2.staff.id, mates2);
            const d = costOf(r2.staff, r.slot, r.slot.key) + costOf(r.staff, r2.slot, r2.slot.key)
              - curC - costOf(r2.staff, r2.slot, r2.slot.key)
              + pairPenalty(r2.staff.id, mates) + pairPenalty(r.staff.id, mates2) - curP - curP2;
            if (d < bestDelta) { bestDelta = d; best = { type: "swap", r2 }; }
          }
          if (best) {
            changed = true;
            if (best.type === "idle") {
              idle.push(r.staff);
              idle.splice(idle.indexOf(best.w), 1);
              r.staff = best.w;
            } else {
              const tmp = r.staff;
              r.staff = best.r2.staff;
              best.r2.staff = tmp;
            }
          }
        }
        if (!changed) break;
      }
    }

    // التخفيف المرن للقيود المتوسطة (تخصص المادة) عند العجز الفعلي — بدون كسر أي قيد صلب!
    const usedIdsNow = new Set(usedIds);
    solved.forEach(x => { if (x.staff) usedIdsNow.add(x.staff.id); });
    const relaxCandidates = allowRelax ? relaxedExcluded.filter(w => !usedIdsNow.has(w.id)) : [];

    if (allowRelax && relaxCandidates.length > 0) {
      solved.forEach(item => {
        if (item.staff) return;
        const pickIdx = relaxCandidates.findIndex(w => {
          if (usedIdsNow.has(w.id)) return false;
          if (item.slot.kind === "floor_supervisor") {
            return ge({ staff: w, session: ses, targetType: "floor_supervisor", cluster: item.slot.cluster, rules, institution: inst, ignoreSubject: true, pins: project.pins, allCommittees: committees }).eligible;
          }
          return ge({ staff: w, session: ses, targetType: "committee", committee: item.slot.committee, rules, institution: inst, ignoreSubject: true, pins: project.pins, allCommittees: committees }).eligible;
        });
        if (pickIdx >= 0) {
          const picked = relaxCandidates.splice(pickIdx, 1)[0];
          usedIdsNow.add(picked.id);
          item.staff = picked;
          item.relaxed = {
            tier: "medium",
            constraint: "منع معلم المادة الممتحنة",
            reason: `تخفيف مرن بسبب عجز الكوادر في الفترة (${picked.subject || "نفس المادة"})`
          };
          // إزالة صف excluded القديم لهذا العامل في هذه الفترة
          const exIdx = assignments.findIndex(a => a.staffId === picked.id && a.type === "excluded");
          if (exIdx >= 0) assignments.splice(exIdx, 1);
          allExceptions.push({
            sessionId: ses.id,
            sessionLabel: sesLabel,
            committeeId: item.slot.committee ? item.slot.committee.id : null,
            committeeLabel: item.slot.committee ? item.slot.committee.label : item.slot.cluster.label,
            staffId: picked.id,
            staffName: picked.fullName,
            tier: "متوسط",
            constraint: "منع معلم المادة الممتحنة",
            reason: `بسبب العجز الفعلي أُسنِد (${picked.fullName} — ${picked.subject || "نفس المادة"}) بدون كسر أي قيد صلب.`
          });
          warnings.push(`تخفيف مرن (تخصص المادة): أُسنِد ${picked.fullName} في ${item.slot.committee ? item.slot.committee.label : item.slot.cluster.label}`);
        }
      });
    }

    // تسجيل تكرار اللجنة (قيد متوسط) في تقرير الاستثناءات عند حدوثه
    if (rules.avoidRepeatCommittee) {
      solved.forEach(item => {
        if (!item.staff || item.slot.kind !== "committee") return;
        const prev = comHist.get(item.staff.id).get(item.slot.committee.id) || 0;
        if (prev > 0) {
          allExceptions.push({
            sessionId: ses.id,
            sessionLabel: sesLabel,
            committeeId: item.slot.committee.id,
            committeeLabel: item.slot.committee.label,
            staffId: item.staff.id,
            staffName: item.staff.fullName,
            tier: "متوسط",
            constraint: "عدم تكرار نفس اللجنة",
            reason: `تكرر دخول (${item.staff.fullName}) في ${item.slot.committee.label} لمرة إضافية (${prev + 1}).`
          });
        }
      });
    }

    assignments.push(...pinnedAssigns);
    const byComSolved = new Map();
    for (const item of solved) {
      if (item.staff && item.slot.kind === "committee") {
        const cid = item.slot.committee.id;
        if (!byComSolved.has(cid)) byComSolved.set(cid, []);
        byComSolved.get(cid).push(item);
      }
    }
    for (const [cid, list] of byComSolved.entries()) {
      if (!list.some(x => lvl(x.staff) === "strong") && !hasStrongSet.has(cid)) {
        list.forEach(x => { if (lvl(x.staff) === "needs_companion") x.staff = null; });
      }
    }

    for (const item of solved) {
      if (!item.staff) {
        if (item.slot.kind === "floor_supervisor") {
          unfilled.push({
            type: "floor_supervisor",
            floorNumber: item.slot.floor,
            clusterId: item.slot.cluster.id,
            slotIndex: item.slot.slotIndex,
            message: `لا يوجد مراقب دور متاح لنطاق ${item.slot.cluster.label}`
          });
        } else {
          unfilled.push({
            type: "committee",
            committeeId: item.slot.committee.id,
            slotIndex: item.slot.slotIndex,
            message: `عجز ملاحظ (مقعد ${item.slot.slotIndex}) في ${item.slot.committee.label}`
          });
        }
        continue;
      }
      usedIds.add(item.staff.id);
      if (item.slot.kind === "floor_supervisor") {
        assignments.push({
          sessionId: ses.id, staffId: item.staff.id, type: "floor_supervisor",
          committeeId: null, floorNumber: item.slot.floor, clusterId: item.slot.cluster.id,
          clusterLabel: item.slot.cluster.label, clusterShort: item.slot.cluster.shortLabel,
          committeeIds: item.slot.cluster.committeeIds, slotIndex: item.slot.slotIndex,
          reasons: item.relaxed ? [item.relaxed.reason] : [],
          relaxed: !!item.relaxed, isManualOverride: false
        });
      } else {
        assignments.push({
          sessionId: ses.id, staffId: item.staff.id, type: "committee",
          committeeId: item.slot.committee.id, floorNumber: Number(item.slot.committee.floorNumber),
          clusterId: null, slotIndex: 0,
          reasons: item.relaxed ? [item.relaxed.reason] : [],
          relaxed: !!item.relaxed, isManualOverride: false
        });
      }
    }

    // ترقيم مقاعد اللجنة حسب القوة
    const comAssigns = new Map();
    for (const a of assignments) {
      if (a.type === "committee") {
        if (!comAssigns.has(a.committeeId)) comAssigns.set(a.committeeId, []);
        comAssigns.get(a.committeeId).push(a);
      }
    }
    const lvlRank = { strong: 0, suitable: 1, needs_companion: 2 };
    for (const list of comAssigns.values()) {
      list.sort((a, b) => lvlRank[lvl(staffById.get(a.staffId))] - lvlRank[lvl(staffById.get(b.staffId))]);
      list.forEach((a, i) => { a.slotIndex = i + 1; });
    }

    // توزيع الفائض كاحتياطي أو راحة
    const remaining = pool.filter(w => !usedIds.has(w.id));
    let reserveCap = remaining.length;
    if (rules.reserveMode === "fixed") reserveCap = Math.min(remaining.length, Math.max(0, Number(rules.reserveCount) || 0));
    else if (rules.reserveMode === "percentage") {
      reserveCap = Math.min(remaining.length, Math.ceil(active.length * (Math.max(0, Number(rules.reservePercent) || 0) / 100)));
    }
    remaining.sort((a, b) => (resCount.get(a.id) - resCount.get(b.id)) || (totalWork.get(a.id) - totalWork.get(b.id)) || (wa(seed, sIdx, "res", a.id) - wa(seed, sIdx, "res", b.id)));
    remaining.forEach((w, i) => {
      assignments.push({
        sessionId: ses.id, staffId: w.id, type: i < reserveCap ? "reserve" : "rest",
        committeeId: null, floorNumber: null, clusterId: null, slotIndex: i < reserveCap ? i + 1 : null,
        reasons: [], isManualOverride: false
      });
    });

    const leftNeedy = needyPool.filter(w => !usedIds.has(w.id));
    if (leftNeedy.length > 0) {
      warnings.push(`${leftNeedy.length} ملاحظ يحتاجون مرافقاً قوياً لم تتوفر لهم لجان مدعومة (${leftNeedy.map(w => w.fullName).join("، ")}) فبقوا احتياطاً/راحة.`);
    }
    if (strongMode !== "off") {
      const noStrong = active.filter(c => {
        const list = comAssigns.get(c.id) || [];
        return list.length > 0 && !list.some(a => lvl(staffById.get(a.staffId)) === "strong");
      });
      if (noStrong.length > 0 && strongPool.length > 0) {
        warnings.push(`${noStrong.length} لجنة بلا ملاحظ قوي: ${noStrong.map(c => c.label).join("، ")}`);
      }
    }

    const sesObj = { sessionId: ses.id, clusters, assignments, unfilledSlots: unfilled, warnings };
    distSessions.push(sesObj);
    recordSession(ses, assignments);
  });

  const distribution = {
    generatedAt: new Date().toISOString(),
    seed,
    sessions: distSessions,
    substitutions: [...baseSubs],
    exceptions: allExceptions
  };
  return { distribution, metrics: Bu(project, distribution) };
}

function Bu(project, distribution) {
  const rules = { ...Qd, ...(project.rules || {}) };
  const maxPerSup = Math.max(1, Number(rules.maxCommitteesPerSupervisor) || DEFAULT_MAX_COM_PER_SUP);
  const staffMap = new Map((project.staff || []).map(w => [w.id, w]));
  const comMap = new Map((project.committees || []).map(c => [c.id, c]));
  const sesMap = new Map((project.sessions || []).map(s => [s.id, s]));
  const maxPerDay = Math.max(0, Number(rules.maxAssignmentsPerDay) || 0);
  const maxConsec = Math.max(0, Number(rules.maxConsecutiveWorkDays) || 0);
  const strongMode = rules.strongPerCommittee || "prefer";
  const supWeight = Number(rules.supervisorWeight) > 0 ? Number(rules.supervisorWeight) : 1;
  const weightOfCom = id => {
    const w = Number((comMap.get(id) || {}).weight);
    return Number.isFinite(w) && w > 0 ? w : 1;
  };

  const stats = new Map();
  for (const w of project.staff || []) {
    stats.set(w.id, {
      staffId: w.id, fullName: w.fullName, subject: w.subject || "", job: w.job || "",
      role: w.role, level: jf(w),
      committeeCount: 0, supervisorCount: 0, totalWork: 0, weightedWork: 0,
      availableSessions: 0, load: 0, reserveCount: 0, restCount: 0,
      scheduledRestCount: 0, excludedCount: 0, promotedCount: 0,
      visitedCommittees: new Set(), visitedFloors: new Set(), exceptionsCount: 0
    });
  }

  let totalReq = 0, totalFill = 0, totalUnfill = 0;
  const hardViolations = [], softWarnings = [];
  const comFreq = new Map(), pairFreq = new Map(), workedDates = new Map(), perDay = new Map();
  let comChecked = 0, comWithStrong = 0, comNoStrong = 0, multiSameDay = 0;
  const allDates = [];
  for (const s of project.sessions || []) if (s.date && !allDates.includes(s.date)) allDates.push(s.date);
  const hasAnyStrong = (project.staff || []).some(w => jf(w) === "strong");

  for (const ds of (distribution && distribution.sessions) || []) {
    const ses = sesMap.get(ds.sessionId);
    if (!ses) continue;
    const seen = new Set();
    const byCom = new Map();
    const active = B0(project.committees || [], ses);
    const clusters = ds.clusters || getFloorClusters(active, maxPerSup);
    const clusterById = new Map(clusters.map(cl => [cl.id, cl]));
    totalReq += active.reduce((acc, c) => acc + rd(c, rules), 0);
    if (rules.assignFloorSupervisors) totalReq += clusters.length * Math.max(1, Number(rules.supervisorsPerFloor) || 1);
    totalUnfill += (ds.unfilledSlots || []).length;

    for (const a of ds.assignments || []) {
      const w = staffMap.get(a.staffId);
      const st = stats.get(a.staffId);
      if (!w || !st) continue;
      if (seen.has(a.staffId)) hardViolations.push(`ازدواج تكليف (${w.fullName}) في جلسة ${ses.date}`);
      seen.add(a.staffId);
      if (a.type !== "excluded" && !(a.type === "rest" && a.scheduledRest)) st.availableSessions++;
      if (a.relaxed) st.exceptionsCount++;
      if (a.type === "committee" || a.type === "floor_supervisor") {
        if (!workedDates.has(a.staffId)) workedDates.set(a.staffId, new Set());
        workedDates.get(a.staffId).add(ses.date);
        const dk = `${a.staffId}|${ses.date}`;
        perDay.set(dk, (perDay.get(dk) || 0) + 1);
        if (a.promotedFromReserve) st.promotedCount++;
      }
      if (a.type === "committee") {
        totalFill++;
        st.committeeCount++;
        st.totalWork++;
        st.weightedWork += weightOfCom(a.committeeId);
        const com = comMap.get(a.committeeId);
        if (com) { st.visitedCommittees.add(com.label || ("لجنة " + com.number)); st.visitedFloors.add(qf(com.floorNumber)); }
        const ok = ge({ staff: w, session: ses, targetType: "committee", committee: com, rules, institution: project.institution, ignoreSubject: !!a.relaxed, pins: project.pins, allCommittees: project.committees });
        if (!ok.eligible) hardViolations.push(`مخالفة قيد صارم (${w.fullName} في ${(com && com.label) || a.committeeId} يوم ${ses.date}): ${ok.reasons.join("، ")}`);
        if (!comFreq.has(a.staffId)) comFreq.set(a.staffId, new Map());
        const cf = comFreq.get(a.staffId);
        cf.set(a.committeeId, (cf.get(a.committeeId) || 0) + 1);
        if (!byCom.has(a.committeeId)) byCom.set(a.committeeId, []);
        byCom.get(a.committeeId).push(a.staffId);
      } else if (a.type === "floor_supervisor") {
        totalFill++;
        st.supervisorCount++;
        st.totalWork++;
        st.weightedWork += supWeight;
        st.visitedFloors.add(a.clusterShort || qf(a.floorNumber));
        const cl = a.clusterId ? clusterById.get(a.clusterId) : null;
        const ok = ge({ staff: w, session: ses, targetType: "floor_supervisor", floorNumber: a.floorNumber, cluster: cl, rules, institution: project.institution, ignoreSubject: !!a.relaxed, allCommittees: project.committees });
        if (!ok.eligible) hardViolations.push(`مخالفة قيد مراقب دور (${w.fullName} في ${(cl && cl.shortLabel) || qf(a.floorNumber)} يوم ${ses.date}): ${ok.reasons.join("، ")}`);
      } else if (a.type === "reserve") st.reserveCount++;
      else if (a.type === "rest") { st.restCount++; if (a.scheduledRest) st.scheduledRestCount++; }
      else if (a.type === "excluded") st.excludedCount++;
    }

    for (const [cid, list] of byCom.entries()) {
      const com = comMap.get(cid);
      const workers = list.map(id => staffMap.get(id)).filter(Boolean);
      Zr(workers, com).forEach(msg => hardViolations.push(`قاعدة المرافق القوي (${ses.date}): ${msg}`));
      comChecked++;
      if (workers.some(w => jf(w) === "strong")) comWithStrong++;
      else if (hasAnyStrong && strongMode !== "off") comNoStrong++;
      for (let i = 0; i < list.length; i++) {
        for (let j = i + 1; j < list.length; j++) {
          const pk = ut(list[i], list[j]);
          pairFreq.set(pk, (pairFreq.get(pk) || 0) + 1);
        }
      }
    }
  }

  for (const [dk, cnt] of perDay.entries()) {
    const [sid, date] = dk.split("|");
    if (cnt > 1) multiSameDay += cnt - 1;
    if (maxPerDay > 0 && cnt > maxPerDay) {
      hardViolations.push(`تجاوز الحد اليومي (${maxPerDay}) للملاحظ (${(staffMap.get(sid) || {}).fullName}) في ${date}: ${cnt} تكليفات`);
    }
  }
  let consecOverrun = 0;
  if (maxConsec > 0) {
    for (const [sid, dates] of workedDates.entries()) {
      let run = 0;
      for (const dt of allDates) {
        if (dates.has(dt)) { run++; if (run > maxConsec) { consecOverrun++; softWarnings.push(`${(staffMap.get(sid) || {}).fullName}: عمل أكثر من ${maxConsec} أيام متتالية (حتى ${dt})`); } }
        else run = 0;
      }
    }
  }
  let comRepeat = 0;
  for (const m of comFreq.values()) for (const v of m.values()) if (v > 1) comRepeat += v - 1;
  let pairRepeat = 0;
  for (const v of pairFreq.values()) if (v > 1) pairRepeat += v - 1;
  if (comNoStrong > 0) softWarnings.push(`${comNoStrong} حالة لجنة بلا ملاحظ قوي رغم وجود أقوياء بالقائمة.`);
  for (const ds of (distribution && distribution.sessions) || []) {
    const s = sesMap.get(ds.sessionId);
    for (const w of ds.warnings || []) softWarnings.push(`${(s && (s.dayLabel || s.date)) || ""}: ${w}`);
  }

  const list = Array.from(stats.values()).map(x => ({
    ...x,
    visitedCommittees: [...x.visitedCommittees],
    visitedFloors: [...x.visitedFloors]
  }));
  const activeStats = list.filter(x => x.availableSessions > 0);
  const r2 = v => Math.round(v * 100) / 100;
  const avgAv = activeStats.length ? activeStats.reduce((a, b) => a + b.availableSessions, 0) / activeStats.length : 1;
  list.forEach(x => {
    x.weightedWork = r2(x.weightedWork);
    x.load = x.availableSessions > 0 ? r2(rules.fairnessMode === "availability" ? x.weightedWork * avgAv / x.availableSessions : x.weightedWork) : 0;
  });

  const works = activeStats.map(x => x.totalWork);
  const loads = activeStats.map(x => x.load);
  const ress = activeStats.map(x => x.reserveCount);
  const minWork = works.length ? Math.min(...works) : 0;
  const maxWork = works.length ? Math.max(...works) : 0;
  const avgWork = works.length ? r2(works.reduce((a, b) => a + b, 0) / works.length) : 0;
  const minLoad = loads.length ? Math.min(...loads) : 0;
  const maxLoad = loads.length ? Math.max(...loads) : 0;
  const avgLoad = loads.length ? r2(loads.reduce((a, b) => a + b, 0) / loads.length) : 0;
  const spread = r2(maxLoad - minLoad);
  const resSpread = ress.length ? Math.max(...ress) - Math.min(...ress) : 0;
  const cov = totalReq > 0 ? Math.round((totalFill / totalReq) * 1000) / 10 : 100;
  const strongCov = (comChecked > 0 && hasAnyStrong) ? Math.round((comWithStrong / comChecked) * 1000) / 10 : null;
  const exceptionsCount = ((distribution && distribution.exceptions) || []).length;
  const score = hardViolations.length * 1e6 + totalUnfill * 5e4 + spread * 2e3 + comRepeat * 200 + pairRepeat * 150 + resSpread * 80 + comNoStrong * (strongMode === "require" ? 600 : strongMode === "prefer" ? 150 : 0) + consecOverrun * 300 + multiSameDay * 100;

  return {
    totalRequiredSlots: totalReq,
    totalFilledSlots: totalFill,
    totalUnfilledSlots: totalUnfill,
    coveragePercent: cov,
    hardViolations,
    softWarnings,
    exceptionsCount,
    committeeRepeatCount: comRepeat,
    pairRepeatCount: pairRepeat,
    minWork, maxWork, avgWork,
    minLoad, maxLoad, avgLoad,
    workloadSpread: spread,
    reserveSpread: resSpread,
    strongCoveragePercent: strongCov,
    committeesWithoutStrong: comNoStrong,
    consecutiveOverrun: consecOverrun,
    sameDayMultiple: multiSameDay,
    objectiveScore: score,
    staffStats: list
  };
}

function fc(project, distribution, { sessionId, absentStaffId }) {
  const rules = { ...Qd, ...(project.rules || {}) };
  const maxPerSup = Math.max(1, Number(rules.maxCommitteesPerSupervisor) || DEFAULT_MAX_COM_PER_SUP);
  const staffMap = new Map((project.staff || []).map(w => [w.id, w]));
  const comMap = new Map((project.committees || []).map(c => [c.id, c]));
  const ses = (project.sessions || []).find(s => s.id === sessionId);
  const ds = (distribution && distribution.sessions || []).find(s => s.sessionId === sessionId);
  if (!ses || !ds) return [];
  const absentAssign = ds.assignments.find(a => a.staffId === absentStaffId);
  if (!absentAssign || (absentAssign.type !== "committee" && absentAssign.type !== "floor_supervisor")) return [];

  const absentWorker = staffMap.get(absentStaffId);
  const com = absentAssign.committeeId ? comMap.get(absentAssign.committeeId) : null;
  const active = B0(project.committees || [], ses);
  const clusters = ds.clusters || getFloorClusters(active, maxPerSup);
  const targetCluster = absentAssign.clusterId ? clusters.find(cl => cl.id === absentAssign.clusterId) : null;
  const metrics = Bu(project, distribution);
  const statMap = new Map(metrics.staffStats.map(s => [s.staffId, s]));
  const pairHist = bo(project, distribution);
  const subCounts = new Map();
  for (const sub of distribution.substitutions || []) subCounts.set(sub.replacementStaffId, (subCounts.get(sub.replacementStaffId) || 0) + 1);
  const mates = com ? ds.assignments.filter(a => a.type === "committee" && a.committeeId === com.id && a.staffId !== absentStaffId).map(a => staffMap.get(a.staffId)).filter(Boolean) : [];

  const candidates = [];
  for (const a of ds.assignments) {
    if (a.type !== "reserve" && a.type !== "rest") continue;
    const w = staffMap.get(a.staffId);
    if (!w) continue;
    const st = statMap.get(w.id);
    const reasons = [...ge({
      staff: w, session: ses, targetType: absentAssign.type,
      committee: com, floorNumber: absentAssign.floorNumber, cluster: targetCluster,
      rules, institution: project.institution, pins: project.pins, allCommittees: project.committees
    }).reasons];
    if (a.autoRest) reasons.push("بلغ الحد الأقصى للتكليفات في اليوم");
    if (com) reasons.push(...Zr([...mates, w], com));

    const explain = [];
    let score = ((st && st.load) || 0) * 1000;
    explain.push(`عبؤه ${(st && st.load) || 0} مقابل متوسط ${metrics.avgLoad}`);
    const sc = subCounts.get(w.id) || 0;
    if (sc > 0) { score += sc * 500; explain.push(`غطّى ${sc} غياب سابق`); }
    if (a.type === "rest") { score += 400; explain.push("من كشف الراحة"); }
    else explain.push("من الاحتياطي الجاهز");

    if (com) {
      const prev = distribution.sessions.reduce((acc, s) => acc + s.assignments.filter(x => x.staffId === w.id && x.type === "committee" && x.committeeId === com.id).length, 0);
      if (prev > 0) { score += prev * 420; explain.push(`سبق دخوله هذه اللجنة ${prev} مرة`); }
      let pp = 0;
      for (const m of mates) pp += (pairHist.get(ut(w.id, m.id)) || 0) * 360;
      if (pp > 0) { score += pp; explain.push("سبق له العمل مع زميل اللجنة الحالي"); }
    }
    if (absentWorker && jf(absentWorker) === "strong") {
      if (jf(w) === "strong") { score -= 300; explain.push("قوي: يحافظ على قوة اللجنة"); }
      else explain.push("أقل مستوى من الغائب");
    }
    const sameDay = distribution.sessions.filter(s => {
      const other = (project.sessions || []).find(ss => ss.id === s.sessionId);
      return other && other.date === ses.date && s.sessionId !== sessionId;
    }).reduce((acc, s) => acc + s.assignments.filter(x => x.staffId === w.id && (x.type === "committee" || x.type === "floor_supervisor")).length, 0);
    if (sameDay > 0) { score += sameDay * 800; explain.push("مكلف في فترة أخرى بنفس اليوم"); }

    candidates.push({
      staffId: w.id, fullName: w.fullName, subject: w.subject || "",
      level: jf(w), status: a.type, scheduledRest: !!a.scheduledRest,
      eligible: reasons.length === 0, reasons, score,
      totalWork: (st && st.totalWork) || 0, explain
    });
  }
  return candidates.sort((a, b) => Number(b.eligible) - Number(a.eligible) || a.score - b.score);
}

// تسجيل تحديث أيام العمل الفعلية في سجل العامل عند الاستبدال الصباحي
function applySubstitutionToProject(project, subResult) {
  const nextDist = subResult.distribution;
  const subs = subResult.substitutions || (subResult.substitution ? [subResult.substitution] : []);
  const staffMap = new Map(project.staff.map(w => [w.id, { ...w }]));
  const sesMap = new Map(project.sessions.map(s => [s.id, s]));
  const comMap = new Map(project.committees.map(c => [c.id, c]));
  const newLogs = [];

  subs.forEach(sub => {
    const ses = sesMap.get(sub.sessionId);
    const com = sub.committeeId ? comMap.get(sub.committeeId) : null;
    const absW = staffMap.get(sub.absentStaffId);
    const repW = staffMap.get(sub.replacementStaffId);
    newLogs.push({
      id: $u("chg"),
      timestamp: sub.timestamp || new Date().toISOString(),
      sessionId: sub.sessionId,
      sessionLabel: ses ? `${ses.dayLabel} ${ses.date} — ${formatSessionPeriodBadge(ses)}` : sub.sessionId,
      target: com ? com.label : qf(sub.floorNumber),
      absentName: absW ? absW.fullName : "",
      replacementName: repW ? repW.fullName : "",
      reason: sub.reason || "غياب طارئ",
      strategy: sub.forceOverride ? "تجاوز يدوي" : (sub.strategy === "auto" ? "آلي عادل" : "يدوي")
    });
    // مزامنة أيام الغياب/العمل الفعلية اختياريًا لمن له سجل رقمي
    if (absW && !sub.isBackfill) {
      const prevAbs = Number(absW.absentDays) || 0;
      absW.absentDays = String(prevAbs + 1);
    }
    if (repW && repW.workDays !== "" && repW.workDays != null) {
      const prevW = Number(repW.workDays) || 0;
      repW.workDays = String(prevW + 1);
    }
  });

  return {
    ...project,
    staff: project.staff.map(w => staffMap.get(w.id) || w),
    distribution: nextDist,
    changeLog: [...(project.changeLog || []), ...newLogs]
  };
}

function To({ project, onUpdateProject, onLoadDemo, onReset, rulesOnly = false }) {
  const rules = project.rules;
  const setR = (k, v) => onUpdateProject({ ...project, rules: { ...rules, [k]: v } });
  const maxPerSup = Math.max(1, Number(rules.maxCommitteesPerSupervisor) || DEFAULT_MAX_COM_PER_SUP);

  return a.jsxs("div", {
    children: [
      a.jsxs("div", {
        className: "card",
        children: [
          a.jsx("div", {
            className: "card-header",
            children: a.jsxs("h2", { className: "card-title", children: [a.jsx(X8, { size: 18 }), " قواعد وضوابط التوزيع العادل ونطاقات الأدوار"] })
          }),
          a.jsxs("div", {
            className: "grid-3",
            style: { marginBottom: 14 },
            children: [
              a.jsxs("div", { className: "field", children: [a.jsx("label", { children: "عدد الملاحظين الافتراضي لكل لجنة" }), a.jsx("input", { type: "number", min: 1, max: 6, className: "input", value: rules.defaultInvigilatorsPerCommittee, onChange: e => setR("defaultInvigilatorsPerCommittee", Math.max(1, Number(e.target.value) || 1)) })] }),
              a.jsxs("div", { className: "field", children: [a.jsx("label", { children: "أقصى عدد لجان لكل مراقب دور (تقسيم النطاقات)" }), a.jsx("input", { type: "number", min: 1, max: 12, className: "input", disabled: !rules.assignFloorSupervisors, value: maxPerSup, onChange: e => setR("maxCommitteesPerSupervisor", Math.max(1, Number(e.target.value) || DEFAULT_MAX_COM_PER_SUP)) }), a.jsx("span", { className: "hint", children: "مثال: 8 لجان في الدور ÷ 4 = نطاق (أ: 1–4) ونطاق (ب: 5–8)" })] }),
              a.jsxs("div", { className: "field", children: [a.jsx("label", { children: "مراقبو الأدوار لكل نطاق" }), a.jsx("input", { type: "number", min: 1, max: 5, className: "input", disabled: !rules.assignFloorSupervisors, value: rules.supervisorsPerFloor, onChange: e => setR("supervisorsPerFloor", Math.max(1, Number(e.target.value) || 1)) })] }),
              a.jsxs("div", {
                className: "field",
                children: [
                  a.jsx("label", { children: "سياسة كشف الاحتياطي" }),
                  a.jsxs("select", {
                    className: "select",
                    value: rules.reserveMode,
                    onChange: e => setR("reserveMode", e.target.value),
                    children: [
                      a.jsx("option", { value: "all_remaining", children: "جميع المتبقين يصبحون احتياطياً" }),
                      a.jsx("option", { value: "fixed", children: "عدد ثابت للاحتياطي والباقي راحة" }),
                      a.jsx("option", { value: "percentage", children: "نسبة مئوية من اللجان" })
                    ]
                  })
                ]
              }),
              rules.reserveMode === "fixed" && a.jsxs("div", { className: "field", children: [a.jsx("label", { children: "عدد الاحتياطي لكل فترة" }), a.jsx("input", { type: "number", min: 0, max: 100, className: "input", value: rules.reserveCount, onChange: e => setR("reserveCount", Math.max(0, Number(e.target.value) || 0)) })] }),
              rules.reserveMode === "percentage" && a.jsxs("div", { className: "field", children: [a.jsx("label", { children: "نسبة الاحتياطي (%)" }), a.jsx("input", { type: "number", min: 5, max: 100, className: "input", value: rules.reservePercent, onChange: e => setR("reservePercent", Math.max(0, Number(e.target.value) || 0)) })] }),
              a.jsxs("div", {
                className: "field",
                children: [
                  a.jsx("label", { children: "سياسة الملاحظ القوي" }),
                  a.jsxs("select", { className: "select", value: rules.strongPerCommittee || "prefer", onChange: e => setR("strongPerCommittee", e.target.value), children: Q8.map(x => a.jsx("option", { value: x.id, children: x.label }, x.id)) })
                ]
              }),
              a.jsxs("div", { className: "field", children: [a.jsx("label", { children: "أقصى تكليفات باليوم (0 = بلا حد)" }), a.jsx("input", { type: "number", min: 0, max: 6, className: "input", value: rules.maxAssignmentsPerDay ?? 0, onChange: e => setR("maxAssignmentsPerDay", Math.max(0, Number(e.target.value) || 0)) })] }),
              a.jsxs("div", { className: "field", children: [a.jsx("label", { children: "راحة بعد أيام متتالية (0 = بلا حد)" }), a.jsx("input", { type: "number", min: 0, max: 10, className: "input", value: rules.maxConsecutiveWorkDays ?? 0, onChange: e => setR("maxConsecutiveWorkDays", Math.max(0, Number(e.target.value) || 0)) })] })
            ]
          }),
          a.jsxs("div", {
            className: "grid-2",
            children: [
              a.jsxs("label", { className: "checkbox-row", children: [a.jsx("input", { type: "checkbox", checked: !!rules.assignFloorSupervisors, onChange: e => setR("assignFloorSupervisors", e.target.checked) }), " تعيين مراقب دور تلقائيًا لكل نطاق (Cluster) فعّال"] }),
              a.jsxs("label", { className: "checkbox-row", children: [a.jsx("input", { type: "checkbox", checked: !!rules.preventSameSubject, onChange: e => setR("preventSameSubject", e.target.checked) }), " منع معلم المادة الممتحنة (قيد متوسط قابل للتخفيف عند العجز)"] }),
              a.jsxs("label", { className: "checkbox-row", children: [a.jsx("input", { type: "checkbox", checked: !!rules.avoidRepeatCommittee, onChange: e => setR("avoidRepeatCommittee", e.target.checked) }), " تدوير اللجان: عدم تكرار نفس اللجنة (قيد متوسط)"] }),
              a.jsxs("label", { className: "checkbox-row", children: [a.jsx("input", { type: "checkbox", checked: !!rules.avoidRepeatPair, onChange: e => setR("avoidRepeatPair", e.target.checked) }), " تنويع الثنائيات: عدم تكرار نفس الزوج (قيد مرن)"] }),
              a.jsxs("label", { className: "checkbox-row", children: [a.jsx("input", { type: "checkbox", checked: rules.preventConflictOfInterest !== false, onChange: e => setR("preventConflictOfInterest", e.target.checked) }), " منع القرابة وتعارض المصلحة (قيد صلب لا يُكسر أبدًا)"] }),
              a.jsxs("label", { className: "checkbox-row", children: [a.jsx("input", { type: "checkbox", checked: !!rules.preventHomeSchool, onChange: e => setR("preventHomeSchool", e.target.checked) }), " منع المدرسة الأصلية للمنتدب الخارجي (مُفعَّل افتراضيًا في العام)"] }),
              a.jsxs("label", { className: "checkbox-row", children: [a.jsx("input", { type: "checkbox", checked: rules.allowConstraintRelaxation !== false, onChange: e => setR("allowConstraintRelaxation", e.target.checked) }), " التخفيف المرن عند العجز وإصدار «تقرير استثناءات التوزيع»"] })
            ]
          })
        ]
      })
    ]
  });
}

function Eo({ project, onUpdateProject }) {
  const [view, setView] = P.useState("daily");
  const [sesId, setSesId] = P.useState((project.sessions[0] && project.sessions[0].id) || "");
  const [shiftFilter, setShiftFilter] = P.useState("all");
  const [groupFilter, setGroupFilter] = P.useState("all");
  const [subjectFilter, setSubjectFilter] = P.useState("all");
  const [swapTarget, setSwapTarget] = P.useState(null);
  const [pickedRep, setPickedRep] = P.useState("");
  const [swapReason, setSwapReason] = P.useState("غياب طارئ");
  const [swapErr, setSwapErr] = P.useState("");
  const [forceOver, setForceOver] = P.useState(false);
  const [pinDraft, setPinDraft] = P.useState({ staffId: "", kind: "fix", targetId: "" });
  const [batchOpen, setBatchOpen] = P.useState(false);
  const [batchAbsent, setBatchAbsent] = P.useState([]);
  const [batchReason, setBatchReason] = P.useState("غياب طارئ");
  const [batchRes, setBatchRes] = P.useState(null);

  const pre = P.useMemo(() => Ki(project), [project]);
  const dist = project.distribution;
  const metrics = P.useMemo(() => dist ? Bu(project, dist) : null, [project, dist]);
  const staffMap = P.useMemo(() => new Map(project.staff.map(w => [w.id, w])), [project.staff]);
  const comMap = P.useMemo(() => new Map(project.committees.map(c => [c.id, c])), [project.committees]);

  const sortedSessions = P.useMemo(() => ie(project.sessions || []), [project.sessions]);
  const distinctShifts = P.useMemo(() => [...new Set(sortedSessions.map(s => s.shift).filter(Boolean))], [sortedSessions]);
  const distinctGroups = P.useMemo(() => [...new Set(sortedSessions.map(s => s.groupLabel).filter(Boolean))], [sortedSessions]);
  const distinctSubjects = P.useMemo(() => [...new Set(sortedSessions.flatMap(s => s.subjects || []).filter(Boolean))], [sortedSessions]);
  const filteredSessions = P.useMemo(() => sortedSessions.filter(s =>
    (shiftFilter === "all" || (s.shift || "") === shiftFilter) &&
    (groupFilter === "all" || (s.groupLabel || "") === groupFilter) &&
    (subjectFilter === "all" || (s.subjects || []).includes(subjectFilter))
  ), [sortedSessions, shiftFilter, groupFilter, subjectFilter]);

  const activeSesId = filteredSessions.some(s => s.id === sesId)
    ? sesId
    : ((filteredSessions[0] && filteredSessions[0].id) || (sortedSessions[0] && sortedSessions[0].id) || "");
  const ses = project.sessions.find(s => s.id === activeSesId);
  const ds = dist && dist.sessions.find(s => s.sessionId === activeSesId);
  const activeComForSes = ses ? B0(project.committees, ses).sort((a, b) => Number(a.number) - Number(b.number)) : [];
  const maxPerSup = Math.max(1, Number((project.rules || {}).maxCommitteesPerSupervisor) || DEFAULT_MAX_COM_PER_SUP);
  const sesClusters = (ds && ds.clusters) || getFloorClusters(activeComForSes, maxPerSup);

  const runDist = seed => {
    if (dist && (dist.substitutions || []).length > 0 && !window.confirm("إعادة التوزيع الكامل ستمسح الاستبدالات المسجلة. متابعة؟")) return;
    const res = Qi(project, { seed });
    if (!res.ok) { alert("تعذر التوزيع. يرجى استكمال اللجان والملاحظين وجدول الأيام أولاً."); return; }
    onUpdateProject({ ...project, distribution: res.distribution });
    if (!sesId && project.sessions[0]) setSesId(project.sessions[0].id);
  };

  const sesPins = (project.pins || []).filter(p => p.sessionId === activeSesId);
  const addPin = () => {
    if (!pinDraft.staffId || pinDraft.targetId === "") return;
    const isSup = pinDraft.kind === "fix_sup";
    const cl = isSup ? sesClusters.find(x => x.id === pinDraft.targetId) : null;
    const pin = {
      id: $u("pin"),
      kind: pinDraft.kind === "forbid" ? "forbid" : "fix",
      sessionId: activeSesId,
      staffId: pinDraft.staffId,
      type: isSup ? "floor_supervisor" : "committee",
      committeeId: isSup ? null : pinDraft.targetId,
      floorNumber: isSup && cl ? cl.floorNumber : null,
      clusterId: isSup && cl ? cl.id : null
    };
    onUpdateProject({ ...project, pins: [...(project.pins || []), pin] });
    setPinDraft({ staffId: "", kind: pinDraft.kind, targetId: "" });
  };
  const delPin = id => onUpdateProject({ ...project, pins: (project.pins || []).filter(p => p.id !== id) });

  const rerunFromHere = () => {
    if (!ses || !window.confirm(`تثبيت الفترات السابقة لـ (${ses.dayLabel} ${ses.date} — ${formatSessionPeriodBadge(ses)}) وإعادة توزيع ما بعدها؟`)) return;
    const res = oo(project, dist, ses.id, { seed: Math.floor(Math.random() * 9000) + 200 });
    if (!res.ok) { alert(res.error || "تعذر إعادة التوزيع."); return; }
    onUpdateProject({ ...project, distribution: res.distribution });
  };

  const openSwap = (sId, assignment) => {
    setSwapTarget({ sessionId: sId, assignment });
    setForceOver(false);
    setPickedRep("");
    setSwapReason("غياب طارئ");
    setSwapErr("");
  };

  const confirmSwap = (e, auto = false) => {
    if (e && e.preventDefault) e.preventDefault();
    if (!auto && !pickedRep) { setSwapErr("اختر بديلًا من القائمة أو اضغط «الاختيار الآلي الأعدل»."); return; }
    const res = $n(project, dist, {
      sessionId: swapTarget.sessionId,
      absentStaffId: swapTarget.assignment.staffId,
      replacementStaffId: auto ? undefined : pickedRep,
      reason: swapReason.trim() || "غياب طارئ",
      forceOverride: auto ? false : forceOver
    });
    if (!res.ok) { setSwapErr(res.error); return; }
    onUpdateProject(applySubstitutionToProject(project, res));
    setSwapTarget(null);
    if (res.chain) {
      const [s1, s2] = res.substitutions;
      alert(`تم تنفيذ سلسلة إحلال:\n• نُقل ${(staffMap.get(s1.replacementStaffId) || {}).fullName} إلى ${(comMap.get(s1.committeeId) || {}).label}\n• وسُدّ مقعده بـ ${(staffMap.get(s2.replacementStaffId) || {}).fullName} من الاحتياطي.`);
    }
  };

  const runBatch = () => {
    if (!batchAbsent.length) return;
    const res = po(project, dist, batchAbsent.map(id => ({ sessionId: activeSesId, absentStaffId: id, reason: batchReason.trim() || "غياب طارئ" })));
    onUpdateProject(applySubstitutionToProject(project, { distribution: res.distribution, substitutions: res.done }));
    setBatchRes({ done: res.done.length, failed: res.failed, chains: new Set(res.done.filter(x => x.chainId).map(x => x.chainId)).size });
    setBatchAbsent([]);
  };

  const candidates = P.useMemo(() => {
    if (!swapTarget || !dist) return [];
    return fc(project, dist, { sessionId: swapTarget.sessionId, absentStaffId: swapTarget.assignment.staffId });
  }, [swapTarget, dist, project]);
  const pickedInfo = candidates.find(c => c.staffId === pickedRep);
  const exceptions = (dist && dist.exceptions) || [];

  return a.jsxs("div", {
    children: [
      a.jsxs("div", {
        className: "card",
        children: [
          a.jsxs("div", {
            className: "card-header",
            children: [
              a.jsxs("h2", { className: "card-title", children: [a.jsx(In, { size: 18 }), " محرك التوزيع العادل بنطاقات الأدوار والتخفيف المرن"] }),
              a.jsxs("div", {
                style: { display: "flex", gap: 8, flexWrap: "wrap" },
                children: [
                  a.jsxs("button", { type: "button", className: "btn btn-primary", disabled: !pre.canRun, onClick: () => runDist(101), children: [a.jsx(In, { size: 16 }), dist ? " إعادة التوزيع الآلي" : " تشغيل التوزيع الآلي العادل"] }),
                  dist && a.jsxs("button", { type: "button", className: "btn btn-secondary", onClick: () => runDist(Math.floor(Math.random() * 9000) + 200), children: [a.jsx(fs, { size: 15 }), " بديل توزيع آخر"] })
                ]
              })
            ]
          }),
          pre.issues.length > 0 && a.jsx("div", {
            style: { marginBottom: 12 },
            children: pre.issues.map((x, i) => a.jsxs("div", { className: `alert ${x.severity === "error" ? "alert-danger" : "alert-warning"}`, children: [a.jsx(da, { size: 16, style: { flexShrink: 0, marginTop: 2 } }), a.jsx("span", { children: x.message })] }, i))
          }),
          metrics && a.jsxs(a.Fragment, {
            children: [
              a.jsxs("div", {
                className: "grid-4",
                style: { marginBottom: 10 },
                children: [
                  a.jsxs("div", { className: `kpi-card ${metrics.coveragePercent === 100 ? "success" : "warning"}`, children: [a.jsx("span", { className: "kpi-label", children: "نسبة التغطية" }), a.jsxs("span", { className: "kpi-value", children: [metrics.coveragePercent, "%"] }), a.jsxs("span", { className: "hint", children: [metrics.totalFilledSlots, " / ", metrics.totalRequiredSlots, " مقعد"] })] }),
                  a.jsxs("div", { className: `kpi-card ${metrics.hardViolations.length === 0 ? "success" : "danger"}`, children: [a.jsx("span", { className: "kpi-label", children: "مخالفات القيود الصلبة" }), a.jsx("span", { className: "kpi-value", children: metrics.hardViolations.length }), a.jsx("span", { className: "hint", children: "قرابة / مدرسة أصلية / مرافق" })] }),
                  a.jsxs("div", { className: `kpi-card ${exceptions.length === 0 ? "success" : "warning"}`, children: [a.jsx("span", { className: "kpi-label", children: "استثناءات التخفيف المرن" }), a.jsx("span", { className: "kpi-value", children: exceptions.length }), a.jsx("span", { className: "hint", children: "مادة / تكرار لجنة" })] }),
                  a.jsxs("div", { className: `kpi-card ${metrics.workloadSpread <= 1 ? "success" : "warning"}`, children: [a.jsx("span", { className: "kpi-label", children: "توازن العبء" }), a.jsxs("span", { className: "kpi-value", children: [metrics.minWork, " – ", metrics.maxWork] }), a.jsxs("span", { className: "hint", children: ["استبدال طارئ: ", (dist.substitutions || []).length] })] })
                ]
              }),
              metrics.hardViolations.length > 0 && a.jsx("div", {
                className: "alert alert-danger",
                children: a.jsxs("div", { children: [a.jsx("strong", { children: "مخالفات قيود صلبة:" }), a.jsx("ul", { style: { margin: "4px 0 0", paddingRight: 18 }, children: metrics.hardViolations.map((v, i) => a.jsx("li", { children: v }, i)) })] })
              })
            ]
          })
        ]
      }),
      dist && a.jsxs("div", {
        className: "card",
        children: [
          a.jsxs("div", {
            className: "card-header",
            children: [
              a.jsxs("div", {
                style: { display: "flex", gap: 6, flexWrap: "wrap" },
                children: [
                  a.jsxs("button", { type: "button", className: `btn btn-sm ${view === "daily" ? "btn-primary" : "btn-secondary"}`, onClick: () => setView("daily"), children: [a.jsx(F8, { size: 15 }), " لوحة اليوم والاستبدال السريع"] }),
                  a.jsxs("button", { type: "button", className: `btn btn-sm ${view === "matrix" ? "btn-primary" : "btn-secondary"}`, onClick: () => setView("matrix"), children: [a.jsx(q8, { size: 15 }), " المصفوفة الإجمالية"] }),
                  a.jsxs("button", { type: "button", className: `btn btn-sm ${view === "fairness" ? "btn-primary" : "btn-secondary"}`, onClick: () => setView("fairness"), children: [a.jsx(O8, { size: 15 }), " العدالة وسجل الاستبدال"] }),
                  a.jsxs("button", { type: "button", className: `btn btn-sm ${view === "exceptions" ? "btn-primary" : (exceptions.length ? "btn-accent" : "btn-secondary")}`, onClick: () => setView("exceptions"), children: [a.jsx(da, { size: 15 }), " تقرير استثناءات التوزيع (", exceptions.length, ")"] })
                ]
              }),
              view === "daily" && a.jsxs("div", {
                style: { display: "flex", gap: 6, flexWrap: "wrap" },
                children: [
                  a.jsxs("button", { type: "button", className: "btn btn-secondary btn-sm", onClick: () => { setBatchRes(null); setBatchAbsent([]); setBatchOpen(true); }, children: [a.jsx(ga, { size: 14 }), " غياب جماعي"] }),
                  a.jsxs("button", { type: "button", className: "btn btn-accent btn-sm", onClick: rerunFromHere, children: [a.jsx(fs, { size: 14 }), " إعادة من هذه الفترة"] }),
                  a.jsx("select", {
                    className: "select",
                    style: { width: "auto", minWidth: 260 },
                    value: activeSesId,
                    onChange: e => setSesId(e.target.value),
                    children: (filteredSessions.length ? filteredSessions : sortedSessions).map(s => a.jsx("option", { value: s.id, children: formatSessionLabel(s) }, s.id))
                  })
                ]
              })
            ]
          }),
          view === "daily" && (distinctShifts.length > 0 || distinctGroups.length > 0 || distinctSubjects.length > 1) && a.jsxs("div", {
            style: { display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", padding: "8px 10px", marginBottom: 12, background: "#f8fafc", border: "1px solid var(--border)", borderRadius: 8 },
            children: [
              a.jsx("strong", { style: { fontSize: 12.5, color: "#0f4c81" }, children: "تبديل سريع:" }),
              distinctShifts.length > 0 && a.jsxs("div", {
                className: "chips",
                children: [
                  a.jsx("button", { type: "button", className: `chip chip-btn ${shiftFilter === "all" ? "on" : ""}`, onClick: () => setShiftFilter("all"), children: "كل الشفتات" }),
                  distinctShifts.map(sh => a.jsx("button", { type: "button", className: `chip chip-btn ${shiftFilter === sh ? "on" : ""}`, onClick: () => { const next = shiftFilter === sh ? "all" : sh; setShiftFilter(next); setGroupFilter("all"); setSubjectFilter("all"); const m = next !== "all" && (sortedSessions.find(s => s.shift === next && ses && s.date === ses.date) || sortedSessions.find(s => s.shift === next)); if (m) setSesId(m.id); }, children: sh }, "dsh_" + sh))
                ]
              }),
              distinctGroups.length > 0 && a.jsxs("div", {
                className: "chips",
                children: [
                  a.jsx("button", { type: "button", className: `chip chip-btn ${groupFilter === "all" ? "on" : ""}`, onClick: () => setGroupFilter("all"), children: "كل الفئات/الصفوف" }),
                  distinctGroups.map(gr => a.jsx("button", { type: "button", className: `chip chip-btn ${groupFilter === gr ? "on" : ""}`, onClick: () => { const next = groupFilter === gr ? "all" : gr; setGroupFilter(next); setSubjectFilter("all"); if (next !== "all" && !sortedSessions.some(s => s.groupLabel === next && (shiftFilter === "all" || s.shift === shiftFilter))) setShiftFilter("all"); }, children: gr }, "dgr_" + gr))
                ]
              }),
              distinctSubjects.length > 1 && a.jsxs("label", {
                style: { display: "flex", alignItems: "center", gap: 4, fontSize: 12.5 },
                children: [
                  "المادة:",
                  a.jsxs("select", {
                    className: "select",
                    style: { width: "auto", padding: "3px 8px", fontSize: 12.5 },
                    value: subjectFilter,
                    onChange: e => setSubjectFilter(e.target.value),
                    children: [
                      a.jsx("option", { value: "all", children: "كل المواد" }),
                      distinctSubjects.map(sb => a.jsx("option", { value: sb, children: sb }, sb))
                    ]
                  })
                ]
              }),
              (shiftFilter !== "all" || groupFilter !== "all" || subjectFilter !== "all") && a.jsx("button", {
                type: "button",
                className: "btn btn-secondary btn-sm",
                onClick: () => { setShiftFilter("all"); setGroupFilter("all"); setSubjectFilter("all"); },
                children: "إعادة الكل"
              })
            ]
          }),
          view === "daily" && ses && ds && a.jsxs("div", {
            children: [
              a.jsxs("div", {
                style: { display: "flex", gap: 8, flexWrap: "wrap", alignItems: "center", marginBottom: 10, padding: "6px 10px", background: "#eff6ff", border: "1px solid #bfdbfe", borderRadius: 6, fontSize: 13 },
                children: [
                  a.jsx("strong", { style: { color: "#0f4c81" }, children: formatSessionLabel(ses) }),
                  (ses.startTime || ses.endTime) && a.jsxs("span", { className: "badge badge-gray", children: [ses.startTime || "—", " – ", ses.endTime || "—"] })
                ]
              }),
              (ds.unfilledSlots || []).length > 0 && a.jsx("div", {
                className: "alert alert-warning",
                children: a.jsxs("div", { children: [a.jsxs("strong", { children: ["مقاعد بها عجز (", ds.unfilledSlots.length, "):"] }), a.jsx("ul", { style: { margin: "4px 0 0", paddingRight: 18 }, children: ds.unfilledSlots.map((u, i) => a.jsx("li", { children: u.message }, i)) })] })
              }),
              project.rules.assignFloorSupervisors && a.jsxs("div", {
                style: { marginBottom: 14 },
                children: [
                  a.jsxs("h3", { style: { margin: "0 0 8px", fontSize: 14, color: "#0f4c81" }, children: ["مراقبو الأدوار حسب النطاقات (حتى ", maxPerSup, " لجان/مراقب)"] }),
                  a.jsx("div", {
                    className: "grid-3",
                    children: ds.assignments.filter(x => x.type === "floor_supervisor").sort((a, b) => a.floorNumber - b.floorNumber || String(a.clusterId).localeCompare(String(b.clusterId))).map(asg => {
                      const w = staffMap.get(asg.staffId);
                      return a.jsxs("div", {
                        className: "kpi-card",
                        style: { gap: 6 },
                        children: [
                          a.jsx("span", { className: "badge badge-teal", children: asg.clusterLabel || qf(asg.floorNumber) }),
                          a.jsx("div", { style: { fontWeight: 800 }, children: w ? w.fullName : "—" }),
                          a.jsxs("button", { type: "button", className: "rp-swap-btn", onClick: () => openSwap(ses.id, asg), children: [a.jsx(ga, { size: 12 }), " استبدال طارئ / غياب"] })
                        ]
                      }, asg.staffId + "_" + (asg.clusterId || asg.floorNumber));
                    })
                  })
                ]
              }),
              a.jsxs("h3", { style: { margin: "0 0 8px", fontSize: 14, color: "#0f4c81" }, children: ["توزيع اللجان النشطة في هذه الفترة (", activeComForSes.length, " لجنة)"] }),
              a.jsx("div", {
                className: "table-wrap",
                style: { marginBottom: 14 },
                children: a.jsxs("table", {
                  className: "data-table",
                  children: [
                    a.jsx("thead", { children: a.jsxs("tr", { children: [a.jsx("th", { children: "اللجنة" }), a.jsx("th", { children: "الدور / النطاق" }), a.jsx("th", { children: "الملاحظون المكلفون وإدارة الطوارئ الصباحية" })] }) }),
                    a.jsx("tbody", {
                      children: activeComForSes.map(c => {
                        const list = ds.assignments.filter(x => x.type === "committee" && x.committeeId === c.id).sort((a, b) => (a.slotIndex || 0) - (b.slotIndex || 0));
                        const cl = sesClusters.find(x => x.committeeIds.includes(c.id));
                        return a.jsxs("tr", {
                          children: [
                            a.jsx("td", { children: a.jsx("strong", { children: c.label }) }),
                            a.jsx("td", { children: a.jsx("span", { className: "badge badge-gray", children: (cl && cl.shortLabel) || qf(c.floorNumber) }) }),
                            a.jsx("td", {
                              children: a.jsxs("div", {
                                style: { display: "flex", gap: 8, flexWrap: "wrap" },
                                children: [
                                  list.map(asg => {
                                    const w = staffMap.get(asg.staffId);
                                    return a.jsxs("span", {
                                      style: { display: "inline-flex", alignItems: "center", gap: 6, background: asg.relaxed ? "#fffbeb" : (asg.promotedFromReserve || asg.promotedFromRest ? "#dcfce7" : "#f1f5f9"), border: `1px solid ${asg.relaxed ? "#f59e0b" : "#cbd5e1"}`, borderRadius: 7, padding: "4px 8px", flexWrap: "wrap" },
                                      children: [
                                        a.jsx("strong", { children: w ? w.fullName : "—" }),
                                        w && w.subject && a.jsxs("span", { className: "hint", children: ["(", w.subject, ")"] }),
                                        asg.relaxed && a.jsx("span", { className: "badge badge-amber", children: "تخفيف مرن" }),
                                        (asg.promotedFromReserve || asg.promotedFromRest) && a.jsx("span", { className: "badge badge-green", children: "بديل طارئ" }),
                                        a.jsxs("button", { type: "button", className: "rp-swap-btn", onClick: () => openSwap(ses.id, asg), children: [a.jsx(ga, { size: 12 }), " استبدال طارئ / غياب"] })
                                      ]
                                    }, asg.staffId);
                                  }),
                                  list.length < (Number(c.requiredInvigilators) || 2) && a.jsxs("span", { className: "badge badge-red", children: ["عجز ", (Number(c.requiredInvigilators) || 2) - list.length] })
                                ]
                              })
                            })
                          ]
                        }, c.id);
                      })
                    })
                  ]
                })
              }),
              // تثبيتات وموانع الفترة
              a.jsxs("div", {
                className: "card",
                style: { marginBottom: 12, padding: 12 },
                children: [
                  a.jsx("strong", { style: { fontSize: 13 }, children: "تثبيتات وموانع هذه الفترة" }),
                  a.jsxs("div", {
                    style: { display: "flex", gap: 8, flexWrap: "wrap", alignItems: "flex-end", marginTop: 6 },
                    children: [
                      a.jsxs("select", { className: "select", style: { width: "auto", minWidth: 170 }, value: pinDraft.staffId, onChange: e => setPinDraft({ ...pinDraft, staffId: e.target.value }), children: [a.jsx("option", { value: "", children: "— العامل —" }), [...project.staff].sort((a, b) => a.fullName.localeCompare(b.fullName, "ar")).map(w => a.jsx("option", { value: w.id, children: w.fullName }, w.id))] }),
                      a.jsxs("select", { className: "select", style: { width: "auto" }, value: pinDraft.kind, onChange: e => setPinDraft({ ...pinDraft, kind: e.target.value, targetId: "" }), children: [a.jsx("option", { value: "fix", children: "تثبيت في لجنة" }), a.jsx("option", { value: "fix_sup", children: "تثبيت مراقب نطاق" }), a.jsx("option", { value: "forbid", children: "منع من لجنة" })] }),
                      a.jsxs("select", { className: "select", style: { width: "auto", minWidth: 170 }, value: pinDraft.targetId, onChange: e => setPinDraft({ ...pinDraft, targetId: e.target.value }), children: [a.jsx("option", { value: "", children: "— الهدف —" }), pinDraft.kind === "fix_sup" ? sesClusters.map(cl => a.jsx("option", { value: cl.id, children: cl.label }, cl.id)) : activeComForSes.map(c => a.jsx("option", { value: c.id, children: c.label }, c.id))] }),
                      a.jsx("button", { type: "button", className: "btn btn-secondary btn-sm", onClick: addPin, disabled: !pinDraft.staffId || pinDraft.targetId === "", children: "إضافة" })
                    ]
                  }),
                  sesPins.length > 0 && a.jsx("div", {
                    style: { display: "flex", gap: 6, flexWrap: "wrap", marginTop: 8 },
                    children: sesPins.map(p => a.jsxs("span", {
                      className: `badge ${p.kind === "forbid" ? "badge-red" : "badge-blue"}`,
                      children: [(staffMap.get(p.staffId) || {}).fullName, " — ", p.kind === "forbid" ? `ممنوع من ${(comMap.get(p.committeeId) || {}).label}` : (p.type === "floor_supervisor" ? `مراقب ${qf(p.floorNumber)}` : `مثبت في ${(comMap.get(p.committeeId) || {}).label}`), " ", a.jsx("button", { type: "button", onClick: () => delPin(p.id), style: { border: "none", background: "transparent", cursor: "pointer", color: "inherit" }, children: "×" })]
                    }, p.id))
                  })
                ]
              }),
              a.jsxs("div", {
                className: "grid-2",
                children: [
                  a.jsxs("div", {
                    children: [
                      a.jsxs("h3", { style: { margin: "0 0 8px", fontSize: 14, color: "#0f766e" }, children: ["الاحتياطي والراحة (", ds.assignments.filter(x => x.type === "reserve" || x.type === "rest").length, ")"] }),
                      a.jsx("div", { className: "table-wrap", children: a.jsxs("table", { className: "data-table", children: [a.jsx("thead", { children: a.jsxs("tr", { children: [a.jsx("th", { children: "الاسم" }), a.jsx("th", { children: "التخصص" }), a.jsx("th", { children: "الحالة" })] }) }), a.jsx("tbody", { children: ds.assignments.filter(x => x.type === "reserve" || x.type === "rest").map(x => a.jsxs("tr", { children: [a.jsx("td", { children: (staffMap.get(x.staffId) || {}).fullName }), a.jsx("td", { children: (staffMap.get(x.staffId) || {}).subject || "—" }), a.jsx("td", { children: a.jsx("span", { className: `badge ${x.type === "reserve" ? "badge-amber" : "badge-gray"}`, children: x.type === "reserve" ? "احتياطي" : (x.scheduledRest ? "راحة مقررة" : "راحة") }) })] }, x.staffId)) })] }) })
                    ]
                  }),
                  a.jsxs("div", {
                    children: [
                      a.jsxs("h3", { style: { margin: "0 0 8px", fontSize: 14, color: "#b91c1c" }, children: ["المستبعدون والموانع (", ds.assignments.filter(x => x.type === "excluded").length, ")"] }),
                      a.jsx("div", { className: "table-wrap", children: a.jsxs("table", { className: "data-table", children: [a.jsx("thead", { children: a.jsxs("tr", { children: [a.jsx("th", { children: "الاسم" }), a.jsx("th", { children: "سبب الاستبعاد" })] }) }), a.jsx("tbody", { children: ds.assignments.filter(x => x.type === "excluded").map(x => a.jsxs("tr", { children: [a.jsx("td", { children: (staffMap.get(x.staffId) || {}).fullName }), a.jsx("td", { children: a.jsx("span", { className: "badge badge-red", children: (x.reasons || []).join("، ") }) })] }, x.staffId)) })] }) })
                    ]
                  })
                ]
              })
            ]
          }),
          view === "matrix" && a.jsx("div", {
            className: "table-wrap",
            children: a.jsxs("table", {
              className: "data-table",
              children: [
                a.jsx("thead", { children: a.jsxs("tr", { children: [a.jsx("th", { children: "م" }), a.jsx("th", { children: "الاسم" }), a.jsx("th", { children: "التخصص" }), project.sessions.map(s => a.jsxs("th", { className: "cell-center", children: [a.jsx("div", { children: s.dayLabel }), a.jsx("div", { className: "hint", children: s.date })] }, s.id)), a.jsx("th", { children: "ملاحظة" }), a.jsx("th", { children: "احتياطي" })] }) }),
                a.jsx("tbody", {
                  children: project.staff.filter(Jd).map((w, i) => {
                    const st = metrics && metrics.staffStats.find(x => x.staffId === w.id);
                    return a.jsxs("tr", {
                      children: [
                        a.jsx("td", { className: "cell-center", children: i + 1 }),
                        a.jsx("td", { children: a.jsx("strong", { children: w.fullName }) }),
                        a.jsx("td", { children: w.subject || "—" }),
                        project.sessions.map(s => {
                          const sObj = dist.sessions.find(x => x.sessionId === s.id);
                          const aObj = sObj && sObj.assignments.find(x => x.staffId === w.id);
                          if (!aObj) return a.jsx("td", { className: "cell-center", children: "—" }, s.id);
                          if (aObj.type === "committee") return a.jsx("td", { className: "cell-center", children: a.jsx("span", { className: `badge ${aObj.relaxed ? "badge-amber" : "badge-blue"}`, children: (comMap.get(aObj.committeeId) || {}).label || "لجنة" }) }, s.id);
                          if (aObj.type === "floor_supervisor") return a.jsx("td", { className: "cell-center", children: a.jsx("span", { className: "badge badge-teal", children: aObj.clusterShort || ("مراقب د" + aObj.floorNumber) }) }, s.id);
                          if (aObj.type === "reserve") return a.jsx("td", { className: "cell-center", children: a.jsx("span", { className: "badge badge-amber", children: "احتياطي" }) }, s.id);
                          if (aObj.type === "rest") return a.jsx("td", { className: "cell-center", children: a.jsx("span", { className: "badge badge-gray", children: "راحة" }) }, s.id);
                          return a.jsx("td", { className: "cell-center", children: a.jsx("span", { className: "badge badge-red", children: "مستبعد" }) }, s.id);
                        }),
                        a.jsx("td", { className: "cell-center", children: a.jsx("strong", { children: (st && st.totalWork) || 0 }) }),
                        a.jsx("td", { className: "cell-center", children: (st && st.reserveCount) || 0 })
                      ]
                    }, w.id);
                  })
                })
              ]
            })
          }),
          view === "fairness" && a.jsxs("div", {
            children: [
              (dist.substitutions || []).length > 0 && a.jsxs("div", {
                style: { marginBottom: 14 },
                children: [
                  a.jsx("h3", { style: { margin: "0 0 8px", fontSize: 14, color: "#0f4c81" }, children: "سجل التغييرات والاستبدال الطارئ الصباحي" }),
                  a.jsx("div", {
                    className: "table-wrap",
                    children: a.jsxs("table", {
                      className: "data-table",
                      children: [
                        a.jsx("thead", { children: a.jsxs("tr", { children: [a.jsx("th", { children: "الفترة" }), a.jsx("th", { children: "الموقع" }), a.jsx("th", { children: "الغائب" }), a.jsx("th", { children: "البديل الطارئ" }), a.jsx("th", { children: "الطريقة" }), a.jsx("th", { children: "السبب" })] }) }),
                        a.jsx("tbody", { children: dist.substitutions.map(sub => a.jsxs("tr", { children: [a.jsx("td", { children: (project.sessions.find(s => s.id === sub.sessionId) || {}).date || sub.sessionId }), a.jsx("td", { children: sub.committeeId ? (comMap.get(sub.committeeId) || {}).label : qf(sub.floorNumber) }), a.jsx("td", { children: (staffMap.get(sub.absentStaffId) || {}).fullName }), a.jsx("td", { children: a.jsx("strong", { children: (staffMap.get(sub.replacementStaffId) || {}).fullName }) }), a.jsx("td", { children: sub.forceOverride ? "تجاوز يدوي" : (sub.strategy === "auto" ? "آلي عادل" : "يدوي") }), a.jsx("td", { children: sub.reason })] }, sub.id)) })
                      ]
                    })
                  })
                ]
              }),
              a.jsx("div", {
                className: "table-wrap",
                children: a.jsxs("table", {
                  className: "data-table",
                  children: [
                    a.jsx("thead", { children: a.jsxs("tr", { children: [a.jsx("th", { children: "م" }), a.jsx("th", { children: "الاسم" }), a.jsx("th", { children: "الملاحظة" }), a.jsx("th", { children: "الإشراف" }), a.jsx("th", { children: "الإجمالي" }), a.jsx("th", { children: "الاحتياطي" }), a.jsx("th", { children: "اللجان التي زارها" }), a.jsx("th", { children: "الاستثناءات" })] }) }),
                    a.jsx("tbody", { children: ((metrics && metrics.staffStats) || []).filter(s => Jd(staffMap.get(s.staffId) || {})).map((s, i) => a.jsxs("tr", { children: [a.jsx("td", { className: "cell-center", children: i + 1 }), a.jsx("td", { children: a.jsx("strong", { children: s.fullName }) }), a.jsx("td", { className: "cell-center", children: s.committeeCount }), a.jsx("td", { className: "cell-center", children: s.supervisorCount }), a.jsx("td", { className: "cell-center", children: a.jsx("span", { className: "badge badge-blue", children: s.totalWork }) }), a.jsx("td", { className: "cell-center", children: s.reserveCount }), a.jsx("td", { children: (s.visitedCommittees || []).join("، ") || "—" }), a.jsx("td", { className: "cell-center", children: s.exceptionsCount || 0 })] }, s.staffId)) })
                  ]
                })
              })
            ]
          }),
          view === "exceptions" && a.jsxs("div", {
            children: [
              a.jsx("h3", { style: { margin: "0 0 8px", fontSize: 15, color: "#92400e" }, children: "تقرير استثناءات التوزيع (التخفيف المرن للقيود)" }),
              exceptions.length ? a.jsx("div", {
                className: "table-wrap",
                children: a.jsxs("table", {
                  className: "data-table",
                  children: [
                    a.jsx("thead", { children: a.jsxs("tr", { children: [a.jsx("th", { children: "م" }), a.jsx("th", { children: "الفترة" }), a.jsx("th", { children: "اللجنة / النطاق" }), a.jsx("th", { children: "العامل" }), a.jsx("th", { children: "درجة القيد" }), a.jsx("th", { children: "القيد المخفّف" }), a.jsx("th", { children: "التفسير" })] }) }),
                    a.jsx("tbody", { children: exceptions.map((ex, i) => a.jsxs("tr", { children: [a.jsx("td", { className: "cell-center", children: i + 1 }), a.jsx("td", { children: ex.sessionLabel }), a.jsx("td", { children: ex.committeeLabel }), a.jsx("td", { children: a.jsx("strong", { children: ex.staffName }) }), a.jsx("td", { className: "cell-center", children: a.jsx("span", { className: "badge badge-amber", children: ex.tier }) }), a.jsx("td", { children: ex.constraint }), a.jsx("td", { children: ex.reason })] }, i)) })
                  ]
                })
              }) : a.jsx("div", { className: "alert alert-success", children: "ممتاز! لم يُخفَّف أي قيد صلب أو متوسط أو مرن خلال التوزيع." })
            ]
          })
        ]
      }),
      swapTarget && a.jsx("div", {
        className: "modal-backdrop",
        onClick: () => setSwapTarget(null),
        children: a.jsxs("div", {
          className: "modal-box",
          onClick: e => e.stopPropagation(),
          children: [
            a.jsxs("div", {
              className: "card-header",
              children: [
                a.jsxs("h3", { className: "card-title", children: [a.jsx(ga, { size: 18 }), " استبدال طارئ / غياب صباحي"] }),
                a.jsx("button", { type: "button", className: "btn btn-secondary btn-sm", onClick: () => setSwapTarget(null), children: a.jsx(Mn, { size: 15 }) })
              ]
            }),
            a.jsxs("div", { className: "alert alert-info", children: ["استبدال ", a.jsx("strong", { children: (staffMap.get(swapTarget.assignment.staffId) || {}).fullName }), " في ", a.jsx("strong", { children: swapTarget.assignment.committeeId ? (comMap.get(swapTarget.assignment.committeeId) || {}).label : (swapTarget.assignment.clusterLabel || qf(swapTarget.assignment.floorNumber)) }), ". يتم تحديث سجل التغييرات وحصر أيام العمل الفعلية فورًا."] }),
            swapErr && a.jsx("div", { className: "alert alert-danger", children: swapErr }),
            a.jsxs("form", {
              onSubmit: e => confirmSwap(e, false),
              children: [
                a.jsx("div", {
                  style: { maxHeight: 260, overflowY: "auto", border: "1px solid #cbd5e1", borderRadius: 8, marginBottom: 10 },
                  children: candidates.length ? candidates.slice(0, 40).map((c, idx) => a.jsxs("label", {
                    style: { display: "flex", gap: 8, alignItems: "flex-start", padding: "8px 10px", borderBottom: "1px solid #e2e8f0", cursor: "pointer", background: pickedRep === c.staffId ? "#eff6ff" : "transparent", opacity: c.eligible ? 1 : 0.65 },
                    children: [
                      a.jsx("input", { type: "radio", name: "rep", checked: pickedRep === c.staffId, onChange: () => setPickedRep(c.staffId) }),
                      a.jsxs("div", {
                        style: { flex: 1 },
                        children: [
                          a.jsxs("div", { style: { display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }, children: [a.jsx("strong", { children: c.fullName }), c.subject && a.jsxs("span", { className: "hint", children: ["(", c.subject, ")"] }), a.jsx("span", { className: `badge ${c.status === "reserve" ? "badge-amber" : "badge-gray"}`, children: c.status === "reserve" ? "احتياطي" : "راحة" }), c.eligible && idx === 0 && a.jsx("span", { className: "badge badge-green", children: "الأفضل توافقًا وعدالة" }), !c.eligible && a.jsx("span", { className: "badge badge-red", children: "غير مؤهل" })] }),
                          a.jsx("div", { className: "hint", children: c.eligible ? c.explain.join(" • ") : c.reasons.join("، ") })
                        ]
                      })
                    ]
                  }, c.staffId)) : a.jsx("div", { style: { padding: 12 }, children: "لا يوجد بدلاء من الاحتياطي أو الراحة." })
                }),
                pickedInfo && !pickedInfo.eligible && a.jsxs("label", { className: "checkbox-row", style: { color: "#b91c1c", marginBottom: 10 }, children: [a.jsx("input", { type: "checkbox", checked: forceOver, onChange: e => setForceOver(e.target.checked) }), " تجاوز القيود (يُوثَّق في السجل)"] }),
                a.jsx(lu, { label: "سبب الاستبدال", children: a.jsx("input", { className: "input", value: swapReason, onChange: e => setSwapReason(e.target.value) }) }),
                a.jsxs("div", {
                  style: { display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 12 },
                  children: [
                    a.jsx("button", { type: "button", className: "btn btn-secondary", onClick: () => setSwapTarget(null), children: "إلغاء" }),
                    a.jsx("button", { type: "button", className: "btn btn-accent", onClick: () => confirmSwap(null, true), children: "الاختيار الآلي الأعدل" }),
                    a.jsx("button", { type: "submit", className: "btn btn-primary", children: "تأكيد الاستبدال" })
                  ]
                })
              ]
            })
          ]
        })
      }),
      batchOpen && ses && ds && a.jsx("div", {
        className: "modal-backdrop",
        onClick: () => setBatchOpen(false),
        children: a.jsxs("div", {
          className: "modal-box",
          onClick: e => e.stopPropagation(),
          children: [
            a.jsxs("div", { className: "card-header", children: [a.jsx("h3", { className: "card-title", children: "تسجيل غياب جماعي" }), a.jsx("button", { type: "button", className: "btn btn-secondary btn-sm", onClick: () => setBatchOpen(false), children: a.jsx(Mn, { size: 15 }) })] }),
            a.jsx("div", {
              style: { maxHeight: 240, overflowY: "auto", border: "1px solid #cbd5e1", borderRadius: 8, marginBottom: 10 },
              children: ds.assignments.filter(x => x.type === "committee" || x.type === "floor_supervisor").map(x => {
                const on = batchAbsent.includes(x.staffId);
                return a.jsxs("label", {
                  style: { display: "flex", gap: 8, padding: "6px 10px", borderBottom: "1px solid #e2e8f0", cursor: "pointer" },
                  children: [a.jsx("input", { type: "checkbox", checked: on, onChange: () => setBatchAbsent(on ? batchAbsent.filter(i => i !== x.staffId) : [...batchAbsent, x.staffId]) }), a.jsx("strong", { children: (staffMap.get(x.staffId) || {}).fullName }), a.jsx("span", { className: "hint", children: x.committeeId ? (comMap.get(x.committeeId) || {}).label : (x.clusterShort || qf(x.floorNumber)) })]
                }, x.staffId);
              })
            }),
            a.jsx(lu, { label: "السبب", children: a.jsx("input", { className: "input", value: batchReason, onChange: e => setBatchReason(e.target.value) }) }),
            batchRes && a.jsxs("div", { className: `alert ${batchRes.failed.length ? "alert-warning" : "alert-success"}`, style: { marginTop: 8 }, children: ["تمت تغطية ", batchRes.done, " حالة."] }),
            a.jsxs("div", { style: { display: "flex", justifyContent: "flex-end", gap: 8, marginTop: 10 }, children: [a.jsx("button", { type: "button", className: "btn btn-secondary", onClick: () => setBatchOpen(false), children: "إغلاق" }), a.jsxs("button", { type: "button", className: "btn btn-primary", disabled: !batchAbsent.length, onClick: runBatch, children: ["تغطية ", batchAbsent.length] })] })
          ]
        })
      })
    ]
  });
}
