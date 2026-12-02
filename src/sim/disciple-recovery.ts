import { getApprenticeship } from './apprenticeship';
import { mountainAidView } from './mountain-aid';
import type { World } from './world';

export interface DiscipleRecoveryOptions {
  name: string;
  remainingSteps: number;
  breathing: { availableSteps: number; teacherName: string } | null;
  visit: { availableSteps: number } | null;
}

export function getDiscipleRecoveryOptions(
  w: World,
  discipleId: string,
): DiscipleRecoveryOptions | null {
  const clinic = mountainAidView(w);
  const patient = clinic.eligiblePatients.find((d) => d.id === discipleId);
  if (!patient) return null;

  const lesson = getApprenticeship(w).lineage.find(
    (entry) => entry.pupilId === discipleId && !entry.recoveryBlocked,
  );
  const breathing = lesson
    ? { availableSteps: lesson.availableSteps, teacherName: lesson.teacherName }
    : null;
  const visit =
    clinic.visitAvailable &&
    (!clinic.reservation || clinic.reservation.discipleId === discipleId)
      ? { availableSteps: Math.min(patient.injurySteps, clinic.durationSteps) }
      : null;
  if (!breathing && !visit) return null;
  return {
    name: patient.name,
    remainingSteps: patient.injurySteps,
    breathing,
    visit,
  };
}
