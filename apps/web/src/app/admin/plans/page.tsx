'use client';

import { motion } from 'framer-motion';
import { Tag, Plus } from 'lucide-react';
import { Card, CardContent } from '@/components/ui/card';
import { Button } from '@/components/ui/button';

// Fonte de verdade dos planos: apps/api/prisma/seed.ts (modelo Plan).
// Aqui fica apenas a visão administrativa resumida da esteira atual.
const mockPlans = [
  { name: 'FREE', price: 'Grátis', users: 1, clients: 10, inspections: 5, storage: '100 MB', active: true },
  { name: 'START', price: 'R$ 59/mês', users: 1, clients: 20, inspections: 20, storage: '5 GB', active: true },
  { name: 'PRO', price: 'R$ 129/mês', users: 5, clients: 200, inspections: 100, storage: '10 GB', active: true },
  { name: 'BUSINESS', price: 'R$ 249/mês', users: 20, clients: 'Ilimitados', inspections: 500, storage: '25 GB', active: true },
  { name: 'ENTERPRISE', price: 'A partir de R$ 499/mês', users: 'Ilimitados', clients: 'Ilimitados', inspections: 'Ilimitadas', storage: '100 GB', active: true },
];

export default function AdminPlansPage() {
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="flex items-center justify-between">
        <div>
          <h2 className="text-2xl font-bold text-foreground">Planos</h2>
          <p className="text-muted-foreground mt-1">Gerenciar planos de assinatura</p>
        </div>
        <Button size="sm"><Plus className="h-4 w-4 mr-2" />Novo Plano</Button>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
        {mockPlans.map((plan) => (
          <Card key={plan.name}>
            <CardContent className="p-6">
              <div className="flex items-center gap-3 mb-4">
                <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-violet-500/10">
                  <Tag className="h-5 w-5 text-violet-500" />
                </div>
                <div>
                  <p className="font-semibold text-foreground">{plan.name}</p>
                  <p className="text-sm text-muted-foreground">{plan.price}</p>
                </div>
              </div>
              <div className="space-y-2 text-sm text-muted-foreground">
                <p>{plan.users} usuários · {plan.clients} clientes</p>
                <p>{plan.inspections} inspeções/mês · {plan.storage} de armazenamento</p>
              </div>
              <div className="mt-4 flex gap-2">
                <Button variant="outline" size="sm" className="flex-1">Editar</Button>
                <Button variant="outline" size="sm" className="flex-1 text-destructive hover:text-destructive">Desativar</Button>
              </div>
            </CardContent>
          </Card>
        ))}
      </div>
    </motion.div>
  );
}
