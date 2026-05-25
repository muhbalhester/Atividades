import { Timestamp } from 'firebase/firestore';
import dayjs from 'dayjs';
import utc from 'dayjs/plugin/utc';
import timezone from 'dayjs/plugin/timezone';
import customParseFormat from 'dayjs/plugin/customParseFormat';
import isBetween from 'dayjs/plugin/isBetween';
import 'dayjs/locale/pt-br';

dayjs.extend(utc);
dayjs.extend(timezone);
dayjs.extend(customParseFormat);
dayjs.extend(isBetween);
dayjs.locale('pt-br');
dayjs.tz.setDefault('America/Sao_Paulo');

export { dayjs };

export function getContrastColor(hexColor: string) {
  if (!hexColor) return 'white';
  const hex = hexColor.replace('#', '');
  if (hex.length !== 6) return 'white';
  const r = parseInt(hex.substring(0, 2), 16);
  const g = parseInt(hex.substring(2, 4), 16);
  const b = parseInt(hex.substring(4, 6), 16);
  const yiq = ((r * 299) + (g * 587) + (b * 114)) / 1000;
  return (yiq >= 128) ? '#000000' : '#ffffff';
}

// 1. Get current time in SP as Date
export function getNowSP(): Date {
  return dayjs().tz('America/Sao_Paulo').toDate();
}

// 2. Get current time in SP as Firestore Timestamp
export function getNowTimestampSP(): Timestamp {
  return Timestamp.fromDate(getNowSP());
}

// 3. For parsing string dates from CSV imports in SP timezone
export function parseCSVDateSP(dateStr: string, format: string = 'DD/MM/YYYY HH:mm'): Timestamp | null {
  if (!dateStr || dateStr.trim() === '-' || dateStr.trim() === '') return null;
  const parsed = dayjs.tz(dateStr.trim(), format, 'America/Sao_Paulo');
  return parsed.isValid() ? Timestamp.fromDate(parsed.toDate()) : null;
}

// 4. Transform standard Date/Timestamp/DatePicker input date to target start of day in SP timezone
export function startOfDaySP(date: Date | any): Date {
  if (!date) return getNowSP();
  return dayjs(date).tz('America/Sao_Paulo').startOf('day').toDate();
}

// 5. Transform standard Date/Timestamp/DatePicker input date to target end of day in SP timezone
export function endOfDaySP(date: Date | any): Date {
  if (!date) return getNowSP();
  return dayjs(date).tz('America/Sao_Paulo').endOf('day').toDate();
}

// 6. Format Firestore timestamp/Date in SP timezone
export function formatDateTimeSP(dateOrTimestamp: Date | Timestamp | any, formatStr: string = 'DD/MM/YYYY HH:mm'): string {
  if (!dateOrTimestamp) return '-';
  const jsDate = dateOrTimestamp instanceof Timestamp ? dateOrTimestamp.toDate() : new Date(dateOrTimestamp);
  return dayjs(jsDate).tz('America/Sao_Paulo').format(formatStr);
}

// 7. Safe converter for initial date in inputs/components
export function toSafeDateSP(dateVal: any): Date {
  if (!dateVal) return getNowSP();
  if (dateVal instanceof Date) return dateVal;
  if (typeof dateVal.toDate === 'function') return dateVal.toDate();
  return dayjs(dateVal).toDate();
}
