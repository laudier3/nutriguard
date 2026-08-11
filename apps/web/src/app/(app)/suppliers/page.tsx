'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Plus, Truck, Star, Phone, Mail, Shield } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { FilterBar } from '@/components/ui/filter-bar';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { EmptyState } from '@/components/ui/empty-state';
import { useSuppliers } from '@/hooks/use-suppliers';
import { cn, getInitials, formatCnpj } from '@/lib/utils';

export default function SuppliersPage() {
  const router = useRouter();
  const [search, setSearch] = useState('');
  const { data: suppliersData, isLoading, error, refetch } = useSuppliers({ search: search || undefined });
  const suppliers = suppliersData?.data || suppliersData || [];

  if (error && !isLoading) {
    return <ErrorState title="Erro ao carregar fornecedores" message={(error as any)?.message} onRetry={() => refetch()} />;
  }

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <PageHeader title="Fornecedores" description="Gerencie seus fornecedores e certificados">
        <Button variant="gradient" onClick={() => router.push('/suppliers/new')}>
          <Plus className="h-4 w-4 mr-2" /> Novo Fornecedor
        </Button>
      </PageHeader>

      <Card>
        <CardContent className="p-4">
          <FilterBar searchPlaceholder="Buscar fornecedores..." searchValue={search} onSearchChange={setSearch} />
        </CardContent>
      </Card>

      {isLoading && (
        <div className="space-y-3">
          {Array.from({ length: 4 }).map((_, i) => (
            <Card key={i}><CardContent className="p-4"><div className="flex items-center gap-4"><Skeleton variant="circular" className="w-12 h-12" /><div className="flex-1 space-y-2"><Skeleton variant="text" className="w-1/3" /><Skeleton variant="text" className="w-1/2" /></div></div></CardContent></Card>
          ))}
        </div>
      )}

      {!isLoading && suppliers.length === 0 && (
        <EmptyState icon={Truck} title="Nenhum fornecedor encontrado" description={search ? 'Tente alterar a busca.' : 'Cadastre seu primeiro fornecedor.'} />
      )}

      {!isLoading && suppliers.map((s: any, i: number) => (
        <motion.div key={s.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
          <Card className="hover:shadow-md transition-all cursor-pointer" onClick={() => router.push(`/suppliers/${s.id}`)}>
            <CardContent className="p-4">
              <div className="flex items-center gap-4">
                <div className="flex items-center justify-center w-12 h-12 rounded-xl gradient-brand text-white font-bold text-lg flex-shrink-0">
                  {getInitials(s.name)}
                </div>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-sm font-semibold text-foreground truncate">{s.name}</h3>
                    <Badge variant={s.status === 'ACTIVE' ? 'success' : 'secondary'}>
                      {s.status === 'ACTIVE' ? 'Ativo' : 'Inativo'}
                    </Badge>
                  </div>
                  <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                    {s.cnpj && <span>{formatCnpj(s.cnpj)}</span>}
                    {s.category && <span className="flex items-center gap-1"><Truck className="h-3 w-3" /> {s.category}</span>}
                    {s.rating && <span className="flex items-center gap-1 text-amber-500"><Star className="h-3 w-3 fill-current" /> {s.rating}</span>}
                  </div>
                </div>
                <div className="hidden md:flex items-center gap-3 text-sm text-muted-foreground">
                  {s.phone && <span className="flex items-center gap-1"><Phone className="h-4 w-4" />{s.phone}</span>}
                  {s.email && <span className="flex items-center gap-1"><Mail className="h-4 w-4" />{s.email}</span>}
                </div>
              </div>
            </CardContent>
          </Card>
        </motion.div>
      ))}
    </motion.div>
  );
}
