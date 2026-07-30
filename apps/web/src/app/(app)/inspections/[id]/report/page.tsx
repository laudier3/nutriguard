'use client';

import { useRouter, useParams } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  ArrowLeft, FileText, Download, Share2, Printer, Shield,
  CheckCircle2, AlertTriangle, XCircle, QrCode,
  Building2, MapPin, CalendarDays, User,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { cn } from '@/lib/utils';

const mockReport = {
  id: 'r1',
  inspectionId: '1',
  title: 'Relatório de Inspeção Sanitária',
  client: { name: 'Restaurante Sabor & Arte', cnpj: '12.345.678/0001-90', address: 'Rua das Flores, 123 - Centro, São Paulo/SP' },
  inspector: { name: 'João Silva', registro: 'CRN-3 12345' },
  company: { name: 'NutriGuard Consultoria', logo: null, cnpj: '00.000.000/0001-00' },
  date: '2026-07-28',
  score: 92,
  totalQuestions: 52,
  conformingQuestions: 47,
  nonConformingQuestions: 5,
  sections: [
    {
      title: 'Higiene Pessoal', score: 95, maxScore: 20, achievedScore: 19,
      items: [
        { text: 'Funcionários usam uniformes limpos?', conforming: true },
        { text: 'Lavatório possui sabonete e papel toalha?', conforming: true },
        { text: 'Registro fotográfico da área de lavagem', conforming: false },
      ],
    },
    {
      title: 'Controle de Temperatura', score: 80, maxScore: 25, achievedScore: 20,
      items: [
        { text: 'Temperatura do freezer (-18°C)', conforming: true },
        { text: 'Temperatura da geladeira (9°C)', conforming: false },
      ],
    },
    {
      title: 'Estrutura Física', score: 100, maxScore: 15, achievedScore: 15,
      items: [
        { text: 'Pisos e paredes em bom estado?', conforming: true },
        { text: 'Iluminação adequada?', conforming: true },
      ],
    },
  ],
  nonConformities: [
    { description: 'Temperatura da geladeira de laticínios acima do recomendado (9°C)', severity: 'HIGH', deadline: '2026-08-04' },
    { description: 'Ausência de registro de limpeza do exaustor', severity: 'MEDIUM', deadline: '2026-08-10' },
  ],
  generalNotes: 'Estabelecimento bem organizado. Pequenas melhorias na área de armazenamento.',
  signatureUrl: null,
  qrCodeUrl: null,
};

