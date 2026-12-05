const mockApiBaseUrl = jest.fn(() => '');

jest.mock('librechat-data-provider', () => ({
  apiBaseUrl: () => mockApiBaseUrl(),
}));

import { withAppBasePath } from './basePath';

describe('withAppBasePath', () => {
  afterEach(() => mockApiBaseUrl.mockReset());

  it('prefixes a root-relative path with the base path', () => {
    mockApiBaseUrl.mockReturnValue('/chat/ui');
    expect(withAppBasePath('/images/abc/avatar.png')).toBe('/chat/ui/images/abc/avatar.png');
  });

  it('leaves a path already under the base path alone', () => {
    mockApiBaseUrl.mockReturnValue('/chat/ui');
    expect(withAppBasePath('/chat/ui/images/a.png')).toBe('/chat/ui/images/a.png');
  });

  it('leaves absolute, protocol-relative and data URLs alone', () => {
    mockApiBaseUrl.mockReturnValue('/chat/ui');
    for (const src of [
      'https://cdn.example/a.png',
      '//cdn.example/a.png',
      'data:image/png;base64,x',
    ]) {
      expect(withAppBasePath(src)).toBe(src);
    }
  });

  it('is a no-op at the root', () => {
    mockApiBaseUrl.mockReturnValue('');
    expect(withAppBasePath('/images/a.png')).toBe('/images/a.png');
  });
});
