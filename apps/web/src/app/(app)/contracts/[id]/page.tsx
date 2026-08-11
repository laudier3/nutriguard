'use client';

import { useCallback, useEffect, useState } from 'react';
import { useParams, useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  AlertTriangle, ArrowLeft, Building2, CalendarDays, CheckCircle2,
  Clock, ExternalLink, FileSignature, Hash, Loader2, Mail, Phone,
  RefreshCcw, Repeat, Trash2, User,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { cn, formatCurrency, formatDate } from '@/lib/utils';
import { contractsApi } from '@/lib/api-services';
import { toast } from 'sonner';

type ContractStatus = 'DRAFT' | 'SENT' | 'SIGNED' | 'EXPIRED' | 'CANCELLED';

interface ContractDetail {
  id: string;
  title: string;
  number: string | null;
  content: unknown;
  value: number | null;
  startDate: string;
  endDate: string | null;
  status: ContractStatus;
  signedByCompany: boolean;
  signedByCompanyAt: string | null;
  signedByClient: boolean;
  signedByClientAt: string | null;
  signedByClientIp: string | null;
  signatureUrl: string | null;
  autoRenew: boolean;
  notes: string | null;
  createdAt: string;
  client: {
    id: string;
    name: string;
    fantasyName?: string | null;
    phone?: string | null;
    email?: string | null;
    city?: string | null;
    state?: string | null;
  };
}

const statusConfig: Record<ContractStatus, { label: string; className: string }> = {
  DRAFT: { label: 'Rascunho', className: 'bg-amber-500/10 text-amber-500' },
  SENT: { label: 'Enviado', className: 'bg-blue-500/10 text-blue-500' },
  SIGNED: { label: 'Assinado', className: 'bg-success/10 text-success' },
  EXPIRED: { label: 'Expirado', className: 'bg-muted text-muted-foreground' },
  CANCELLED: { label: 'Cancelado', className: 'bg-destructive/10 text-destructive' },
};

function renderContent(content: unknown) {
  if (!content) return null;

  // Array of clauses/strings
  if (Array.isArray(content)) {
    return content.map((clause, index) => {
      if (typeof clause === 'string') {
        return (
          <p key={index} className="text-sm text-muted-foreground leading-relaxed">
            {clause}
          </p>
        );
      }
      if (typeof clause === 'object' && clause !== null) {
        const item = clause as Record<string, unknown>;
        return (
          <div key={index} className="space-y-1">
            {typeof item.heading === 'string' && (
              <h4 className="text-sm font-semibold text-foreground">{item.heading}</h4>
            )}
            {typeof item.body === 'string' && (
              <p className="text-sm text-muted-foreground leading-relaxed">{item.body}</p>
            )}
            {item.heading === undefined && item.body === undefined && (
              <p className="text-sm text-muted-foreground">{JSON.stringify(clause)}</p>
            )}
          </div>
        );
      }
      return <p key={index} className="text-sm text-muted-foreground">{String(clause)}</p>;
    });
  }

  // Single object with a body text
  if (typeof content === 'object' && content !== null) {
    const body = (content as Record<string, unknown>).body;
    if (typeof body === 'string') {
      return (
        <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-wrap">
          {body}
        </p>
      );
    }
  }

  // Plain string
  if (typeof content === 'string') {
    return (
      <p className="text-sm text-muted-foreground leading-relaxed whitespace-pre-wrap">
        {content}
      </p>
    );
  }

  return <p className="text-sm text-muted-foreground">{JSON.stringify(content)}</p>;
}

export default function ContractDetailPage() {
  const router = useRouter();
  const params = useParams();
  const id = typeof params.id === 'string' ? params.id : '';

  const [contract, setContract] = useState<ContractDetail | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [isSigning, setIsSigning] = useState<string | null>(null);
  const [isRenewing, setIsRenewing] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);

  const fetchContract = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await contractsApi.getById(id);
      setContract(res.data);
    } catch {
      setError('Erro ao carregar contrato');
    } finally {
      setIsLoading(false);
    }
  }, [id]);

  useEffect(() => {
    fetchContract();
  }, [fetchContract]);

  const handleSign = async (signerType: 'company' | 'client') => {
    setIsSigning(signerType);
    try {
      await contractsApi.sign(id, { signerType });
      toast.success(
        signerType === 'company'
          ? 'Contrato assinado pela empresa!'
          : 'Contrato assinado pelo cliente!',
      );
      fetchContract();
    } catch {
      toast.error('Erro ao assinar contrato');
    } finally {
      setIsSigning(null);
    }
  };

  const handleRenew = async () => {
    if (!window.confirm('Renovar este contrato por mais um período?')) return;
    setIsRenewing(true);
    try {
      const res = await contractsApi.renew(id);
      toast.success('Contrato renovado!');
      if (res.data?.id) {
        router.push(`/contracts/${res.data.id}`);
      } else {
        fetchContract();
      }
    } catch {
      toast.error('Erro ao renovar contrato');
    } finally {
      setIsRenewing(false);
    }
  };

  const handleDelete = async () => {
    if (!window.confirm(`Excluir o contrato "${contract?.title}"?`)) return;
    setIsDeleting(true);
    try {
      await contractsApi.delete(id);
      toast.success('Contrato excluído');
      router.push('/contracts');
    } catch {
      toast.error('Erro ao excluir contrato');
      setIsDeleting(false);
    }
  };

  if (isLoading) {
    return (
      <div className="flex items-center justify-center h-[60vh]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
      </div>
    );
  }

  if (error || !contract) {
    return (
      <div className="flex flex-col items-center justify-center h-[60vh] gap-4">
        <AlertTriangle className="h-12 w-12 text-destructive" />
        <p className="text-muted-foreground">{error || 'Contrato não encontrado'}</p>
        <Button variant="gradient" onClick={() => router.push('/contracts')}>
          Voltar para Contratos
        </Button>
      </div>
    );
  }

  const status = statusConfig[contract.status];

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      className="max-w-5xl mx-auto space-y-6"
    >
      {/* Header */}
      <div className="flex items-center justify-between flex-wrap gap-4">
        <div className="flex items-center gap-4">
          <Button variant="ghost" size="icon" onClick={() => router.back()}>
            <ArrowLeft className="h-5 w-5" />
          </Button>
          <div>
            <div className="flex items-center gap-2 flex-wrap">
              <h1 className="text-2xl font-bold text-foreground">{contract.title}</h1>
              <span className={cn('px-2 py-0.5 rounded-full text-xs font-medium', status.className)}>
                {status.label}
              </span>
            </div>
            <div className="flex items-center gap-3 text-sm text-muted-foreground mt-1">
              {contract.number && (
                <span className="flex items-center gap-1">
                  <Hash className="h-3.5 w-3.5" /> {contract.number}
                </span>
              )}
              <span>{contract.client?.name}</span>
            </div>
          </div>
        </div>

        <div className="flex items-center gap-2">
          <Button
            variant="outline"
            size="sm"
            className="text-destructive hover:bg-destructive/10"
            onClick={handleDelete}
            loading={isDeleting}
          >
            <Trash2 className="h-4 w-4 mr-2" /> Excluir
          </Button>
          <Button variant="gradient" size="sm" onClick={handleRenew} loading={isRenewing}>
            <RefreshCcw className="h-4 w-4 mr-2" /> Renovar
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Main content */}
        <div className="lg:col-span-2 space-y-6">
          {/* Info tiles */}
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            {[
              { label: 'Valor', value: contract.value != null ? formatCurrency(contract.value) : '—', icon: Hash },
              {
                label: 'Período',
                value: `${formatDate(contract.startDate)}${contract.endDate ? ` → ${formatDate(contract.endDate)}` : ''}`,
                icon: CalendarDays,
              },
              { label: 'Renovação', value: contract.autoRenew ? 'Automática' : 'Manual', icon: Repeat },
              { label: 'Criado em', value: formatDate(contract.createdAt), icon: FileSignature },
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

          {/* Content */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Conteúdo do Contrato</CardTitle>
            </CardHeader>
            <CardContent className="space-y-3">
              {renderContent(contract.content) ?? (
                <p className="text-sm text-muted-foreground text-center py-6">
                  Sem conteúdo cadastrado
                </p>
              )}
            </CardContent>
          </Card>

          {/* Notes */}
          {contract.notes && (
            <Card>
              <CardHeader>
                <CardTitle className="text-base">Observações</CardTitle>
              </CardHeader>
              <CardContent>
                <p className="text-sm text-muted-foreground">{contract.notes}</p>
              </CardContent>
            </Card>
          )}
        </div>

        {/* Sidebar */}
        <div className="space-y-4">
          {/* Signatures */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Assinaturas</CardTitle>
              <CardDescription>Status da assinatura de cada parte</CardDescription>
            </CardHeader>
            <CardContent className="space-y-3">
              {/* Company */}
              <div className="p-3 rounded-lg bg-muted/50">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <Building2 className="h-4 w-4 text-primary" />
                    <p className="text-sm font-medium text-foreground">Empresa</p>
                  </div>
                  {contract.signedByCompany ? (
                    <span className="flex items-center gap-1 text-xs text-success font-medium">
                      <CheckCircle2 className="h-4 w-4" /> Assinado
                    </span>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      loading={isSigning === 'company'}
                      onClick={() => handleSign('company')}
                    >
                      <FileSignature className="h-3.5 w-3.5 mr-1.5" /> Assinar
                    </Button>
                  )}
                </div>
                {contract.signedByCompanyAt && (
                  <p className="text-xs text-muted-foreground mt-1.5">
                    {formatDate(contract.signedByCompanyAt)}
                  </p>
                )}
              </div>

              {/* Client */}
              <div className="p-3 rounded-lg bg-muted/50">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <User className="h-4 w-4 text-primary" />
                    <p className="text-sm font-medium text-foreground">Cliente</p>
                  </div>
                  {contract.signedByClient ? (
                    <span className="flex items-center gap-1 text-xs text-success font-medium">
                      <CheckCircle2 className="h-4 w-4" /> Assinado
                    </span>
                  ) : (
                    <Button
                      variant="outline"
                      size="sm"
                      loading={isSigning === 'client'}
                      onClick={() => handleSign('client')}
                    >
                      <FileSignature className="h-3.5 w-3.5 mr-1.5" /> Assinar
                    </Button>
                  )}
                </div>
                {contract.signedByClientAt && (
                  <p className="text-xs text-muted-foreground mt-1.5">
                    {formatDate(contract.signedByClientAt)}
                    {contract.signedByClientIp && ` · IP ${contract.signedByClientIp}`}
                  </p>
                )}
              </div>

              {contract.signatureUrl && (
                <a
                  href={contract.signatureUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="flex items-center gap-1.5 text-xs text-primary hover:underline"
                >
                  <ExternalLink className="h-3.5 w-3.5" /> Link de assinatura eletrônica
                </a>
              )}

              {!contract.signedByCompany && !contract.signedByClient && (
                <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                  <Clock className="h-3.5 w-3.5" /> Aguardando assinaturas
                </p>
              )}
            </CardContent>
          </Card>

          {/* Client card */}
          <Card>
            <CardHeader>
              <CardTitle className="text-base">Cliente</CardTitle>
            </CardHeader>
            <CardContent className="space-y-2 text-sm">
              <p className="font-medium text-foreground">{contract.client?.name}</p>
              {contract.client?.phone && (
                <p className="flex items-center gap-2 text-muted-foreground">
                  <Phone className="h-3.5 w-3.5" /> {contract.client.phone}
                </p>
              )}
              {contract.client?.email && (
                <p className="flex items-center gap-2 text-muted-foreground">
                  <Mail className="h-3.5 w-3.5" /> {contract.client.email}
                </p>
              )}
              {contract.client?.city && (
                <p className="flex items-center gap-2 text-muted-foreground">
                  <Building2 className="h-3.5 w-3.5" />
                  {contract.client.city}{contract.client.state ? `/${contract.client.state}` : ''}
                </p>
              )}
            </CardContent>
          </Card>

          {/* Quick actions */}
          <Card>
            <CardHeader><CardTitle className="text-base">Ações Rápidas</CardTitle></CardHeader>
            <CardContent className="space-y-2">
              {!contract.signedByCompany && (
                <Button
                  variant="outline"
                  className="w-full justify-start"
                  size="sm"
                  loading={isSigning === 'company'}
                  onClick={() => handleSign('company')}
                >
                  <Building2 className="h-4 w-4 mr-2" /> Assinar como Empresa
                </Button>
              )}
              {!contract.signedByClient && (
                <Button
                  variant="outline"
                  className="w-full justify-start"
                  size="sm"
                  loading={isSigning === 'client'}
                  onClick={() => handleSign('client')}
                >
                  <User className="h-4 w-4 mr-2" /> Assinar como Cliente
                </Button>
              )}
              <Button
                variant="outline"
                className="w-full justify-start"
                size="sm"
                onClick={handleRenew}
                loading={isRenewing}
              >
                <RefreshCcw className="h-4 w-4 mr-2" /> Renovar Contrato
              </Button>
            </CardContent>
          </Card>
        </div>
      </div>
    </motion.div>
  );
}
