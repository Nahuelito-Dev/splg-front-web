import { describe, expect, it } from 'vitest';
import { NAV_SECTIONS } from './navConfig';
import { isNavItemVisible } from './navScope';

describe('menú de plataforma: Leads', () => {
  const leads = NAV_SECTIONS.flatMap((section) => section.items).find((item) => item.path === '/platform/leads');
  it('tiene el permiso y la insignia de nuevos', () => {
    expect(leads).toMatchObject({ title: 'Leads', scope: 'platform', permission: 'leads.ver', leadsBadge: true });
  });
  it('sólo se muestra fuera del modo empresa', () => {
    expect(leads && isNavItemVisible(leads, { mode: 'platform', permissions: 'all' })).toBe(true);
    expect(leads && isNavItemVisible(leads, { mode: 'company', permissions: 'all' })).toBe(false);
  });
});
