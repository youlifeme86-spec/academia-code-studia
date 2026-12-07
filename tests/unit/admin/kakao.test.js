import { describe, it, expect } from 'vitest';

import { consentRequest } from '../../../src/admin/js/kakao.js';
describe('consent request', () => {
  it('names what is kept and how to stop, with the game link', () => {
    const t = consentRequest({ link: 'https://x/play/' });
    expect(t).toContain('https://x/play/');
    expect(t).toContain('동의합니다');
    expect(t).toContain('모든 기록을 지워');
  });
});
