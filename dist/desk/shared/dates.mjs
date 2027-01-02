;(globalThis.deskBuilds ??= new Map()).set("shared/dates.mjs", "949949f71eee");
// Calendar day numbers. Day 0 is today. Pure module, no clock reads.

const DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 24 * 60 * 60 * 1000;

/**
 * Parse a YYYY-MM-DD calendar date as a UTC day stamp.
 *
 * :param value: Date string.
 * :return: Milliseconds at UTC midnight for that calendar day.
 */
function utcDayStamp(value) {
  const match = DATE_PATTERN.exec(value);
  if (!match) {
    throw new Error("Date must be YYYY-MM-DD");
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return Date.UTC(year, month - 1, day);
}

/**
 * Count whole calendar days from today to the arrival date.
 *
 * :param today: Day 0 as "YYYY-MM-DD".
 * :param arrival: Arrival date as "YYYY-MM-DD".
 * :return: Arrival minus today in whole calendar days.
 */
export function dayNumberFromDates(today, arrival) {
  return Math.round((utcDayStamp(arrival) - utcDayStamp(today)) / MS_PER_DAY);
}

/**
 * Add whole calendar days to a YYYY-MM-DD date.
 *
 * :param today: Day 0 as "YYYY-MM-DD".
 * :param dayNumber: Whole days to add.
 * :return: The resulting calendar date as "YYYY-MM-DD".
 */
export function dateFromDayNumber(today, dayNumber) {
  if (!Number.isInteger(dayNumber)) {
    throw new Error("Day number must be a whole number");
  }
  return new Date(utcDayStamp(today) + dayNumber * MS_PER_DAY).toISOString().slice(0, 10);
}
