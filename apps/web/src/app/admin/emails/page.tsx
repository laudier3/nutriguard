'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Mail, Send, Megaphone, Info, Loader2 } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { adminApi } from '@/lib/api-services';
import { toast } from 'sonner';

// ---------------------------------------------------------------------------
// Form schema
// ---------------------------------------------------------------------------

const promotionSchema = z
  .object({
    subject: z.string().min(3, 'Informe o assunto').max(120, 'Máximo 120 caracteres'),
    title: z.string().min(3, 'Informe o título').max(100, 'Máximo 100 caracteres'),
    bodyText: z.string().min(10, 'Informe o texto da promoção (mínimo 10 caracteres)').max(4000, 'Máximo 4000 caracteres'),
    buttonText: z.string().max(40, 'Máximo 40 caracteres').optional().or(z.literal('')),
    buttonUrl: z.string().url('URL inválida').optional().or(z.literal('')),
  })
  .superRefine((data, ctx) => {
    if ((data.buttonText && !data.buttonUrl) || (!data.buttonText && data.buttonUrl)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        message: 'Preencha texto e URL do botão juntos (ou deixe ambos vazios)',
        path: ['buttonText'],
      });
    }
  });

type PromotionForm = z.infer<typeof promotionSchema>;

// Emails transacionais enviados automaticamente pela plataforma
const transactionalEmails = [
  { name: 'Boas-vindas + verificação de email', when: 'Ao se cadastrar (link válido por 24h)' },
  { name: 'Recuperação de senha', when: 'Ao solicitar "Esqueci minha senha" (link único, 1h)' },
  { name: 'Senha alterada', when: 'Ao redefinir ou alterar a senha (aviso de segurança)' },
  { name: 'Plano ativado / atualizado', when: 'Ao assinar ou fazer upgrade de plano' },
];

export default function AdminEmailsPage() {
  const [sending, setSending] = useState(false);
  const [result, setResult] = useState<{ sent: number; total: number } | null>(null);

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors },
  } = useForm<PromotionForm>({
    resolver: zodResolver(promotionSchema),
    defaultValues: { subject: '', title: '', bodyText: '', buttonText: '', buttonUrl: '' },
  });

  const onSubmit = async (data: PromotionForm) => {
    setSending(true);
    setResult(null);
    try {
      const { data: res } = await adminApi.sendPromotion({
        subject: data.subject,
        title: data.title,
        bodyText: data.bodyText,
        buttonText: data.buttonText?.trim() || undefined,
        buttonUrl: data.buttonUrl?.trim() || undefined,
      });
      setResult(res);
      toast.success(`Promoção enviada para ${res.sent} de ${res.total} assinantes!`);
      reset();
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao enviar promoção');
    } finally {
      setSending(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-foreground">Emails</h2>
        <p className="text-muted-foreground mt-1">Envie promoções para os assinantes da newsletter</p>
      </div>

      <div className="grid gap-6 lg:grid-cols-2">
        {/* Nova promoção */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Megaphone className="h-5 w-5 text-emerald-600" /> Nova Promoção</CardTitle>
            <CardDescription>O email usa o tema NutriGuards e é enviado para todos os assinantes ativos da newsletter</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-2">
                <label className="text-sm font-medium">Assunto *</label>
                <Input placeholder="Ex: Semana do Cliente — 30% OFF no plano anual" {...register('subject')} />
                {errors.subject && <p className="text-xs text-destructive">{errors.subject.message}</p>}
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Título no corpo do email *</label>
                <Input placeholder="Ex: Aproveite o desconto exclusivo! 🎉" {...register('title')} />
                {errors.title && <p className="text-xs text-destructive">{errors.title.message}</p>}
              </div>
              <div className="space-y-2">
                <label className="text-sm font-medium">Texto da promoção *</label>
                <textarea
                  className="w-full min-h-[120px] rounded-lg border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-emerald-500"
                  placeholder={'Conte os detalhes da oferta...\nUse quebras de linha para separar parágrafos.'}
                  {...register('bodyText')}
                />
                {errors.bodyText && <p className="text-xs text-destructive">{errors.bodyText.message}</p>}
              </div>
              <div className="grid grid-cols-2 gap-4">
                <div className="space-y-2">
                  <label className="text-sm font-medium">Texto do botão (opcional)</label>
                  <Input placeholder="Ex: Quero aproveitar" {...register('buttonText')} />
                  {errors.buttonText && <p className="text-xs text-destructive">{errors.buttonText.message}</p>}
                </div>
                <div className="space-y-2">
                  <label className="text-sm font-medium">URL do botão (opcional)</label>
                  <Input placeholder="https://..." {...register('buttonUrl')} />
                  {errors.buttonUrl && <p className="text-xs text-destructive">{errors.buttonUrl.message}</p>}
                </div>
              </div>
              {result && (
                <div className="rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800">
                  <strong>{result.sent}</strong> de <strong>{result.total}</strong> assinantes receberam a promoção.
                </div>
              )}
              <Button type="submit" disabled={sending} className="w-full">
                {sending ? <Loader2 className="h-4 w-4 mr-2 animate-spin" /> : <Send className="h-4 w-4 mr-2" />}
                Enviar Promoção
              </Button>
            </form>
          </CardContent>
        </Card>

        {/* Emails automáticos */}
        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-2"><Mail className="h-5 w-5 text-emerald-600" /> Emails Automáticos</CardTitle>
            <CardDescription>Enviados pela plataforma sem intervenção manual, sempre com o tema NutriGuards</CardDescription>
          </CardHeader>
          <CardContent className="space-y-3">
            {transactionalEmails.map((email) => (
              <div key={email.name} className="flex items-start gap-3 rounded-lg border border-border p-3">
                <Info className="h-4 w-4 mt-0.5 text-emerald-600 flex-shrink-0" />
                <div>
                  <p className="text-sm font-medium text-foreground">{email.name}</p>
                  <p className="text-xs text-muted-foreground">{email.when}</p>
                </div>
              </div>
            ))}
          </CardContent>
        </Card>
      </div>
    </motion.div>
  );
}
