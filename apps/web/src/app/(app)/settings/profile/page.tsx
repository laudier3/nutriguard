'use client';

import { useState } from 'react';
import { motion } from 'framer-motion';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { User, Mail, Phone, Camera, Save } from 'lucide-react';
import { useAuth } from '@/stores/auth-store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { toast } from 'sonner';
import { getInitials } from '@/lib/utils';

const profileSchema = z.object({
  name: z.string().min(2, 'Nome é obrigatório'),
  email: z.string().email('Email inválido'),
  phone: z.string().optional(),
  whatsapp: z.string().optional(),
});

type ProfileForm = z.infer<typeof profileSchema>;

export default function ProfileSettingsPage() {
  const [isLoading, setIsLoading] = useState(false);
  const { user } = useAuth();

  const { register, handleSubmit, formState: { errors } } = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: user?.name || '',
      email: user?.email || '',
      phone: user?.phone || '',
    },
  });

  const onSubmit = async (data: ProfileForm) => {
    setIsLoading(true);
    try {
      toast.success('Perfil atualizado com sucesso!');
    } catch {
      toast.error('Erro ao atualizar perfil');
    } finally {
      setIsLoading(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-2xl mx-auto space-y-6">
      <div>
        <h2 className="text-2xl font-bold text-foreground">Perfil</h2>
        <p className="text-muted-foreground mt-1">Gerencie suas informações pessoais</p>
      </div>

      {/* Avatar */}
      <Card>
        <CardContent className="p-6 flex items-center gap-6">
          <div className="relative">
            <div className="flex items-center justify-center w-20 h-20 rounded-2xl gradient-brand text-white font-bold text-2xl">
              {user ? getInitials(user.name) : 'U'}
            </div>
            <button className="absolute -bottom-1 -right-1 flex items-center justify-center w-8 h-8 rounded-lg bg-primary text-white shadow-lg hover:brightness-110 transition-all">
              <Camera className="h-4 w-4" />
            </button>
          </div>
          <div>
            <p className="text-lg font-semibold text-foreground">{user?.name}</p>
            <p className="text-sm text-muted-foreground">{user?.email}</p>
            <p className="text-xs text-muted-foreground mt-1">Função: {user?.role}</p>
          </div>
        </CardContent>
      </Card>

      {/* Form */}
      <Card>
        <CardHeader>
          <CardTitle>Informações Pessoais</CardTitle>
          <CardDescription>Atualize seus dados de contato</CardDescription>
        </CardHeader>
        <CardContent>
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <Input label="Nome completo *" icon={<User className="h-4 w-4" />} error={errors.name?.message} {...register('name')} />
            <Input label="Email *" type="email" icon={<Mail className="h-4 w-4" />} error={errors.email?.message} {...register('email')} disabled />
            <Input label="Telefone" icon={<Phone className="h-4 w-4" />} placeholder="(00) 00000-0000" {...register('phone')} />
            <Input label="WhatsApp" icon={<Phone className="h-4 w-4" />} placeholder="(00) 00000-0000" {...register('whatsapp')} />
            <div className="flex justify-end">
              <Button variant="gradient" type="submit" loading={isLoading}>
                <Save className="h-4 w-4 mr-2" /> Salvar Alterações
              </Button>
            </div>
          </form>
        </CardContent>
      </Card>
    </motion.div>
  );
}
