import { CUSTOM_STYLESHEET_ATTRIBUTE, injectCustomStylesheet } from './stylesheet';

const SHELL =
  '<!DOCTYPE html><html lang="en-US"><head><title>LibreChat</title>' +
  '<link rel="stylesheet" crossorigin href="./assets/index.abc12345.css">' +
  '</head><body><div id="root"></div></body></html>';

describe('injectCustomStylesheet', () => {
  it('links the operator stylesheet after the app stylesheet, at the end of the head', () => {
    const html = injectCustomStylesheet(SHELL, '/chat/librechat.css');

    const link = `<link rel="stylesheet" href="/chat/librechat.css" ${CUSTOM_STYLESHEET_ATTRIBUTE}>`;
    expect(html).toContain(`${link}</head>`);
    expect(html.indexOf(link)).toBeGreaterThan(html.indexOf('index.abc12345.css'));
  });

  it('accepts an https URL and escapes it as an attribute', () => {
    const html = injectCustomStylesheet(SHELL, 'https://cdn.example/a.css?x=1&y=2');

    expect(html).toContain('href="https://cdn.example/a.css?x=1&amp;y=2"');
  });

  it('leaves the shell untouched when unset or empty', () => {
    expect(injectCustomStylesheet(SHELL, undefined)).toBe(SHELL);
    expect(injectCustomStylesheet(SHELL, null)).toBe(SHELL);
    expect(injectCustomStylesheet(SHELL, '')).toBe(SHELL);
  });

  it('links it once when served through the injector twice', () => {
    const html = injectCustomStylesheet(injectCustomStylesheet(SHELL, '/x.css'), '/x.css');

    expect(html.split(CUSTOM_STYLESHEET_ATTRIBUTE)).toHaveLength(2);
  });
});
