'use client';

import { motion } from 'framer-motion';
import { Mail, Send } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

const mockEmails = [
  { id: '1', subject: 'Boas-vindas ao NutriGuards', to: 'novos usuários', sentAt: '2026-07-30', opens: 85 },
  { id: '2', subject: 'Atualização de Funcionalidades', to: 'todos os usuários', sentAt: '2026-07-25', opens: 62 },
];

export default function AdminEmailsPage() {
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-foreground">Emails</h2>
          <p className="text-muted-foreground mt-1">Enviar emails em massa para os usuários</p>
        </div>
        <Button size="sm"><Send className="h-4 w-4 mr-2" />Novo Email</Button>
      </div>

      <Card>
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead><tr className="border-b border-border">
              <th className="text-left p-4 font-medium text-muted-foreground">Assunto</th>
              <th className="text-left p-4 font-medium text-muted-foreground">Destinatários</th>
              <th className="text-left p-4 font-medium text-muted-foreground">Enviado em</th>
              <th className="text-left p-4 font-medium text-muted-foreground">Aberturas</th>
            </tr></thead>
            <tbody>
              {mockEmails.map((email) => (
                <tr key={email.id} className="border-b border-border/50 hover:bg-muted/30 transition-colors">
                  <td className="p-4 font-medium">{email.subject}</td>
                  <td className="p-4 text-muted-foreground">{email.to}</td>
                  <td className="p-4 text-muted-foreground">{new Date(email.sentAt).toLocaleDateString('pt-BR')}</td>
                  <td className="p-4 text-muted-foreground">{email.opens}%</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Card>
    </motion.div>
  );
}
