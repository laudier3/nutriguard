'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { motion } from 'framer-motion';
import {
  Barcode, ChefHat, Eye, Loader2, Pencil,
  Plus, Printer, Sparkles, Tag, Trash2, Weight,
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent } from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import { PageHeader } from '@/components/ui/page-header';
import { Badge } from '@/components/ui/badge';
import { Skeleton } from '@/components/ui/skeleton';
import { ErrorState } from '@/components/ui/error-state';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogDescription } from '@/components/ui/dialog';
import { ConfirmDialog } from '@/components/ui/confirm-dialog';
import { NutritionalTable, LupaAltoEm, getFrontalWarnings, isLiquidLabel } from '@/components/shared/nutritional-label';
import { useLabels, useCreateLabel, useUpdateLabel, useDeleteLabel } from '@/hooks/use-labels';
import { useRecipes } from '@/hooks/use-recipes';
import { cn, formatDate, formatCurrency } from '@/lib/utils';
import { toast } from 'sonner';

const statusConfig: Record<string, { label: string; variant: 'warning' | 'success' | 'secondary' | 'default' }> = {
  draft:     { label: 'Rascunho',  variant: 'warning' },
  generated: { label: 'Gerado',    variant: 'default' },
  published: { label: 'Publicado', variant: 'success' },
  archived:  { label: 'Arquivado', variant: 'secondary' },
};

// ingredients chegam como { list: string } (Json) — normaliza para string
function ingredientsText(label: any): string {
  const ing = label?.ingredients;
  if (!ing) return '';
  if (typeof ing === 'string') return ing;
  if (Array.isArray(ing)) return ing.map((i: any) => i.name || i).filter(Boolean).join(', ');
  return ing.list || '';
}

