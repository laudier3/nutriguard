'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { motion } from 'framer-motion';
import { useForm } from 'react-hook-form';
import {
  Building2, Phone, Mail, Globe, Hash, MapPin,
  Camera, Save, Search, Loader2, Wand2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { toast } from 'sonner';
import { validateCnpj, formatCnpjInput } from '@/lib/utils';
import { useFileViewUrl } from '@/hooks/use-file-view-url';
import { companiesApi, uploadApi } from '@/lib/api-services';
import { useAuth } from '@/stores/auth-store';
import { useQueryClient } from '@tanstack/react-query';
import { Info, Trash2, AlertTriangle } from 'lucide-react';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog';

export default function CompanySettingsPage() {
  const { refreshUser, switchCompany } = useAuth();
  const queryClient = useQueryClient();
  const [isLoading, setIsLoading] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [hasCompany, setHasCompany] = useState(true);
  const [companyName, setCompanyName] = useState('');
  const [deleteOpen, setDeleteOpen] = useState(false);
  const [deleteName, setDeleteName] = useState('');
  const [deleting, setDeleting] = useState(false);
  const [loadingCnpj, setLoadingCnpj] = useState(false);
  const [loadingCep, setLoadingCep] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [generatingLogo, setGeneratingLogo] = useState(false);
  const [companyLogo, setCompanyLogo] = useState<string | null>(null);
  const logoUrl = useFileViewUrl(companyLogo);
  const logoInputRef = useRef<HTMLInputElement>(null);
  const lastFetchedCnpj = useRef('');
  const lastFetchedCep = useRef('');
  const cepAutoFilled = useRef(false);

  const { register, handleSubmit, watch, setValue, reset } = useForm({
    defaultValues: {
      name: '', cnpj: '', fantasyName: '', phone: '', email: '', website: '',
      street: '', number: '', complement: '', neighborhood: '', city: '', state: '', zipCode: '',
    },
  });

  const cnpjRegister = register('cnpj');
  const zipCodeRegister = register('zipCode');
  const zipCodeValue = watch('zipCode');
  const cnpjValue = watch('cnpj');

  // ── Load current company profile ─────────────────────────────────────
  useEffect(() => {
    companiesApi.getProfile()
      .then(({ data }: any) => {
        if (data) {
          setHasCompany(true);
          setCompanyName(data.name || '');
          reset({
            name: data.name || '',
            cnpj: data.cnpj ? formatCnpjInput(data.cnpj) : '',
            fantasyName: data.fantasyName || '',
            phone: data.phone || '',
            email: data.email || '',
            website: data.website || '',
            street: data.street || '',
            number: data.number || '',
            complement: data.complement || '',
            neighborhood: data.neighborhood || '',
            city: data.city || '',
            state: data.state || '',
            zipCode: data.zipCode ? formatCep(data.zipCode) : '',
          });
          if (data.logo) setCompanyLogo(data.logo);
        }
      })
      .catch(() => { setHasCompany(false); /* sem empresa ainda */ })
      .finally(() => setLoadingProfile(false));
  }, [reset]);

  // ── Logo upload ────────────────────────────────────────────────────────
  const handleLogoClick = () => logoInputRef.current?.click();

  const handleLogoChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    if (!file.type.startsWith('image/')) {
      toast.error('Selecione uma imagem válida');
      return;
    }
    if (file.size > 2 * 1024 * 1024) {
      toast.error('A imagem deve ter no máximo 2MB');
      return;
    }

    setUploadingLogo(true);
    try {
      const { data } = await uploadApi.uploadFile(file, 'logos');
      await companiesApi.updateLogo(data.key);
      setCompanyLogo(data.key);
      toast.success('Logo atualizado!');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao enviar logo');
    } finally {
      setUploadingLogo(false);
      if (logoInputRef.current) logoInputRef.current.value = '';
    }
  };

  // ── Logo gerado (procedimental) ────────────────────────────────────────
  const handleGenerateLogo = async () => {
    setGeneratingLogo(true);
    try {
      const { data } = await companiesApi.generateLogo();
      setCompanyLogo(data.logo);
      toast.success('Logotipo gerado a partir do nome da empresa!');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao gerar o logotipo');
    } finally {
      setGeneratingLogo(false);
    }
  };

  const handleRemoveLogo = async () => {
    try {
      await companiesApi.removeLogo();
      setCompanyLogo(null);
      toast.success('Logo removido — as exportações usam o cabeçalho tipográfico.');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao remover o logo');
    }
  };

  // ── CNPJ auto-fetch via Brasil API ───────────────────────────────────
  const fetchCnpjData = useCallback(async (rawCnpj: string) => {
    if (rawCnpj.length !== 14) return;
    if (rawCnpj === lastFetchedCnpj.current) return;
    if (!validateCnpj(rawCnpj)) {
      toast.error('CNPJ inválido');
      return;
    }
    lastFetchedCnpj.current = rawCnpj;

    setLoadingCnpj(true);
    try {
      const res = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${rawCnpj}`);
      if (!res.ok) throw new Error('CNPJ não encontrado');
      const d = await res.json();

      setValue('name', d.razao_social || '', { shouldValidate: false });
      setValue('fantasyName', d.nome_fantasia || '', { shouldValidate: false });
      setValue('phone', d.ddd_telefone_1 ? `(${d.ddd_telefone_1}) ${d.telefone_1 || ''}` : (d.telefone_1 || ''), { shouldValidate: false });
      setValue('email', d.email || '', { shouldValidate: false });
      setValue('street', d.logradouro || '', { shouldValidate: false });
      setValue('number', d.numero || '', { shouldValidate: false });
      setValue('complement', d.complemento || '', { shouldValidate: false });
      setValue('neighborhood', d.bairro || '', { shouldValidate: false });
      setValue('city', d.municipio || '', { shouldValidate: false });
      setValue('state', d.uf || '', { shouldValidate: false });
      setValue('zipCode', d.cep ? formatCep(d.cep) : '', { shouldValidate: false });

      cepAutoFilled.current = true; // prevents CEP re-fetch
      toast.success('Dados da empresa preenchidos via CNPJ');
    } catch {
      toast.error('CNPJ não encontrado na base da Receita');
    } finally {
      setLoadingCnpj(false);
    }
  }, [setValue]);

  // Trigger CNPJ fetch when 14 digits reached
  useEffect(() => {
    const raw = (cnpjValue || '').replace(/\D/g, '');
    if (raw.length === 14) fetchCnpjData(raw);
  }, [cnpjValue, fetchCnpjData]);

  // ── CEP auto-fetch via ViaCEP ────────────────────────────────────────
  const fetchCepData = useCallback(async (rawCep: string) => {
    if (rawCep.length !== 8) return;
    if (rawCep === lastFetchedCep.current) return;
    lastFetchedCep.current = rawCep;

    setLoadingCep(true);
    try {
      const res = await fetch(`https://viacep.com.br/ws/${rawCep}/json/`);
      const d = await res.json();
      if (d.erro) { toast.error('CEP não encontrado'); return; }

      setValue('street', d.logradouro || '', { shouldValidate: false });
      setValue('neighborhood', d.bairro || '', { shouldValidate: false });
      setValue('city', d.localidade || '', { shouldValidate: false });
      setValue('state', d.uf || '', { shouldValidate: false });
      setValue('complement', d.complemento || '', { shouldValidate: false });

      toast.success('Endereço preenchido automaticamente');
    } catch {
      toast.error('Erro ao buscar CEP');
    } finally {
      setLoadingCep(false);
    }
  }, [setValue]);

  // Trigger CEP fetch when 8 digits reached — skip if just auto-filled by CNPJ
  useEffect(() => {
    if (cepAutoFilled.current) { cepAutoFilled.current = false; return; }
    const raw = (zipCodeValue || '').replace(/\D/g, '');
    if (raw.length === 8) fetchCepData(raw);
  }, [zipCodeValue, fetchCepData]);

  // ── Submit ───────────────────────────────────────────────────────────
  const onSubmit = async (data: any) => {
    const rawCnpj = (data.cnpj || '').replace(/\D/g, '');

    // Item 19: CNPJ é obrigatório (antes era exigido sem marcação na UI)
    if (!rawCnpj) {
      toast.error('CNPJ é obrigatório para continuar');
      return;
    }
    if (!validateCnpj(rawCnpj)) {
      toast.error('CNPJ inválido');
      return;
    }

    // Sem empresa: cria primeiro, depois aplica o restante do perfil
    let createdCompany = false;
    if (!hasCompany) {
      const name = data.name?.trim();
      if (!name || name.length < 2) {
        toast.error('Informe o nome da empresa para continuar');
        return;
      }
      setIsLoading(true);
      try {
        await companiesApi.create({ name });
        createdCompany = true;
        setHasCompany(true);
        await refreshUser();
        queryClient.invalidateQueries({ queryKey: ['my-companies'] });
      } catch (err: any) {
        toast.error(err?.response?.data?.message || 'Erro ao criar a empresa');
        setIsLoading(false);
        return;
      }
    }

    setIsLoading(true);
    try {
      await companiesApi.updateProfile({
        name: data.name?.trim() || undefined,
        cnpj: rawCnpj || undefined,
        fantasyName: data.fantasyName?.trim() || undefined,
        phone: data.phone?.trim() || undefined,
        email: data.email?.trim() || undefined,
        website: data.website?.trim() || undefined,
        street: data.street?.trim() || undefined,
        number: data.number?.trim() || undefined,
        complement: data.complement?.trim() || undefined,
        neighborhood: data.neighborhood?.trim() || undefined,
        city: data.city?.trim() || undefined,
        state: data.state?.trim() || undefined,
        zipCode: (data.zipCode || '').replace(/\D/g, '') || undefined,
      });
      toast.success(createdCompany ? 'Empresa criada com sucesso!' : 'Dados da empresa atualizados!');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao atualizar');
    } finally {
      setIsLoading(false);
    }
  };

  // ── Apagar empresa ────────────────────────────────────────────────────
  const handleDeleteCompany = async () => {
    setDeleting(true);
    try {
      await companiesApi.delete();
      toast.success('Empresa apagada com sucesso!');
      queryClient.clear();
      setDeleteOpen(false);

      // Se restarem outras empresas, troca para a primeira; senão o
      // company gate assume e mostra o banner de criação.
      const { data: mine } = await companiesApi.getMine();
      if (Array.isArray(mine) && mine.length > 0) {
        await switchCompany(mine[0].id);
        window.location.reload();
      } else {
        await refreshUser();
      }
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao apagar a empresa');
    } finally {
      setDeleting(false);
    }
  };

  if (loadingProfile) {
    return (
      <div className="max-w-2xl space-y-6">
        <div className="animate-pulse space-y-4">
          <div className="h-8 w-48 bg-muted rounded" />
          <div className="h-4 w-64 bg-muted rounded" />
          <div className="h-64 bg-muted rounded-lg" />
          <div className="h-96 bg-muted rounded-lg" />
        </div>
      </div>
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-2xl space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-foreground">Empresa</h2>
        <p className="text-muted-foreground mt-1">Dados do seu estabelecimento</p>
      </div>

      {/* Banner: usuário sem empresa precisa criar uma antes de usar o app */}
      {!hasCompany && (
        <div className="flex items-start gap-3 rounded-lg border border-primary/30 bg-primary/10 p-4">
          <Info className="h-5 w-5 shrink-0 text-primary mt-0.5" />
          <div>
            <p className="text-sm font-medium text-foreground">
              Complete o cadastro da sua empresa
            </p>
            <p className="text-sm text-muted-foreground mt-0.5">
              Para liberar todas as funcionalidades do NutriGuards, cadastre
              sua empresa abaixo antes de continuar.
            </p>
          </div>
        </div>
      )}

      {/* Logo */}
      <Card>
        <CardContent className="p-4 md:p-6 flex items-center gap-4 md:gap-6">
          <div className="relative flex-shrink-0">
            {logoUrl ? (
              <img
                src={logoUrl}
                alt="Logo da empresa"
                className="w-20 h-20 rounded-2xl object-cover"
              />
            ) : (
              <div className="flex items-center justify-center w-20 h-20 rounded-2xl bg-primary/10 text-primary font-bold text-2xl">
                <Building2 className="h-10 w-10" />
              </div>
            )}
            <button
              type="button"
              onClick={handleLogoClick}
              disabled={uploadingLogo}
              className="absolute -bottom-1 -right-1 flex items-center justify-center w-8 h-8 rounded-lg bg-primary text-white shadow-lg hover:brightness-110 transition-all disabled:opacity-50"
            >
              {uploadingLogo ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Camera className="h-4 w-4" />
              )}
            </button>
            <input
              ref={logoInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleLogoChange}
            />
          </div>
          <div className="flex-1 min-w-0">
            <p className="text-sm text-muted-foreground">Logo da empresa</p>
            <p className="text-xs text-muted-foreground mt-1">
              Envie PNG, JPG, JPEG ou WEBP (até 2MB) — ou gere um logotipo a partir do nome.
            </p>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <Button
                variant="outline"
                size="sm"
                type="button"
                onClick={handleGenerateLogo}
                disabled={generatingLogo || uploadingLogo}
              >
                {generatingLogo ? (
                  <Loader2 className="h-4 w-4 mr-1.5 animate-spin" />
                ) : (
                  <Wand2 className="h-4 w-4 mr-1.5" />
                )}
                Gerar logotipo com IA
              </Button>
              {companyLogo && (
                <Button
                  variant="ghost"
                  size="sm"
                  type="button"
                  onClick={handleRemoveLogo}
                  className="text-destructive hover:text-destructive"
                >
                  <Trash2 className="h-4 w-4 mr-1.5" /> Remover
                </Button>
              )}
            </div>
            <p className="text-[11px] text-muted-foreground/80 mt-2 leading-snug">
              O gerador é procedimental (iniciais tipográficas + paleta determinada pelo nome):
              o chat de IA desta plataforma é apenas textual e não há API de geração de imagens.
              Nenhum logotipo de terceiros é imitado.
            </p>
          </div>
        </CardContent>
      </Card>

      {/* Form */}
      <Card>
        <CardHeader>
          <CardTitle>Informações da Empresa</CardTitle>
          <CardDescription>CNPJ e CEP preenchem os dados automaticamente</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input
                label="Nome / Razão Social"
                placeholder="Nome da empresa"
                icon={<Building2 className="h-4 w-4" />}
                {...register('name')}
              />
              <div className="relative">
                <Input
                  label="CNPJ *"
                  placeholder="00.000.000/0000-00"
                  name={cnpjRegister.name}
                  ref={cnpjRegister.ref}
                  onChange={(e) => {
                    e.target.value = formatCnpjInput(e.target.value);
                    cnpjRegister.onChange(e);
                  }}
                  onBlur={cnpjRegister.onBlur}
                  icon={loadingCnpj ? <Loader2 className="h-4 w-4 animate-spin" /> : <Hash className="h-4 w-4" />}
                />
                <p className="text-[10px] text-muted-foreground mt-0.5">Obrigatório — digite o CNPJ para preencher automaticamente</p>
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <Input
                label="Nome Fantasia"
                placeholder="Nome fantasia"
                icon={<Globe className="h-4 w-4" />}
                {...register('fantasyName')}
              />
              <Input
                label="Telefone"
                placeholder="(00) 00000-0000"
                icon={<Phone className="h-4 w-4" />}
                {...register('phone')}
              />
              <Input
                label="Email"
                type="email"
                placeholder="empresa@email.com"
                icon={<Mail className="h-4 w-4" />}
                {...register('email')}
              />
            </div>

            <Input
              label="Website"
              placeholder="https://..."
              icon={<Globe className="h-4 w-4" />}
              {...register('website')}
            />

            <hr className="border-border" />

            <div>
              <p className="text-sm font-medium text-foreground mb-3">Endereço</p>

              {/* CEP */}
              <div className="mb-4">
                <Input
                  label="CEP"
                  placeholder="00000-000"
                  name={zipCodeRegister.name}
                  ref={zipCodeRegister.ref}
                  onChange={(e) => {
                    e.target.value = formatCep(e.target.value);
                    zipCodeRegister.onChange(e);
                  }}
                  onBlur={(e) => {
                    zipCodeRegister.onBlur(e);
                    fetchCepData((e.target.value || '').replace(/\D/g, ''));
                  }}
                  icon={loadingCep ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
                />
                <p className="text-[10px] text-muted-foreground mt-0.5">Digite o CEP para preencher o endereço</p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
                <div className="md:col-span-3">
                  <Input label="Rua" icon={<MapPin className="h-4 w-4" />} {...register('street')} />
                </div>
                <Input label="Número" {...register('number')} />
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Input label="Bairro" {...register('neighborhood')} />
                <Input label="Cidade" {...register('city')} />
                <Input label="Estado" placeholder="UF" maxLength={2} className="uppercase" {...register('state')} />
              </div>

              <div className="mt-4">
                <Input label="Complemento" {...register('complement')} />
              </div>
            </div>

            <div className="flex justify-end pt-2">
              <Button variant="gradient" type="submit" loading={isLoading}>
                <Save className="h-4 w-4 mr-2" /> Salvar
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>

      {/* Zona de perigo — apenas quando a empresa existe */}
      {hasCompany && (
        <Card className="border-destructive/40">
          <CardHeader>
            <CardTitle className="text-destructive">Zona de perigo</CardTitle>
            <CardDescription>
              Apagar a empresa remove definitivamente todos os dados dela:
              clientes, receitas, checklists, inspeções, documentos e assinatura.
              As contas dos usuários são preservadas.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <Button
              variant="destructive"
              type="button"
              onClick={() => setDeleteOpen(true)}
            >
              <Trash2 className="h-4 w-4 mr-2" /> Apagar empresa
            </Button>
          </CardContent>
        </Card>
      )}

      {/* Confirmação de exclusão */}
      <Dialog open={deleteOpen} onOpenChange={setDeleteOpen}>
        <DialogContent className="sm:max-w-[450px]">
          <DialogHeader>
            <div className="flex items-center gap-3">
              <div className="flex items-center justify-center w-10 h-10 rounded-xl bg-destructive/10">
                <AlertTriangle className="h-5 w-5 text-destructive" />
              </div>
              <DialogTitle>Apagar empresa</DialogTitle>
            </div>
            <DialogDescription className="pt-2">
              Esta ação é <strong>irreversível</strong>. Todos os dados da empresa
              serão apagados definitivamente. Digite o nome da empresa para confirmar:
            </DialogDescription>
          </DialogHeader>
          <div className="space-y-2">
            <p className="text-sm font-medium text-foreground">{companyName}</p>
            <Input
              value={deleteName}
              onChange={(e) => setDeleteName(e.target.value)}
              placeholder="Digite o nome da empresa"
              autoFocus
            />
          </div>
          <DialogFooter className="mt-4">
            <Button
              variant="outline"
              type="button"
              onClick={() => { setDeleteOpen(false); setDeleteName(''); }}
              disabled={deleting}
            >
              Cancelar
            </Button>
            <Button
              variant="destructive"
              type="button"
              onClick={handleDeleteCompany}
              loading={deleting}
              disabled={deleteName.trim() !== companyName}
            >
              Apagar definitivamente
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}

/** Máscara de CEP: 00000-000 */
function formatCep(value: string): string {
  const raw = value.replace(/\D/g, '').slice(0, 8);
  if (raw.length > 5) return raw.slice(0, 5) + '-' + raw.slice(5);
  return raw;
}
