// Picture tiles: map a colour name typed on the product to a swatch.
const SWATCHES = {
  black: '#2b2426',
  white: '#e9e4e1',
  blue: '#3d5a80',
  navy: '#27324f',
  red: '#c0392b',
  maroon: '#7a1f3d',
  green: '#1f8a5b',
  olive: '#6e7f12',
  yellow: '#e8b317',
  mustard: '#c98500',
  orange: '#e0602c',
  pink: '#e0718f',
  purple: '#7b4bb7',
  grey: '#8a8385',
  gray: '#8a8385',
  brown: '#7a4b2a',
  beige: '#c9a27a',
  khaki: '#a89060',
  cream: '#d8c39a',
  sky: '#6aa9c9',
};

export const swatch = (color) => {
  const words = String(color || '').toLowerCase();
  const key = Object.keys(SWATCHES).find((name) => words.includes(name));
  return SWATCHES[key] || '#a8285a';
};
