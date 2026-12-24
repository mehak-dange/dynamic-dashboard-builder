import type { MetricDefinition, WidgetConfig, WidgetType } from '../types';

export interface PackedWidgetItem {
  widget: WidgetConfig;
  colSpan: number;
  /** 1-based 12-column grid start used to centre a lone card; omitted in normal flow. */
  startCol?: number;
}

export interface GlobalDashboardSections {
  executiveKpis: WidgetConfig[];
  kpiGridClass: string;
  mainAnalytics: PackedWidgetItem[];
  detailedInsights: PackedWidgetItem[];
}

const MAX_EXECUTIVE_KPIS = 6;
const MAX_MAIN_ANALYTICS = 4;

const VISUAL_PRIORITY: Record<WidgetType, number> = {
  KPI: 0,
  LINE: 1,
  AREA: 1,
  BAR: 2,
  DONUT: 3,
  PIE: 3,
  HORIZONTAL_BAR: 4,
  TABLE: 5,
};

function defaultSpanForType(type: WidgetType): number {
  switch (type) {
    case 'KPI':
      return 3;
    case 'DONUT':
    case 'PIE':
      return 4;
    case 'TABLE':
      return 12;
    case 'LINE':
    case 'AREA':
    case 'BAR':
    case 'HORIZONTAL_BAR':
    default:
      return 6;
  }
}

/**
 * Container-query classes (rendered inside `.dash-canvas`) so the KPI row
 * reacts to the analytics canvas width rather than the whole viewport.
 */
export function getKpiGridClass(count: number): string {
  const safeCount = Math.max(1, Math.min(6, count));
  return `dash-kpi-grid dash-kpi-grid-${safeCount}`;
}

interface FlexibleSpan {
  widget: WidgetConfig;
  pref: number;
  min: number;
  max: number;
  fullRow: boolean;
}

function toFlexibleSpan(widget: WidgetConfig): FlexibleSpan {
  const raw = widget.width && widget.width >= 3 && widget.width <= 12
    ? widget.width
    : defaultSpanForType(widget.widgetType);
  const pref = Math.min(12, Math.max(1, Math.round(raw)));

  if (pref >= 12) {
    return { widget, pref: 12, min: 12, max: 12, fullRow: true };
  }

  if (widget.widgetType === 'KPI') {
    const kpiPref = Math.max(4, pref);
    return { widget, pref: kpiPref, min: Math.min(4, kpiPref), max: Math.max(6, kpiPref), fullRow: false };
  }

  if (widget.widgetType === 'PIE' || widget.widgetType === 'DONUT') {
    return { widget, pref, min: Math.min(4, pref), max: Math.max(6, pref), fullRow: false };
  }

  return { widget, pref, min: Math.min(4, pref), max: Math.max(8, pref), fullRow: false };
}

/**
 * Packs a list of widgets into balanced 12-column rows so no row leaves awkward
 * partial-width empty gaps while preserving intended relative sizes. Cards can
 * flex by up to two columns to complete a row; composition cards stay compact,
 * tables/full-width picks own a row, and a lone leftover card is centred instead
 * of being stretched across the full canvas.
 */
export function packIntoTwelveColumnRows(widgets: WidgetConfig[]): PackedWidgetItem[] {
  if (widgets.length === 0) return [];

  const specs = widgets.map(toFlexibleSpan);
  const packed: PackedWidgetItem[] = [];
  let index = 0;

  while (index < specs.length) {
    const first = specs[index];

    if (first.fullRow) {
      packed.push({ widget: first.widget, colSpan: 12 });
      index += 1;
      continue;
    }

    const group: FlexibleSpan[] = [{ ...first }];
    let preferredSum = first.pref;

    while (group.length < 4 && index + group.length < specs.length) {
      const next = specs[index + group.length];
      if (next.fullRow) break;

      const room = 12 - preferredSum;
      if (next.pref <= room) {
        group.push({ ...next });
        preferredSum += next.pref;
        continue;
      }

      // A 6-col card can yield two columns to complete an 8-col or 4-col row
      // instead of forcing an oversized full-width neighbour.
      const shrunk = room;
      if (shrunk >= next.min && next.pref - shrunk <= 2) {
        group.push({ ...next, pref: shrunk });
        preferredSum += shrunk;
        continue;
      }
      break;
    }

    if (group.length === 1) {
      // Keep a lone card compact and centred instead of stretching it to 12.
      const span = Math.min(11, Math.max(1, first.pref));
      packed.push({
        widget: first.widget,
        colSpan: span,
        startCol: Math.floor((12 - span) / 2) + 1,
      });
      index += 1;
      continue;
    }

    // Water-fill up to the preferred maximum so the row fills 12 columns evenly.
    const spans = group.map((spec) => spec.pref);
    let total = spans.reduce((sum, span) => sum + span, 0);
    while (total < 12) {
      let growIndex = -1;
      let smallest = Infinity;
      for (let k = 0; k < group.length; k += 1) {
        if (spans[k] < group[k].max && spans[k] < smallest) {
          smallest = spans[k];
          growIndex = k;
        }
      }
      if (growIndex < 0) break;
      spans[growIndex] += 1;
      total += 1;
    }

    group.forEach((spec, k) => {
      packed.push({ widget: spec.widget, colSpan: spans[k] });
    });
    index += group.length;
  }

  return packed;
}

