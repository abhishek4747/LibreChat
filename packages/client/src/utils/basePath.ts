import { apiBaseUrl } from 'librechat-data-provider';

/**
 * A root-relative image path the server stored (a local avatar is `/images/<user>/<file>`)
 * resolved against the deployment's base path. An `<img src="/images/…">` ignores
 * `<base href>`, so under a subpath (`DOMAIN_CLIENT=https://host/chat`) it asked the
 * host's root for the file and every avatar fell back to the placeholder.
 * Absolute URLs, `data:` URIs and paths already under the base are returned as given.
 */
export function withAppBasePath(src: string): string {
  if (!src || !src.startsWith('/') || src.startsWith('//')) {
    return src;
  }
  const baseUrl = apiBaseUrl();
  if (!baseUrl || baseUrl === '/' || src === baseUrl || src.startsWith(`${baseUrl}/`)) {
    return src;
  }
  return `${baseUrl}${src}`;
}
