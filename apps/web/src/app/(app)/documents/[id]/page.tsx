'use client';

import { useRouter, useParams } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  ArrowLeft, FileText, Download, History, Plus, Edit,
  PenLine, Share2, Clock, Eye, Upload, Trash2,
  CheckCircle2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { FileUpload } from '@/components/shared/file-upload';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';

const mockDocument = {
  id: '1',
  title: 'POP - Higienização de Superfícies',
  type: 'POP',
  description: 'Procedimento Operacional Padrão para higienização de superfícies na área de manipulação de alimentos.',
  category: 'Higienização',
  status: 'active',
  version: 3,
  tags: ['higienização', 'limpeza', 'BPF'],
  validFrom: '2026-01-15',
  validUntil: '2027-01-15',
  reviewedAt: '2026-07-25',
  createdBy: { name: 'João Silva' },
  versions: [
    { id: 'v3', version: 3, fileName: 'POP-Higienizacao-v3.pdf', fileSize: 245000, changes: 'Atualização de produtos de limpeza permitidos', createdAt: '2026-07-25', createdById: 'u1' },
    { id: 'v2', version: 2, fileName: 'POP-Higienizacao-v2.pdf', fileSize: 230000, changes: 'Inclusão de procedimento para superfícies de inox', createdAt: '2026-03-10', createdById: 'u1' },
    { id: 'v1', version: 1, fileName: 'POP-Higienizacao-v1.pdf', fileSize: 210000, changes: 'Versão inicial', createdAt: '2026-01-15', createdById: 'u1' },
  ],
  signatures: [
    { id: 's1', signerName: 'João Silva', signerEmail: 'joao@nutriguards.com.br', signedAt: '2026-07-25' },
  ],
};

export default function DocumentDetailPage() {
  const router = useRouter();
  const doc = mockDocument;

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-4xl mx-auto space-y-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-4 min-w-0">
          <Button variant="ghost" size="icon" className="flex-shrink-0" onClick={() => router.back()}><ArrowLeft className="h-5 w-5" /></Button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-bold text-foreground break-words min-w-0">{doc.title}</h1>
              <span className="px-2 py-0.5 rounded-full text-xs font-medium bg-success/10 text-success">Ativo</span>
              <span className="text-xs px-1.5 py-0.5 rounded bg-primary/10 text-primary font-medium">v{doc.version}</span>
            </div>
            <p className="text-sm text-muted-foreground mt-1">{doc.type} · {doc.category}</p>
          </div>
        </div>
        {/* Botões quebram para a linha seguinte em telas pequenas */}
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="sm"><Download className="h-4 w-4 mr-1" /> Download</Button>
          <Button variant="outline" size="sm"><Share2 className="h-4 w-4 mr-1" /> Compartilhar</Button>
          <Button variant="gradient" size="sm"><Edit className="h-4 w-4 mr-1" /> Editar</Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main */}
        <div className="lg:col-span-2 space-y-6">
          <Card>
            <CardHeader>
              <CardTitle>Informações</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-sm text-muted-foreground">{doc.description}</p>
              <div className="flex flex-wrap gap-2">
                {doc.tags.map((tag) => (
                  <span key={tag} className="text-xs px-2 py-1 rounded-full bg-muted text-muted-foreground">{tag}</span>
                ))}
              </div>
              <div className="grid grid-cols-2 gap-4 pt-4 border-t text-sm">
                <div>
                  <span className="text-muted-foreground">Válido de: </span>
                  <span className="text-foreground font-medium">{new Date(doc.validFrom).toLocaleDateString('pt-BR')}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Válido até: </span>
                  <span className="text-foreground font-medium">{new Date(doc.validUntil).toLocaleDateString('pt-BR')}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Última revisão: </span>
                  <span className="text-foreground font-medium">{new Date(doc.reviewedAt).toLocaleDateString('pt-BR')}</span>
                </div>
                <div>
                  <span className="text-muted-foreground">Criado por: </span>
                  <span className="text-foreground font-medium">{doc.createdBy.name}</span>
                </div>
              </div>
            </CardContent>
          </Card>

          {/* Version history */}
          <Card>
            <CardHeader className="flex flex-row items-center justify-between">
              <div>
                <CardTitle className="flex items-center gap-2"><History className="h-5 w-5" /> Histórico de Versões</CardTitle>
                <CardDescription>{doc.versions.length} versões</CardDescription>
              </div>
              <Button variant="outline" size="sm"><Plus className="h-4 w-4 mr-1" /> Nova Versão</Button>
            </CardHeader>
            <CardContent>
              <div className="relative">
                {/* Timeline line */}
                <div className="absolute left-4 top-0 bottom-0 w-px bg-border" />

                <div className="space-y-6">
                  {doc.versions.map((version, i) => (
                    <div key={version.id} className="relative flex items-start gap-4 pl-10">
                      {/* Timeline dot */}
                      <div className={cn(
                        'absolute left-2.5 top-1 w-3 h-3 rounded-full border-2',
                        i === 0 ? 'bg-primary border-primary' : 'bg-background border-border',
                      )} />

                      <div className="flex-1 min-w-0 p-4 rounded-lg bg-muted/30">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-bold text-foreground">Versão {version.version}</span>
                            {i === 0 && <span className="text-xs px-1.5 py-0.5 rounded bg-primary/10 text-primary">Atual</span>}
                          </div>
                          <span className="text-xs text-muted-foreground flex items-center gap-1">
                            <Clock className="h-3 w-3" /> {new Date(version.createdAt).toLocaleDateString('pt-BR')}
                          </span>
                        </div>
                        <p className="text-sm text-muted-foreground mt-1 break-words">{version.changes}</p>
                        <div className="flex items-center gap-2 mt-2 min-w-0">
                          <span className="text-xs text-muted-foreground min-w-0 break-all">{version.fileName} ({(version.fileSize / 1024).toFixed(0)} KB)</span>
                          <Button variant="ghost" size="icon" className="h-6 w-6 flex-shrink-0"><Download className="h-3 w-3" /></Button>
                        </div>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </CardContent>
          </Card>
        </div>

        {/* Sidebar */}
        <div className="space-y-4">
          {/* Upload new version */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Upload Nova Versão</CardTitle>
              <CardDescription>Faça upload de um novo arquivo</CardDescription>
            </CardHeader>
            <CardContent>
              <FileUpload maxFiles={1} accept=".pdf,.doc,.docx" folder="documents" />
            </CardContent>
          </Card>

          {/* Signatures */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base flex items-center gap-2"><PenLine className="h-4 w-4" /> Assinaturas</CardTitle>
            </CardHeader>
            <CardContent>
              {doc.signatures.length === 0 ? (
                <p className="text-sm text-muted-foreground text-center py-4">Nenhuma assinatura</p>
              ) : (
                <div className="space-y-2">
                  {doc.signatures.map((sig) => (
                    <div key={sig.id} className="flex items-center gap-2 p-2 rounded-lg bg-muted/30">
                      <CheckCircle2 className="h-4 w-4 text-success flex-shrink-0" />
                      <div>
                        <p className="text-xs font-medium text-foreground">{sig.signerName}</p>
                        <p className="text-xs text-muted-foreground">{new Date(sig.signedAt).toLocaleDateString('pt-BR')}</p>
                      </div>
                    </div>
                  ))}
                </div>
              )}
              <Button variant="outline" size="sm" className="w-full mt-3" onClick={() => toast.success('Tela de assinatura aberta')}>
                <PenLine className="h-4 w-4 mr-1" /> Assinar Documento
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </motion.div>
  );
}
