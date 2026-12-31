import { time } from '@/framework/core/utils/time';
import { getNumberFormatter } from '@/helpers/intl';
import * as i18n from '@/languages';

const labels = i18n.l.walletconnect.simulation.simulation_card.event_row;
const units = [
  [time.days(365), labels.duration.year],
  [time.days(30), labels.duration.month],
  [time.weeks(1), labels.duration.week],
  [time.days(1), labels.duration.day],
  [time.hours(1), labels.duration.hour],
  [time.minutes(1), labels.duration.minute],
] as const;

/**
 * Formats a remaining duration for the approval badge.
 * The timestamp is the last valid Unix second, not a duration.
 */
export function formatApprovalExpiry(timestamp: number): string {
  const remaining = time.seconds(timestamp) - Date.now();
  const locale = i18n.getDateFnsLocale().code;

  for (const [size, unit] of units) {
    if (remaining < size) continue;
    const formatter = getNumberFormatter(locale, { notation: 'compact', maximumFractionDigits: size >= time.days(30) ? 1 : 0 });
    return i18n.t(unit, { count: formatter.format(remaining / size) }).toLocaleUpperCase(locale);
  }

  return i18n.t(labels.duration.under_minute).toLocaleUpperCase(locale);
}
