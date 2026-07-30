'use client';

import { useState } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  ArrowLeft, Building2, Phone, Mail, MapPin, Hash,
  Edit, Trash2, SearchCheck, FileText, FileSignature,
  MoreVertical, Plus, Users, CalendarDays, Clock,
  ExternalLink,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { cn, getInitials, formatCnpj, formatCpf, formatPhone } from '@/lib/utils';

// Mock data for a single client
const mockClient = {
  id: '1',
  name: 'Restaurante Sabor & Arte',
  fantasyName: 'Sabor & Arte',
  type: 'PJ',
  cnpj: '12.345.678/0001-90',
  responsibleName: 'Maria Silva',
  phone: '(11) 98765-4321',
  whatsapp: '(11) 98765-4321',
  email: 'contato@saborarte.com.br',
  street: 'Rua das Flores',
  number: '123',
  complement: 'Sala 1',
  neighborhood: 'Centro',
  city: 'São Paulo',
  state: 'SP',
  zipCode: '01234-567',
  segment: 'RESTAURANT',
  status: 'active',
  notes: 'Cliente desde 2024. Contrato anual renovado.',
  createdAt: '2024-01-15',
  contacts: [
    { id: 'c1', name: 'Maria Silva', role: 'Proprietária', email: 'maria@saborarte.com.br', phone: '(11) 98765-4321', isPrimary: true },
    { id: 'c2', name: 'João Chef', role: 'Chef de Cozinha', email: 'joao@saborarte.com.br', phone: '(11) 91234-5678', isPrimary: false },
  ],
  inspections: [
    { id: 'i1', title: 'Inspeção Sanitária - Julho/2026', status: 'COMPLETED', score: 92, completedAt: '2026-07-28' },
    { id: 'i2', title: 'Inspeção de Rotina - Junho/2026', status: 'COMPLETED', score: 88, completedAt: '2026-06-15' },
    { id: 'i3', title: 'Inspeção BPF - Maio/2026', status: 'COMPLETED', score: 85, completedAt: '2026-05-20' },
  ],
  contracts: [
    { id: 'ct1', title: 'Consultoria Mensal 2026', status: 'SIGNED', value: 2500, startDate: '2026-01-01', endDate: '2026-12-31' },
  ],
};

const segmentLabels: Record<string, string> = {
  RESTAURANT: 'Restaurante', BAKERY: 'Padaria', BUTCHERY: 'Açougue',
  SUPERMARKET: 'Supermercado', SNACK_BAR: 'Lanchonete',
  FOOD_INDUSTRY: 'Indústria', CATERING: 'Buffet', HOTEL: 'Hotel',
  HOSPITAL: 'Hospital', SCHOOL: 'Escola', FOOD_TRUCK: 'Food Truck', OTHER: 'Outro',
};

