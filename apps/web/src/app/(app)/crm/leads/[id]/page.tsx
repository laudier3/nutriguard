'use client';

import { useState, useEffect, useCallback } from 'react';
import { useRouter, useParams } from 'next/navigation';
import { motion } from 'framer-motion';
import { ArrowLeft, TrendingUp, Mail, Phone, Building2, User, Clock, Loader2, AlertCircle, RefreshCw, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { crmApi } from '@/lib/api-services';
import { formatCurrency, cn } from '@/lib/utils';

const STAGE_LABELS: Record<string, string> = {
  LEAD: 'Lead', CONTACTED: 'Contatado', QUALIFIED: 'Qualificado', PROPOSAL: 'Proposta', NEGOTIATION: 'Negociação', WON: 'Ganho', LOST: 'Perdido',
};
const STAGE_COLORS: Record<string, string> = {
  LEAD: 'bg-blue-500', CONTACTED: 'bg-violet-500', QUALIFIED: 'bg-amber-500', PROPOSAL: 'bg-orange-500', NEGOTIATION: 'bg-rose-500', WON: 'bg-emerald-500', LOST: 'bg-slate-500',
};
const NEXT_STAGES: Record<string, string> = {
  LEAD: 'CONTACTED', CONTACTED: 'QUALIFIED', QUALIFIED: 'PROPOSAL', PROPOSAL: 'NEGOTIATION', NEGOTIATION: 'WON',
};

export default function LeadDetailPage() {
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const [lead, setLead] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [newActivity, setNewActivity] = useState('');

  const fetchLead = useCallback(async () => {
    setLoading(true); setError(null);
    try { const { data } = await crmApi.getLeadById(id); setLead(data); }
    catch (err: any) { setError(err?.response?.data?.message || err?.message || 'Erro'); }
    finally { setLoading(false); }
  }, [id]);

  useEffect(() => { fetchLead(); }, [fetchLead]);

  const advanceStage = async () => {
    const next = NEXT_STAGES[lead.stage];
    if (!next) return;
    try { await crmApi.updateStage(id, { stage: next }); await fetchLead(); }
    catch (err: any) { alert('Erro: ' + (err?.response?.data?.message || err?.message)); }
  };

  const markLost = async () => {
    if (!confirm('Marcar como perdido?')) return;
    try { await crmApi.updateStage(id, { stage: 'LOST' }); await fetchLead(); }
    catch (err: any) { alert('Erro: ' + (err?.response?.data?.message || err?.message)); }
  };

  const addActivity = async () => {
    if (!newActivity.trim()) return;
    try { await crmApi.addActivity(id, { description: newActivity, type: 'NOTE' }); setNewActivity(''); await fetchLead(); }
    catch (err: any) { alert('Erro: ' + (err?.response?.data?.message || err?.message)); }
  };

  if (loading) return <div className="flex justify-center py-20"><Loader2 className="h-8 w-8 animate-spin text-muted-foreground" /></div>;
  if (error) return <Card className="border-destructive/50 bg-destructive/5"><CardContent className="p-6 flex items-center gap-3"><AlertCircle className="h-5 w-5 text-destructive" /><p className="text-sm">{error}</p><Button variant="outline" size="sm" onClick={fetchLead}><RefreshCw className="h-4 w-4 mr-2" />Tentar</Button></CardContent></Card>;
  if (!lead) return null;

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-3xl mx-auto space-y-6">
      <div className="flex items-center gap-3">
        <Button variant="ghost" size="icon" className="flex-shrink-0" onClick={() => router.back()}><ArrowLeft className="h-5 w-5" /></Button>
        <div className="flex items-center gap-3 min-w-0">
          <div className={cn('flex items-center justify-center w-10 h-10 rounded-xl text-white text-sm font-bold flex-shrink-0', STAGE_COLORS[lead.stage] || 'bg-muted')}>{lead.name[0]}</div>
          <div className="min-w-0"><h1 className="text-2xl font-bold break-words">{lead.name}</h1><span className={cn('text-xs px-1.5 py-0.5 rounded-full text-white', STAGE_COLORS[lead.stage])}>{STAGE_LABELS[lead.stage]}</span></div>
        </div>
      </div>

      <div className="grid grid-cols-3 gap-4">
        {lead.email && <Card><CardContent className="p-4 text-center"><Mail className="h-5 w-5 text-muted-foreground mx-auto mb-1" /><p className="text-sm font-medium">{lead.email}</p></CardContent></Card>}
        {lead.phone && <Card><CardContent className="p-4 text-center"><Phone className="h-5 w-5 text-muted-foreground mx-auto mb-1" /><p className="text-sm font-medium">{lead.phone}</p></CardContent></Card>}
        {lead.value > 0 && <Card><CardContent className="p-4 text-center"><TrendingUp className="h-5 w-5 text-muted-foreground mx-auto mb-1" /><p className="text-sm font-bold">{formatCurrency(lead.value)}</p></CardContent></Card>}
      </div>

      <Card>
        <CardHeader><CardTitle className="text-base">Ações</CardTitle></CardHeader>
        <CardContent className="flex gap-2 flex-wrap">
          {NEXT_STAGES[lead.stage] && <Button size="sm" variant="gradient" onClick={advanceStage}>Avançar para {STAGE_LABELS[NEXT_STAGES[lead.stage]]}</Button>}
          {lead.stage !== 'WON' && lead.stage !== 'LOST' && <Button size="sm" variant="outline" onClick={markLost} className="text-destructive">Marcar como Perdido</Button>}
        </CardContent>
      </Card>

      {lead.notes && <Card><CardContent className="p-4"><p className="text-sm text-muted-foreground">{lead.notes}</p></CardContent></Card>}

      <Card>
        <CardHeader><CardTitle className="text-base">Atividades</CardTitle></CardHeader>
        <CardContent className="space-y-3">
          <div className="flex gap-2">
            <Input placeholder="Nova atividade..." value={newActivity} onChange={(e) => setNewActivity(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addActivity()} />
            <Button size="sm" onClick={addActivity}><Plus className="h-4 w-4" /></Button>
          </div>
          {lead.activities?.length > 0 ? lead.activities.map((a: any) => (
            <div key={a.id} className="flex items-start gap-2 p-2 rounded-lg hover:bg-muted/50">
              <Clock className="h-4 w-4 text-muted-foreground mt-0.5" />
              <div><p className="text-sm">{a.description}</p><p className="text-xs text-muted-foreground">{new Date(a.date).toLocaleString('pt-BR')}</p></div>
            </div>
          )) : <p className="text-sm text-muted-foreground text-center py-4">Nenhuma atividade registrada.</p>}
        </CardContent>
      </Card>
    </motion.div>
  );
}
