import {
  Controller, Post, Get, Delete, Param, Body, Query, Res,
  UseGuards, UseInterceptors, UploadedFile, UploadedFiles,
} from '@nestjs/common';
import { Response } from 'express';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiConsumes } from '@nestjs/swagger';
import { UploadService } from './upload.service';
import { PlanLimitsService } from '../../common/services/plan-limits.service';
import { CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { Public } from '../../common/decorators/public.decorator';
import { FREE_PLAN_FEATURES } from '../../common/constants/free-plan';

@ApiTags('Upload')
@ApiBearerAuth()
@Controller('upload')
@UseGuards(JwtAuthGuard)
export class UploadController {
  constructor(
    private readonly uploadService: UploadService,
    private readonly limits: PlanLimitsService,
  ) {}

  @Public()
  @Get('view')
  @ApiOperation({ summary: 'Obter URL de visualização assinada para um arquivo (público)' })
  async viewFile(@Query('key') key: string, @Res() res: Response) {
    const url = await this.uploadService.getSignedUrl(key, 3600);
    return res.redirect(url);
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
    return this.uploadService.uploadFile(file, folder);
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
    return this.uploadService.uploadMultiple(files, folder);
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
  @ApiOperation({ summary: 'Remover arquivo' })
  async deleteFile(@Param('key') key: string) {
    return this.uploadService.deleteFile(key);
  }

  @Post('signed-url')
  @ApiOperation({ summary: 'Gerar URL assinada para download' })
  async getSignedUrl(@Body() body: { key: string; expiresIn?: number }) {
    return {
      url: await this.uploadService.getSignedUrl(body.key, body.expiresIn),
    };
  }

  @Post('upload-url')
  @ApiOperation({ summary: 'Gerar URL assinada para upload direto (envie `size` em bytes para validar o limite de storage)' })
  async getUploadUrl(
    @Body() body: { key: string; contentType: string; size?: number },
    @CurrentUser() user?: JwtPayload,
  ) {
    await this.checkStorageLimit(user, body.size || 0);
    return {
      url: await this.uploadService.getUploadSignedUrl(body.key, body.contentType),
      key: body.key,
    };
  }
}
