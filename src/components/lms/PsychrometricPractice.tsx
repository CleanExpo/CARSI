'use client';

import { useId, useState } from 'react';

import {
  PRACTICE_LIMITS,
  valuesForMode,
  type PracticeValues,
  type PsychrometricPracticeResource,
} from '@/lib/lms/psychrometric-practice';
import {
  dewPoint,
  humidityRatio,
  vapourPressureDeficit,
  waterRemoval,
} from '@/lib/psychrometrics/psychrometrics';
import { cn } from '@/lib/utils';

const FIRST = '#59b0ff';
const SECOND = '#ff8a3d';

const UNITS: Record<keyof PracticeValues, string> = {
  t: '°C',
  rh: '%',
  t2: '°C',
  rh2: '%',
  surface: '°C',
  airflow: 'm³/h',
};

function sliderLabel(key: keyof PracticeValues, resource: PsychrometricPracticeResource): string {
  const two = resource.mode === 'removal' || resource.mode === 'compare';
  const [a, b] = resource.names;
  switch (key) {
    case 't':
      return two ? `${a}: temperature` : 'Air temperature';
    case 'rh':
      return two ? `${a}: relative humidity` : 'Relative humidity';
    case 't2':
      return `${b}: temperature`;
    case 'rh2':
      return `${b}: relative humidity`;
    case 'surface':
      return 'Surface temperature';
    case 'airflow':
      return 'Airflow through the machine';
  }
}

export interface PracticeAnswer {
  headline: string;
  detail: string;
}

/** The answer in words. Exported so each rule can be tested without a browser. */
export function practiceAnswer(
  resource: Pick<PsychrometricPracticeResource, 'mode' | 'names'>,
  v: PracticeValues
): PracticeAnswer {
  const first = humidityRatio(v.t, v.rh);
  const [a, b] = resource.names;
  switch (resource.mode) {
    case 'read':
      return {
        headline: `${first.toFixed(1)} g/kg`,
        detail: `Each kilogram of dry air is carrying ${first.toFixed(1)} grams of water vapour.`,
      };
    case 'surface': {
      // Judge on the exact figures and round only what is shown, so rounding never flips the verdict.
      const dew = dewPoint(v.t, v.rh);
      const gap = (v.surface ?? 0) - dew;
      const surface = `The surface is ${v.surface} °C and the dew point is ${dew.toFixed(1)} °C.`;
      if (gap < 0) {
        return { headline: 'It will sweat', detail: `${surface} Water condenses on it.` };
      }
      if (gap < 2) {
        return {
          headline: 'Close: watch it',
          detail: `${surface} That is under 2 °C to spare, which is within the error of many instruments.`,
        };
      }
      return {
        headline: 'No condensation',
        detail: `${surface} There is ${gap.toFixed(1)} °C to spare at these readings. Check the material separately.`,
      };
    }
    case 'vpd': {
      const pull = vapourPressureDeficit(v.t, v.rh);
      return {
        headline: `${pull.toFixed(2)} kPa`,
        detail: `The air is carrying ${first.toFixed(1)} g/kg and has ${pull.toFixed(2)} kPa of room left at this temperature.`,
      };
    }
    case 'removal': {
      const r = waterRemoval(
        { t: v.t, rh: v.rh },
        { t: v.t2 ?? v.t, rh: v.rh2 ?? v.rh },
        v.airflow ?? 0
      );
      const readings = `${a} ${r.inlet.toFixed(1)} g/kg, ${b.toLowerCase()} ${r.outlet.toFixed(1)} g/kg.`;
      if (r.depression <= 0) {
        return {
          headline: '0 L/day',
          detail: `${readings} The air leaving carries as much water as the air going in, or more. Recheck both readings, then the machine.`,
        };
      }
      const litres = r.litresPerDay < 20 ? r.litresPerDay.toFixed(1) : r.litresPerDay.toFixed(0);
      return {
        headline: `${litres} L/day`,
        detail: `${readings} Each kilogram of air leaves ${r.depression.toFixed(1)} g of water behind.`,
      };
    }
    case 'compare': {
      const second = humidityRatio(v.t2 ?? v.t, v.rh2 ?? v.rh);
      const gap = Number((Number(second.toFixed(1)) - Number(first.toFixed(1))).toFixed(1));
      const readings = `${a} ${first.toFixed(1)} g/kg, ${b.toLowerCase()} ${second.toFixed(1)} g/kg.`;
      if (gap === 0) return { headline: 'No difference', detail: readings };
      return {
        headline: `${Math.abs(gap).toFixed(1)} g/kg ${gap > 0 ? 'more' : 'less'}`,
        detail: `${readings} ${b} is ${gap > 0 ? 'wetter' : 'drier'}, whatever the two RH figures look like.`,
      };
    }
  }
}