export default function LabelingPage() {
  const router = useRouter();
  const [showGenerate, setShowGenerate] = useState(false);
  const [selectedRecipeId, setSelectedRecipeId] = useState('');
  const [previewLabel, setPreviewLabel] = useState<any>(null);
  const [printLabel, setPrintLabel] = useState<any>(null);
  const [editLabel, setEditLabel] = useState<any>(null);
  const [deleteLabel, setDeleteLabel] = useState<any>(null);
  const [productionDate, setProductionDate] = useState('');
  const [expiryDate, setExpiryDate] = useState('');
  const [salePrice, setSalePrice] = useState('');
  const [showRecipe, setShowRecipe] = useState(true);

  const { data: labelsData, isLoading, error, refetch } = useLabels();
  const { data: recipesData, isLoading: isLoadingRecipes } = useRecipes({ limit: 50 });
  const createLabel = useCreateLabel();
  const updateLabel = useUpdateLabel();
  const deleteLabelMutation = useDeleteLabel();

  const labels = labelsData?.data || [];
  const recipes = recipesData?.data || [];
  const handleGenerate = async () => {
    const recipe = recipes.find((r: any) => r.id === selectedRecipeId);
    if (!recipe) return;
    createLabel.mutate({
      recipeId: recipe.id,
      productName: recipe.name,
      name: recipe.name,
      productionDate: productionDate || undefined,
      expiryDate: expiryDate || undefined,
      salePrice: salePrice ? parseFloat(salePrice.replace(',', '.')) : undefined,
      showRecipe,
    }, {
      onSuccess: () => {
        setShowGenerate(false);
        setSelectedRecipeId('');
        setProductionDate('');
        setExpiryDate('');
        setSalePrice('');
        setShowRecipe(true);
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
            <p>• RDC nº 727/2022 ANVISA — Complementa as regras de rotulagem nutricional</p>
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

                    {(label.salePrice != null || label.expiryDate || label.productionDate) && (
                      <div className="flex flex-wrap items-center gap-x-4 gap-y-1 mt-2 text-xs">
                        {label.salePrice != null && (
                          <span className="font-semibold text-emerald-600 dark:text-emerald-400">
                            {formatCurrency(label.salePrice)}
                          </span>
                        )}
                        {label.productionDate && (
                          <span className="text-muted-foreground">
                            Prod.: {formatDate(label.productionDate)}
                          </span>
                        )}
                        {label.expiryDate && (
                          <span className="text-muted-foreground">
                            Val.: {formatDate(label.expiryDate)}
                          </span>
                        )}
                      </div>
                    )}

                    {getFrontalWarnings(label.recipe?.nutritionalInfo, isLiquidLabel(label.netUnit)).length > 0 && (
                      <div className="flex flex-wrap gap-1.5 mt-3">
                        {getFrontalWarnings(label.recipe?.nutritionalInfo, isLiquidLabel(label.netUnit)).map((w) => (
                          <span key={w.key} className="text-[10px] font-bold px-2 py-0.5 rounded bg-white border border-black text-black">
                            ALTO EM {w.label}
                          </span>
                        ))}
                      </div>
                    )}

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
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1"
                        onClick={() => setEditLabel(label)}
                      >
                        <Pencil className="h-4 w-4 mr-1.5" /> Editar
                      </Button>
                      <Button
                        variant="outline"
                        size="sm"
                        className="flex-1"
                        onClick={() => setPrintLabel(label)}
                      >
                        <Printer className="h-4 w-4 mr-1.5" /> Imprimir
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        className="h-8 w-8 text-destructive hover:text-destructive"
                        onClick={() => setDeleteLabel(label)}
                      >
                        <Trash2 className="h-4 w-4" />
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
                      onChange={() => {
                        setSelectedRecipeId(recipe.id);
                        if (recipe.salePrice != null) setSalePrice(String(recipe.salePrice));
                      }}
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

              <div className="space-y-3 pt-2 border-t border-border">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-foreground">Data de produção</label>
                    <input
                      type="date"
                      value={productionDate}
                      onChange={(e) => setProductionDate(e.target.value)}
                      className="w-full h-10 rounded-lg border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <label className="text-sm font-medium text-foreground">Data de validade</label>
                    <input
                      type="date"
                      value={expiryDate}
                      onChange={(e) => setExpiryDate(e.target.value)}
                      className="w-full h-10 rounded-lg border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
                    />
                  </div>
                </div>
                <div className="space-y-1.5">
                  <label className="text-sm font-medium text-foreground">Preço de venda (R$)</label>
                  <Input
                    type="number"
                    step="0.01"
                    min="0"
                    placeholder="Ex: 25.90"
                    value={salePrice}
                    onChange={(e) => setSalePrice(e.target.value)}
                  />
                </div>
                <label className="flex items-center gap-2.5 text-sm text-foreground cursor-pointer">
                  <input
                    type="checkbox"
                    checked={showRecipe}
                    onChange={(e) => setShowRecipe(e.target.checked)}
                    className="h-4 w-4 rounded border-input accent-primary"
                  />
                  Mostrar a receita (ingredientes) no rótulo
                </label>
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
              {previewLabel?.salePrice != null && (
                <p className="text-lg font-extrabold text-black mt-2">
                  {formatCurrency(previewLabel.salePrice)}
                </p>
              )}
              {(previewLabel?.productionDate || previewLabel?.expiryDate) && (
                <p className="text-xs text-black/70 mt-1">
                  {previewLabel.productionDate && `Produção: ${formatDate(previewLabel.productionDate)}`}
                  {previewLabel.productionDate && previewLabel.expiryDate && ' · '}
                  {previewLabel.expiryDate && `Validade: ${formatDate(previewLabel.expiryDate)}`}
                </p>
              )}
              {previewLabel?.showRecipe && ingredientsText(previewLabel) && (
                <p className="text-xs text-black/80 mt-3 text-left">
                  <span className="font-bold">Ingredientes:</span> {ingredientsText(previewLabel)}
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
              {previewLabel?.recipe?.nutritionalInfo && (
                <div className="mt-5 space-y-3">
                  <LupaAltoEm warnings={getFrontalWarnings(previewLabel.recipe.nutritionalInfo, isLiquidLabel(previewLabel.netUnit))} />
                  <NutritionalTable
                    info={previewLabel.recipe.nutritionalInfo}
                    portionWeight={previewLabel.recipe.portionWeight}
                    netWeight={previewLabel.netWeight}
                    netUnit={previewLabel.netUnit}
                  />
                </div>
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

      {/* Edit Dialog */}
      <EditLabelDialog
        label={editLabel}
        onClose={() => setEditLabel(null)}
        onSave={(variables: any) => updateLabel.mutate(variables, { onSuccess: () => setEditLabel(null) })}
        saving={updateLabel.isPending}
      />

      {/* Print Dialog */}
      <Dialog open={!!printLabel} onOpenChange={(open) => { if (!open) setPrintLabel(null); }}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Imprimir Rótulo</DialogTitle>
            <DialogDescription>
              Use o botão abaixo para abrir a impressão do navegador.
            </DialogDescription>
          </DialogHeader>

          <div data-print-label className="rounded-xl border-2 border-foreground/80 bg-white p-6 text-center">
            <p className="text-xs font-semibold uppercase tracking-wide text-black/60">
              {printLabel?.brandName || 'Informação Nutricional'}
            </p>
            <p className="text-lg font-extrabold text-black mt-2">
              {printLabel?.productName || printLabel?.name}
            </p>
            {printLabel?.netWeight != null && (
              <p className="text-sm text-black/70 mt-1">
                Peso líquido: {printLabel.netWeight} {printLabel.netUnit || 'g'}
              </p>
            )}
            {printLabel?.salePrice != null && (
              <p className="text-lg font-extrabold text-black mt-2">
                {formatCurrency(printLabel.salePrice)}
              </p>
            )}
            {(printLabel?.productionDate || printLabel?.expiryDate) && (
              <p className="text-xs text-black/70 mt-1">
                {printLabel.productionDate && `Produção: ${formatDate(printLabel.productionDate)}`}
                {printLabel.productionDate && printLabel.expiryDate && ' · '}
                {printLabel.expiryDate && `Validade: ${formatDate(printLabel.expiryDate)}`}
              </p>
            )}
            {printLabel?.showRecipe && ingredientsText(printLabel) && (
              <p className="text-xs text-black/80 mt-3 text-left">
                <span className="font-bold">Ingredientes:</span> {ingredientsText(printLabel)}
              </p>
            )}
            {printLabel?.allergens?.length > 0 && (
              <div className="flex flex-wrap justify-center gap-1.5 mt-4">
                {printLabel.allergens.map((allergen: string) => (
                  <span key={allergen} className="text-[10px] px-2 py-0.5 rounded-full bg-amber-100 text-amber-700 font-medium">
                    {allergen}
                  </span>
                ))}
              </div>
            )}
            {printLabel?.barcode && (
              <p className="font-mono text-xs tracking-[0.3em] text-black mt-5">
                {printLabel.barcode}
              </p>
            )}
            {printLabel?.recipe?.nutritionalInfo && (
              <div className="mt-5 space-y-3">
                <LupaAltoEm warnings={getFrontalWarnings(printLabel.recipe.nutritionalInfo, isLiquidLabel(printLabel.netUnit))} />
                <NutritionalTable
                  info={printLabel.recipe.nutritionalInfo}
                  portionWeight={printLabel.recipe.portionWeight}
                  netWeight={printLabel.netWeight}
                  netUnit={printLabel.netUnit}
                />
              </div>
            )}
          </div>

          <Button
            variant="gradient"
            className="w-full mt-2 no-print"
            onClick={() => {
              // Marca o rótulo como imprimível e chama a impressão do navegador
              const area = document.querySelector('[data-print-label]');
              if (area) {
                area.classList.add('print-area');
                window.print();
                area.classList.remove('print-area');
              } else {
                window.print();
              }
            }}
          >
            <Printer className="h-4 w-4 mr-2" /> Imprimir
          </Button>
        </DialogContent>
      </Dialog>

      {/* Delete Label Confirm */}
      <ConfirmDialog
        open={!!deleteLabel}
        onOpenChange={(open) => { if (!open) setDeleteLabel(null); }}
        title="Excluir rótulo?"
        description={deleteLabel ? `"${deleteLabel.productName || deleteLabel.name}" será excluído permanentemente.` : ''}
        confirmLabel="Excluir"
        variant="destructive"
        loading={deleteLabelMutation.isPending}
        onConfirm={() => {
          deleteLabelMutation.mutate(deleteLabel.id, {
            onSuccess: () => setDeleteLabel(null),
          });
        }}
      />
    </motion.div>
  );
}

// ============================================================
// Edit Label Dialog
// ============================================================
function EditLabelDialog({ label, onClose, onSave, saving }: {
  label: any;
  onClose: () => void;
  onSave: (variables: any) => void;
  saving: boolean;
}) {
  const [form, setForm] = useState<any>(null);

  // Sincroniza o form quando o label muda
  useEffect(() => {
    if (!label) return;
    setForm({
      name: label.name || '',
      productName: label.productName || '',
      brandName: label.brandName || '',
      netWeight: label.netWeight != null ? String(label.netWeight) : '',
      netUnit: label.netUnit || 'g',
      productionDate: label.productionDate ? label.productionDate.slice(0, 10) : '',
      expiryDate: label.expiryDate ? label.expiryDate.slice(0, 10) : '',
      salePrice: label.salePrice != null ? String(label.salePrice) : '',
      barcode: label.barcode || '',
      ingredients: ingredientsText(label),
      showRecipe: label.showRecipe !== false,
    });
  }, [label]);

  if (!label || !form) return null;

  const set = (field: string, value: any) => setForm((p: any) => ({ ...p, [field]: value }));

  const handleSave = () => {
    onSave({
      id: label.id,
      name: form.name || undefined,
      productName: form.productName || undefined,
      brandName: form.brandName || undefined,
      netWeight: form.netWeight ? parseFloat(form.netWeight.replace(',', '.')) : undefined,
      netUnit: form.netUnit || undefined,
      productionDate: form.productionDate || undefined,
      expiryDate: form.expiryDate || undefined,
      salePrice: form.salePrice ? parseFloat(form.salePrice.replace(',', '.')) : undefined,
      barcode: form.barcode || undefined,
      ingredients: form.ingredients.trim() ? { list: form.ingredients.trim() } : undefined,
      showRecipe: form.showRecipe,
    });
  };

  return (
    <Dialog open={!!label} onOpenChange={(open) => { if (!open) onClose(); }}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>Editar Rótulo</DialogTitle>
          <DialogDescription>
            Atualize os dados do rótulo e salve.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-3 max-h-[60vh] overflow-y-auto pr-1">
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground">Nome do rótulo</label>
              <Input value={form.name} onChange={(e) => set('name', e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground">Produto</label>
              <Input value={form.productName} onChange={(e) => set('productName', e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground">Marca</label>
              <Input value={form.brandName} onChange={(e) => set('brandName', e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground">Código de barras</label>
              <Input value={form.barcode} onChange={(e) => set('barcode', e.target.value)} />
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground">Peso líquido</label>
              <Input type="number" step="0.01" min="0" value={form.netWeight} onChange={(e) => set('netWeight', e.target.value)} />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground">Unidade</label>
              <select
                className="w-full h-10 rounded-lg border border-input bg-background px-3 text-sm"
                value={form.netUnit}
                onChange={(e) => set('netUnit', e.target.value)}
              >
                <option value="g">g</option><option value="kg">kg</option><option value="ml">ml</option><option value="L">L</option>
              </select>
            </div>
          </div>
          <div className="grid grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground">Produção</label>
              <input
                type="date"
                value={form.productionDate}
                onChange={(e) => set('productionDate', e.target.value)}
                className="w-full h-10 rounded-lg border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground">Validade</label>
              <input
                type="date"
                value={form.expiryDate}
                onChange={(e) => set('expiryDate', e.target.value)}
                className="w-full h-10 rounded-lg border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              />
            </div>
            <div className="space-y-1.5">
              <label className="text-sm font-medium text-foreground">Preço (R$)</label>
              <Input type="number" step="0.01" min="0" value={form.salePrice} onChange={(e) => set('salePrice', e.target.value)} />
            </div>
          </div>
          <div className="space-y-1.5">
            <label className="text-sm font-medium text-foreground">Ingredientes (receita)</label>
            <textarea
              rows={3}
              value={form.ingredients}
              onChange={(e) => set('ingredients', e.target.value)}
              className="w-full rounded-lg border border-input bg-background px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-ring"
              placeholder="Ex: farinha de trigo, açúcar, ovos..."
            />
          </div>
          <label className="flex items-center gap-2.5 text-sm text-foreground cursor-pointer">
            <input
              type="checkbox"
              checked={form.showRecipe}
              onChange={(e) => set('showRecipe', e.target.checked)}
              className="h-4 w-4 rounded border-input accent-primary"
            />
            Mostrar a receita (ingredientes) no rótulo
          </label>
        </div>

        <div className="flex gap-2 pt-2">
          <Button onClick={handleSave} loading={saving} disabled={!form.productName.trim()}>
            <Loader2 className="h-4 w-4 mr-2" /> Salvar
          </Button>
          <Button variant="ghost" onClick={onClose}>Cancelar</Button>
        </div>
      </DialogContent>
    </Dialog>
  );
}
