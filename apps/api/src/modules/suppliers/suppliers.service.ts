import { Injectable, NotFoundException, BadRequestException, Logger } from '@nestjs/common';
import { PrismaClient } from '@prisma/client';

@Injectable()
export class SuppliersService {
  private readonly logger = new Logger(SuppliersService.name);

  constructor(private readonly prisma: PrismaClient) {}

  /**
   * Consulta CNPJ na Brasil API (gratuita, sem autenticação).
   * Retorna dados padronizados para preenchimento automático do formulário.
   */
  async lookupCnpj(cnpj: string) {
    // Remove non-digit characters
    const raw = cnpj.replace(/\D/g, '');

    if (raw.length !== 14) {
      throw new BadRequestException('CNPJ deve ter 14 dígitos');
    }

    try {
      const response = await fetch(`https://brasilapi.com.br/api/cnpj/v1/${raw}`, {
        headers: { 'User-Agent': 'NutriGuards/1.0' },
      });

      if (!response.ok) {
        if (response.status === 404) {
          throw new NotFoundException('CNPJ não encontrado na base da Receita Federal');
        }
        throw new BadRequestException(`Erro ao consultar CNPJ: ${response.statusText}`);
      }

      const data = await response.json();

      // Mapeia os campos da Brasil API para nosso formato
      // Monta telefone: Brasil API pode retornar o número completo em ddd_telefone_1
      // ou separado em ddd_telefone_1 (DDD) + telefone_1 (número)
      let phone = '';
      const rawPhone = data.ddd_telefone_1 || '';
      if (rawPhone && data.telefone_1) {
        phone = `(${rawPhone}) ${data.telefone_1}`;
      } else if (rawPhone && rawPhone.length >= 10) {
        // Número completo veio em ddd_telefone_1 (ex: 2121660000 = 21 + 21660000)
        const ddd = rawPhone.slice(0, 2);
        const num = rawPhone.slice(2);
        phone = num.length === 9 ? `(${ddd}) ${num.slice(0, 5)}-${num.slice(5)}` : `(${ddd}) ${num.slice(0, 4)}-${num.slice(4)}`;
      } else if (data.ddd_fax) {
        phone = `(${data.ddd_fax}) ${data.numero_fax || ''}`;
      }

      return {
        cnpj: raw,
        name: data.razao_social || data.nome_fantasia || '',
        tradeName: data.nome_fantasia || '',
        legalName: data.razao_social || '',
        email: data.email || '',
        phone: phone.trim(),
        street: data.logradouro || '',
        number: data.numero || '',
        complement: data.complemento || '',
        neighborhood: data.bairro || '',
        city: data.municipio || '',
        state: data.uf || '',
        zipCode: data.cep || '',
        cnae: data.cnae_fiscal_descricao || '',
        status: data.situacao_cadastral === 2 ? 'Ativa' : data.descricao_situacao_cadastral || '',
        openedAt: data.data_inicio_atividade || '',
      };
    } catch (error) {
      if (error instanceof NotFoundException || error instanceof BadRequestException) {
        throw error;
      }
      this.logger.error('CNPJ lookup failed:', error);
      throw new BadRequestException('Falha ao consultar CNPJ. Tente novamente.');
    }
  }

  async findAll(companyId: string, query: any) {
    const search = query.search as string;
    const category = query.category as string;
    const status = query.status as string;
    const page = parseInt(query.page) || 1;
    const limit = parseInt(query.limit) || 20;
    const where: any = {};
    if (companyId) where.companyId = companyId;
    if (search) where.OR = [{ name: { contains: search, mode: 'insensitive' } }, { cnpj: { contains: search } }];
    if (category) where.category = category;
    if (status) where.status = status;

    const [suppliers, total] = await Promise.all([
      this.prisma.supplier.findMany({ where, include: { _count: { select: { certificates: true } } }, orderBy: { name: 'asc' }, skip: (page - 1) * limit, take: limit }),
      this.prisma.supplier.count({ where }),
    ]);
    return { data: suppliers, meta: { total, page, limit, totalPages: Math.ceil(total / limit) } };
  }

  async findById(id: string, companyId: string) {
    const supplier = await this.prisma.supplier.findFirst({ where: companyId ? { id, companyId } : { id }, include: { certificates: true, evaluations: { orderBy: { createdAt: 'desc' }, take: 5 } } });
    if (!supplier) throw new NotFoundException('Fornecedor não encontrado');
    return supplier;
  }

  async create(companyId: string, data: any) {
    return this.prisma.supplier.create({ data: { ...data, companyId } });
  }

  async update(id: string, companyId: string, data: any) {
    await this.findById(id, companyId);
    return this.prisma.supplier.update({ where: { id }, data });
  }

  async delete(id: string, companyId: string) {
    await this.findById(id, companyId);
    await this.prisma.supplier.delete({ where: { id } });
    return { message: 'Fornecedor excluído' };
  }

  async addCertificate(supplierId: string, companyId: string, data: any) {
    await this.findById(supplierId, companyId);
    return this.prisma.supplierCertificate.create({ data: { ...data, supplierId } });
  }

  async addEvaluation(supplierId: string, companyId: string, data: { score: number; notes?: string; criteria?: any }) {
    await this.findById(supplierId, companyId);
    const evaluation = await this.prisma.supplierEvaluation.create({ data: { ...data, supplierId } });
    // Update supplier rating
    const avg = await this.prisma.supplierEvaluation.aggregate({ where: { supplierId }, _avg: { score: true } });
    await this.prisma.supplier.update({ where: { id: supplierId }, data: { rating: avg._avg.score || 0 } });
    return evaluation;
  }
}
