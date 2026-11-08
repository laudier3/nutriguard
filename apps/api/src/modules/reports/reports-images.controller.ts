import {
  Controller, Get, Post, Patch, Delete, Param,
  UseGuards, UseInterceptors, UploadedFile, UploadedFiles, UseFilters,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiBearerAuth, ApiConsumes, ApiOperation } from '@nestjs/swagger';
import { memoryStorage } from 'multer';
import { ReportsImagesService } from './reports-images.service';
import { ConfigService } from '../../config/config.service';
import { CurrentCompanyId, CurrentUser, JwtPayload } from '../../common/decorators/current-user.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';
import { CanCreate, CanRead, CanUpdate } from '../../common/decorators/permissions.decorator';
import { ReportUploadErrorFilter } from './report-upload-error.filter';

// Teto rígido do multer (buffer em memória — evita DoS). O limite efetivo,
// configurável via REPORT_IMAGE_MAX_SIZE_MB (default 10MB), é validado no
// serviço com mensagem específica; este teto só barra casos patológicos.
const MULTER_HARD_LIMIT_BYTES = 25 * 1024 * 1024;
const MAX_FILES_PER_UPLOAD = 10;

@ApiTags('Reports')
@ApiBearerAuth()
@Controller('reports')
@UseGuards(JwtAuthGuard, PermissionsGuard)
export class ReportsImagesController {
  constructor(
    private readonly reportsImages: ReportsImagesService,
    private readonly config: ConfigService,
  ) {}

  private memoryStorage() {
    return memoryStorage();
  }

  @Get(':id/images')
  @CanRead('reports')
  @ApiOperation({ summary: 'Lista as imagens do relatório (URLs assinadas)' })
  async list(@Param('id') id: string, @CurrentCompanyId() companyId: string | null) {
    return this.reportsImages.listImages(id, companyId);
  }

  @Post(':id/images')
  @CanCreate('reports')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Envia imagens (JPG/PNG/WEBP) para o relatório' })
  @UseFilters(ReportUploadErrorFilter)
  @UseInterceptors(
    FilesInterceptor('files', MAX_FILES_PER_UPLOAD, {
      storage: memoryStorage(),
      limits: { fileSize: MULTER_HARD_LIMIT_BYTES },
    }),
  )
  async upload(
    @Param('id') id: string,
    @UploadedFiles() files: Express.Multer.File[],
    @CurrentCompanyId() companyId: string | null,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.reportsImages.addImages(id, companyId, files, user);
  }

  @Patch('images/:imageId')
  @CanUpdate('reports')
  @ApiConsumes('multipart/form-data')
  @ApiOperation({ summary: 'Substitui o arquivo de uma imagem já inserida' })
  @UseFilters(ReportUploadErrorFilter)
  @UseInterceptors(
    FileInterceptor('file', {
      storage: memoryStorage(),
      limits: { fileSize: MULTER_HARD_LIMIT_BYTES },
    }),
  )
  async replace(
    @Param('imageId') imageId: string,
    @UploadedFile() file: Express.Multer.File,
    @CurrentCompanyId() companyId: string | null,
    @CurrentUser() user: JwtPayload,
  ) {
    return this.reportsImages.replaceImage(imageId, companyId, file, user);
  }

  @Delete('images/:imageId')
  @CanUpdate('reports')
  @ApiOperation({ summary: 'Remove uma imagem do relatório (exclusão segura no bucket)' })
  async remove(
    @Param('imageId') imageId: string,
    @CurrentCompanyId() companyId: string | null,
  ) {
    return this.reportsImages.removeImage(imageId, companyId);
  }
}
