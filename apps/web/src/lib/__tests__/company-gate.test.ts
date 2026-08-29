import { describe, it, expect } from 'vitest';
import {
  shouldRequireCompany,
  COMPANY_SETUP_PATH,
} from '../company-gate';

describe('shouldRequireCompany (gate de empresa)', () => {
  it('usuário não autenticado (null/undefined) → não exige empresa', () => {
    expect(shouldRequireCompany('/dashboard', null)).toBe(false);
    expect(shouldRequireCompany('/dashboard', undefined)).toBe(false);
  });

  it('usuário com empresa → nunca exige', () => {
    expect(shouldRequireCompany('/dashboard', { companyId: 'c1' })).toBe(false);
    expect(shouldRequireCompany('/settings/company', { companyId: 'c1' })).toBe(false);
  });

  it('usuário sem empresa em rota comum → exige (redireciona)', () => {
    expect(shouldRequireCompany('/dashboard', { companyId: null })).toBe(true);
    expect(shouldRequireCompany('/clients', { companyId: null })).toBe(true);
    expect(shouldRequireCompany('/checklists/123', { companyId: null })).toBe(true);
  });

  it('usuário sem empresa em /settings/company → isento (pode cadastrar)', () => {
    expect(shouldRequireCompany(COMPANY_SETUP_PATH, { companyId: null })).toBe(false);
    expect(shouldRequireCompany('/settings/company', { companyId: null })).toBe(false);
  });
});
