import {
  Controller, Post, Delete, Param, Body, Query,
  UseGuards, UseInterceptors, UploadedFile, UploadedFiles,
} from '@nestjs/common';
import { FileInterceptor, FilesInterceptor } from '@nestjs/platform-express';
import { ApiTags, ApiOperation, ApiBearerAuth, ApiConsumes } from '@nestjs/swagger';
import { UploadService } from './upload.service';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';

@ApiTags('Upload')
@ApiBearerAuth()
@Controller('upload')
@UseGuards(JwtAuthGuard)
export class UploadController {
  constructor(private readonly uploadService: UploadService) {}

  @Post('file')
  @ApiOperation({ summary: 'Upload de arquivo único' })
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FileInterceptor('file'))
  async uploadFile(
    @UploadedFile() file: Express.Multer.File,
    @Body('folder') folder?: string,
  ) {
    return this.uploadService.uploadFile(file, folder);
  }

  @Post('files')
  @ApiOperation({ summary: 'Upload de múltiplos arquivos' })
  @UseInterceptors(FilesInterceptor('files', 10))
  async uploadFiles(
    @UploadedFiles() files: Express.Multer.File[],
    @Body('folder') folder?: string,
  ) {
    return this.uploadService.uploadMultiple(files, folder);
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
  @ApiOperation({ summary: 'Gerar URL assinada para upload direto' })
  async getUploadUrl(@Body() body: { key: string; contentType: string }) {
    return {
      url: await this.uploadService.getUploadSignedUrl(body.key, body.contentType),
      key: body.key,
    };
  }
}
