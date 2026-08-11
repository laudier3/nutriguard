'use client';

import { useState, useEffect, useCallback, useRef } from 'react';
import { motion } from 'framer-motion';
import { useForm } from 'react-hook-form';
import {
  Building2, Phone, Mail, Globe, Hash, MapPin,
  Camera, Save, Search, Loader2,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { toast } from 'sonner';
import { validateCnpj, formatCnpjInput, getFileViewUrl } from '@/lib/utils';
import { companiesApi, uploadApi } from '@/lib/api-services';

export default function CompanySettingsPage() {
  const [isLoading, setIsLoading] = useState(false);
  const [loadingProfile, setLoadingProfile] = useState(true);
  const [loadingCnpj, setLoadingCnpj] = useState(false);
  const [loadingCep, setLoadingCep] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [companyLogo, setCompanyLogo] = useState<string | null>(null);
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
      .catch(() => { /* no profile yet */ })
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
    if (rawCnpj && !validateCnpj(rawCnpj)) {
      toast.error('CNPJ inválido');
      return;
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
      toast.success('Dados da empresa atualizados!');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao atualizar');
    } finally {
      setIsLoading(false);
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

      {/* Logo */}
      <Card>
        <CardContent className="p-4 md:p-6 flex items-center gap-4 md:gap-6">
          <div className="relative flex-shrink-0">
            {companyLogo ? (
              <img
                src={getFileViewUrl(companyLogo)!}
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
          <div>
            <p className="text-sm text-muted-foreground">Logo da empresa</p>
            <p className="text-xs text-muted-foreground mt-1">PNG ou SVG, até 2MB</p>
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
                  label="CNPJ"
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
                <p className="text-[10px] text-muted-foreground mt-0.5">Digite o CNPJ para preencher automaticamente</p>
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
    </motion.div>
  );
}

/** Máscara de CEP: 00000-000 */
function formatCep(value: string): string {
  const raw = value.replace(/\D/g, '').slice(0, 8);
  if (raw.length > 5) return raw.slice(0, 5) + '-' + raw.slice(5);
  return raw;
}
