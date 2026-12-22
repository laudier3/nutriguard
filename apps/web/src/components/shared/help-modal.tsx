'use client';

import {
  CreditCard, Users, CalendarDays, ClipboardCheck, SearchCheck,
  AlertTriangle, FileText, FileCheck, Users2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog';
import { cn } from '@/lib/utils';

const STEPS = [
  {
    icon: CreditCard,
    color: 'text-emerald-500',
    bg: 'bg-emerald-500/10',
    title: '1. Escolha seu plano',
    text: 'Comece grátis ou escolha START, PRO, BUSINESS ou ENTERPRISE. Planos pagos têm 14 dias de teste grátis — gerencie tudo em Assinatura.',
  },
  {
    icon: Users,
    color: 'text-blue-500',
    bg: 'bg-blue-500/10',
    title: '2. Cadastre seus clientes',
    text: 'Registre os restaurantes, padarias, supermercados e demais estabelecimentos que você atende, com segmento e localização.',
  },
  {
    icon: CalendarDays,
    color: 'text-violet-500',
    bg: 'bg-violet-500/10',
    title: '3. Agende as visitas',
    text: 'Use a Agenda para marcar inspeções, treinamentos e compromissos com seus clientes.',
  },
  {
    icon: ClipboardCheck,
    color: 'text-amber-500',
    bg: 'bg-amber-500/10',
    title: '4. Use checklists prontos',
    text: 'Aplique checklists baseados na RDC 216/2004, RDC 275/2002 e outras normas da ANVISA, ou crie os seus próprios.',
  },
  {
    icon: SearchCheck,
    color: 'text-primary',
    bg: 'bg-primary/10',
    title: '5. Faça a inspeção em campo',
    text: 'Responda as perguntas do checklist durante a visita. O sistema calcula a pontuação de conformidade automaticamente.',
  },
  {
    icon: AlertTriangle,
    color: 'text-red-500',
    bg: 'bg-red-500/10',
    title: '6. Trate as não conformidades',
    text: 'Cada resposta negativa gera uma não conformidade com prazo. Crie planos de ação e acompanhe até a resolução.',
  },
  {
    icon: FileText,
    color: 'text-cyan-500',
    bg: 'bg-cyan-500/10',
    title: '7. Gere relatórios profissionais',
    text: 'Produza relatórios de inspeção assinados e relatórios mensais para apresentar aos seus clientes.',
  },
  {
    icon: FileCheck,
    color: 'text-pink-500',
    bg: 'bg-pink-500/10',
    title: '8. Controle documentos',
    text: 'Organize POPs, manuais, fichas técnicas e registros com controle de validade e avisos de vencimento.',
  },
  {
    icon: Users2,
    color: 'text-success',
    bg: 'bg-success/10',
    title: '9. Indique e ganhe R$ 50',
    text: 'No programa de afiliados, compartilhe seu link de indicação. A cada cliente indicado que ativar um plano pago, você ganha R$ 50.',
  },
];

export function HelpModal({ open, onOpenChange }: { open: boolean; onOpenChange: (open: boolean) => void }) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="sm:max-w-2xl max-h-[85vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Como o NutriGuards funciona</DialogTitle>
          <DialogDescription>
            Guia rápido dos principais passos para usar a plataforma
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          {STEPS.map((step) => (
            <div key={step.title} className="flex items-start gap-3 p-3 rounded-lg hover:bg-muted/50 transition-colors">
              <div className={cn('flex items-center justify-center w-9 h-9 rounded-lg flex-shrink-0', step.bg)}>
                <step.icon className={cn('h-4.5 w-4.5', step.color)} />
              </div>
              <div>
                <p className="text-sm font-semibold text-foreground">{step.title}</p>
                <p className="text-sm text-muted-foreground mt-0.5">{step.text}</p>
              </div>
            </div>
          ))}
        </div>

        <DialogFooter>
          <Button variant="gradient" onClick={() => onOpenChange(false)}>Entendi</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
