export function getContrastColor(hexColor: string) {
  if (!hexColor) return 'white';
  const hex = hexColor.replace('#', '');
  if (hex.length !== 6) return 'white';
  const r = parseInt(hex.substring(0, 2), 16);
  const g = parseInt(hex.substring(2, 4), 16);
  const b = parseInt(hex.substring(4, 6), 16);
  const yiq = ((r * 299) + (g * 587) + (b * 114)) / 1000;
  return (yiq >= 128) ? '#000000' : '#ffffff';
}
