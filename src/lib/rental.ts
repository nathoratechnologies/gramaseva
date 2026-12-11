import { HOLDING, isTool, type Listing, type RentalHold } from '../types';

/**
 * Booking logic for tools and machines (the usual rental-inventory rule):
 * - The owner says how many units they have (qty).
 * - A request or an accepted booking holds its units for its period, so two people can't book the last unit.
 *   Declined, cancelled and returned bookings free them.
 * - Units free for a period = qty − the most units held at any moment in that period.
 * - When fewer units are free than asked, that period is full and the renter picks another date / time.
 */
export const HOUR = 3600000;
export const DAY = 24 * HOUR;
/** Rent tools / machines are booked by date; everything else is asked by message. */
export const bookable = (l: Pick<Listing, 'kind' | 'category'>) => l.kind === 'rent' && isTool(l.category);
export const units = (l: Pick<Listing, 'qty'>) => Math.max(1, l.qty ?? 1);
/** Hourly when the owner's price is per hour; otherwise by the day. */
export const rentBy = (l: Pick<Listing, 'unit'>): 'day' | 'hour' => (/hour|മണിക്കൂർ/i.test(l.unit ?? '') ? 'hour' : 'day');

const holds = (h: RentalHold) => HOLDING.includes(h.status);

/** Most units held at any moment between start and end. */
export function peakHeld(list: RentalHold[], start: number, end: number, skipId?: string): number {
  const ev: [number, number][] = [];
  for (const h of list) {
    if (h.id === skipId || !holds(h) || h.end <= start || h.start >= end) continue;
    ev.push([Math.max(h.start, start), h.qty], [Math.min(h.end, end), -h.qty]);
  }
  // Ends before starts at the same moment: a booking ending at 10:00 frees the unit for one starting at 10:00.
  ev.sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  let now = 0, peak = 0;
  for (const [, d] of ev) { now += d; peak = Math.max(peak, now); }
  return peak;
}
export const freeUnits = (l: Pick<Listing, 'qty'>, list: RentalHold[], start: number, end: number, skipId?: string) =>
  Math.max(0, units(l) - peakHeld(list, start, end, skipId));

/** Local midnight of a day. */
export const dayStart = (t: number) => { const d = new Date(t); d.setHours(0, 0, 0, 0); return d.getTime(); };
export const addDays = (t: number, n: number) => { const d = new Date(t); d.setDate(d.getDate() + n); return d.getTime(); };

/** The period asked: from the start day for n days, or from the start hour for n hours. */
export const period = (by: 'day' | 'hour', start: number, n: number) => ({ start, end: by === 'day' ? addDays(start, n) : start + n * HOUR });

/** The nearest later start (within 30 days) where `want` units are free for the same length. */
export function nextFree(l: Pick<Listing, 'qty'>, list: RentalHold[], by: 'day' | 'hour', from: number, n: number, want: number, openHour = 6, closeHour = 20): number | null {
  const stepEnd = addDays(dayStart(from), 30);
  for (let t = by === 'day' ? addDays(from, 1) : from + HOUR; t < stepEnd; t = by === 'day' ? addDays(t, 1) : t + HOUR) {
    if (by === 'hour') {
      const h = new Date(t).getHours();
      if (h < openHour || h + n > closeHour) continue;
    }
    const p = period(by, t, n);
    if (freeUnits(l, list, p.start, p.end) >= want) return t;
  }
  return null;
}
