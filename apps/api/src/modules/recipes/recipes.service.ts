import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class RecipesService {
  private readonly logger = new Logger(RecipesService.name);
  constructor(private readonly prisma: PrismaClient) {}

  async findAll(companyId: string, query: { search?: string; category?: string; page?: number; limit?: number }) {
    const search = query.search as string;
    const category = query.category as string;
    const page = parseInt(query.page as any) || 1;
    const limit = parseInt(query.limit as any) || 20;
    const where: any = {};
    if (companyId) where.companyId = companyId;
    if (search) where.OR = [{ name: { contains: search, mode: 'insensitive' } }];
    if (category) where.category = category;

    const [recipes, total] = await Promise.all([
      this.prisma.recipe.findMany({
        where,
        include: { _count: { select: { ingredients: true } } },
        orderBy: { updatedAt: 'desc' }, skip: (page - 1) * limit, take: limit,
      }),
      this.prisma.recipe.count({ where }),
    ]);
    return { data: recipes, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async findById(id: string, companyId: string) {
    const recipe = await this.prisma.recipe.findFirst({
      where: companyId ? { id, companyId } : { id },
      include: { ingredients: { orderBy: { order: 'asc' } }, nutritionalInfo: true },
    });
    if (!recipe) throw new NotFoundException('Receita não encontrada');
    return recipe;
  }

  async create(companyId: string, data: any) {
    return this.prisma.recipe.create({ data: { ...data, companyId }, include: { ingredients: true } });
  }

  async update(id: string, companyId: string, data: any) {
    await this.findById(id, companyId);
    return this.prisma.recipe.update({ where: { id }, data });
  }

  async delete(id: string, companyId: string) {
    await this.findById(id, companyId);
    await this.prisma.recipe.delete({ where: { id } });
    return { message: 'Receita excluída' };
  }

  // ===================================================================
  // INGREDIENTS
  // ===================================================================

  async addIngredient(recipeId: string, companyId: string, data: {
    name: string; quantity: number; unit: string; unitCost?: number; lossPercent?: number;
  }) {
    await this.findById(recipeId, companyId);
    const loss = data.lossPercent || 0;
    const totalCost = data.unitCost ? data.quantity * data.unitCost * (1 + loss / 100) : null;

    return this.prisma.recipeIngredient.create({
      data: { ...data, recipeId, totalCost },
    });
  }

  async updateIngredient(recipeId: string, ingredientId: string, companyId: string, data: any) {
    await this.findById(recipeId, companyId);
    if (data.unitCost && data.quantity) {
      const loss = data.lossPercent || 0;
      data.totalCost = data.quantity * data.unitCost * (1 + loss / 100);
    }
    return this.prisma.recipeIngredient.updateMany({ where: { id: ingredientId, recipeId }, data });
  }

  async deleteIngredient(recipeId: string, ingredientId: string, companyId: string) {
    await this.findById(recipeId, companyId);
    await this.prisma.recipeIngredient.deleteMany({ where: { id: ingredientId, recipeId } });
    return { message: 'Ingrediente removido' };
  }

  // ===================================================================
  // COST CALCULATION (CMV)
  // ===================================================================

  async calculateCost(id: string, companyId: string) {
    const recipe = await this.findById(id, companyId);
    let totalCost = 0;

    for (const ing of recipe.ingredients) {
      totalCost += ing.totalCost || (ing.quantity * (ing.unitCost || 0));
    }

    const costPerKg = recipe.yieldPercent ? (totalCost / (recipe.yieldPercent / 100)) : totalCost;
    const costPerPortion = recipe.portions ? totalCost / recipe.portions : totalCost;
    const profitMargin = recipe.salePrice && totalCost
      ? ((recipe.salePrice - (costPerPortion || totalCost)) / recipe.salePrice) * 100
      : null;

    return this.prisma.recipe.update({
      where: { id },
      data: { totalCost, costPerPortion, costPerKg, profitMargin },
    });
  }

  // ===================================================================
  // NUTRITIONAL TABLE
  // ===================================================================

  async calculateNutritional(id: string, companyId: string) {
    await this.findById(id, companyId);

    // In production: integrate with TACO/IBGE nutritional database
    // For now, return a calculated placeholder based on recipe weight
    const recipe = await this.findById(id, companyId);
    const totalWeight = recipe.ingredients.reduce((sum, ing) => sum + ing.quantity, 0);
    const per100g = totalWeight > 0 ? 100 / totalWeight : 0;

    const nutritionalInfo = {
      calories: Math.round(recipe.totalCost ? recipe.totalCost * 2.5 : 150 * (recipe.portions || 1) * per100g * 100) / 100,
      protein: Math.round(5 * (recipe.portions || 1) * per100g * 100) / 100,
      totalFat: Math.round(3 * (recipe.portions || 1) * per100g * 100) / 100,
      saturatedFat: Math.round(1 * (recipe.portions || 1) * per100g * 100) / 100,
      carbs: Math.round(20 * (recipe.portions || 1) * per100g * 100) / 100,
      fiber: Math.round(2 * (recipe.portions || 1) * per100g * 100) / 100,
      sodium: Math.round(300 * (recipe.portions || 1) * per100g),
    };

    return this.prisma.nutritionalInfo.upsert({
      where: { recipeId: id },
      create: { ...nutritionalInfo, recipeId: id, source: 'calculated' },
      update: { ...nutritionalInfo, source: 'calculated' },
    });
  }
}