// ---------------------------------------------------------------- chart geometry (viewBox units)
const PAD = { left: 40, right: 14, top: 16, bottom: 48 };
const T = [5, 45] as const;
const G_MAX = 30;

/** Two sizes of the same chart, so the lettering stays readable on a phone. */
function geometry(width: number, height: number) {
  const x = (t: number) => PAD.left + ((t - T[0]) / (T[1] - T[0])) * (width - PAD.left - PAD.right);
  const y = (g: number) =>
    height - PAD.bottom - (Math.min(g, G_MAX) / G_MAX) * (height - PAD.top - PAD.bottom);
  const curves = [20, 40, 60, 80, 100].map((rh) => {
    const points: [number, number][] = [];
    for (let t = T[0]; t <= T[1]; t += 0.5) {
      const g = humidityRatio(t, rh);
      if (g > G_MAX) break;
      points.push([x(t), y(g)]);
    }
    const [lx, ly] = points[points.length - 1];
    return {
      rh,
      d: `M${points.map((p) => p.map((n) => n.toFixed(1)).join(' ')).join('L')}`,
      lx,
      ly,
    };
  });
  return { width, height, x, y, curves };
}
const WIDE = geometry(560, 400);
const NARROW = geometry(360, 330);

function Chart({
  resource,
  v,
  size,
  className,
}: {
  resource: PsychrometricPracticeResource;
  v: PracticeValues;
  size: ReturnType<typeof geometry>;
  className: string;
}) {
  const { width: W, height: H, x, y, curves } = size;
  const a = { x: x(v.t), y: y(humidityRatio(v.t, v.rh)) };
  const b =
    v.t2 === undefined || v.rh2 === undefined
      ? null
      : { x: x(v.t2), y: y(humidityRatio(v.t2, v.rh2)) };
  const dew = resource.mode === 'surface' ? dewPoint(v.t, v.rh) : null;
  const dots = [
    { ...a, colour: FIRST, name: b ? resource.names[0] : 'This air' },
    ...(b ? [{ ...b, colour: SECOND, name: resource.names[1] }] : []),
  ];
  // Names sit on the outside of the pair so they never cover the line joining it.
  const leftmost = b && b.x < a.x ? 1 : 0;
  const offChart = [[v.t, v.rh], ...(b ? [[v.t2 ?? 0, v.rh2 ?? 0]] : [])].some(
    ([t, rh]) => humidityRatio(t, rh) > G_MAX
  );
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className={cn('w-full', className)} aria-hidden="true">
      {[0, 5, 10, 15, 20, 25, 30].map((g) => (
        <g key={g}>
          <line x1={PAD.left} x2={W - PAD.right} y1={y(g)} y2={y(g)} stroke="#17324f" />
          <text x={PAD.left - 8} y={y(g) + 4} textAnchor="end" fill="#a9c1da" fontSize="13">
            {g}
          </text>
        </g>
      ))}
      {[5, 10, 15, 20, 25, 30, 35, 40, 45].map((t) => (
        <text
          key={t}
          x={x(t)}
          y={H - PAD.bottom + 18}
          textAnchor="middle"
          fill="#a9c1da"
          fontSize="13"
        >
          {t}
        </text>
      ))}
      {curves.map((line) => (
        <g key={line.rh}>
          <path
            d={line.d}
            fill="none"
            stroke={line.rh === 100 ? '#cfe4fa' : '#416385'}
            strokeWidth={line.rh === 100 ? 2 : 1.2}
          />
          <text
            x={line.lx - 4}
            y={Math.max(line.ly - 5, 12)}
            textAnchor="end"
            fill="#a9c1da"
            fontSize="12"
          >
            {line.rh}%
          </text>
        </g>
      ))}
      {b ? (
        <>
          <rect
            x={PAD.left}
            width={W - PAD.left - PAD.right}
            y={Math.min(a.y, b.y)}
            height={Math.max(Math.abs(a.y - b.y), 1)}
            fill={FIRST}
            opacity="0.18"
          />
          <line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#fff" strokeWidth="2.5" />
        </>
      ) : null}
      {dew !== null && dew >= T[0] ? (
        <>
          <line
            x1={a.x}
            y1={a.y}
            x2={x(dew)}
            y2={a.y}
            stroke="#fff"
            strokeWidth="2"
            strokeDasharray="5 5"
          />
          <circle cx={x(dew)} cy={a.y} r="6" fill="#041426" stroke="#fff" strokeWidth="2" />
          <text x={x(dew) - 11} y={a.y - 9} textAnchor="end" fill="#fff" fontSize="14">
            Dew point
          </text>
        </>
      ) : null}
      {resource.mode === 'surface' && v.surface !== undefined && v.surface >= T[0] ? (
        <>
          <line
            x1={x(v.surface)}
            x2={x(v.surface)}
            y1={PAD.top + 22}
            y2={H - PAD.bottom}
            stroke={SECOND}
            strokeWidth="2.5"
          />
          <text
            x={x(v.surface) + (v.surface > 25 ? -8 : 8)}
            y={H - PAD.bottom - 9}
            textAnchor={v.surface > 25 ? 'end' : 'start'}
            fill={SECOND}
            fontSize="14"
            fontWeight="600"
          >
            Surface
          </text>
        </>
      ) : null}
      {dots.map((dot, i) => {
        const left = b ? i === leftmost : false;
        return (
          <g key={dot.name}>
            <circle cx={dot.x} cy={dot.y} r="8" fill={dot.colour} stroke="#fff" strokeWidth="2" />
            <text
              x={dot.x + (left ? -13 : 13)}
              y={dot.y + (left ? -9 : 20)}
              textAnchor={left ? 'end' : 'start'}
              fill="#fff"
              fontSize="15"
              fontWeight="600"
            >
              {dot.name}
            </text>
          </g>
        );
      })}
      {offChart ? (
        <text x={W - PAD.right} y={H - PAD.bottom - 10} textAnchor="end" fill="#fff" fontSize="13">
          Above the top of this chart
        </text>
      ) : null}
      <text x={PAD.left + 8} y={PAD.top + 8} fill="#c3d3e6" fontSize="13">
        Water in the air, g/kg
      </text>
      <text x={(W + PAD.left) / 2} y={H - 8} textAnchor="middle" fill="#c3d3e6" fontSize="13">
        Air temperature, °C
      </text>
    </svg>
  );
}

