import { getTodayIst } from './dateIst';

export interface TargetHistoryRow {
  daily_target_hours: number;
  effective_from: string;
  created_at?: string;
}

/**
 * Resolves the effective daily study target for a given IST study date
 * from target_history, falling back to profiles.daily_target_hours only
 * when no history rows exist. Halves the target when Target Flex Pass is active.
 */
export function resolveEffectiveTarget(
  historyRows: TargetHistoryRow[],
  fallbackTarget: number,
  activeDate: string = getTodayIst(),
  hasTargetFlex = false
): number {
  let baseTarget = Number(fallbackTarget) || 6;

  if (historyRows.length > 0) {
    const eligible = historyRows
      .filter((r) => r.effective_from <= activeDate)
      .sort((a, b) => {
        if (b.effective_from !== a.effective_from) {
          return b.effective_from.localeCompare(a.effective_from);
        }
        return (b.created_at ?? '').localeCompare(a.created_at ?? '');
      });

    if (eligible.length > 0) {
      baseTarget = Number(eligible[0].daily_target_hours);
    } else {
      const earliest = [...historyRows].sort((a, b) => {
        if (a.effective_from !== b.effective_from) {
          return a.effective_from.localeCompare(b.effective_from);
        }
        return (a.created_at ?? '').localeCompare(b.created_at ?? '');
      });
      baseTarget = Number(earliest[0].daily_target_hours);
    }
  }

  return hasTargetFlex ? Math.round(baseTarget * 0.5 * 100) / 100 : baseTarget;
}

/**
 * Returns the next scheduled future target change (effective_from > activeDate), if any.
 */
export function findScheduledTarget(
  historyRows: TargetHistoryRow[],
  activeDate: string = getTodayIst()
): TargetHistoryRow | null {
  const future = historyRows
    .filter((r) => r.effective_from > activeDate)
    .sort((a, b) => {
      if (a.effective_from !== b.effective_from) {
        return a.effective_from.localeCompare(b.effective_from);
      }
      return (b.created_at ?? '').localeCompare(a.created_at ?? '');
    });

  return future[0] ?? null;
}
