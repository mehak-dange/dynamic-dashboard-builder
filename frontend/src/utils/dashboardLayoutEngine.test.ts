import { describe, expect, it } from 'vitest';
import {
  buildGlobalDashboardSections,
  getKpiGridClass,
  packIntoTwelveColumnRows,
} from './dashboardLayoutEngine';
import type { WidgetConfig, WidgetType } from '../types';

function makeWidget(id: number, title: string, widgetType: WidgetType, width = 6): WidgetConfig {
  return {
    id,
    dashboardId: 1,
    title,
    widgetType,
    metricId: id * 10,
    metricName: title,
    datasetId: 1,
    datasetName: 'Generic Dataset',
    configurationJson: null,
    posX: 0,
    posY: 0,
    width,
    height: widgetType === 'KPI' ? 1 : 2,
    lastRefreshedAt: null,
    createdAt: '2026-12-10T10:00:00',
    updatedAt: '2026-12-10T10:00:00',
  };
}

describe('dashboardLayoutEngine', () => {
  it('organizes any dataset into Executive KPIs, Main Analytics, and Detailed Insights', () => {
    const widgets: WidgetConfig[] = [
      makeWidget(1, 'Metric A', 'KPI', 3),
      makeWidget(2, 'Metric B', 'KPI', 3),
      makeWidget(3, 'Metric C', 'KPI', 3),
      makeWidget(4, 'Metric D', 'KPI', 3),
      makeWidget(5, 'Category Mix', 'DONUT', 4),
      makeWidget(6, 'Regional Comparison', 'BAR', 6),
      makeWidget(7, 'Time Trend', 'LINE', 6),
      makeWidget(8, 'Channel Share', 'PIE', 4),
      makeWidget(9, 'Top Items', 'HORIZONTAL_BAR', 6),
      makeWidget(10, 'Detail Table', 'TABLE', 12),
    ];

    const sections = buildGlobalDashboardSections(widgets);

    expect(sections.executiveKpis).toHaveLength(4);
    expect(sections.kpiGridClass).toContain('dash-kpi-grid-4');
    expect(sections.mainAnalytics).toHaveLength(4);
    expect(sections.detailedInsights.map((i) => i.widget.widgetType)).toContain('TABLE');
    expect(sections.detailedInsights.map((i) => i.widget.widgetType)).toContain('HORIZONTAL_BAR');
  });

  it('caps Executive KPIs at 6 and routes overflow KPIs to Detailed Insights', () => {
    const widgets = Array.from({ length: 8 }, (_, idx) =>
      makeWidget(idx + 1, `KPI ${idx + 1}`, 'KPI', 3)
    );
    const sections = buildGlobalDashboardSections(widgets);
    expect(sections.executiveKpis).toHaveLength(6);
    expect(sections.detailedInsights).toHaveLength(2);
    expect(getKpiGridClass(6)).toContain('dash-kpi-grid-6');
  });

  it('packs partial rows to eliminate 12-column blank gaps', () => {
    const widgets = [
      makeWidget(1, 'Donut', 'DONUT', 4),
      makeWidget(2, 'Bar', 'BAR', 6),
      makeWidget(3, 'Line', 'LINE', 6),
    ];
    const packed = packIntoTwelveColumnRows(widgets);
    expect(packed).toHaveLength(3);
    expect(packed[0].colSpan + packed[1].colSpan).toBe(12); // full row, no 2-col gap
    expect(packed[0].colSpan).toBe(6); // 4-col donut flexes up to pair evenly with the 6-col bar
    expect(packed[1].colSpan).toBe(6);
  });

  it('keeps a lone trailing chart compact and centred instead of stretching it to 12', () => {
    const widgets = [
      makeWidget(1, 'Donut', 'DONUT', 4),
      makeWidget(2, 'Donut 2', 'DONUT', 4),
      makeWidget(3, 'Donut 3', 'DONUT', 4),
      makeWidget(4, 'Bar', 'BAR', 6),
    ];
    const packed = packIntoTwelveColumnRows(widgets);
    expect(packed[0].colSpan + packed[1].colSpan + packed[2].colSpan).toBe(12);
    expect(packed[3].colSpan).toBe(6);
    expect(packed[3].startCol).toBe(4); // cols 4-9: centred, no full-width stretch
  });
});
