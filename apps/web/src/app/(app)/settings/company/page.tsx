'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { useForm } from 'react-hook-form';
import { Building2, Phone, Mail, Globe, Hash, MapPin, Camera, Save } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { toast } from 'sonner';

export default function CompanySettingsPage() {
  const [isLoading, setIsLoading] = useState(false);
  const { register, handleSubmit } = useForm();

  const onSubmit = async () => {
    setIsLoading(true);
    try {
      toast.success('Dados da empresa atualizados!');
    } catch {
      toast.error('Erro ao atualizar');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-2xl space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-foreground">Empresa</h2>
        <p className="text-muted-foreground mt-1">Dados do seu estabelecimento</p>
      </div>

      <Card>
        <CardContent className="p-6 flex items-center gap-6">
          <div className="relative">
            <div className="flex items-center justify-center w-20 h-20 rounded-2xl bg-primary/10 text-primary font-bold text-2xl">
              <Building2 className="h-10 w-10" />
            </div>
            <button className="absolute -bottom-1 -right-1 flex items-center justify-center w-8 h-8 rounded-lg bg-primary text-white shadow-lg">
              <Camera className="h-4 w-4" />
            </button>
          </div>
          <div>
            <p className="text-sm text-muted-foreground">Logo da empresa</p>
            <p className="text-xs text-muted-foreground mt-1">PNG ou SVG, até 2MB</p>
          </div>
        </CardContent>
      </Card>

      <Card>
        <CardHeader>
          <CardTitle>Informações da Empresa</CardTitle>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input label="Nome da empresa" icon={<Building2 className="h-4 w-4" />} {...register('name')} />
              <Input label="CNPJ" icon={<Hash className="h-4 w-4" />} {...register('cnpj')} />
            </div>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              <Input label="Telefone" icon={<Phone className="h-4 w-4" />} {...register('phone')} />
              <Input label="Email" type="email" icon={<Mail className="h-4 w-4" />} {...register('email')} />
            </div>
            <Input label="Website" icon={<Globe className="h-4 w-4" />} {...register('website')} />

            <div className="border-t border-border pt-4">
              <p className="text-sm font-medium text-foreground mb-3">Endereço</p>
              <div className="grid grid-cols-1 md:grid-cols-4 gap-4 mb-4">
                <div className="md:col-span-3">
                  <Input label="Rua" icon={<MapPin className="h-4 w-4" />} {...register('street')} />
                </div>
                <Input label="Número" {...register('number')} />
              </div>
              <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                <Input label="Bairro" {...register('neighborhood')} />
                <Input label="Cidade" {...register('city')} />
                <Input label="Estado" {...register('state')} />
              </div>
            </div>

            <div className="flex justify-end">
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
