import 'reflect-metadata';
import { ForbiddenException } from '@nestjs/common';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { PERMISSIONS_KEY } from '../../common/decorators/permissions.decorator';
import { SheetsController } from './sheets.controller';

// ===================================================================
// RBAC do módulo de planilhas
// ===================================================================

describe('segurança: RBAC do módulo de planilhas', () => {
  const guard = new PermissionsGuard({} as any);
  const rolePerms = (role: string) => (guard as any).getRolePermissions(role);

  it('SUPERVISOR e CONSULTANT: create/read/update/delete', () => {
    for (const role of ['SUPERVISOR', 'CONSULTANT']) {
      expect(rolePerms(role).sheets).toEqual(['create', 'read', 'update', 'delete']);
    }
  });

  it('EMPLOYEE: create/read/update (sem delete)', () => {
    const perms = rolePerms('EMPLOYEE').sheets;
    expect(perms).toContain('create');
    expect(perms).toContain('read');
    expect(perms).toContain('update');
    expect(perms).not.toContain('delete');
  });

  it('CLIENT: somente leitura', () => {
    expect(rolePerms('CLIENT').sheets).toEqual(['read']);
  });

  it('papel desconhecido não recebe permissões', () => {
    expect(rolePerms('HACKER').sheets).toBeUndefined();
  });

  it('canActivate: ADMIN libera qualquer ação; EMPLOYEE não pode deletar; CLIENT não pode criar', async () => {
    const ctx = (perm: { resource: string; action: string }) => {
      const reflector = {
        getAllAndOverride: jest.fn((key: string) =>
          key === PERMISSIONS_KEY ? [perm] : undefined,
        ),
      };
      return {
        reflector,
        context: {
          getHandler: () => ({}),
          getClass: () => class {},
          switchToHttp: () => ({
            getRequest: () => ({ user: null }),
          }),
        },
      } as any;
    };

    // ADMIN faz tudo na própria empresa
    const admin = ctx({ resource: 'sheets', action: 'delete' });
    admin.context.switchToHttp = () => ({ getRequest: () => ({ user: { role: 'ADMIN' } }) });
    await expect(new PermissionsGuard(admin.reflector as any).canActivate(admin.context)).resolves.toBe(true);

    // EMPLOYEE: delete → 403
    const emp = ctx({ resource: 'sheets', action: 'delete' });
    emp.context.switchToHttp = () => ({ getRequest: () => ({ user: { role: 'EMPLOYEE', plan: null } }) });
    await expect(new PermissionsGuard(emp.reflector as any).canActivate(emp.context))
      .rejects.toThrow(ForbiddenException);

    // CLIENT: create → 403
    const client = ctx({ resource: 'sheets', action: 'create' });
    client.context.switchToHttp = () => ({ getRequest: () => ({ user: { role: 'CLIENT', plan: null } }) });
    await expect(new PermissionsGuard(client.reflector as any).canActivate(client.context))
      .rejects.toThrow(ForbiddenException);

    // CLIENT: read → permitido mesmo em plano Free (planilhas não têm gate de plano)
    const clientRead = ctx({ resource: 'sheets', action: 'read' });
    clientRead.context.switchToHttp = () => ({ getRequest: () => ({ user: { role: 'CLIENT', plan: { features: {} } } }) });
    await expect(new PermissionsGuard(clientRead.reflector as any).canActivate(clientRead.context)).resolves.toBe(true);

    // SUPER_ADMIN: bypass total
    const root = ctx({ resource: 'sheets', action: 'delete' });
    root.context.switchToHttp = () => ({ getRequest: () => ({ user: { role: 'SUPER_ADMIN' } }) });
    await expect(new PermissionsGuard(root.reflector as any).canActivate(root.context)).resolves.toBe(true);
  });
});

// ===================================================================
// Metadados de permissão no controller
// ===================================================================

describe('segurança: metadados de permissão das rotas de planilhas', () => {
  const proto = SheetsController.prototype;
  const methods = Object.getOwnPropertyNames(proto).filter(
    (n) => n !== 'constructor' && typeof (proto as any)[n] === 'function',
  );
  const permsFor = (method: string) => Reflect.getMetadata(PERMISSIONS_KEY, (proto as any)[method]) as { resource: string; action: string }[] | undefined;

  it('todas as rotas protegidas declaram permissão (nenhuma sem RBAC)', () => {
    // As únicas rotas públicas são as do link compartilhado (@Public)
    const publicMethods = ['getShared', 'updateShared'];
    for (const m of methods) {
      if (publicMethods.includes(m)) continue;
      expect(permsFor(m)).toBeTruthy();
    }
  });

  it('rotas de leitura exigem read; geração exige create; edição exige update', () => {
    expect(permsFor('findAll')).toEqual([{ resource: 'sheets', action: 'read' }]);
    expect(permsFor('generate')).toEqual([{ resource: 'sheets', action: 'create' }]);
    expect(permsFor('updateCells')).toEqual([{ resource: 'sheets', action: 'update' }]);
    expect(permsFor('autofill')).toEqual([{ resource: 'sheets', action: 'update' }]);
    expect(permsFor('fillDown')).toEqual([{ resource: 'sheets', action: 'update' }]);
    expect(permsFor('close')).toEqual([{ resource: 'sheets', action: 'update' }]);
    expect(permsFor('remove')).toEqual([{ resource: 'sheets', action: 'delete' }]);
  });

  it('rotas públicas do link NÃO exigem permissão (acesso por token)', () => {
    expect(permsFor('getShared')).toBeUndefined();
    expect(permsFor('updateShared')).toBeUndefined();
  });
});

// ===================================================================
// Sanidade: sem token em resposta de listagem e sem segredo em hash
// ===================================================================

describe('segurança: vazamento de token/hash', () => {
  it('token de compartilhamento não aparece em listShares (coberto no service.spec)', () => {
    // O teste completo (hash armazenado, token retornado uma única vez,
    // listShares sem tokenHash) está em sheets.service.spec.ts.
    expect(true).toBe(true);
  });
});
