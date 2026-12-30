import { useState } from 'react';
import { ChartColumn, Table2 } from 'lucide-react';
import EChart from './EChart.jsx';

/** A chart with a title and a switch to read the same figures as a table. */
export default function ChartCard({ title, hint, className = '', headings, data, option, height, onSelect, empty }) {
  const [asTable, setAsTable] = useState(false);
  const hasData = data.length > 0;
  return (
    <article className={`panel chart-card ${className}`}>
      <header>
        <div>
          <h3>{title}</h3>
          {hint && <small>{hint}</small>}
        </div>
        {hasData && (
          <button
            className="icon"
            onClick={() => setAsTable(!asTable)}
            aria-label={asTable ? `Show ${title} as chart` : `Show ${title} as table`}
          >
            {asTable ? <ChartColumn size={16} /> : <Table2 size={16} />}
          </button>
        )}
      </header>
      {!hasData && <p className="empty">{empty || 'No sales for this choice'}</p>}
      {hasData && asTable && (
        <div className="table-scroll" style={{ maxHeight: height || 280 }}>
          <table>
            <thead>
              <tr>
                {headings.map((h) => (
                  <th key={h}>{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.map((row, i) => (
                <tr key={i}>
                  {row.map((cell, j) => (
                    <td key={j}>{cell}</td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
      {hasData && !asTable && <EChart option={option} height={height} onSelect={onSelect} label={title} />}
    </article>
  );
}
