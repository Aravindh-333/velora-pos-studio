// Chart settings. Series colours were checked for colour-blind separation in this order.
import { rupees, shortRupees } from '../../lib/format.js';

export const COLORS = ['#A8285A', '#C98500', '#1F8A5B', '#7B4BB7', '#E0602C'];
const OTHER = '#8d8089';
const INK = '#6f5a63';
const GRID = '#efe3e6';

const base = {
  color: COLORS,
  textStyle: { fontFamily: "'Manrope Variable', sans-serif" },
  animationDuration: 700,
};
const tooltip = {
  backgroundColor: '#2a1520',
  borderWidth: 0,
  textStyle: { color: '#fff', fontSize: 12 },
  confine: true,
};
const categoryAxis = (data) => ({
  type: 'category',
  data,
  axisTick: { show: false },
  axisLine: { lineStyle: { color: GRID } },
  axisLabel: { color: INK, fontSize: 11, hideOverlap: true },
});
const valueAxis = (formatter) => ({
  type: 'value',
  splitLine: { lineStyle: { color: GRID } },
  axisLabel: { color: INK, fontSize: 11, formatter },
});

/** series: [{ name, values }] sharing one money axis. */
export const trend = (labels, series) => ({
  ...base,
  tooltip: { ...tooltip, trigger: 'axis', valueFormatter: rupees },
  legend: series.length > 1 ? { top: 0, right: 0, icon: 'roundRect', textStyle: { color: INK } } : undefined,
  grid: { left: 8, right: 12, top: 36, bottom: 4, containLabel: true },
  xAxis: { ...categoryAxis(labels), boundaryGap: false },
  yAxis: valueAxis(shortRupees),
  series: series.map((s, i) => ({
    name: s.name,
    type: 'line',
    smooth: 0.3,
    smoothMonotone: 'x', // the curve never rises or dips past the real figures
    showSymbol: labels.length < 15,
    symbolSize: 8,
    lineStyle: { width: 2 },
    areaStyle: i === 0 ? { opacity: 0.14 } : undefined,
    data: s.values,
  })),
});

/** Keep at most five slices; the rest become "Other". */
export const topSlices = (rows) =>
  rows.length <= 5 ? rows : [...rows.slice(0, 4), { name: 'Other', value: rows.slice(4).reduce((sum, r) => sum + r.value, 0) }];

export const donut = (rows, { money = true, selected } = {}) => ({
  ...base,
  tooltip: { ...tooltip, trigger: 'item', valueFormatter: money ? rupees : undefined },
  legend: { bottom: 0, icon: 'circle', textStyle: { color: INK, fontSize: 11 } },
  series: [
    {
      type: 'pie',
      radius: ['52%', '76%'],
      center: ['50%', '44%'],
      itemStyle: { borderColor: '#fff', borderWidth: 2, borderRadius: 4 },
      label: { show: false },
      data: rows.map((r, i) => ({
        name: r.name,
        value: r.value,
        itemStyle: {
          color: r.color || (r.name === 'Other' ? OTHER : COLORS[i % COLORS.length]),
          opacity: selected && selected !== r.name ? 0.35 : 1,
        },
      })),
    },
  ],
});

export const horizontalBars = (rows, { money = true, color = COLORS[0], selected } = {}) => ({
  ...base,
  tooltip: { ...tooltip, trigger: 'item', valueFormatter: money ? rupees : undefined },
  grid: { left: 4, right: 56, top: 4, bottom: 4, containLabel: true },
  xAxis: { type: 'value', show: false },
  yAxis: { ...categoryAxis(rows.map((r) => r.name)), inverse: true, axisLine: { show: false } },
  series: [
    {
      type: 'bar',
      barMaxWidth: 18,
      data: rows.map((r) => ({ value: r.value, id: r.id, itemStyle: { opacity: selected && selected !== r.id ? 0.35 : 1 } })),
      itemStyle: { color, borderRadius: [0, 4, 4, 0] },
      label: { show: true, position: 'right', color: INK, fontSize: 11, formatter: (p) => (money ? shortRupees(p.value) : p.value) },
    },
  ],
});

export const columns = (labels, series, { money = true } = {}) => ({
  ...base,
  tooltip: { ...tooltip, trigger: 'axis', axisPointer: { type: 'shadow' }, valueFormatter: money ? rupees : undefined },
  legend: series.length > 1 ? { top: 0, right: 0, icon: 'roundRect', textStyle: { color: INK } } : undefined,
  grid: { left: 8, right: 12, top: 36, bottom: 4, containLabel: true },
  xAxis: categoryAxis(labels),
  yAxis: valueAxis(money ? shortRupees : undefined),
  series: series.map((s) => ({
    name: s.name,
    type: 'bar',
    barMaxWidth: 26,
    barGap: '15%',
    itemStyle: { borderRadius: [4, 4, 0, 0], color: s.color },
    data: s.values,
  })),
});

export const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
/** When are customers in the shop? One colour, darker means more bills. */
export const heatmap = (rows) => {
  const hours = rows.map((r) => r.hour);
  const first = Math.min(9, ...hours);
  const last = Math.max(21, ...hours);
  const labels = Array.from({ length: last - first + 1 }, (_, i) => {
    const h = first + i;
    return `${h % 12 || 12}${h < 12 ? 'am' : 'pm'}`;
  });
  const counts = new Map(rows.map((r) => [`${r.hour}|${r.dow}`, r.bills]));
  return {
    ...base,
    tooltip: { ...tooltip, formatter: (p) => `${WEEKDAYS[p.value[1]]} ${labels[p.value[0]]}<br/>${p.value[2]} bill(s)` },
    grid: { left: 8, right: 8, top: 4, bottom: 4, containLabel: true },
    xAxis: { ...categoryAxis(labels), axisLine: { show: false } },
    yAxis: { ...categoryAxis(WEEKDAYS), inverse: true, axisLine: { show: false } },
    visualMap: {
      show: false,
      min: 0,
      max: Math.max(1, ...rows.map((r) => r.bills)),
      inRange: { color: ['#f8ecef', '#d6678c', '#6d1736'] },
    },
    series: [
      {
        type: 'heatmap',
        data: labels.flatMap((_, x) => WEEKDAYS.map((__, y) => [x, y, counts.get(`${first + x}|${y + 1}`) || 0])),
        itemStyle: { borderColor: '#fff', borderWidth: 2, borderRadius: 4 },
      },
    ],
  };
};
