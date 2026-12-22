'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { useQueryClient } from '@tanstack/react-query';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { toast } from 'sonner';
import { CheckCircle2 } from 'lucide-react';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { companiesApi } from '@/lib/api-services';
import { useAuth } from '@/stores/auth-store';

const createCompanySchema = z.object({
  name: z
    .string()
    .min(2, 'Nome deve ter pelo menos 2 caracteres')
    .max(200, 'Máximo 200 caracteres'),
});

type CreateCompanyForm = z.infer<typeof createCompanySchema>;

interface CreatedCompany {
  id: string;
  name: string;
}

/**
 * Modal de criação de nova empresa.
 * O limite por plano é aplicado no backend (402 → redireciona para planos).
 */
export function CreateCompanyModal({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const queryClient = useQueryClient();
  const { switchCompany } = useAuth();
  const [isLoading, setIsLoading] = useState(false);
  const [isSwitching, setIsSwitching] = useState(false);
  const [createdCompany, setCreatedCompany] = useState<CreatedCompany | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<CreateCompanyForm>({
    resolver: zodResolver(createCompanySchema),
  });

  const close = () => {
    onOpenChange(false);
    reset();
    setCreatedCompany(null);
  };

  const onSubmit = async (data: CreateCompanyForm) => {
    setIsLoading(true);
    try {
      const { data: company } = await companiesApi.create({ name: data.name });
      await queryClient.invalidateQueries({ queryKey: ['my-companies'] });
      toast.success(`Empresa ${company.name} criada!`);
      setCreatedCompany(company);
      reset();
    } catch (error: any) {
      const status = error?.response?.status;
      const message = error?.response?.data?.message;

      if (status === 402) {
        // Limite de empresas do plano atingido
        toast.error(message || 'Limite de empresas atingido no seu plano. Faça upgrade.');
        close();
        router.push('/subscriptions/plans');
        return;
      }

      toast.error(message || 'Não foi possível criar a empresa');
    } finally {
      setIsLoading(false);
    }
  };

  const goToNewCompany = async () => {
    if (!createdCompany) return;
    setIsSwitching(true);
    try {
      await switchCompany(createdCompany.id);
      queryClient.clear();
      router.refresh();
      close();
      toast.success(`Agora você está em ${createdCompany.name}`);
    } catch (error: any) {
      toast.error(error?.response?.data?.message || 'Não foi possível trocar de empresa');
    } finally {
      setIsSwitching(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent className="sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Nova empresa</DialogTitle>
          <DialogDescription>
            Crie uma nova empresa na sua conta. Ela começa no período de teste
            de 14 dias e depois assina o próprio plano.
          </DialogDescription>
        </DialogHeader>

        {createdCompany ? (
          <div className="flex flex-col items-center gap-3 py-4 text-center">
            <CheckCircle2 className="h-12 w-12 text-success" />
            <p className="text-sm text-foreground">
              <span className="font-semibold">{createdCompany.name}</span> foi
              criada com sucesso.
            </p>
            <div className="mt-2 flex w-full flex-col gap-2">
              <Button onClick={goToNewCompany} disabled={isSwitching}>
                {isSwitching ? 'Trocando...' : 'Ir para a nova empresa'}
              </Button>
              <Button variant="outline" onClick={close}>
                Continuar na empresa atual
              </Button>
            </div>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-2">
              <Label htmlFor="company-name">Nome da empresa</Label>
              <Input
                id="company-name"
                placeholder="Ex.: Empresa Nova Ltda"
                autoFocus
                {...register('name')}
              />
              {errors.name && (
                <p className="text-xs text-destructive">{errors.name.message}</p>
              )}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" onClick={close}>
                Cancelar
              </Button>
              <Button type="submit" disabled={isLoading}>
                {isLoading ? 'Criando...' : 'Criar empresa'}
              </Button>
            </DialogFooter>
          </form>
        )}
      </DialogContent>
    </Dialog>
  );
}
