// Adaptive ANSI SGR theme transformer so dark-hardcoded CLIs (Antigravity agy, Claude, Codex, etc.)
// remain crisp and readable on Natero's Light Glass transparent terminal.

function hslToRgb(h: number, s: number, l: number): [number, number, number] {
  if (s === 0) {
    const v = Math.round(l * 255);
    return [v, v, v];
  }
  const q = l < 0.5 ? l * (1 + s) : l + s - l * s;
  const p = 2 * l - q;
  const hue2rgb = (t: number) => {
    let tt = t;
    if (tt < 0) tt += 1;
    if (tt > 1) tt -= 1;
    if (tt < 1 / 6) return p + (q - p) * 6 * tt;
    if (tt < 1 / 2) return q;
    if (tt < 2 / 3) return p + (q - p) * (2 / 3 - tt) * 6;
    return p;
  };
  return [
    Math.round(hue2rgb(h + 1 / 3) * 255),
    Math.round(hue2rgb(h) * 255),
    Math.round(hue2rgb(h - 1 / 3) * 255),
  ];
}

function rgbToHsl(r: number, g: number, b: number): [number, number, number] {
  const rn = r / 255;
  const gn = g / 255;
  const bn = b / 255;
  const max = Math.max(rn, gn, bn);
  const min = Math.min(rn, gn, bn);
  const l = (max + min) / 2;
  if (max === min) return [0, 0, l];
  const d = max - min;
  const s = l > 0.5 ? d / (2 - max - min) : d / (max + min);
  let h = 0;
  if (max === rn) h = (gn - bn) / d + (gn < bn ? 6 : 0);
  else if (max === gn) h = (bn - rn) / d + 2;
  else h = (rn - gn) / d + 4;
  return [h / 6, s, l];
}

function ansi256ToRgb(n: number): [number, number, number] | null {
  if (n < 16 || n > 255) return null;
  if (n >= 232) {
    const v = 8 + (n - 232) * 10;
    return [v, v, v];
  }
  const idx = n - 16;
  const levels = [0, 95, 135, 175, 215, 255];
  const r = levels[Math.floor(idx / 36)];
  const g = levels[Math.floor((idx % 36) / 6)];
  const b = levels[idx % 6];
  return [r, g, b];
}

function darkenForegroundForLight(r: number, g: number, b: number): [number, number, number] {
  // Perceived luminance on 0..1 scale
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  if (lum <= 0.36) return [r, g, b];
  const [h, s, l] = rgbToHsl(r, g, b);
  // Neutral grays/whites map cleanly to crisp slate ink; tinted hues darken while gaining saturation
  if (s < 0.14) {
    const targetL = l > 0.78 ? 0.11 : 0.34;
    return hslToRgb(h, s, targetL);
  }
  const targetL = Math.max(0.24, Math.min(0.42, 0.72 - l * 0.45));
  const boostedS = Math.min(0.92, s * 1.18);
  return hslToRgb(h, boostedS, targetL);
}

function lightenBackgroundForLight(r: number, g: number, b: number): [number, number, number] {
  const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
  if (lum >= 0.55) return [r, g, b];
  const [h, s] = rgbToHsl(r, g, b);
  // Dark gray pills (like agy 48;5;236) -> clean light frosted slate pill (#e2e8f0)
  if (s < 0.16) {
    return [226, 232, 240];
  }
  // Dark tinted highlights (e.g. git diff red/green/blue) -> soft light pastel tint
  return hslToRgb(h, Math.min(0.65, s * 0.9), 0.90);
}

const SGR_REGEX = /\x1b\[([\d:;]*)m/g;

// Holds back an incomplete trailing ESC/CSI SGR sequence (e.g. "\x1b[38;2;138") across stream chunk boundaries.
export function splitTrailingIncompleteEsc(data: string): [string, string] {
  const lastEsc = data.lastIndexOf('\x1b');
  if (lastEsc === -1) return [data, ''];
  const tail = data.slice(lastEsc);
  if (tail.length > 48) return [data, ''];
  if (tail === '\x1b' || /^\x1b\[[\d:;]*$/.test(tail)) {
    return [data.slice(0, lastEsc), tail];
  }
  return [data, ''];
}

export function adaptAnsiForTheme(chunk: string, theme: 'dark' | 'light'): string {
  if (theme !== 'light' || !chunk || !chunk.includes('\x1b[')) {
    return chunk;
  }

  return chunk.replace(SGR_REGEX, (_full, body: string) => {
    if (!body) return '\x1b[m';
    const rawTokens = body.split(';');
    const out: string[] = [];
    let i = 0;

    while (i < rawTokens.length) {
      const tok = rawTokens[i];
      // Colon sub-params format e.g. 38:2::R:G:B
      if (tok.includes(':')) {
        const sub = tok.split(':').map((x) => Number(x));
        if ((sub[0] === 38 || sub[0] === 48) && sub[1] === 2 && sub.length >= 5) {
          const offset = sub.length >= 6 ? 3 : 2;
          const r = sub[offset] ?? 0;
          const g = sub[offset + 1] ?? 0;
          const b = sub[offset + 2] ?? 0;
          const [nr, ng, nb] =
            sub[0] === 38 ? darkenForegroundForLight(r, g, b) : lightenBackgroundForLight(r, g, b);
          out.push(String(sub[0]), '2', String(nr), String(ng), String(nb));
          i += 1;
          continue;
        }
        out.push(tok);
        i += 1;
        continue;
      }

      const code = Number(tok);
      if ((code === 38 || code === 48) && i + 1 < rawTokens.length) {
        const mode = Number(rawTokens[i + 1]);
        if (mode === 2 && i + 4 < rawTokens.length) {
          const r = Number(rawTokens[i + 2]) || 0;
          const g = Number(rawTokens[i + 3]) || 0;
          const b = Number(rawTokens[i + 4]) || 0;
          const [nr, ng, nb] =
            code === 38 ? darkenForegroundForLight(r, g, b) : lightenBackgroundForLight(r, g, b);
          out.push(String(code), '2', String(nr), String(ng), String(nb));
          i += 5;
          continue;
        }
        if (mode === 5 && i + 2 < rawTokens.length) {
          const idx = Number(rawTokens[i + 2]) || 0;
          const rgb = ansi256ToRgb(idx);
          if (rgb) {
            const [nr, ng, nb] =
              code === 38
                ? darkenForegroundForLight(rgb[0], rgb[1], rgb[2])
                : lightenBackgroundForLight(rgb[0], rgb[1], rgb[2]);
            out.push(String(code), '2', String(nr), String(ng), String(nb));
            i += 3;
            continue;
          }
          if (code === 38 && (idx === 7 || idx === 15)) {
            out.push('38', '2', '30', '41', '59');
            i += 3;
            continue;
          }
          if (code === 48 && idx === 0) {
            out.push('48', '2', '226', '232', '240');
            i += 3;
            continue;
          }
        }
      }

      // Standard light-foreground codes (white / brightWhite)
      if (code === 37 || code === 97) {
        out.push('38', '2', '30', '41', '59');
        i += 1;
        continue;
      }
      if (code === 90) {
        out.push('38', '2', '100', '116', '139');
        i += 1;
        continue;
      }
      if (code === 40) {
        out.push('48', '2', '226', '232', '240');
        i += 1;
        continue;
      }

      out.push(tok);
      i += 1;
    }

    return `\x1b[${out.join(';')}m`;
  });
}
