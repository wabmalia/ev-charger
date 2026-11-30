import { describe, expect, it } from 'vitest';
import { chargeDetail, computeMetrics, kmSincePrevious } from './metrics';
import type { Charge, Vehicle } from './types';

const v: Vehicle = { id: 'v', name: 'Car', batteryKwh: 50, notes: '', updatedAt: 0, deleted: false };
let n = 0;
const ch = (day: number, p: Partial<Charge>): Charge => ({
  id: String(n++), updatedAt: 0, deleted: false, vehicleId: 'v', meterId: 'm', status: 'done',
  startedAt: Date.UTC(2026, 0, day, 20), sortAt: Date.UTC(2026, 0, day, 20), endedAt: Date.UTC(2026, 0, day, 24), startPct: null, endPct: null,
  meterStart: null, meterEnd: null, kwh: null, pricePerKwh: 0.2, cost: null, odometerKm: null,
  location: '', notes: '', ...p,
});

describe('computeMetrics', () => {
  const charges = [
    ch(1, { kwh: 20, odometerKm: 1000, startPct: 40, endPct: 76 }), // 18 kWh in battery / 20 => 0.9
    ch(5, { kwh: 30, odometerKm: 1150 }),
    ch(9, { kwh: 10, cost: 5, odometerKm: 1200, meterId: null }),
    ch(10, { kwh: 99, deleted: true }),
    ch(11, { kwh: 99, status: 'active' }),
  ];
  const m = computeMetrics(charges, [v], (c) => (c.meterId ? 'Home' : 'Public'));

  it('totals only finished, non-deleted charges', () => {
    expect(m.count).toBe(3);
    expect(m.kwh).toBe(60);
    expect(m.cost).toBeCloseTo(4 + 6 + 5);
    expect(m.avgPrice).toBeCloseTo(15 / 60);
  });

  it('computes consumption from odometer readings', () => {
    expect(m.kmDriven).toBe(200);
    expect(m.kwhPer100km).toBeCloseTo((40 / 200) * 100);
    expect(m.costPer100km).toBeCloseTo((11 / 200) * 100);
  });

  it('computes charging efficiency, gaps and location split', () => {
    expect(m.chargingEfficiency).toBeCloseTo(0.9);
    expect(m.avgDaysBetween).toBeCloseTo(4);
    expect(m.avgHours).toBeCloseTo(4);
    expect(m.byLocation.map((l) => l.name)).toEqual(['Home', 'Public']);
    expect(m.months).toEqual([{ month: '2026-01', kwh: 60, cost: 15, count: 3 }]);
  });
});

describe('undated charges', () => {
  const list = [
    ch(1, { kwh: 10 }),
    ch(3, { kwh: 20, startedAt: null }), // sortAt keeps it between day 1 and day 5
    ch(5, { kwh: 30 }),
  ];
  const m = computeMetrics(list, [v], () => 'Home');

  it('counts them in totals and places them in a month by their position', () => {
    expect(m.count).toBe(3);
    expect(m.kwh).toBe(60);
    expect(m.undated).toBe(1);
    expect(m.months[0]).toMatchObject({ kwh: 60, count: 3 });
    expect(m.avgDaysBetween).toBeCloseTo(2); // day 1 to day 5, 3 charges
  });
});

describe('consumption stretches', () => {
  // 50 kWh battery. Charge 1 ends at 80% at 1000 km; charge 2 starts at 40% at 1200 km:
  // 40% of 50 kWh = 20 kWh over 200 km = 10 kWh/100km.
  const list = [
    ch(1, { kwh: 20, endPct: 80, startPct: 40, odometerKm: 1000 }),
    ch(4, { kwh: 25, startPct: 40, endPct: 90, odometerKm: 1200 }),
    ch(6, { kwh: 10, startPct: 70, endPct: 90, odometerKm: 1350 }), // 20% = 10 kWh / 150 km = 6.67
    ch(7, { kwh: 2, startPct: 85, endPct: 90, odometerKm: 1360 }), // 10 km: too short, skipped
  ];
  const m = computeMetrics(list, [v], () => 'Home');

  it('measures each stretch from end % to the next start %', () => {
    expect(m.stretches.map((s) => +s.kwhPer100km.toFixed(2))).toEqual([10, 6.67]);
  });

  it('gives consumption as % of the battery', () => {
    expect(m.batteryKwh).toBe(50);
    expect(m.pctPer100km).toBeCloseTo((m.kwhPer100km! / 50) * 100);
  });

  it('summarises best / typical / worst', async () => {
    const { stretchRange } = await import('./metrics');
    expect(stretchRange(m.stretches)).toMatchObject({ min: expect.closeTo(6.67, 2), max: 10, count: 2 });
  });
});

describe('kmSincePrevious', () => {
  it('uses the previous charge of the same car, only when both have an odometer', () => {
    const a = ch(1, { odometerKm: 1000 });
    const b = ch(3, { odometerKm: 1250 });
    const c = ch(5, {}); // no odometer: nothing for c, and d has no previous reading
    const d = ch(7, { odometerKm: 1500 });
    const other = ch(4, { odometerKm: 9000, vehicleId: 'w' });
    const gone = ch(2, { odometerKm: 1100, deleted: true });
    const km = kmSincePrevious([d, other, c, gone, b, a]);
    expect(km.get(b.id)).toBe(250);
    expect(km.has(a.id)).toBe(false);
    expect(km.has(c.id)).toBe(false);
    expect(km.has(d.id)).toBe(false);
    expect(km.has(other.id)).toBe(false);
  });
});

describe('chargeDetail', () => {
  const a = ch(1, { kwh: 20, odometerKm: 1000, startPct: 20, endPct: 80 });
  const other = ch(2, { vehicleId: 'w', odometerKm: 5000, endPct: 90 });
  const b = ch(4, { kwh: 25, odometerKm: 1200, startPct: 40, endPct: 90 });
  const c = ch(5, { kwh: 5, odometerKm: 1210, startPct: 88, endPct: 95 });
  const all = [a, other, b, c];

  it('uses the same car\'s previous charge for the drive in between', () => {
    const d = chargeDetail(all, [v], b.id)!;
    expect(d.prev?.id).toBe(a.id);
    expect(d.km).toBe(200);
    expect(d.usedPct).toBe(40);
    expect(d.usedKwh).toBeCloseTo(20);
    expect(d.kwhPer100km).toBeCloseTo(10);
    expect(d.days).toBeCloseTo(3 - 4 / 24 + 0); // day 1 24:00 -> day 4 20:00
    expect(d.kmPerPct).toBeCloseTo(5);
    expect(d.rangeFrom).toBe('drive');
  });

  it('this charge: added %, battery kWh, efficiency and power', () => {
    const d = chargeDetail(all, [v], b.id)!;
    expect(d.addedPct).toBe(50);
    expect(d.batteryKwh).toBeCloseTo(25);
    expect(d.efficiency).toBeCloseTo(1);
    expect(d.avgKw).toBeCloseTo(25 / 4);
  });

  it('falls back to the typical drive when this one is too short', () => {
    const d = chargeDetail(all, [v], c.id)!;
    expect(d.km).toBe(10);
    expect(d.rough).toBe(true);
    expect(d.rangeFrom).toBe('typical');
    expect(d.kmPerPct).toBeCloseTo(5); // typical 10 kWh/100 km on a 50 kWh battery
  });

  it('first charge has no previous', () => {
    const d = chargeDetail(all, [v], a.id)!;
    expect(d.prev).toBeNull();
    expect(d.km).toBeNull();
    expect(d.days).toBeNull();
  });
});
