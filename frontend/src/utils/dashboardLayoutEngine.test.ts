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
    expect(sections.kpiGridClass).toContain('md:grid-cols-4');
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
    expect(getKpiGridClass(6)).toContain('xl:grid-cols-6');
  });

  it('packs partial rows to eliminate 12-column blank gaps', () => {
    const widgets = [
      makeWidget(1, 'Donut', 'DONUT', 4),
      makeWidget(2, 'Bar', 'BAR', 6),
      makeWidget(3, 'Line', 'LINE', 6),
    ];
    const packed = packIntoTwelveColumnRows(widgets);
    expect(packed[0].colSpan).toBe(4);
    expect(packed[1].colSpan).toBe(8); // 4 + 8 = 12 (no 2-col gap)
    expect(packed[2].colSpan).toBe(12); // lone trailing chart expands to 12
  });
});
