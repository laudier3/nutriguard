'use client';

import { useState, useRef } from 'react';
import { motion } from 'framer-motion';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { User, Mail, Phone, Camera, Save, Loader2, Trash2 } from 'lucide-react';
import { useAuth } from '@/stores/auth-store';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Card, CardHeader, CardContent, CardTitle, CardDescription } from '@/components/ui/card';
import { DeleteAccountDialog } from '@/components/delete-account-dialog';
import { InstallAppButton } from '@/components/shared/install-app-button';
import { toast } from 'sonner';
import { getInitials } from '@/lib/utils';
import { useFileViewUrl } from '@/hooks/use-file-view-url';
import { uploadApi, usersApi } from '@/lib/api-services';

const profileSchema = z.object({
  name: z.string().min(2, 'Nome é obrigatório'),
  phone: z.string().optional(),
  whatsapp: z.string().optional(),
});

type ProfileForm = z.infer<typeof profileSchema>;

export default function ProfileSettingsPage() {
  const [isLoading, setIsLoading] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [deleteOpen, setDeleteOpen] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const { user, refreshUser } = useAuth();

  const { register, handleSubmit, formState: { errors } } = useForm<ProfileForm>({
    resolver: zodResolver(profileSchema),
    defaultValues: {
      name: user?.name || '',
      phone: user?.phone || '',
      whatsapp: user?.whatsapp || '',
    },
  });

  // ── Avatar upload ────────────────────────────────────────────────────
  const handleAvatarClick = () => fileInputRef.current?.click();

  const handleAvatarChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    // Validate
    if (!file.type.startsWith('image/')) {
      toast.error('Selecione uma imagem válida');
      return;
    }
    if (file.size > 5 * 1024 * 1024) {
      toast.error('A imagem deve ter no máximo 5MB');
      return;
    }

    setUploadingAvatar(true);
    try {
      const { data } = await uploadApi.uploadFile(file, 'avatars');
      // Salva apenas a chave (key), não a URL direta (objetos S3 são privados)
      await usersApi.update(user!.id, { avatar: data.key });
      await refreshUser();
      toast.success('Foto de perfil atualizada!');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao enviar imagem');
    } finally {
      setUploadingAvatar(false);
      // Reset input so same file can be re-selected
      if (fileInputRef.current) fileInputRef.current.value = '';
    }
  };

  // ── Form submit ──────────────────────────────────────────────────────
  const onSubmit = async (data: ProfileForm) => {
    setIsLoading(true);
    try {
      await usersApi.update(user!.id, {
        name: data.name,
        phone: data.phone || '',
        whatsapp: data.whatsapp || '',
      });
      await refreshUser();
      toast.success('Perfil atualizado com sucesso!');
    } catch (err: any) {
      toast.error(err?.response?.data?.message || 'Erro ao atualizar perfil');
    } finally {
      setIsLoading(false);
    }
  };

  const avatarUrl = useFileViewUrl(user?.avatar);

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-2xl mx-auto space-y-6">
      <div>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <div>
            <h2 className="text-2xl font-bold text-foreground">Perfil</h2>
            <p className="text-muted-foreground mt-1">Gerencie suas informações pessoais</p>
          </div>
          {/* Reteste 23/12 (item 2): botão de instalação nas configurações */}
          <InstallAppButton compact />
        </div>
      </div>

      {/* Avatar */}
      <Card>
        <CardContent className="p-4 md:p-6 flex flex-col sm:flex-row items-center gap-4 sm:gap-6">
          <div className="relative">
            {avatarUrl ? (
              <img
                src={avatarUrl}
                alt={user?.name || 'Avatar'}
                className="w-20 h-20 rounded-2xl object-cover"
              />
            ) : (
              <div className="flex items-center justify-center w-20 h-20 rounded-2xl gradient-brand text-white font-bold text-2xl">
                {user ? getInitials(user.name) : 'U'}
              </div>
            )}
            <button
              type="button"
              onClick={handleAvatarClick}
              disabled={uploadingAvatar}
              className="absolute -bottom-1 -right-1 flex items-center justify-center w-8 h-8 rounded-lg bg-primary text-white shadow-lg hover:brightness-110 transition-all disabled:opacity-50"
            >
              {uploadingAvatar ? (
                <Loader2 className="h-4 w-4 animate-spin" />
              ) : (
                <Camera className="h-4 w-4" />
              )}
            </button>
            <input
              ref={fileInputRef}
              type="file"
              accept="image/*"
              className="hidden"
              onChange={handleAvatarChange}
            />
          </div>
          <div className="text-center sm:text-left">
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
            <Input label="Email" type="email" icon={<Mail className="h-4 w-4" />} value={user?.email || ''} disabled />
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

      {/* Zona de perigo — exclusão definitiva da conta */}
      <Card className="border-destructive/40">
        <CardHeader>
          <CardTitle className="text-destructive">Zona de perigo</CardTitle>
          <CardDescription>
            Excluir sua conta apaga permanentemente todos os seus dados, sem
            deixar registro. Esta ação não pode ser desfeita.
          </CardDescription>
        </CardHeader>
        <CardContent className="flex justify-end">
          <Button variant="destructive" onClick={() => setDeleteOpen(true)}>
            <Trash2 className="h-4 w-4 mr-2" /> Excluir minha conta
          </Button>
        </CardContent>
      </Card>

      <DeleteAccountDialog open={deleteOpen} onOpenChange={setDeleteOpen} />
    </motion.div>
  );
}
