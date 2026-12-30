const OKLCH = /^oklch\(\s*([\d.]+)(%?)\s+([\d.]+)\s+(?:([\d.]+)(?:deg)?|none)\s*\)$/;

/** An `oklch()` colour as `#rrggbb`, for editors that know no other. What a screen cannot show is cut off. */
export function toHex(color: string): string {
  const [, light, percent, chroma, hue = '0'] = OKLCH.exec(color) ?? [];
  if (!light) return color;
  const l = Number(light) / (percent ? 100 : 1);
  const angle = (Number(hue) * Math.PI) / 180;
  const a = Number(chroma) * Math.cos(angle);
  const b = Number(chroma) * Math.sin(angle);
  // The numbers are from CSS Color 4: https://www.w3.org/TR/css-color-4/#color-conversion-code
  const x = (l + 0.3963377774 * a + 0.2158037573 * b) ** 3;
  const y = (l - 0.1055613458 * a - 0.0638541728 * b) ** 3;
  const z = (l - 0.0894841775 * a - 1.291485548 * b) ** 3;
  const parts = [
    4.0767416621 * x - 3.3077115913 * y + 0.2309699292 * z,
    -1.2684380046 * x + 2.6097574011 * y - 0.3413193965 * z,
    -0.0041960863 * x - 0.7034186147 * y + 1.707614701 * z,
  ];
  return `#${parts
    .map((part) => {
      const shown = part <= 0.0031308 ? 12.92 * part : 1.055 * part ** (1 / 2.4) - 0.055;
      return Math.round(Math.min(1, Math.max(0, shown)) * 255)
        .toString(16)
        .padStart(2, '0');
    })
    .join('')}`;
}
