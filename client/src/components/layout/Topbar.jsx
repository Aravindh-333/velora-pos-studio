import { useState } from 'react';
import { Menu, ScanBarcode } from 'lucide-react';
import { THEMES, applyTheme, currentTheme } from '../../lib/theme.js';

export function ThemePicker() {
  const [theme, setTheme] = useState(currentTheme);
  return (
    <div className="theme-picker" role="group" aria-label="Colour theme">
      {THEMES.map((t) => (
        <button
          key={t.id}
          className={theme === t.id ? 'on' : ''}
          style={{ '--a': t.swatch[0], '--b': t.swatch[1] }}
          onClick={() => {
            applyTheme(t.id);
            setTheme(t.id);
          }}
          aria-label={t.name}
          aria-pressed={theme === t.id}
          title={t.name}
        />
      ))}
    </div>
  );
}

export default function Topbar({ me, onMenu }) {
  return (
    <header className="topbar">
      <button className="icon menu" onClick={onMenu} aria-label="Open menu">
        <Menu size={20} />
      </button>
      <span className="date">
        {new Date().toLocaleDateString('en-IN', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}
      </span>
      <div className="grow" />
      <ThemePicker />
      {me.user.role !== 'stock' && (
        <a className="button primary" href="#/new-bill">
          <ScanBarcode size={17} /> <span>New bill</span>
        </a>
      )}
    </header>
  );
}
