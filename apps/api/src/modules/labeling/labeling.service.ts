import { Injectable, NotFoundException, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';
import { CreateLabelDto, UpdateLabelDto, LabelQueryDto } from './dto/labeling.dto';

@Injectable()
export class LabelingService {
  private readonly logger = new Logger(LabelingService.name);

  constructor(private readonly prisma: PrismaClient) {}

  // Helper: only include companyId filter when not null (SUPER_ADMIN sees all)
  private cw(companyId: string | null): { companyId?: string } {
    return companyId ? { companyId } : {};
  }

  // 'YYYY-MM-DD' chega como data LOCAL do usuário (não interpretar como UTC)
  private parseDateField(value?: string): Date | undefined {
    if (!value) return undefined;
    const [datePart] = value.split('T');
    const [year, month, day] = datePart.split('-').map(Number);
    return new Date(year, month - 1, day);
  }


  async findAll(companyId: string, query: LabelQueryDto) {
    const { search, status, page = 1, limit = 20 } = query;

    const where: any = {};
    if (companyId) where.companyId = companyId;

    if (search) {
      where.OR = [
        { name: { contains: search, mode: 'insensitive' } },
        { productName: { contains: search, mode: 'insensitive' } },
        { brandName: { contains: search, mode: 'insensitive' } },
      ];
    }
    if (status) where.status = status;

    const [labels, total] = await Promise.all([
      this.prisma.label.findMany({
        where,
        include: {
          recipe: { select: { id: true, name: true, portionWeight: true, nutritionalInfo: true } },
        },
        orderBy: { updatedAt: 'desc' },
        skip: (page - 1) * limit,
        take: limit,
      }),
      this.prisma.label.count({ where }),
    ]);

    return {
      data: labels,
      meta: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  }

  async findById(id: string, companyId: string) {
    const label = await this.prisma.label.findFirst({
      where: companyId ? { id, companyId } : { id },
      include: {
        recipe: { select: { id: true, name: true, portionWeight: true, nutritionalInfo: true } },
      },
    });

    if (!label) {
      throw new NotFoundException('Rótulo não encontrado');
    }

    return label;
  }

  async create(companyId: string, dto: CreateLabelDto) {
    // If recipeId is provided, fetch recipe data to auto-populate
    if (dto.recipeId) {
      const recipe = await this.prisma.recipe.findFirst({
        where: { id: dto.recipeId, ...this.cw(companyId) },
        include: { nutritionalInfo: true, ingredients: true },
      });

      if (recipe) {
        // Auto-populate from recipe if fields not provided
        const ingredients = recipe.ingredients?.map((i: any) => i.name).join(', ') || undefined;

        return this.prisma.label.create({
          data: {
            companyId,
            name: dto.name || recipe.name,
            productName: dto.productName || recipe.name,
            recipeId: dto.recipeId,
            ingredients: dto.ingredients || (ingredients ? { list: ingredients } : undefined),
            allergens: dto.allergens || [],
            warnings: dto.warnings || [],
            netWeight: dto.netWeight,
            netUnit: dto.netUnit || 'g',
            storageInstructions: dto.storageInstructions,
            preparationInstructions: dto.preparationInstructions,
            barcode: dto.barcode,
            productionDate: this.parseDateField(dto.productionDate),
            expiryDate: this.parseDateField(dto.expiryDate),
            salePrice: dto.salePrice ?? recipe.salePrice ?? undefined,
            showRecipe: dto.showRecipe ?? true,
            status: 'draft',
          },
          include: { recipe: { select: { id: true, name: true } } },
        });
      }
    }

    return this.prisma.label.create({
      data: {
        ...dto,
        companyId,
        productionDate: this.parseDateField(dto.productionDate),
        expiryDate: this.parseDateField(dto.expiryDate),
        status: 'draft',
      },
      include: { recipe: { select: { id: true, name: true } } },
    });
  }

  async update(id: string, companyId: string, dto: UpdateLabelDto) {
    await this.findById(id, companyId);

    return this.prisma.label.update({
      where: { id },
      data: {
        ...dto,
        productionDate: this.parseDateField(dto.productionDate),
        expiryDate: this.parseDateField(dto.expiryDate),
      },
      include: { recipe: { select: { id: true, name: true } } },
    });
  }

  async delete(id: string, companyId: string) {
    await this.findById(id, companyId);

    await this.prisma.label.delete({ where: { id } });
    return { message: 'Rótulo removido com sucesso' };
  }

  async publish(id: string, companyId: string) {
    await this.findById(id, companyId);

    return this.prisma.label.update({
      where: { id },
      data: { status: 'published' },
    });
  }

  async archive(id: string, companyId: string) {
    await this.findById(id, companyId);

    return this.prisma.label.update({
      where: { id },
      data: { status: 'archived' },
    });
  }

  async generateFromRecipe(companyId: string, recipeId: string) {
    const recipe = await this.prisma.recipe.findFirst({
      where: { id: recipeId, ...this.cw(companyId) },
      include: {
        nutritionalInfo: true,
        ingredients: true,
      },
    });

    if (!recipe) {
      throw new NotFoundException('Receita não encontrada');
    }

    // Build ingredients list from recipe
    const ingredientsList = recipe.ingredients
      ?.map((ri) => ri.name)
      .filter(Boolean)
      .join(', ');

    return this.prisma.label.create({
      data: {
        companyId,
        name: `Rótulo - ${recipe.name}`,
        productName: recipe.name,
        recipeId: recipe.id,
        ingredients: ingredientsList ? { list: ingredientsList } : undefined,
        allergens: [],
        warnings: [],
        netUnit: 'g',
        status: 'draft',
      },
      include: { recipe: { select: { id: true, name: true } } },
    });
  }
}
