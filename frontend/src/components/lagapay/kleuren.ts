// Hex values of the Ocean teal colours, for props that don't take a className (Icon color, ActivityIndicator,
// RefreshControl, navigation theme, ...). In className use the Tailwind names (bg-ocean-bg, text-ocean-accent, ...)
// from tailwind.config.js. The website has the same colours in backend/resources/css/app.css.

export const kleuren = {
  /** Page background; also the text on teal. */
  bg: '#0B132B',
  /** Cards and other surfaces. */
  vlak: '#243052',
  lijn: '#3A506B',
  /** Edge of fields and outlined buttons. */
  rand: '#6E89AB',
  /** Teal: actions, the active tab and an open evenement. Not for amounts. */
  accent: '#5BC0BE',
  tekst: '#F3F7FB',
  zacht: '#B7C2D6',
  /** Needs attention soon (almost sold out). */
  geel: '#F2C14E',
  /** Filled button for what can't be undone. */
  rood: '#C93540',
  /** Errors and munten out. Class: text-rose-300 */
  rose: '#FDA4AF',
} as const;
