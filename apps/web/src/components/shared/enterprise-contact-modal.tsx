'use client';

import { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { Building2, CheckCircle2, Loader2, Mail, MessageSquare, Phone, User, X } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { subscriptionsApi } from '@/lib/api-services';

const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const inputCls =
  'flex w-full rounded-lg border border-input bg-background px-3 py-2 text-sm text-foreground ring-offset-background placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 transition-all duration-200';

/**
 * Modal "Solicitar proposta" do plano ENTERPRISE (contratação sob medida).
 * Substitui o antigo mailto: o lead é enviado para a API, que salva no banco
 * e avisa a equipe comercial por email. Público — não exige login.
 */
export function EnterpriseContactModal({
  open,
  onClose,
  source = 'plans',
}: {
  open: boolean;
  onClose: () => void;
  source?: 'plans' | 'checkout' | 'settings';
}) {
  const [form, setForm] = useState({ name: '', companyName: '', email: '', whatsapp: '', message: '' });
  const [errors, setErrors] = useState<{ name?: string; email?: string }>({});
  const [submitting, setSubmitting] = useState(false);
  const [sent, setSent] = useState(false);

  // Formulário limpo a cada abertura
  useEffect(() => {
    if (open) {
      setForm({ name: '', companyName: '', email: '', whatsapp: '', message: '' });
      setErrors({});
      setSent(false);
    }
  }, [open]);

  // Fecha com Escape
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  const set = (field: keyof typeof form) => (value: string) =>
    setForm((prev) => ({ ...prev, [field]: value }));

  const handleSubmit = async () => {
    const nextErrors: { name?: string; email?: string } = {};
    if (form.name.trim().length < 2) nextErrors.name = 'Informe seu nome';
    if (!EMAIL_RE.test(form.email.trim())) nextErrors.email = 'Email inválido';
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) return;

    setSubmitting(true);
    try {
      await subscriptionsApi.createEnterpriseLead({
        name: form.name.trim(),
        email: form.email.trim(),
        companyName: form.companyName.trim() || undefined,
        whatsapp: form.whatsapp.trim() || undefined,
        message: form.message.trim() || undefined,
        source,
      });
      setSent(true);
    } catch {
      setErrors({ email: 'Não foi possível enviar. Tente novamente em instantes.' });
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <motion.div
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.15 }}
          className="fixed inset-0 z-[65] flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-label="Solicitar proposta ENTERPRISE"
        >
          {/* Backdrop — clique fecha */}
          <div className="absolute inset-0 bg-black/50 backdrop-blur-sm" onClick={onClose} />

          <motion.div
            initial={{ opacity: 0, y: 16, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 16, scale: 0.98 }}
            transition={{ duration: 0.2 }}
            className="relative w-full max-w-md max-h-[88vh] overflow-y-auto rounded-2xl border border-border bg-card shadow-2xl"
          >
            {sent ? (
              <div className="p-8 flex flex-col items-center text-center gap-4">
                <div className="flex h-14 w-14 items-center justify-center rounded-full bg-success/10">
                  <CheckCircle2 className="h-8 w-8 text-success" />
                </div>
                <h2 className="text-lg font-bold text-foreground">Solicitação enviada!</h2>
                <p className="text-sm text-muted-foreground">
                  Recebemos seu contato. Nossa equipe comercial vai responder
                  em até 1 dia útil com uma proposta sob medida.
                </p>
                <Button variant="gradient" className="w-full" onClick={onClose}>
                  Fechar
                </Button>
              </div>
            ) : (
              <>
                {/* Header */}
                <div className="relative border-b border-border bg-gradient-to-br from-primary/10 via-background to-background p-6 pb-5">
                  <button
                    onClick={onClose}
                    aria-label="Fechar"
                    className="absolute right-3 top-3 flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
                  >
                    <X className="h-4 w-4" />
                  </button>
                  <h2 className="text-lg font-bold text-foreground">Solicitar proposta ENTERPRISE</h2>
                  <p className="mt-0.5 text-sm text-muted-foreground">
                    Conte um pouco sobre a sua operação e nossa equipe monta a
                    solução ideal para você.
                  </p>
                </div>

                {/* Formulário */}
                <div className="space-y-4 p-6">
                  <Input
                    label="Nome completo"
                    placeholder="Maria Silva"
                    icon={<User className="h-4 w-4" />}
                    value={form.name}
                    onChange={(e) => set('name')(e.target.value)}
                    error={errors.name}
                    disabled={submitting}
                  />
                  <Input
                    label="Nome da empresa"
                    placeholder="Rede Sabor & Saúde"
                    icon={<Building2 className="h-4 w-4" />}
                    value={form.companyName}
                    onChange={(e) => set('companyName')(e.target.value)}
                    disabled={submitting}
                  />
                  <Input
                    label="Email"
                    type="email"
                    placeholder="seu@email.com"
                    icon={<Mail className="h-4 w-4" />}
                    value={form.email}
                    onChange={(e) => set('email')(e.target.value)}
                    error={errors.email}
                    disabled={submitting}
                  />
                  <Input
                    label="WhatsApp (opcional)"
                    placeholder="(11) 99999-0000"
                    icon={<Phone className="h-4 w-4" />}
                    value={form.whatsapp}
                    onChange={(e) => set('whatsapp')(e.target.value)}
                    disabled={submitting}
                  />
                  <div className="w-full">
                    <label className="mb-1.5 block text-sm font-medium text-foreground">
                      Como podemos ajudar? (opcional)
                    </label>
                    <div className="relative">
                      <MessageSquare className="pointer-events-none absolute left-3 top-3 h-4 w-4 text-muted-foreground" />
                      <textarea
                        rows={4}
                        maxLength={2000}
                        placeholder="Ex.: temos 12 unidades e precisamos de SSO e SLA."
                        className={`${inputCls} pl-10 resize-none`}
                        value={form.message}
                        onChange={(e) => set('message')(e.target.value)}
                        disabled={submitting}
                      />
                    </div>
                  </div>

                  <Button
                    variant="gradient"
                    className="w-full"
                    onClick={handleSubmit}
                    loading={submitting}
                    disabled={submitting}
                  >
                    {submitting ? <Loader2 className="mr-2 h-4 w-4 animate-spin" /> : null}
                    Enviar solicitação
                  </Button>
                  <p className="text-center text-xs text-muted-foreground">
                    Sem compromisso — a proposta é enviada por email.
                  </p>
                </div>
              </>
            )}
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
