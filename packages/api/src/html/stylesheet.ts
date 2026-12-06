import { escapeHtmlAttribute } from '../security/html';

/** Marks the operator's link, so a second pass over the shell does not add another. */
export const CUSTOM_STYLESHEET_ATTRIBUTE = 'data-custom-stylesheet';

/**
 * Links the deployment's own stylesheet (`interface.customStylesheet`) at the end
 * of the HTML shell's head, after the app's stylesheet, so its rules win at equal
 * specificity. Stylesheets of lazily loaded chunks are appended after it at
 * runtime, so a rule aimed at one of those needs more specificity.
 *
 * The schema admits only a same-origin path or an https URL; a cross-origin one
 * also needs its origin in `CSP_STYLE_SRC_EXTRA` when the CSP is enforced.
 * Like the colour-mode handoff, it is the deployment's base configuration: the
 * shell is built once, before there is a caller whose overrides could apply.
 */
export const injectCustomStylesheet = (html: string, href?: string | null): string => {
  if (!href || html.includes(CUSTOM_STYLESHEET_ATTRIBUTE)) {
    return html;
  }
  const link = `<link rel="stylesheet" href="${escapeHtmlAttribute(href)}" ${CUSTOM_STYLESHEET_ATTRIBUTE}>`;
  return html.replace(/<\/head>/i, `${link}</head>`);
};