export default function ClientDetailPage() {
  const router = useRouter();
  const params = useParams();
  const [client] = useState(mockClient);

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-5xl mx-auto space-y-6"
    >
      {/* Header */}
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => router.back()}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div className="flex items-center gap-4">
            <div className="flex items-center justify-center w-14 h-14 rounded-xl gradient-brand text-white font-bold text-xl">
              {getInitials(client.name)}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h1 className="text-2xl font-bold text-foreground">{client.fantasyName || client.name}</h1>
                <span className={cn(
                  'px-2 py-0.5 rounded-full text-xs font-medium',
                  client.status === 'active' ? 'bg-success/10 text-success' : 'bg-muted text-muted-foreground',
                )}>
                  {client.status === 'active' ? 'Ativo' : 'Inativo'}
                </span>
              </div>
              <p className="text-sm text-muted-foreground">{client.name}</p>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => router.push(`/clients/${client.id}/edit`)}>
            <Edit className="h-4 w-4 mr-2" /> Editar
          </Button>
          <Button variant="outline" size="sm" className="text-destructive hover:bg-destructive/10">
            <Trash2 className="h-4 w-4 mr-2" /> Desativar
          </Button>
          <Button variant="ghost" size="icon"><MoreVertical className="h-4 w-4" /></Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main content */}
        <div className="lg:col-span-2 space-y-6">
          {/* Info cards grid */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: 'Segmento', value: segmentLabels[client.segment] || client.segment, icon: Building2 },
              { label: 'Documento', value: client.type === 'PJ' ? formatCnpj(client.cnpj) : formatCpf(client.cnpj || ''), icon: Hash },
              { label: 'Telefone', value: formatPhone(client.phone || ''), icon: Phone },
              { label: 'Cliente desde', value: new Date(client.createdAt).toLocaleDateString('pt-BR'), icon: CalendarDays },
            ].map(({ label, value, icon: Icon }) => (
              <Card key={label}>
                <CardContent className="p-4 text-center">
                  <Icon className="h-5 w-5 text-muted-foreground mx-auto mb-2" />
                  <p className="text-xs text-muted-foreground">{label}</p>
                  <p className="text-sm font-semibold text-foreground mt-0.5">{value}</p>
                </CardContent>
              </Card>
            ))}
          </div>

          {/* Address */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Endereço</CardTitle>
            </CardHeader>
            <CardContent>
              <p className="text-sm text-muted-foreground">
                {[client.street, client.number, client.complement, client.neighborhood, `${client.city} - ${client.state}`, client.zipCode]
                  .filter(Boolean).join(', ')}
              </p>
            </CardContent>
          </Card>

          {/* Contacts */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">Contatos</CardTitle>
              <Button variant="ghost" size="sm"><Plus className="h-4 w-4 mr-1" /> Adicionar</Button>
            </CardHeader>
            <CardContent className="space-y-3">
              {client.contacts.map((contact) => (
                <div key={contact.id} className="flex items-center justify-between p-3 rounded-lg bg-muted/50">
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-medium text-foreground">{contact.name}</p>
                      {contact.isPrimary && (
                        <span className="text-xs px-1.5 py-0.5 rounded bg-primary/10 text-primary">Principal</span>
                      )}
                    </div>
                    <p className="text-xs text-muted-foreground">{contact.role}</p>
                  </div>
                  <div className="flex items-center gap-3 text-sm text-muted-foreground">
                    <span>{contact.email}</span>
                    <span>{contact.phone}</span>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          {/* Inspections */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <CardTitle className="text-base">Inspeções Recentes</CardTitle>
              <Button variant="ghost" size="sm" onClick={() => router.push(`/clients/${client.id}/inspections`)}>
                Ver todas <ExternalLink className="h-3 w-3 ml-1" />
              </Button>
            </CardHeader>
            <CardContent className="space-y-2">
              {client.inspections.map((insp) => (
                <div key={insp.id} className="flex items-center justify-between p-3 rounded-lg hover:bg-muted/50 cursor-pointer transition-colors">
                  <div className="flex items-center gap-3">
                    <SearchCheck className="h-5 w-5 text-primary" />
                    <div>
                      <p className="text-sm font-medium text-foreground">{insp.title}</p>
                      <p className="text-xs text-muted-foreground">{new Date(insp.completedAt).toLocaleDateString('pt-BR')}</p>
                    </div>
                  </div>
                  <span className={cn(
                    'text-sm font-bold',
                    insp.score >= 80 ? 'text-success' : insp.score >= 60 ? 'text-warning' : 'text-destructive',
                  )}>
                    {insp.score}%
                  </span>
                </div>
              ))}
            </CardContent>
          </Card>
        </div>

        {/* Sidebar */}
        <div className="space-y-4">
          {/* Quick actions */}
          <Card>
            <CardHeader><CardTitle className="text-base">Ações Rápidas</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              <Button variant="outline" className="w-full justify-start" size="sm">
                <SearchCheck className="h-4 w-4 mr-2" /> Nova Inspeção
              </Button>
              <Button variant="outline" className="w-full justify-start" size="sm">
                <FileText className="h-4 w-4 mr-2" /> Gerar Relatório
              </Button>
              <Button variant="outline" className="w-full justify-start" size="sm">
                <FileSignature className="h-4 w-4 mr-2" /> Novo Contrato
              </Button>
              <Button variant="outline" className="w-full justify-start" size="sm">
                <Users className="h-4 w-4 mr-2" /> Agendar Visita
              </Button>
            </CardContent>
          </Card>

          {/* Contracts */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Contratos</CardTitle>
            </CardHeader>
            <CardContent>
              {client.contracts.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">Nenhum contrato</p>
              ) : (
                client.contracts.map((contract) => (
                  <div key={contract.id} className="p-3 rounded-lg bg-muted/50">
                    <p className="text-sm font-medium text-foreground">{contract.title}</p>
                    <p className="text-xs text-muted-foreground mt-1">
                      R$ {contract.value.toLocaleString('pt-BR')}/mês
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {new Date(contract.startDate).toLocaleDateString('pt-BR')} — {new Date(contract.endDate).toLocaleDateString('pt-BR')}
                    </p>
                  </div>
                ))
              )}
            </CardContent>
          </Card>

          {/* Notes */}
          {client.notes && (
            <Card>
              <CardHeader><CardTitle className="text-base">Observações</CardTitle></CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">{client.notes}</p>
              </CardContent>
            </Card>
          )}
        </div>
      </div>
    </motion.div>
  );
}
