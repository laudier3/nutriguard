'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Barcode, ChefHat, Eye, Loader2,
  Plus, Sparkles, Tag, Weight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { PageHeader } from '@/components/ui/page-header';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { useLabels, useCreateLabel } from '@/hooks/use-labels';
import { useRecipes } from '@/hooks/use-recipes';
import { cn, formatDate } from '@/lib/utils';
import { toast } from 'sonner';

const statusConfig: Record<string, { label: string; variant: 'warning' | 'success' | 'secondary' | 'default' }> = {
  draft:     { label: 'Rascunho',  variant: 'warning' },
  generated: { label: 'Gerado',    variant: 'default' },
  published: { label: 'Publicado', variant: 'success' },
  archived:  { label: 'Arquivado', variant: 'secondary' },
};

export default function LabelingPage() {
  const router = useRouter();
  const [showGenerate, setShowGenerate] = useState(false);
  const [selectedRecipeId, setSelectedRecipeId] = useState('');
  const [previewLabel, setPreviewLabel] = useState<any>(null);

  const { data: labelsData, isLoading, error, refetch } = useLabels();
  const { data: recipesData, isLoading: isLoadingRecipes } = useRecipes({ limit: 50 });
  const createLabel = useCreateLabel();

  const labels = labelsData?.data || [];
  const recipes = recipesData?.data || [];
  const handleGenerate = async () => {
    const recipe = recipes.find((r: any) => r.id === selectedRecipeId);
    if (!recipe) return;
    createLabel.mutate({
      recipeId: recipe.id,
      productName: recipe.name,
      name: recipe.name,
    }, {
      onSuccess: () => {
        setShowGenerate(false);
        setSelectedRecipeId('');
      },
    });
  };

  if (isLoading) {
    return (
      <div className="space-y-6">
        <PageHeader title="Rotulagem Nutricional" description="Gerencie rótulos dos seus produtos" />
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 6 }).map((_, i) => (
            <Card key={i}>
              <CardContent className="p-4 space-y-3">
                <div className="flex items-center gap-3">
                  <Skeleton variant="circular" className="w-10 h-10" />
                  <div className="flex-1 space-y-1">
                    <Skeleton variant="text" className="w-2/3" />
                    <Skeleton variant="text" className="w-1/2" />
                  </div>
                </div>
                <Skeleton variant="text" className="w-full" />
              </CardContent>
            </Card>
          ))}
        </div>
      </div>
    );
  }

  if (error && labels.length === 0) {
    return (
      <ErrorState
        title="Erro ao carregar rótulos"
        message={(error as any)?.message || 'Não foi possível carregar os rótulos.'}
        onRetry={() => refetch()}
      />
    );
  }

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-6">
      <PageHeader
        title="Rotulagem Nutricional"
        description="Gere rótulos em conformidade com a RDC 429/2020 e IN 75/2020"
      >
        <Button variant="gradient" onClick={() => setShowGenerate(true)}>
          <Plus className="h-4 w-4 mr-2" /> Novo Rótulo
        </Button>
      </PageHeader>

      {/* Labels or Recipes */}
      {labels.length === 0 && recipes.length > 0 ? (
        <>
          <Card>
            <CardContent className="p-0 divide-y divide-border">
              {recipes.map((recipe: any) => (
                <div key={recipe.id} className="flex items-center justify-between p-4 hover:bg-muted/40 transition-colors">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-amber-500/10 flex-shrink-0">
                      <ChefHat className="h-5 w-5 text-amber-500" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{recipe.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {recipe.category && `${recipe.category} • `}
                        {recipe.portions && `${recipe.portions} porções`}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 flex-shrink-0">
                    <Badge variant={recipe.nutritionalInfo ? 'success' : 'warning'}>
                      {recipe.nutritionalInfo ? 'Pronto' : 'Sem info'}
                    </Badge>
                    <Button
                      variant="outline"
                      size="sm"
                      onClick={() => {
                        setSelectedRecipeId(recipe.id);
                        setShowGenerate(true);
                      }}
                    >
                      <Sparkles className="h-3.5 w-3.5 mr-1.5" /> Gerar Rótulo
                    </Button>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => router.push(`/recipes/${recipe.id}`)}>
                      <Eye className="h-4 w-4" />
                    </Button>
                  </div>
                </div>
              ))}
            </CardContent>
          </Card>

          <div className="p-4 rounded-lg bg-primary/5 border border-primary/10 text-sm text-muted-foreground space-y-1">
            <p className="font-semibold text-foreground">Legislação Aplicável</p>
            <p>• RDC nº 429/2020 ANVISA — Rotulagem nutricional de alimentos embalados</p>
            <p>• IN nº 75/2020 ANVISA — Requisitos técnicos para declaração da tabela nutricional</p>
            <p>• RDC nº 26/2015 ANVISA — Rotulagem de alergênicos</p>
            <p>• Lei nº 10.674/2003 — Declaração de glúten (contém/não contém)</p>
          </div>
        </>
      ) : labels.length === 0 ? (
        <Card>
          <CardContent className="py-16 text-center">
            <Tag className="h-16 w-16 text-muted-foreground/30 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-foreground mb-2">Nenhum rótulo gerado</h3>
            <p className="text-muted-foreground mb-4">
              Gere um rótulo nutricional a partir de uma receita cadastrada
            </p>
            <Button variant="gradient" onClick={() => setShowGenerate(true)}>
              <Plus className="h-4 w-4 mr-2" /> Gerar Rótulo
            </Button>
          </CardContent>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {labels.map((label: any, index: number) => {
            const status = statusConfig[label.status] || statusConfig.draft;
            return (
              <motion.div
                key={label.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: index * 0.05 }}
              >
                <Card className="hover:shadow-md transition-all duration-200">
                  <CardContent className="p-4">
                    <div className="flex items-start justify-between gap-2 mb-3">
                      <div className="flex items-center gap-3 min-w-0">
                        <div className="flex items-center justify-center w-10 h-10 rounded-lg bg-primary/10 flex-shrink-0">
                          <Tag className="h-5 w-5 text-primary" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-foreground truncate">
                            {label.productName || label.name}
                          </p>
                          {label.recipe?.name && (
                            <p className="text-xs text-muted-foreground truncate">
                              Receita: {label.recipe.name}
                            </p>
                          )}
                        </div>
                      </div>
                      <Badge variant={status.variant}>{status.label}</Badge>
                    </div>

                    <div className="flex items-center gap-4 text-xs text-muted-foreground">
                      {label.netWeight != null && (
                        <span className="flex items-center gap-1">
                          <Weight className="h-3.5 w-3.5" />
                          {label.netWeight} {label.netUnit || 'g'}
                        </span>
                      )}
                      {label.barcode && (
                        <span className="flex items-center gap-1">
                          <Barcode className="h-3.5 w-3.5" /> {label.barcode}
                        </span>
                      )}
                      <span>{formatDate(label.createdAt)}</span>
                    </div>

                    {label.allergens?.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-3">
                        {label.allergens.slice(0, 3).map((allergen: string) => (
                          <span key={allergen} className="text-xs px-2 py-0.5 rounded-full bg-amber-500/10 text-amber-500">
                            {allergen}
                          </span>
                        ))}
                        {label.allergens.length > 3 && (
                          <span className="text-xs px-2 py-0.5 rounded-full bg-muted text-muted-foreground">
                            +{label.allergens.length - 3}
                          </span>
                        )}
                      </div>
                    )}

                    <div className="flex items-center gap-2 mt-4">
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1"
                        onClick={() => setPreviewLabel(label)}
                      >
                        <Eye className="h-4 w-4 mr-1.5" /> Prévia
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              </motion.div>
            );
          })}
        </div>
      )}

      {/* Generate Dialog */}
      <Dialog open={showGenerate} onOpenChange={setShowGenerate}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>Gerar Rótulo a partir de Receita</DialogTitle>
            <DialogDescription>
              Selecione uma receita para gerar automaticamente o rótulo nutricional.
            </DialogDescription>
          </DialogHeader>

          {isLoadingRecipes ? (
            <div className="flex items-center justify-center gap-2 py-12 text-muted-foreground text-sm">
              <Loader2 className="h-5 w-5 animate-spin" /> Carregando receitas...
            </div>
          ) : recipes.length === 0 ? (
            <div className="text-center py-10">
              <ChefHat className="h-12 w-12 text-muted-foreground/30 mx-auto mb-3" />
              <p className="text-sm text-muted-foreground">
                Nenhuma receita cadastrada. Cadastre uma receita para gerar o rótulo.
              </p>
            </div>
          ) : (
            <>
              <div className="space-y-2 max-h-72 overflow-y-auto pr-1">
                {recipes.map((recipe: any) => (
                  <label
                    key={recipe.id}
                    className={cn(
                      'flex items-center gap-3 p-3 rounded-xl border-2 cursor-pointer transition-all duration-200',
                      selectedRecipeId === recipe.id
                        ? 'border-primary bg-primary/5'
                        : 'border-border hover:border-primary/30',
                    )}
                  >
                    <input
                      type="radio"
                      name="recipe"
                      value={recipe.id}
                      checked={selectedRecipeId === recipe.id}
                      onChange={() => setSelectedRecipeId(recipe.id)}
                      className="sr-only"
                    />
                    <div className={cn(
                      'flex items-center justify-center w-9 h-9 rounded-lg flex-shrink-0',
                      selectedRecipeId === recipe.id
                        ? 'bg-primary text-white'
                        : 'bg-muted text-muted-foreground',
                    )}>
                      <ChefHat className="h-4 w-4" />
                    </div>
                    <div className="min-w-0">
                      <p className="text-sm font-medium text-foreground truncate">{recipe.name}</p>
                      {recipe.category && (
                        <p className="text-xs text-muted-foreground">{recipe.category}</p>
                      )}
                    </div>
                  </label>
                ))}
              </div>

              <Button
                variant="gradient"
                className="w-full mt-4"
                onClick={handleGenerate}
                loading={createLabel.isPending}
                disabled={!selectedRecipeId}
              >
                <Sparkles className="h-4 w-4 mr-2" /> Gerar Rótulo
              </Button>
            </>
          )}
        </DialogContent>
      </Dialog>

      {/* Preview Dialog */}
      <Dialog open={!!previewLabel} onOpenChange={(open) => { if (!open) setPreviewLabel(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Prévia do Rótulo</DialogTitle>
          </DialogHeader>

          {previewLabel?.previewUrl || previewLabel?.generatedImageUrl ? (
            <img
              src={previewLabel.previewUrl || previewLabel.generatedImageUrl || ''}
              alt={previewLabel?.productName}
              className="w-full rounded-xl border border-border"
            />
          ) : (
            <div className="rounded-xl border-2 border-foreground/80 bg-white p-6 text-center">
              <p className="text-xs font-semibold uppercase tracking-wide text-black/60">
                {previewLabel?.brandName || 'Informação Nutricional'}
              </p>
              <p className="text-lg font-extrabold text-black mt-2">
                {previewLabel?.productName || previewLabel?.name}
              </p>
              {previewLabel?.netWeight != null && (
                <p className="text-sm text-black/70 mt-1">
                  Peso líquido: {previewLabel.netWeight} {previewLabel.netUnit || 'g'}
                </p>
              )}
              {previewLabel?.allergens?.length > 0 && (
                <div className="flex flex-wrap justify-center gap-1.5 mt-4">
                  {previewLabel.allergens.map((allergen: string) => (
                    <span key={allergen} className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 font-medium">
                      {allergen}
                    </span>
                  ))}
                </div>
              )}
              {previewLabel?.barcode && (
                <p className="font-mono text-xs tracking-[0.3em] text-black mt-5">
                  {previewLabel.barcode}
                </p>
              )}
            </div>
          )}

          {previewLabel?.warnings?.length > 0 && (
            <p className="text-xs text-muted-foreground mt-2">
              {previewLabel.warnings.join(' ')}
            </p>
          )}
        </DialogContent>
      </Dialog>
    </motion.div>
  );
}
