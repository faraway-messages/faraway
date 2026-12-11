import type { Pace } from "./env.ts";

const MINUTE = 60_000;
const HOUR = 60 * MINUTE;
const BEDTIME_HOUR = 23;
const WAKE_HOUR = 8;

const CALLING_CODE_TIME_ZONES: Record<string, string> = {
  "1": "America/New_York",
  "7": "Europe/Moscow",
  "20": "Africa/Cairo",
  "27": "Africa/Johannesburg",
  "30": "Europe/Athens",
  "31": "Europe/Amsterdam",
  "32": "Europe/Brussels",
  "33": "Europe/Paris",
  "34": "Europe/Madrid",
  "36": "Europe/Budapest",
  "39": "Europe/Rome",
  "40": "Europe/Bucharest",
  "41": "Europe/Zurich",
  "43": "Europe/Vienna",
  "44": "Europe/London",
  "45": "Europe/Copenhagen",
  "46": "Europe/Stockholm",
  "47": "Europe/Oslo",
  "48": "Europe/Warsaw",
  "49": "Europe/Berlin",
  "51": "America/Lima",
  "52": "America/Mexico_City",
  "54": "America/Argentina/Buenos_Aires",
  "55": "America/Sao_Paulo",
  "56": "America/Santiago",
  "57": "America/Bogota",
  "60": "Asia/Kuala_Lumpur",
  "61": "Australia/Sydney",
  "62": "Asia/Jakarta",
  "63": "Asia/Manila",
  "64": "Pacific/Auckland",
  "65": "Asia/Singapore",
  "66": "Asia/Bangkok",
  "81": "Asia/Tokyo",
  "82": "Asia/Seoul",
  "84": "Asia/Ho_Chi_Minh",
  "86": "Asia/Shanghai",
  "90": "Europe/Istanbul",
  "91": "Asia/Kolkata",
  "92": "Asia/Karachi",
  "351": "Europe/Lisbon",
  "353": "Europe/Dublin",
  "358": "Europe/Helsinki",
  "380": "Europe/Kyiv",
  "852": "Asia/Hong_Kong",
  "853": "Asia/Macau",
  "886": "Asia/Taipei",
  "966": "Asia/Riyadh",
  "971": "Asia/Dubai",
  "972": "Asia/Jerusalem",
};

export function isTimeZone(zone: string): boolean {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: zone });
    return true;
  } catch {
    return false;
  }
}

export function timeZoneFor(handle: string, configured: string | undefined): string {
  if (configured && isTimeZone(configured)) return configured;
  const digits = handle.startsWith("+") ? handle.slice(1).replace(/\D/g, "") : "";
  for (const length of [3, 2, 1]) {
    const zone = CALLING_CODE_TIME_ZONES[digits.slice(0, length)];
    if (digits.length > length && zone) return zone;
  }
  return "UTC";
}

function localHour(at: Date, timeZone: string): number {
  const hour = new Intl.DateTimeFormat("en-US", { timeZone, hour: "numeric", hourCycle: "h23" }).format(at);
  return Number(hour);
}

export function isNight(at: Date, timeZone: string): boolean {
  const hour = localHour(at, timeZone);
  return hour >= BEDTIME_HOUR || hour < WAKE_HOUR;
}

export function nextMorning(at: Date, timeZone: string): Date {
  let probe = new Date(at.getTime());
  while (isNight(probe, timeZone)) probe = new Date(probe.getTime() + 15 * MINUTE);
  return probe;
}

export function describeLocalTime(at: Date, timeZone: string): string {
  return new Intl.DateTimeFormat("en-US", {
    timeZone,
    weekday: "long",
    hour: "numeric",
    minute: "2-digit",
    hourCycle: "h23",
  }).format(at);
}

interface PaceProfile {
  legs: number;
  firstLeg: [min: number, max: number];
  gap: [min: number, max: number];
  sleeps: boolean;
  restAtHome: number;
}

export const PACE_PROFILES: Record<Pace, PaceProfile> = {
  relaxed: { legs: 10, firstLeg: [20 * MINUTE, 45 * MINUTE], gap: [2.5 * HOUR, 5 * HOUR], sleeps: true, restAtHome: 20 * HOUR },
  brisk: { legs: 7, firstLeg: [10 * MINUTE, 20 * MINUTE], gap: [35 * MINUTE, 75 * MINUTE], sleeps: true, restAtHome: 3 * HOUR },
  demo: { legs: 6, firstLeg: [45_000, 75_000], gap: [70_000, 130_000], sleeps: false, restAtHome: 4 * MINUTE },
};

export function sleepsAt(at: Date, pace: Pace, timeZone: string): boolean {
  return PACE_PROFILES[pace].sleeps && isNight(at, timeZone);
}

export function scheduleLegs(departure: Date, pace: Pace, timeZone: string, random: () => number): Date[] {
  const { legs, firstLeg, gap, sleeps } = PACE_PROFILES[pace];
  const times: Date[] = [];
  let cursor = departure;
  for (let index = 0; index < legs; index++) {
    const [min, max] = index === 0 ? firstLeg : gap;
    let next = new Date(cursor.getTime() + min + random() * (max - min));
    if (sleeps && isNight(next, timeZone)) {
      next = new Date(nextMorning(next, timeZone).getTime() + random() * 45 * MINUTE);
    }
    times.push(next);
    cursor = next;
  }
  return times;
}
