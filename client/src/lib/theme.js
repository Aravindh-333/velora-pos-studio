export const THEMES = [
  { id: 'wine', name: 'Wine and marigold', swatch: ['#6d1736', '#e8a317'] },
  { id: 'emerald', name: 'Bottle green', swatch: ['#0f4a35', '#e8b84a'] },
  { id: 'sunset', name: 'Sunset', swatch: ['#8c2f12', '#f4628a'] },
  { id: 'noir', name: 'Black and gold', swatch: ['#161214', '#d4a52c'] },
];

const stored = () => {
  try {
    return localStorage.getItem('theme');
  } catch {
    return null;
  }
};

export const currentTheme = () => (THEMES.some((t) => t.id === stored()) ? stored() : 'wine');

export function applyTheme(id = currentTheme()) {
  document.documentElement.dataset.theme = id;
  try {
    localStorage.setItem('theme', id);
  } catch {
    /* private browsing */
  }
}
