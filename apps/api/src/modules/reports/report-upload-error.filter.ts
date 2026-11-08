import { ArgumentsHost, BadRequestException, Catch, ExceptionFilter } from '@nestjs/common';
import { Response } from 'express';
import { MulterError } from 'multer';

/**
 * Traduz o erro de limite do multer (PayloadTooLargeError → 413 genérico)
 * numa resposta 400 com mensagem clara para o usuário.
 */
@Catch(MulterError)
export class ReportUploadErrorFilter implements ExceptionFilter {
  catch(exception: MulterError, host: ArgumentsHost) {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();

    let message = 'Falha no envio do arquivo.';
    if (exception.code === 'LIMIT_FILE_SIZE') {
      message = 'Arquivo muito grande: excede o limite permitido para imagens.';
    } else if (exception.code === 'LIMIT_UNEXPECTED_FILE') {
      message = 'Campo de arquivo inesperado no envio.';
    } else if (exception.code === 'LIMIT_FILE_COUNT') {
      message = 'Máximo de 10 imagens por envio.';
    }

    response
      .status(400)
      .json(new BadRequestException(message).getResponse());
  }
}
