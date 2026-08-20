'use client';

import { useEffect } from 'react';
import { useRouter } from 'next/navigation';
import { useForm, Controller } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import {
  Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription, DialogFooter,
} from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select, SelectTrigger, SelectValue, SelectContent, SelectItem,
} from '@/components/ui/select';
import { useCreateDocument } from '@/hooks/use-documents';
import { DOCUMENT_TYPES, docTypeStyles, type DocumentType } from '@/lib/document-types';

const documentSchema = z.object({
  type: z
    .enum(DOCUMENT_TYPES as [DocumentType, ...DocumentType[]])
    .or(z.literal(''))
    .refine((v) => v !== '', { message: 'Selecione o tipo' }),
  title: z.string().min(2, 'Título deve ter pelo menos 2 caracteres'),
  description: z.string().optional(),
  category: z.string().optional(),
  validFrom: z.string().optional(), // <Input type="date"> → yyyy-mm-dd (IsDateString válido)
  validUntil: z.string().optional(),
  tags: z.string().optional(), // texto separado por vírgula; convertido no submit
});

// Tipo de INPUT do form (type pode ser '' até a validação exigir um valor)
type DocumentForm = {
  type: DocumentType | '';
  title: string;
  description: string;
  category: string;
  validFrom: string;
  validUntil: string;
  tags: string;
};

/**
 * Modal de criação de documento (apenas metadado — upload de arquivo é fase futura).
 * O tipo vem pré-selecionado da aba ativa da listagem; o erro 403 (plano sem
 * signature) redireciona para a página de planos.
 */
export function DocumentModal({
  open,
  onOpenChange,
  defaultType,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  defaultType?: DocumentType;
}) {
  const router = useRouter();
  const createDocument = useCreateDocument();

  const {
    register,
    handleSubmit,
    control,
    reset,
    formState: { errors },
  } = useForm<DocumentForm>({
    resolver: zodResolver(documentSchema),
    defaultValues: {
      type: defaultType ?? '',
      title: '',
      description: '',
      category: '',
      validFrom: '',
      validUntil: '',
      tags: '',
    },
  });

  // Re-sincroniza o tipo pré-selecionado a cada abertura
  useEffect(() => {
    if (open) {
      reset({
        type: defaultType ?? '',
        title: '',
        description: '',
        category: '',
        validFrom: '',
        validUntil: '',
        tags: '',
      });
    }
  }, [open, defaultType, reset]);

  const close = () => onOpenChange(false);

  const onSubmit = async (values: DocumentForm) => {
    try {
      await createDocument.mutateAsync({
        type: values.type,
        title: values.title,
        description: values.description || undefined,
        category: values.category || undefined,
        validFrom: values.validFrom || undefined,
        validUntil: values.validUntil || undefined,
        tags: values.tags
          ? values.tags.split(',').map((t) => t.trim()).filter(Boolean)
          : undefined,
        // status NÃO é enviado — backend aplica default 'draft'
      });
      close();
    } catch (error: any) {
      if (error?.response?.status === 403) {
        // Toast do plano já foi exibido pelo onError do useCreateDocument
        close();
        router.push('/subscriptions/plans');
      }
    }
  };

  return (
    <Dialog open={open} onOpenChange={(o) => { if (!o) close(); }}>
      <DialogContent className="sm:max-w-md max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Novo documento</DialogTitle>
          <DialogDescription>
            Cadastre um documento no acervo. O arquivo pode ser anexado
            posteriormente na página do documento.
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
          <div className="space-y-2">
            <Label htmlFor="doc-type">Tipo</Label>
            <Controller
              control={control}
              name="type"
              render={({ field }) => (
                <Select
                  value={field.value || undefined}
                  onValueChange={field.onChange}
                >
                  <SelectTrigger id="doc-type">
                    <SelectValue placeholder="Selecione o tipo" />
                  </SelectTrigger>
                  <SelectContent>
                    {DOCUMENT_TYPES.map((type) => (
                      <SelectItem key={type} value={type}>
                        {docTypeStyles[type].label}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            />
            {errors.type && (
              <p className="text-xs text-destructive">{errors.type.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="doc-title">Título</Label>
            <Input
              id="doc-title"
              placeholder="Ex.: POP - Higienização de Utensílios"
              autoFocus
              {...register('title')}
            />
            {errors.title && (
              <p className="text-xs text-destructive">{errors.title.message}</p>
            )}
          </div>

          <div className="space-y-2">
            <Label htmlFor="doc-description">Descrição</Label>
            <Input
              id="doc-description"
              placeholder="Breve descrição do documento"
              {...register('description')}
            />
          </div>

          <div className="space-y-2">
            <Label htmlFor="doc-category">Categoria</Label>
            <Input
              id="doc-category"
              placeholder="Ex.: Higienização"
              {...register('category')}
            />
          </div>

          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-2">
              <Label htmlFor="doc-valid-from">Válido a partir de</Label>
              <Input id="doc-valid-from" type="date" {...register('validFrom')} />
            </div>
            <div className="space-y-2">
              <Label htmlFor="doc-valid-until">Válido até</Label>
              <Input id="doc-valid-until" type="date" {...register('validUntil')} />
            </div>
          </div>

          <div className="space-y-2">
            <Label htmlFor="doc-tags">Tags</Label>
            <Input
              id="doc-tags"
              placeholder="Separadas por vírgula (ex.: BPF, higienizacao)"
              {...register('tags')}
            />
          </div>

          <DialogFooter>
            <Button type="button" variant="outline" onClick={close}>
              Cancelar
            </Button>
            <Button type="submit" disabled={createDocument.isPending}>
              {createDocument.isPending ? 'Criando...' : 'Criar documento'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  );
}