function scorePrimaryVisual(widget: WidgetConfig, metricMap: Map<number, MetricDefinition>): number {
  const base = VISUAL_PRIORITY[widget.widgetType] ?? 4;
  const metric = metricMap.get(widget.metricId);
  if (!metric) return base * 10;

  let bonus = 0;
  // Prefer SUM / AVG measures and date trends in the main executive analytics band
  if (metric.aggregationType === 'SUM' || metric.aggregationType === 'AVG') {
    bonus -= 2;
  }
  if (widget.widgetType === 'LINE' || widget.widgetType === 'AREA') {
    bonus -= 2;
  }
  if (widget.widgetType === 'TABLE') {
    bonus += 20;
  }
  return base * 10 + bonus;
}

/**
 * Shared global layout engine that organizes any dataset's widgets into:
 * 1. Executive KPIs (up to 6 equal-sized summary cards)
 * 2. Main Analytics (top 4 primary trends, comparisons & compositions, row-balanced)
 * 3. Detailed Insights (remaining charts, tables & overflow KPIs, row-balanced)
 */
export function buildGlobalDashboardSections(
  widgets: WidgetConfig[],
  metrics: MetricDefinition[] = []
): GlobalDashboardSections {
  const metricMap = new Map(metrics.map((m) => [m.id, m]));

  const kpiWidgets = widgets.filter((w) => w.widgetType === 'KPI');
  const executiveKpis = kpiWidgets.slice(0, MAX_EXECUTIVE_KPIS);
  const overflowKpis = kpiWidgets.slice(MAX_EXECUTIVE_KPIS);

  const nonKpiWidgets = widgets.filter((w) => w.widgetType !== 'KPI');
  const nonTableNonKpi = nonKpiWidgets.filter((w) => w.widgetType !== 'TABLE');
  const tableWidgets = nonKpiWidgets.filter((w) => w.widgetType === 'TABLE');

  // Preserve relative order within priority tiers while promoting trends & core comparisons
  const rankedPrimaryCandidates = [...nonTableNonKpi].sort((a, b) => {
    const diff = scorePrimaryVisual(a, metricMap) - scorePrimaryVisual(b, metricMap);
    if (diff !== 0) return diff;
    return a.posY !== b.posY ? a.posY - b.posY : a.posX - b.posX;
  });

  // Select diverse primary charts (up to MAX_MAIN_ANALYTICS), avoiding duplicate chart types if alternatives exist
  const mainList: WidgetConfig[] = [];
  const mainIds = new Set<number>();

  // First pass: pick up to 1 of each distinct visualization family (trend, bar/hbar, pie/donut)
  const seenFamilies = new Set<string>();
  const familyOf = (t: WidgetType) => {
    if (t === 'LINE' || t === 'AREA') return 'TREND';
    if (t === 'PIE' || t === 'DONUT') return 'COMPOSITION';
    return 'COMPARISON';
  };

  for (const candidate of rankedPrimaryCandidates) {
    if (mainList.length >= MAX_MAIN_ANALYTICS) break;
    const fam = familyOf(candidate.widgetType);
    if (!seenFamilies.has(fam)) {
      seenFamilies.add(fam);
      mainList.push(candidate);
      mainIds.add(candidate.id);
    }
  }

  // Second pass: fill remaining Main Analytics slots up to MAX_MAIN_ANALYTICS
  for (const candidate of rankedPrimaryCandidates) {
    if (mainList.length >= MAX_MAIN_ANALYTICS) break;
    if (!mainIds.has(candidate.id)) {
      mainList.push(candidate);
      mainIds.add(candidate.id);
    }
  }

  // If there are no non-table charts at all, promote the first table into Main Analytics
  const promotedTables: WidgetConfig[] = [];
  const remainingTables: WidgetConfig[] = [];
  if (mainList.length === 0 && tableWidgets.length > 0) {
    promotedTables.push(tableWidgets[0]);
    remainingTables.push(...tableWidgets.slice(1));
  } else {
    remainingTables.push(...tableWidgets);
  }

  const secondaryCharts = nonTableNonKpi.filter((w) => !mainIds.has(w.id));
  const detailedList = [...secondaryCharts, ...remainingTables, ...overflowKpis];

  return {
    executiveKpis,
    kpiGridClass: getKpiGridClass(executiveKpis.length),
    mainAnalytics: packIntoTwelveColumnRows([...mainList, ...promotedTables]),
    detailedInsights: packIntoTwelveColumnRows(detailedList),
  };
}
