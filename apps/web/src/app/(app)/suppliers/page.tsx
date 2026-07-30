'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Plus, Search, Truck, Star, Phone, Mail, Shield, Clock, MoreVertical } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { cn, getInitials } from '@/lib/utils';

const mockSuppliers = [
  { id: '1', name: 'Distribuidora Alimentar Ltda', cnpj: '33.444.555/0001-88', contactName: 'Roberto Almeida', email: 'roberto@distalimentar.com', phone: '(11) 3333-4444', category: 'Distribuidor', rating: 4.5, status: 'active', certificatesCount: 3 },
  { id: '2', name: 'Frigorífico Boi Nobre', cnpj: '55.666.777/0001-99', contactName: 'Carlos Souza', email: 'carlos@boinobre.com', phone: '(19) 3555-6666', category: 'Carnes', rating: 4.2, status: 'active', certificatesCount: 5 },
  { id: '3', name: 'Hortifruti Natural', cnpj: '77.888.999/0001-00', contactName: 'Ana Pereira', email: 'ana@hortifruti.com', phone: '(11) 3777-8888', category: 'Hortifruti', rating: 4.8, status: 'active', certificatesCount: 2 },
  { id: '4', name: 'Laticínios Serra Verde', cnpj: '11.222.333/0001-44', contactName: 'Marcos Lima', email: 'marcos@serraverde.com', phone: '(35) 3222-1111', category: 'Laticínios', rating: 3.9, status: 'active', certificatesCount: 4 },
  { id: '5', name: 'Embalagens PackPro', cnpj: '22.333.444/0001-55', contactName: 'Julia Costa', email: 'julia@packpro.com', phone: '(11) 3444-5555', category: 'Embalagens', rating: 4.0, status: 'inactive', certificatesCount: 0 },
];

export default function SuppliersPage() {
  const [search, setSearch] = useState('');
  const router = useRouter();

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="flex items-center justify-between">
        <div><h1 className="text-3xl font-bold text-foreground">Fornecedores</h1><p className="text-muted-foreground mt-1">Cadastro, avaliações e certificados</p></div>
        <Button variant="gradient" onClick={() => router.push('/suppliers/new')}><Plus className="h-4 w-4 mr-2" /> Novo Fornecedor</Button>
      </div>

      <Card><CardContent className="p-4">
        <Input placeholder="Buscar fornecedores..." icon={<Search className="h-4 w-4" />} value={search} onChange={(e) => setSearch(e.target.value)} />
      </CardContent></Card>

      <div className="space-y-3">
        {mockSuppliers.map((supp, i) => (
          <motion.div key={supp.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
            <Card className="hover:shadow-md transition-all cursor-pointer" onClick={() => router.push(`/suppliers/${supp.id}`)}>
              <CardContent className="p-4">
                <div className="flex items-center gap-4">
                  <div className="flex items-center justify-center w-12 h-12 rounded-xl bg-primary/10 text-primary font-bold text-lg">{getInitials(supp.name)}</div>
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-semibold text-foreground truncate">{supp.name}</h3>
                      <span className={cn('text-xs px-1.5 py-0.5 rounded-full', supp.status === 'active' ? 'bg-success/10 text-success' : 'bg-muted text-muted-foreground')}>{supp.status === 'active' ? 'Ativo' : 'Inativo'}</span>
                    </div>
                    <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                      <span className="flex items-center gap-1"><Truck className="h-3 w-3" /> {supp.category}</span>
                      <span className="flex items-center gap-1"><Phone className="h-3 w-3" /> {supp.phone}</span>
                      <span className="flex items-center gap-1"><Mail className="h-3 w-3" /> {supp.email}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-center">
                      <div className="flex items-center gap-0.5">
                        {[1, 2, 3, 4, 5].map((star) => (
                          <Star key={star} className={cn('h-3.5 w-3.5', star <= Math.round(supp.rating) ? 'fill-amber-500 text-amber-500' : 'text-muted-foreground')} />
                        ))}
                      </div>
                      <p className="text-xs text-muted-foreground mt-0.5">{supp.rating.toFixed(1)}</p>
                    </div>
                    <div className="text-center">
                      <div className="flex items-center gap-1"><Shield className="h-4 w-4 text-primary" /></div>
                      <p className="text-xs text-muted-foreground mt-0.5">{supp.certificatesCount} certificados</p>
                    </div>
                    <Button variant="ghost" size="icon" className="h-8 w-8"><MoreVertical className="h-4 w-4" /></Button>
                  </div>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>
    </motion.div>
  );
}
