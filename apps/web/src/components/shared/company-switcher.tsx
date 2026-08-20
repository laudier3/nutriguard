'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { toast } from 'sonner';
import { Building2, Check, ChevronsUpDown, Plus, Loader2 } from 'lucide-react';
import {
  DropdownMenu, DropdownMenuTrigger, DropdownMenuContent,
  DropdownMenuItem, DropdownMenuSeparator, DropdownMenuLabel,
} from '@/components/ui/dropdown-menu';
import { cn } from '@/lib/utils';
import { companiesApi } from '@/lib/api-services';
import { useAuth } from '@/stores/auth-store';
import { CreateCompanyModal } from '@/components/shared/create-company-modal';

interface MyCompany {
  id: string;
  name: string;
  slug: string;
  logo: string | null;
  status: string;
  trialEndsAt: string | null;
}

/**
 * Seletor de empresas da sidebar: alterna entre as empresas do usuário
 * e oferece a criação de novas (limitada pelo plano no backend).
 */
export function CompanySwitcher({ collapsed = false }: { collapsed?: boolean }) {
  const { user, switchCompany } = useAuth();
  const router = useRouter();
  const queryClient = useQueryClient();
  const [createOpen, setCreateOpen] = useState(false);
  const [switchingId, setSwitchingId] = useState<string | null>(null);

  const { data: companies = [] } = useQuery<MyCompany[]>({
    queryKey: ['my-companies'],
    queryFn: async () => {
      const { data } = await companiesApi.getMine();
      return data;
    },
  });

  const active = companies.find((c) => c.id === user?.companyId);
  const displayName = active?.name ?? (user?.companyId ? 'Empresa atual' : 'Sem empresa');

  const handleSwitch = async (company: MyCompany) => {
    if (company.id === user?.companyId || switchingId) return;
    setSwitchingId(company.id);
    try {
      await switchCompany(company.id);
      queryClient.clear();
      router.refresh();
      toast.success(`Agora você está em ${company.name}`);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Não foi possível trocar de empresa');
    } finally {
      setSwitchingId(null);
    }
  };

  return (
    <>
      <DropdownMenu>
        <DropdownMenuTrigger
          className={cn(
            'flex w-full items-center gap-2 rounded-lg border border-border bg-background px-2.5 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent',
            collapsed && 'justify-center px-2',
          )}
          title={collapsed ? displayName : undefined}
        >
          <Building2 className="h-4 w-4 shrink-0 text-muted-foreground" />
          {!collapsed && (
            <>
              <span className="flex-1 truncate text-left">{displayName}</span>
              <ChevronsUpDown className="h-3.5 w-3.5 shrink-0 text-muted-foreground" />
            </>
          )}
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start" className="w-56">
          <DropdownMenuLabel>Suas empresas</DropdownMenuLabel>
          {companies.length === 0 && (
            <p className="px-2 py-1.5 text-xs text-muted-foreground">
              Nenhuma empresa cadastrada
            </p>
          )}
          {companies.map((company) => (
            <DropdownMenuItem
              key={company.id}
              onClick={() => handleSwitch(company)}
              disabled={switchingId === company.id}
              className="cursor-pointer"
            >
              <span className="flex-1 truncate">{company.name}</span>
              {switchingId === company.id ? (
                <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />
              ) : (
                company.id === user?.companyId && (
                  <Check className="h-4 w-4 text-primary" />
                )
              )}
            </DropdownMenuItem>
          ))}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            onClick={() => setCreateOpen(true)}
            className="cursor-pointer text-primary"
          >
            <Plus className="h-4 w-4" />
            Nova empresa
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <CreateCompanyModal open={createOpen} onOpenChange={setCreateOpen} />
    </>
  );
}
