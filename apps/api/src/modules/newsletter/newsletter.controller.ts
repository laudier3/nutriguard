import { Controller, Post, Body, HttpCode, HttpStatus, UseGuards } from '@nestjs/common';
import { ApiTags, ApiOperation, ApiBearerAuth } from '@nestjs/swagger';
import { NewsletterService } from './newsletter.service';
import { CanManage } from '../../common/decorators/permissions.decorator';
import { JwtAuthGuard } from '../../common/guards/jwt-auth.guard';
import { PermissionsGuard } from '../../common/guards/permissions.guard';

@ApiTags('Newsletter')
@Controller('newsletter')
export class NewsletterController {
  constructor(private readonly svc: NewsletterService) {}

  @Post('subscribe')
  @HttpCode(HttpStatus.CREATED)
  @ApiOperation({ summary: 'Cadastrar email na newsletter (público)' })
  async subscribe(@Body() body: { email: string }) {
    return this.svc.subscribe(body?.email);
  }

  @Post('send-promotion')
  @HttpCode(HttpStatus.OK)
  @UseGuards(JwtAuthGuard, PermissionsGuard)
  @CanManage('admin') // apenas SUPER_ADMIN
  @ApiBearerAuth()
  @ApiOperation({ summary: 'Enviar promoção para todos os assinantes (admin)' })
  async sendPromotion(
    @Body() body: { subject: string; title: string; bodyText: string; buttonText?: string; buttonUrl?: string },
  ) {
    return this.svc.sendPromotion(body);
  }
}
