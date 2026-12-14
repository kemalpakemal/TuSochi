import source from "./source.json";
// Семантические псевдонимы оригинальных токенов Midnight Pulse 1.2.
function createTheme(mode: "dark" | "light") {
  const t = source.themes[mode];
  return {
    background: t.background.canvas,
    surface: t.background.surface,
    card:
      mode === "dark"
        ? source.eventCards.backgroundDark
        : source.eventCards.backgroundLight,
    raised: t.background.surfaceRaised,
    elevated: t.background.surfaceElevated,
    border: t.border.default,
    borderSubtle: t.border.subtle,
    borderStrong: t.border.strong,
    controlBorder: t.text.tertiary,
    focus: t.border.focus,
    text: t.text.primary,
    muted: t.text.secondary,
    tertiary: t.text.tertiary,
    link: t.text.link,
    primary: source.brand.primary,
    primaryHover: source.brand.primaryHover,
    primaryPressed: source.brand.primaryPressed,
    onPrimary: source.brand.primaryInk,
    secondary: source.brand.secondary,
    secondaryHover: source.brand.secondaryHover,
    secondaryPressed: source.brand.secondaryPressed,
    onSecondary: source.brand.secondaryInk,
    success: t.status.success.foreground,
    successBg: t.status.success.background,
    danger: t.status.error.foreground,
    dangerBg: t.status.error.background,
    warning: t.status.warning.foreground,
    warningBg: t.status.warning.background,
    info: t.status.info.foreground,
    infoBg: t.status.info.background,
    disabled: t.disabled.background,
    onDisabled: t.disabled.foreground,
    overlay: t.background.overlay,
    scrim: t.background.imageScrim,
    accentText:
      mode === "dark"
        ? "#FF5098"
        : source.eventCards.price.light,
    sea: t.status.info.background,
    road: t.border.strong,
    art: t.background.surfaceElevated,
  };
}
export const themes = {
  dark: createTheme("dark"),
  light: createTheme("light"),
};
export type Theme = typeof themes.dark;
export const brand = source.brand;
export const geometry = {
  gutter: source.layout.screen.horizontalPadding,
  sectionGap: source.layout.screen.verticalSectionGap,
  maxWidth: source.layout.screen.contentMaxWidth,
  topbarHeight: source.layout.topBar.minHeight,
  bottomNavHeight: source.layout.bottomNavHeight,
  cardRadius: source.eventCards.radius,
  buttonRadius: source.buttons.primary.radius,
  buttonHeight: source.buttons.primary.height,
  tertiaryHeight: source.buttons.tertiary.height,
  chipHeight: 32,
  timeSegmentHeight: 40,
};
export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 };
export const radii = { sm: 12, md: 18, lg: 20, pill: 999 };
export const minTouchTarget = 44;
export const media = {
  ink: source.brand.secondaryInk,
  background: source.themes.dark.background.canvas,
  surface: source.themes.dark.background.surfaceRaised,
  line: source.themes.dark.border.strong,
  muted: source.themes.dark.text.secondary,
  scrim: ["rgba(4, 6, 12, 0)", "rgba(4, 6, 12, 0.82)"] as const,
};
export function statusTone(
  status: string,
): "success" | "info" | "warning" | "danger" | "muted" {
  if (["confirmed", "completed", "approved"].includes(status)) return "success";
  if (["pending", "pending_review"].includes(status)) return "info";
  if (["alternative_proposed", "changes_requested"].includes(status))
    return "warning";
  if (["declined", "no_show", "rejected"].includes(status)) return "danger";
  return "muted";
}
export * from "./icons";
