import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';

dayjs.extend(utc);
dayjs.extend(timezone);

/**
 * A day, as the centre reckons one.
 *
 * The browser used to decide. "Today" meant today wherever the laptop was,
 * and the day's boundaries were its own midnight — so a manager opening the
 * dashboard from another country was shown a different twenty-four hours
 * than the branch was working, and the numbers disagreed with the office.
 *
 * The server now snaps both ends of a range itself, so all this has to do is
 * name the right date. Ranges are sent as plain dates for that reason: a
 * date is what the person picked, and an instant computed here would carry
 * their timezone back into an answer that is not about them.
 */
export const APP_TIMEZONE = 'Asia/Dubai';

/** Today's date in the centre's timezone, as YYYY-MM-DD. */
export function today() {
  return dayjs().tz(APP_TIMEZONE).format('YYYY-MM-DD');
}

/**
 * A date N days before today, in the centre's timezone.
 * @param {number} days
 * @returns {string} YYYY-MM-DD
 */
export function daysAgo(days) {
  return dayjs().tz(APP_TIMEZONE).subtract(days, 'day').format('YYYY-MM-DD');
}

/** The first day of the current month there. */
export function startOfThisMonth() {
  return dayjs().tz(APP_TIMEZONE).startOf('month').format('YYYY-MM-DD');
}

/** The first and last day of last month there. */
export function lastMonth() {
  const m = dayjs().tz(APP_TIMEZONE).subtract(1, 'month');
  return { from: m.startOf('month').format('YYYY-MM-DD'), to: m.endOf('month').format('YYYY-MM-DD') };
}
