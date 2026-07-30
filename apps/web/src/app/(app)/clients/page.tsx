'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Search, Plus, MoreVertical, Users, Phone, Mail,
  MapPin, ChevronDown, Building2, Filter, ArrowUpDown,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent } from '@/components/ui/card';
import { cn, formatCnpj, formatCpf, getInitials } from '@/lib/utils';

// Mock data
const mockClients = [
  {
    id: '1',
    name: 'Restaurante Sabor & Arte',
    type: 'PJ',
    document: '12.345.678/0001-90',
    responsibleName: 'Maria Silva',
    phone: '(11) 98765-4321',
    email: 'contato@saborarte.com.br',
    city: 'São Paulo',
    state: 'SP',
    segment: 'RESTAURANT',
    status: 'active',
    lastInspection: '2026-07-28',
  },
  {
    id: '2',
    name: 'Padaria Pão Dourado',
    type: 'PJ',
    document: '98.765.432/0001-10',
    responsibleName: 'José Santos',
    phone: '(21) 99876-5432',
    email: 'contato@paodourado.com.br',
    city: 'Rio de Janeiro',
    state: 'RJ',
    segment: 'BAKERY',
    status: 'active',
    lastInspection: '2026-07-28',
  },
  {
    id: '3',
    name: 'Supermercado Bom Preço Ltda',
    type: 'PJ',
    document: '45.678.901/0001-23',
    responsibleName: 'Ana Oliveira',
    phone: '(31) 97654-3210',
    email: 'contato@bompreco.com.br',
    city: 'Belo Horizonte',
    state: 'MG',
    segment: 'SUPERMARKET',
    status: 'active',
    lastInspection: '2026-07-27',
  },
  {
    id: '4',
    name: 'Lanchonete QuickBite',
    type: 'PJ',
    document: '78.901.234/0001-56',
    responsibleName: 'Pedro Costa',
    phone: '(41) 96543-2109',
    email: 'contato@quickbite.com.br',
    city: 'Curitiba',
    state: 'PR',
    segment: 'SNACK_BAR',
    status: 'inactive',
    lastInspection: '2026-06-15',
  },
];

const segmentLabels: Record<string, string> = {
  RESTAURANT: 'Restaurante',
  BAKERY: 'Padaria',
  BUTCHERY: 'Açougue',
  SUPERMARKET: 'Supermercado',
  SNACK_BAR: 'Lanchonete',
  FOOD_INDUSTRY: 'Indústria Alimentícia',
  CATERING: 'Buffet',
  HOTEL: 'Hotel',
  HOSPITAL: 'Hospital',
  SCHOOL: 'Escola',
  FOOD_TRUCK: 'Food Truck',
  OTHER: 'Outro',
};

export default function ClientsPage() {
  const [search, setSearch] = useState('');
  const router = useRouter();

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="space-y-6"
    >
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-3xl font-bold text-foreground">Clientes</h1>
          <p className="text-muted-foreground mt-1">
            Gerencie todos os clientes da sua carteira
          </p>
        </div>
        <Button variant="gradient" onClick={() => router.push('/clients/new')}>
          <Plus className="h-4 w-4 mr-2" />
          Novo Cliente
        </Button>
      </div>

      {/* Filters */}
      <Card>
        <CardContent className="p-4">
          <div className="flex items-center gap-4 flex-wrap">
            <div className="flex-1 min-w-[200px] max-w-md">
              <Input
                placeholder="Buscar por nome, CNPJ, email..."
                icon={<Search className="h-4 w-4" />}
                value={search}
                onChange={(e) => setSearch(e.target.value)}
              />
            </div>
            <Button variant="outline" size="sm">
              <Filter className="h-4 w-4 mr-2" /> Filtros
            </Button>
            <Button variant="outline" size="sm">
              <ArrowUpDown className="h-4 w-4 mr-2" /> Ordenar
            </Button>
            <Button variant="outline" size="sm">
              <ChevronDown className="h-4 w-4 mr-2" /> Segmento
            </Button>
          </div>
        </CardContent>
      </Card>

      {/* Clients list */}
      <div className="space-y-3">
        {mockClients.map((client, index) => (
          <motion.div
            key={client.id}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: index * 0.05 }}
          >
            <Card
              className="hover:shadow-md transition-all duration-200 cursor-pointer"
              onClick={() => router.push(`/clients/${client.id}`)}
            >
              <CardContent className="p-4">
                <div className="flex items-center gap-4">
                  {/* Avatar */}
                  <div className="flex items-center justify-center w-12 h-12 rounded-xl gradient-brand text-white font-bold text-lg flex-shrink-0">
                    {getInitials(client.name)}
                  </div>

                  {/* Info */}
                  <div className="flex-1 min-w-0">
                    <div className="flex items-center gap-2">
                      <h3 className="text-base font-semibold text-foreground truncate">
                        {client.name}
                      </h3>
                      <span className={cn(
                        'inline-flex items-center px-2 py-0.5 rounded-full text-xs font-medium',
                        client.status === 'active'
                          ? 'bg-success/10 text-success'
                          : 'bg-muted text-muted-foreground',
                      )}>
                        {client.status === 'active' ? 'Ativo' : 'Inativo'}
                      </span>
                    </div>
                    <div className="flex items-center gap-4 mt-1 text-sm text-muted-foreground">
                      <span className="flex items-center gap-1">
                        <Building2 className="h-3.5 w-3.5" />
                        {segmentLabels[client.segment] || client.segment}
                      </span>
                      <span>
                        {client.type === 'PJ'
                          ? formatCnpj(client.document)
                          : formatCpf(client.document)}
                      </span>
                    </div>
                  </div>

                  {/* Contact */}
                  <div className="hidden md:flex items-center gap-4 text-sm text-muted-foreground">
                    <div className="flex items-center gap-1">
                      <Phone className="h-4 w-4" />
                      <span>{client.phone}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <Mail className="h-4 w-4" />
                      <span className="truncate max-w-[200px]">{client.email}</span>
                    </div>
                    <div className="flex items-center gap-1">
                      <MapPin className="h-4 w-4" />
                      <span>{client.city}/{client.state}</span>
                    </div>
                  </div>

                  {/* Last inspection */}
                  <div className="hidden lg:block text-right">
                    <p className="text-xs text-muted-foreground">Última inspeção</p>
                    <p className="text-sm font-medium text-foreground">
                      {new Date(client.lastInspection).toLocaleDateString('pt-BR')}
                    </p>
                  </div>

                  {/* Actions */}
                  <Button variant="ghost" size="icon" className="flex-shrink-0">
                    <MoreVertical className="h-4 w-4" />
                  </Button>
                </div>
              </CardContent>
            </Card>
          </motion.div>
        ))}
      </div>

      {/* Empty state */}
      {mockClients.length === 0 && (
        <div className="text-center py-16">
          <Users className="h-16 w-16 text-muted-foreground/30 mx-auto mb-4" />
          <h3 className="text-lg font-semibold text-foreground mb-2">Nenhum cliente encontrado</h3>
          <p className="text-muted-foreground mb-4">Comece cadastrando seu primeiro cliente</p>
          <Button variant="gradient" onClick={() => router.push('/clients/new')}>
            <Plus className="h-4 w-4 mr-2" />
            Novo Cliente
          </Button>
        </div>
      )}
    </motion.div>
  );
}
