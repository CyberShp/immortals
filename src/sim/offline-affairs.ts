import { getApprenticeship } from './apprenticeship';
import { getFoundationPreparationReceipt } from './foundation-preparation';
import type { World } from './world';

export function departingAssignments(w: World) {
  return structuredClone({
    preparation: w.foundationPreparation?.active,
    course: w.apprenticeship?.active,
    order: w.mountainAid?.active,
    reservation: w.mountainAid?.reservation,
  });
}

export function offlineAssignmentResults(
  w: World,
  {
    preparation,
    course,
    order,
    reservation,
  }: ReturnType<typeof departingAssignments>,
) {
  const notes: string[] = [];
  if (preparation) {
    const receipt = getFoundationPreparationReceipt(w, preparation.discipleId);
    if (receipt?.startTick === preparation.startTick)
      notes.push(
        `第 ${preparation.startTick} 步开始 · ${receipt.name}备筑基又实修 ${receipt.practiceSteps - preparation.practiceSteps} 步。${receipt.result ?? ''}`,
      );
  }
  if (course) {
    const { last } = getApprenticeship(w);
    if (last?.startTick === course.startTick)
      notes.push(
        `第 ${course.startTick} 步开课 · ${course.teacherName}与${course.pupilName}又同修 ${last.lessons - course.lessons} 课，累计 ${last.lessons}/${last.required} 课。${last.result ?? ''}`,
      );
  }
  if (order) {
    const receipt = w.mountainAid?.lastReceipt;
    if (receipt?.startedTick === order.startedTick) {
      const outcome = receipt.outcome === 'completed' ? '如约交清' : '到期未足';
      notes.push(
        `第 ${order.startedTick} 步立约 · 山下药约又交新丹 ${receipt.delivered - order.delivered} 枚，${outcome}。`,
      );
      for (const helper of receipt.duty?.helpers ?? []) {
        if (helper.id !== order.duty?.attendantId) continue;
        const before = order.duty.helpers.find((h) => h.id === helper.id);
        if (before)
          notes.push(
            `${helper.name}值炉 ${helper.workSteps - before.workSteps} 步，收炉 ${helper.batches - before.batches} 次，成丹 ${helper.pills - before.pills} 枚。`,
          );
      }
    }
  }
  if (reservation) {
    const visit = w.mountainAid?.lastReceipt?.visit;
    const person = w.disciples.find((d) => d.id === reservation.discipleId);
    if (
      visit?.discipleId === reservation.discipleId &&
      visit.reservedTick === reservation.reservedTick
    )
      notes.push(
        `第 ${reservation.reservedTick} 步托医 · 医者依约为${reservation.name}回诊，伤期缩短 ${visit.shortenedSteps} 步。`,
      );
    else if (!w.mountainAid?.reservation && !person?.remainingSeasons)
      notes.push(`${reservation.name}的候诊已结束，回诊名额交还宗门。`);
  }
  return notes;
}
