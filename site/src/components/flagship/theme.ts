// Level B looks for flagship event pages: an event picks its colours, logo, hero photo and display font, and the kit's
// pieces read them. The site's header and footer stay as they are. See EVENT-PAGES.md.

export type FlagshipTheme = {
  /** Hero background. Must take white text. */
  dark?: string;
  /** Headings, eyebrows, the selected tab, buttons and links on the page body. Must be readable on white. */
  accent?: string;
  /** The main button on the hero, and its text colour. */
  highlight?: string;
  onHighlight?: string;
  /** Page background under the hero. */
  surface?: string;
  /** Logo, shown on a white tile in the hero (most event logos are dark on transparent). */
  logo?: string;
  logoAlt?: string;
  /** A photo under the hero colour, faint. */
  heroImage?: string;
  /** A display font for titles and headings. `href` is a stylesheet that loads it (Google Fonts or a file in public/). */
  font?: { family: string; href?: string };
};

export const DEFAULT_THEME = {
  dark: '#1d0f1b',
  accent: '#4d0a49',
  highlight: '#ff9fe6',
  onHighlight: '#1d0f1b',
  surface: '#f5eff5',
} satisfies FlagshipTheme;

/** CSS variables set on the page wrapper. --font-display is the site's own heading font variable, so every heading switches. */
export function themeVars(t: FlagshipTheme = {}): React.CSSProperties {
  const v: Record<string, string> = {
    '--ev-dark': t.dark ?? DEFAULT_THEME.dark,
    '--ev-accent': t.accent ?? DEFAULT_THEME.accent,
    '--ev-highlight': t.highlight ?? DEFAULT_THEME.highlight,
    '--ev-on-highlight': t.onHighlight ?? DEFAULT_THEME.onHighlight,
    '--ev-surface': t.surface ?? DEFAULT_THEME.surface,
  };
  if (t.font) v['--font-display'] = `'${t.font.family}', 'DIN Engschrift', 'Arial Narrow', sans-serif`;
  return v as React.CSSProperties;
}
