import { useEffect, useState } from 'preact/hooks';
import { ChargeForm } from './chargeForm';
import { chargeDetail, MIN_STRETCH_KM } from './metrics';
import { useStore } from './store';
import { chargeCost, type Charge } from './types';
import { dateLabel, duration, money, num, PencilIcon, Sheet, timeLabel } from './ui';

/**
 * Tapping a finished charge opens its details: this charge, and the drive since the same car's
 * previous charge (distance, battery used, consumption, range). Edit switches to the form.
 */
export function ChargeSheet(props: { id: string; onClose: () => void }) {
  const { data } = useStore();
  const [id, setId] = useState(props.id);
  const [editing, setEditing] = useState(false);
  const c = data.charges.find((x) => x.id === id && !x.deleted);

  // Deleted from the edit form: nothing left to show.
  useEffect(() => { if (!c) props.onClose(); }, [c]);
  if (!c) return null;

  if (editing) {
    return (
      <Sheet title="Edit charge" onClose={props.onClose}>
        <ChargeForm mode="edit" charge={c} onDone={() => setEditing(false)} />
      </Sheet>
    );
  }

  const d = chargeDetail(data.charges, data.vehicles, c.id)!;
  const vehicles = data.vehicles.filter((v) => !v.deleted);
  const where = (x: Charge) => data.meters.find((m) => m.id === x.meterId)?.name ?? (x.location || 'Other');
  const car = vehicles.length > 1 ? data.vehicles.find((v) => v.id === c.vehicleId)?.name : undefined;
  const when = c.startedAt != null
    ? `${timeLabel(c.startedAt)}${c.endedAt ? ` – ${timeLabel(c.endedAt)}` : ''}`
    : null;
  const cost = chargeCost(c);
  const price = c.pricePerKwh ?? (cost != null && c.kwh ? cost / c.kwh : null);
  const hasPct = c.startPct != null && c.endPct != null;

  // One line per stat: [label, value, detail]. Rows without data are left out.
  type R = [string, string, string?] | false;
  const rows: R[] = [
    price != null && ['Price', `${money(price, 2, 4)} / kWh`],
    c.startedAt != null && c.endedAt != null && ['Duration', duration(c.endedAt - c.startedAt), d.avgKw != null ? `${num(d.avgKw, 1)} kW` : undefined],
    d.addedPct != null && ['Added', d.kmPerPct != null ? `≈ ${num(d.addedPct * d.kmPerPct, 0)} km` : `+${d.addedPct}%`,
      [d.kmPerPct != null && `+${d.addedPct}%`, d.batteryKwh != null && `${num(d.batteryKwh, 1)} kWh`].filter(Boolean).join(' · ') || undefined],
    d.efficiency != null && ['Efficiency', `${num(d.efficiency * 100, 0)}%`, 'battery ÷ meter'],
    c.meterStart != null && c.meterEnd != null && ['Meter', `${num(c.meterStart, 1)} → ${num(c.meterEnd, 1)}`],
    c.odometerKm != null && ['Odometer', `${num(c.odometerKm, 0)} km`],
  ];
  const drive: R[] = d.prev ? [
    d.km != null && ['Driven', `${num(d.km, 0)} km`, d.days != null ? `${num(d.days, 1)} days` : undefined],
    d.usedPct != null && ['Used', `${d.usedPct}%`, `${d.prev.endPct} → ${c.startPct}%${d.usedKwh != null ? ` · ${num(d.usedKwh, 1)} kWh` : ''}`],
    d.kwhPer100km != null && ['Consumption', `${num(d.kwhPer100km, 1)} kWh/100 km`, d.rough ? 'rough' : undefined],
    d.kmPerPct != null && ['Full range', `≈ ${num(d.kmPerPct * 100, 0)} km`, d.rangeFrom === 'typical' ? 'typical' : undefined],
  ] : [];
  const missing = d.prev && (d.km == null || d.usedPct == null)
    ? `Add odometer and battery % here and on the previous charge for ${d.km == null ? 'distance and consumption' : 'consumption'}.`
    : null;

  return (
    <Sheet title={dateLabel(c.startedAt)} subtitle={[when, where(c), car].filter(Boolean).join(' · ')} onClose={props.onClose}>
      <div class="detail">
        <div class="cc-main">
          <span class="cc-kwh">{num(c.kwh, 2)}<small> kWh</small></span>
          <span class="cc-cost">{money(cost)}</span>
        </div>
        {hasPct && (
          <div class="cc-battery">
            <div class="cc-bar" aria-hidden="true">
              <div class="cc-fill" style={{ left: `${c.startPct}%`, width: `${Math.max(0, c.endPct! - c.startPct!)}%` }} />
            </div>
            <span class="cc-pct">{c.startPct} → {c.endPct}%</span>
          </div>
        )}
        <Rows rows={rows} />

        <div class="row detail-head">
          <h3 class="section-title">Since previous charge</h3>
          {d.prev && <button class="link" onClick={() => setId(d.prev!.id)}>{dateLabel(d.prev.startedAt)} ›</button>}
        </div>
        {d.prev ? <Rows rows={drive} /> : <p class="muted small">First charge of this car, nothing to compare yet.</p>}
        {missing && <p class="muted small">{missing}</p>}
        {d.rough && <p class="muted small">Rough: drives under {MIN_STRETCH_KM} km are too short to measure well.</p>}

        {c.notes && <p class="muted small">{c.notes}</p>}

        <div class="actions">
          <button class="secondary" onClick={() => setEditing(true)}><PencilIcon /> Edit charge</button>
        </div>
      </div>
    </Sheet>
  );
}

function Rows(props: { rows: ([string, string, string?] | false)[] }) {
  const rows = props.rows.filter((r): r is [string, string, string?] => !!r);
  if (!rows.length) return null;
  return (
    <dl class="kv">
      {rows.map(([label, value, sub]) => (
        <div>
          <dt>{label}</dt>
          <dd>{value}{sub && <span class="muted"> · {sub}</span>}</dd>
        </div>
      ))}
    </dl>
  );
}