export default function InspectionReportPage() {
  const router = useRouter();
  const r = mockReport;

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-4xl mx-auto space-y-6">
      {/* Actions */}
      <div className="flex items-center justify-between">
        <Button variant="ghost" size="icon" onClick={() => router.back()}><ArrowLeft className="h-5 w-5" /></Button>
        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm"><Printer className="h-4 w-4 mr-1" /> Imprimir</Button>
          <Button variant="outline" size="sm"><Share2 className="h-4 w-4 mr-1" /> Compartilhar</Button>
          <Button variant="gradient" size="sm"><Download className="h-4 w-4 mr-1" /> Baixar PDF</Button>
        </div>
      </div>

      {/* Report content (PDF-like) */}
      <Card className="shadow-xl">
        <CardContent className="p-8 md:p-12">
          {/* Header */}
          <div className="flex items-center justify-between mb-8 pb-8 border-b">
            <div className="flex items-center gap-3">
              <div className="flex items-center justify-center w-12 h-12 rounded-xl gradient-brand">
                <Shield className="h-6 w-6 text-white" />
              </div>
              <div>
                <h2 className="text-lg font-bold text-foreground">{r.company.name}</h2>
                <p className="text-xs text-muted-foreground">CNPJ: {r.company.cnpj}</p>
              </div>
            </div>
            <div className="text-right">
              <h1 className="text-xl font-bold text-foreground">RELATÓRIO DE INSPEÇÃO</h1>
              <p className="text-sm text-muted-foreground">Nº {r.id.toUpperCase()}</p>
            </div>
          </div>

          {/* Info */}
          <div className="grid grid-cols-2 gap-6 mb-8">
            <div>
              <h3 className="text-sm font-semibold text-foreground mb-3">Dados do Estabelecimento</h3>
              <div className="space-y-1.5 text-sm text-muted-foreground">
                <p className="font-medium text-foreground">{r.client.name}</p>
                <p>CNPJ: {r.client.cnpj}</p>
                <p className="flex items-center gap-1"><MapPin className="h-3.5 w-3.5" /> {r.client.address}</p>
              </div>
            </div>
            <div>
              <h3 className="text-sm font-semibold text-foreground mb-3">Dados da Inspeção</h3>
              <div className="space-y-1.5 text-sm text-muted-foreground">
                <p className="flex items-center gap-1"><CalendarDays className="h-3.5 w-3.5" /> Data: {new Date(r.date).toLocaleDateString('pt-BR')}</p>
                <p className="flex items-center gap-1"><User className="h-3.5 w-3.5" /> Inspetor: {r.inspector.name}</p>
                <p>Registro: {r.inspector.registro}</p>
              </div>
            </div>
          </div>

          {/* Score */}
          <div className="text-center py-6 mb-8 bg-muted/30 rounded-xl">
            <p className="text-sm text-muted-foreground mb-2">RESULTADO DA INSPEÇÃO</p>
            <span className={cn('text-6xl font-extrabold', r.score >= 80 ? 'text-success' : r.score >= 60 ? 'text-warning' : 'text-destructive')}>
              {r.score}%
            </span>
            <p className="text-sm text-muted-foreground mt-2">{r.conformingQuestions} de {r.totalQuestions} itens conformes</p>
          </div>

          {/* Sections */}
          {r.sections.map((section, sIdx) => (
            <div key={sIdx} className="mb-6">
              <div className="flex items-center justify-between mb-3 pb-2 border-b">
                <h3 className="text-sm font-bold text-foreground">{section.title}</h3>
                <span className={cn('text-sm font-bold', section.score >= 80 ? 'text-success' : section.score >= 60 ? 'text-warning' : 'text-destructive')}>
                  {section.score}% ({section.achievedScore}/{section.maxScore})
                </span>
              </div>
              <div className="space-y-1">
                {section.items.map((item, iIdx) => (
                  <div key={iIdx} className="flex items-center gap-2 text-sm py-1">
                    {item.conforming ? (
                      <CheckCircle2 className="h-4 w-4 text-success flex-shrink-0" />
                    ) : (
                      <XCircle className="h-4 w-4 text-destructive flex-shrink-0" />
                    )}
                    <span className={item.conforming ? 'text-muted-foreground' : 'text-foreground font-medium'}>
                      {item.text}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ))}

          {/* Non-conformities */}
          {r.nonConformities.length > 0 && (
            <div className="mb-6 p-4 rounded-xl bg-destructive/5 border border-destructive/20">
              <h3 className="text-sm font-bold text-destructive flex items-center gap-2 mb-3">
                <AlertTriangle className="h-4 w-4" /> NÃO CONFORMIDADES
              </h3>
              <div className="space-y-2">
                {r.nonConformities.map((nc, i) => (
                  <div key={i} className="text-sm">
                    <p className="text-foreground">{i + 1}. {nc.description}</p>
                    <p className="text-xs text-muted-foreground mt-0.5">
                      Gravidade: {nc.severity} · Prazo: {new Date(nc.deadline).toLocaleDateString('pt-BR')}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Notes & Signature */}
          <div className="grid grid-cols-2 gap-8 mt-8 pt-6 border-t">
            <div>
              <h3 className="text-sm font-semibold text-foreground mb-2">Observações Gerais</h3>
              <p className="text-sm text-muted-foreground">{r.generalNotes}</p>
            </div>
            <div className="text-center">
              <div className="h-16 flex items-end justify-center mb-2">
                <FileText className="h-12 w-12 text-muted-foreground/30" />
              </div>
              <p className="text-sm text-muted-foreground border-t border-border pt-2">
                Assinatura do Responsável Técnico
              </p>
            </div>
          </div>

          {/* Footer with QR code */}
          <div className="flex items-center justify-between mt-8 pt-6 border-t">
            <div className="flex items-center gap-2 text-xs text-muted-foreground">
              <QrCode className="h-4 w-4" />
              <span>Valide este relatório em: nutriguard.com.br/validar/{r.id}</span>
            </div>
            <p className="text-xs text-muted-foreground">
              Gerado por NutriGuard em {new Date().toLocaleDateString('pt-BR')}
            </p>
          </div>
        </CardContent>
      </Card>
    </motion.div>
  );
}
