import { useEffect, useRef } from 'react';
import * as echarts from 'echarts/core';
import { BarChart, HeatmapChart, LineChart, PieChart } from 'echarts/charts';
import { GridComponent, LegendComponent, TooltipComponent, VisualMapComponent } from 'echarts/components';
import { CanvasRenderer } from 'echarts/renderers';

echarts.use([
  BarChart,
  HeatmapChart,
  LineChart,
  PieChart,
  GridComponent,
  LegendComponent,
  TooltipComponent,
  VisualMapComponent,
  CanvasRenderer,
]);

export default function EChart({ option, height = 280, onSelect, label }) {
  const host = useRef(null);
  const chart = useRef(null);
  const select = useRef(onSelect);
  select.current = onSelect;

  useEffect(() => {
    chart.current = echarts.init(host.current);
    chart.current.on('click', (event) => select.current?.(event));
    const observer = new ResizeObserver(() => chart.current.resize());
    observer.observe(host.current);
    return () => {
      observer.disconnect();
      chart.current.dispose();
    };
  }, []);

  useEffect(() => {
    chart.current.setOption(option, true);
  }, [option]);

  return <div ref={host} style={{ height, cursor: onSelect ? 'pointer' : 'default' }} role="img" aria-label={label} />;
}
