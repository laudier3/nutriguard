import {
  Controller, Post, Get, Delete, Param, Body, Query,
  UseGuards, UseInterceptors, UploadedFile, UploadedFiles,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiConsumes } from '@nestjs/swagger';
import { UploadService } from './upload.service';
import { PlanLimitsService } from '../../common/services/plan-limits.service';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { FREE_PLAN_FEATURES } from '../../common/constants/free-plan';
import { assertSafeObjectKey } from './upload-allowlist';
import { SignedUrlDto, UploadUrlDto } from './dto/upload-url.dto';

@ApiTags('Upload')
@ApiBearerAuth()
@Controller('upload')
@UseGuards(JwtAuthGuard)
export class UploadController {
  constructor(
    private readonly uploadService: UploadService,
    private readonly limits: PlanLimitsService,
  ) {}

  // =================================================================
  // VISUALIZAÇÃO (autenticada — auditoria A3)
  //
  // O antigo `GET /upload/view?key=` era público e assinava URL de
  // leitura para QUALQUER chave. Agora a URL assinada só é emitida para
  // o dono da chave (prefixo `{companyId}/`), com validade limitada.
  // `<img>` não envia header de auth, então o web busca a URL assinada
  // por aqui (hook useFileViewUrl) antes de renderizar.
  // =================================================================

  @Get('view-url')
  @ApiOperation({ summary: 'URL assinada de visualização de um arquivo da própria empresa' })
  async viewUrl(@Query('key') key: string, @CurrentUser() user: JwtPayload) {
    this.uploadService.assertKeyOwnedByCompany(key, user?.companyId);
    return { url: await this.uploadService.getSignedUrl(key, 3600) };
  }

  @Post('file')
  @ApiOperation({ summary: 'Upload de arquivo único' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file'))
  async uploadFile(
    @UploadedFile() file: Express.Multer.File,
    @Body('folder') folder?: string,
    @CurrentUser() user?: JwtPayload,
  ) {
    await this.checkStorageLimit(user, file?.size || 0);
    return this.uploadService.uploadFile(file, folder, user?.companyId ?? undefined);
  }

  @Post('files')
  @ApiOperation({ summary: 'Upload de múltiplos arquivos' })
  @UseInterceptors(FilesInterceptor('files', 10))
  async uploadFiles(
    @UploadedFiles() files: Express.Multer.File[],
    @Body('folder') folder?: string,
    @CurrentUser() user?: JwtPayload,
  ) {
    const totalSize = files?.reduce((sum, f) => sum + f.size, 0) || 0;
    await this.checkStorageLimit(user, totalSize);
    return this.uploadService.uploadMultiple(files, folder, user?.companyId ?? undefined);
  }

  private async checkStorageLimit(user: JwtPayload | undefined, incomingSize: number) {
    if (!user || user.role === 'SUPER_ADMIN') return;
    // Sem assinatura ativa → aplica o storage do plano Free (100MB)
    const features = user.plan?.features ?? FREE_PLAN_FEATURES;
    if (!features.storage) return;

    const limit = this.limits.parseStorageLimit(features.storage);
    if (limit === null || limit <= 0) return;

    const used = await this.limits.getStorageUsed(user.companyId!);
    if (used + incomingSize > limit) {
      const { HttpException, HttpStatus } = await import('@nestjs/common');
      const usedMB = Math.round(used / (1024 * 1024));
      const limitMB = Math.round(limit / (1024 * 1024));
      throw new HttpException(
        `Limite de armazenamento atingido (${usedMB}MB/${limitMB}MB). Faça upgrade do seu plano.`,
        HttpStatus.PAYMENT_REQUIRED,
      );
    }
  }

  @Delete('file/:key')
  @ApiOperation({ summary: 'Remover arquivo da própria empresa' })
  async deleteFile(@Param('key') key: string, @CurrentUser() user: JwtPayload) {
    this.uploadService.assertKeyOwnedByCompany(key, user?.companyId);
    return this.uploadService.deleteFile(key);
  }

  @Post('signed-url')
  @ApiOperation({ summary: 'Gerar URL assinada para download (própria empresa, máx. 1h)' })
  async getSignedUrl(@Body() body: SignedUrlDto, @CurrentUser() user: JwtPayload) {
    this.uploadService.assertKeyOwnedByCompany(body.key, user?.companyId);
    return {
      url: await this.uploadService.getSignedUrl(body.key, body.expiresIn),
    };
  }

  @Post('upload-url')
  @ApiOperation({ summary: 'Gerar URL assinada para upload direto (envie `size` em bytes para validar o limite de storage)' })
  async getUploadUrl(
    @Body() body: UploadUrlDto,
    @CurrentUser() user?: JwtPayload,
  ) {
    await this.checkStorageLimit(user, body.size || 0);

    // Prefixo `{companyId}/` aplicado NO SERVIDOR (auditoria A4): o
    // cliente nunca escolhe a chave final — o objeto gravado nasce
    // dentro do namespace da empresa do usuário.
    let key = body.key;
    assertSafeObjectKey(key);
    if (user?.companyId && !key.startsWith(`${user.companyId}/`)) {
      key = `${user.companyId}/${key}`;
    }

    return {
      url: await this.uploadService.getUploadSignedUrl(key, body.contentType),
      key,
    };
  }
}
