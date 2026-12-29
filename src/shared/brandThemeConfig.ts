export interface SignatureBrandThemeConfig {
  id: 'charcoal_emerald_gold' | 'obsidian_bullion_gold';
  name: string;
  /** Primary Color 1: Deep charcoal / dark green documentary canvas */
  primaryBg: string;
  primarySurface: string;
  primaryBorderRgba: string;
  /** Primary Color 2: Bright gold / yellow accent for money values & highlights */
  primaryAccent: string;
  accentSoft: string;
  /** Semantic value colors */
  profitColor: string;
  profitBg: string;
  lossColor: string;
  lossBg: string;
  neutralText: string;
  mutedText: string;
  /** 1 Bold Devanagari + English font pair applied consistently across all graphics & overlays */
  fontDevanagari: string;
  fontEnglish: string;
  fontPairSvg: string;
  fontMonoSvg: string;
}

export const SIGNATURE_BRAND_THEMES: Record<
  SignatureBrandThemeConfig['id'],
  SignatureBrandThemeConfig
> = {
  charcoal_emerald_gold: {
    id: 'charcoal_emerald_gold',
    name: 'Charcoal Emerald & Bullion Gold',
    primaryBg: '#0B1612',
    primarySurface: '#10211B',
    primaryBorderRgba: 'rgba(245, 197, 66, 0.56)',
    primaryAccent: '#F5C542',
    accentSoft: '#FDE68A',
    profitColor: '#22C55E',
    profitBg: '#052E16',
    lossColor: '#EF4444',
    lossBg: '#450A0A',
    neutralText: '#FFFDF7',
    mutedText: '#CBD5E1',
    fontDevanagari: 'Hind, Noto Sans Devanagari',
    fontEnglish: 'Poppins ExtraBold, Poppins Black',
    fontPairSvg: 'Hind, Noto Sans Devanagari, Poppins ExtraBold, Poppins Black, sans-serif',
    fontMonoSvg: 'Poppins ExtraBold, DejaVu Sans Mono, monospace',
  },
  obsidian_bullion_gold: {
    id: 'obsidian_bullion_gold',
    name: 'Deep Charcoal & Gold',
    primaryBg: '#0D1117',
    primarySurface: '#151B24',
    primaryBorderRgba: 'rgba(250, 204, 21, 0.56)',
    primaryAccent: '#FACC15',
    accentSoft: '#FEF08A',
    profitColor: '#22C55E',
    profitBg: '#052E16',
    lossColor: '#EF4444',
    lossBg: '#450A0A',
    neutralText: '#FFFDF7',
    mutedText: '#CBD5E1',
    fontDevanagari: 'Hind, Noto Sans Devanagari',
    fontEnglish: 'Poppins ExtraBold, Poppins Black',
    fontPairSvg: 'Hind, Noto Sans Devanagari, Poppins ExtraBold, Poppins Black, sans-serif',
    fontMonoSvg: 'Poppins ExtraBold, DejaVu Sans Mono, monospace',
  },
};

export const DEFAULT_SIGNATURE_BRAND_THEME: SignatureBrandThemeConfig =
  SIGNATURE_BRAND_THEMES.charcoal_emerald_gold;

export function resolveSignatureBrandTheme(
  id?: string | null
): SignatureBrandThemeConfig {
  if (id === 'obsidian_bullion_gold') {
    return SIGNATURE_BRAND_THEMES.obsidian_bullion_gold;
  }
  return DEFAULT_SIGNATURE_BRAND_THEME;
}
