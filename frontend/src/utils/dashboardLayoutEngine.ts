import type { MetricDefinition, WidgetConfig, WidgetType } from '../types';

export interface PackedWidgetItem {
  widget: WidgetConfig;
  colSpan: number;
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

export function getKpiGridClass(count: number): string {
  if (count <= 1) return 'grid grid-cols-1 gap-4';
  if (count === 2) return 'grid grid-cols-1 sm:grid-cols-2 gap-4';
  if (count === 3) return 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4';
  if (count === 4) return 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4';
  if (count === 5) return 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5 gap-4';
  return 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6 gap-4';
}

/**
 * Packs a list of widgets into balanced 12-column rows so no row leaves awkward
 * partial-width empty gaps while preserving intended relative sizes.
 */
export function packIntoTwelveColumnRows(widgets: WidgetConfig[]): PackedWidgetItem[] {
  if (widgets.length === 0) return [];

  const spans = widgets.map((w) => {
    const raw = w.width && w.width >= 3 && w.width <= 12 ? w.width : defaultSpanForType(w.widgetType);
    // KPI overflow cards in Detailed Insights should span at least 4 columns
    if (w.widgetType === 'KPI' && raw < 4) return 4;
    return raw;
  });

  const packed: PackedWidgetItem[] = [];
  let i = 0;

  while (i < widgets.length) {
    const w1 = spans[i];
    if (w1 >= 12) {
      packed.push({ widget: widgets[i], colSpan: 12 });
      i += 1;
      continue;
    }

    if (i + 1 < widgets.length) {
      const w2 = spans[i + 1];
      if (w1 + w2 <= 12) {
        if (i + 2 < widgets.length && w1 + w2 + spans[i + 2] <= 12) {
          const w3 = spans[i + 2];
          const rem = 12 - (w1 + w2 + w3);
          packed.push({ widget: widgets[i], colSpan: w1 });
          packed.push({ widget: widgets[i + 1], colSpan: w2 });
          packed.push({ widget: widgets[i + 2], colSpan: w3 + rem });
          i += 3;
          continue;
        }
        const rem = 12 - (w1 + w2);
        packed.push({ widget: widgets[i], colSpan: w1 });
        packed.push({ widget: widgets[i + 1], colSpan: w2 + rem });
        i += 2;
        continue;
      }
    }

    // Single remaining card on this row -> expand cleanly to full width
    packed.push({ widget: widgets[i], colSpan: 12 });
    i += 1;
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