export function PsychrometricPractice({ resource }: { resource: PsychrometricPracticeResource }) {
  const id = useId();
  const [values, setValues] = useState<PracticeValues>(resource.presets[0].values);
  const answer = practiceAnswer(resource, values);
  return (
    <div className="text-white" data-testid="psychrometric-practice">
      {resource.task ? <p className="max-w-prose text-[#c3d3e6]">{resource.task}</p> : null}
      <div className="mt-4 flex flex-wrap gap-2">
        {resource.presets.map((preset) => {
          const active = valuesForMode(resource.mode).every((k) => values[k] === preset.values[k]);
          return (
            <button
              key={preset.label}
              type="button"
              aria-pressed={active}
              onClick={() => setValues(preset.values)}
              className={cn(
                'min-h-11 rounded-md border px-4 py-2 text-sm font-semibold transition-colors',
                'focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white',
                active
                  ? 'border-[#59b0ff] bg-[#59b0ff] text-[#041426]'
                  : 'border-[#2c5379] text-white hover:bg-[#0f2f4d]'
              )}
            >
              {preset.label}
            </button>
          );
        })}
      </div>
      <div className="mt-6 grid gap-8 @3xl:grid-cols-[minmax(0,5fr)_minmax(0,7fr)]">
        <div>
          <div className="space-y-3">
            {valuesForMode(resource.mode).map((key) => {
              const [min, max, step] = PRACTICE_LIMITS[key];
              const second = key === 't2' || key === 'rh2' || key === 'surface';
              return (
                <div key={key}>
                  <div className="flex justify-between gap-4 text-sm">
                    <label htmlFor={`${id}-${key}`}>{sliderLabel(key, resource)}</label>
                    <output htmlFor={`${id}-${key}`} className="whitespace-nowrap tabular-nums">
                      {values[key]} {UNITS[key]}
                    </output>
                  </div>
                  <input
                    id={`${id}-${key}`}
                    type="range"
                    min={min}
                    max={max}
                    step={step}
                    value={values[key]}
                    aria-valuetext={`${values[key]} ${UNITS[key]}`}
                    onChange={(event) => {
                      const next = Number(event.target.value);
                      setValues((current) => ({ ...current, [key]: next }));
                    }}
                    className="h-8 w-full cursor-pointer"
                    style={{ accentColor: second ? SECOND : FIRST }}
                  />
                </div>
              );
            })}
          </div>
          <div aria-live="polite" className="mt-4 min-h-[8.5rem]">
            <p className="font-[family-name:var(--font-display)] text-4xl leading-tight font-semibold">
              {answer.headline}
            </p>
            <p className="mt-1 text-[#dbe8f6]">{answer.detail}</p>
          </div>
        </div>
        <Chart resource={resource} v={values} size={NARROW} className="block @xl:hidden" />
        <Chart resource={resource} v={values} size={WIDE} className="hidden @xl:block" />
      </div>
    </div>
  );
}
