'use client';

import { useState } from 'react';
import { AlertTriangle, Lock } from 'lucide-react';
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
  DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { authApi } from '@/lib/api';
import { toast } from 'sonner';

interface DeleteAccountDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}

export function DeleteAccountDialog({ open, onOpenChange }: DeleteAccountDialogProps) {
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);

  const handleDelete = async () => {
    setLoading(true);
    try {
      await authApi.deleteAccount(password.trim() || undefined);
      // Limpa a sessão local (access token, refresh legado e dados do usuário)
      localStorage.removeItem('access_token');
      localStorage.removeItem('refresh_token');
      localStorage.removeItem('user_data');
      toast.success('Sua conta foi excluída permanentemente');
      // Navegação dura: zera todo o estado da aplicação e leva ao login
      window.location.href = '/login?deleted=1';
    } catch (err: any) {
      toast.error(
        err?.response?.data?.message || 'Não foi possível excluir a conta',
      );
      setLoading(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(v) => !loading && onOpenChange(v)}>
      <DialogContent className="sm:max-w-[480px]">
        <DialogHeader>
          <div className="flex items-center gap-3">
            <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-destructive/10 shrink-0">
              <AlertTriangle className="h-5 w-5 text-destructive" />
            </div>
            <DialogTitle>Excluir conta permanentemente</DialogTitle>
          </div>
          <DialogDescription className="pt-2 text-left">
            Esta ação é <strong className="text-destructive">irreversível</strong>. Todos
            os seus dados serão totalmente apagados, sem deixar registro:
          </DialogDescription>
        </DialogHeader>

        <ul className="text-sm text-muted-foreground list-disc pl-5 space-y-1">
          <li>Sua conta, perfil e todas as suas empresas</li>
          <li>
            Clientes, pacientes, inspeções, documentos, planilhas, receitas e
            dados financeiros
          </li>
          <li>Assinatura (cancelada no Stripe) e dados de cobrança</li>
          <li>Arquivos enviados e histórico de atividades</li>
        </ul>

        <div className="rounded-xl border border-destructive/30 bg-destructive/5 p-3 text-sm text-destructive">
          Não é possível recuperar a conta depois da exclusão.
        </div>

        <Input
          label="Digite sua senha para confirmar"
          type="password"
          icon={<Lock className="h-4 w-4" />}
          placeholder="Sua senha atual"
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          disabled={loading}
        />
        <p className="text-xs text-muted-foreground -mt-2">
          Se você criou a conta com o Google e não tem senha, deixe em branco e
          confirme.
        </p>

        <DialogFooter className="mt-2">
          <Button
            variant="outline"
            onClick={() => onOpenChange(false)}
            disabled={loading}
          >
            Cancelar
          </Button>
          <Button variant="destructive" onClick={handleDelete} loading={loading}>
            Excluir minha conta
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
