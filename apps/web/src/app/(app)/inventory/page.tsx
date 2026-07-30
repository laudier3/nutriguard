'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import { Plus, Search, Package, AlertTriangle, Clock, TrendingDown, ArrowUpDown, BarChart3 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { cn, formatCurrency } from '@/lib/utils';
import { toast } from 'sonner';

const mockItems = [
  { id: '1', name: 'Farinha de Trigo', sku: 'FT-001', category: 'Insumos', unit: 'kg', currentStock: 45, minStock: 20, costPrice: 4.50, expirationDate: '2026-12-31' },
  { id: '2', name: 'Óleo de Soja', sku: 'OS-002', category: 'Insumos', unit: 'l', currentStock: 12, minStock: 15, costPrice: 8.90, expirationDate: '2026-10-15' },
  { id: '3', name: 'Filé de Frango', sku: 'FF-003', category: 'Carnes', unit: 'kg', currentStock: 8, minStock: 10, costPrice: 16.50, expirationDate: '2026-08-05' },
  { id: '4', name: 'Queijo Muçarela', sku: 'QM-004', category: 'Laticínios', unit: 'kg', currentStock: 5, minStock: 8, costPrice: 32.00, expirationDate: '2026-08-10' },
  { id: '5', name: 'Tomate', sku: 'TM-005', category: 'Hortifruti', unit: 'kg', currentStock: 25, minStock: 10, costPrice: 6.00, expirationDate: '2026-08-02' },
];

export default function InventoryPage() {
  const [search, setSearch] = useState('');
  const router = useRouter();

  const expiringSoon = mockItems.filter((i) => new Date(i.expirationDate).getTime() - Date.now() < 14 * 86400000);
  const lowStock = mockItems.filter((i) => i.currentStock <= i.minStock);

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <div className="flex items-center justify-between">
        <div><h1 className="text-3xl font-bold text-foreground">Estoque</h1><p className="text-muted-foreground mt-1">Controle de produtos, lotes e validades</p></div>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => router.push('/inventory/alerts')}>
            <AlertTriangle className="h-4 w-4 mr-1" />
            {expiringSoon.length + lowStock.length} alertas
          </Button>
          <Button variant="gradient" size="sm" onClick={() => router.push('/inventory/new')}><Plus className="h-4 w-4 mr-2" /> Novo Item</Button>
        </div>
      </div>

      {/* Alert cards */}
      {(expiringSoon.length > 0 || lowStock.length > 0) && (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {expiringSoon.length > 0 && (
            <Card className="border-amber-500/30 bg-amber-500/5">
              <CardContent className="p-4 flex items-center gap-3">
                <Clock className="h-8 w-8 text-amber-500" />
                <div>
                  <p className="text-sm font-bold text-amber-500">{expiringSoon.length} produtos vencendo em breve</p>
                  <p className="text-xs text-muted-foreground">Verifique os itens com validade próxima</p>
                </div>
              </CardContent>
            </Card>
          )}
          {lowStock.length > 0 && (
            <Card className="border-red-500/30 bg-red-500/5">
              <CardContent className="p-4 flex items-center gap-3">
                <TrendingDown className="h-8 w-8 text-red-500" />
                <div>
                  <p className="text-sm font-bold text-red-500">{lowStock.length} produtos com estoque baixo</p>
                  <p className="text-xs text-muted-foreground">Reposição necessária</p>
                </div>
              </CardContent>
            </Card>
          )}
        </div>
      )}

      <Card><CardContent className="p-4">
        <Input placeholder="Buscar por nome ou SKU..." icon={<Search className="h-4 w-4" />} value={search} onChange={(e) => setSearch(e.target.value)} />
      </CardContent></Card>

      <div className="space-y-2">
        {mockItems.map((item, i) => {
          const isExpiring = new Date(item.expirationDate).getTime() - Date.now() < 14 * 86400000;
          const isLowStock = item.currentStock <= item.minStock;
          return (
            <motion.div key={item.id} initial={{ opacity: 0, y: 10 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: i * 0.04 }}>
              <Card className={cn('hover:shadow-md transition-all cursor-pointer', isExpiring && 'border-l-4 border-l-amber-500', isLowStock && 'border-l-4 border-l-red-500')} onClick={() => router.push(`/inventory/${item.id}`)}>
                <CardContent className="p-4">
                  <div className="flex items-center gap-4">
                    <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-primary/10"><Package className="h-5 w-5 text-primary" /></div>
                    <div className="flex-1">
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-semibold text-foreground">{item.name}</h3>
                        <span className="text-xs text-muted-foreground">{item.sku}</span>
                      </div>
                      <div className="flex items-center gap-3 mt-1 text-xs text-muted-foreground">
                        <span>{item.category} · {item.unit}</span>
                      </div>
                    </div>
                    <div className="text-right">
                      <p className={cn('text-sm font-bold', isLowStock ? 'text-red-500' : 'text-foreground')}>{item.currentStock} {item.unit}</p>
                      <p className="text-xs text-muted-foreground">Min: {item.minStock}</p>
                    </div>
                    <div className="text-right">
                      <p className="text-sm font-medium text-foreground">{formatCurrency(item.costPrice)}/{item.unit}</p>
                      <p className={cn('text-xs', isExpiring ? 'text-amber-500 font-medium' : 'text-muted-foreground')}>
                        {isExpiring ? `Vence ${new Date(item.expirationDate).toLocaleDateString('pt-BR')}` : `Val: ${new Date(item.expirationDate).toLocaleDateString('pt-BR')}`}
                      </p>
                    </div>
                  </div>
                </CardContent>
              </Card>
            </motion.div>
          );
        })}
      </div>
    </motion.div>
  );
}
