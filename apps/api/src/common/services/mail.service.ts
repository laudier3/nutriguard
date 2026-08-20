import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '../../config/config.service';
import { Resend } from 'resend';

interface SendPasswordResetParams {
  to: string;
  name?: string | null;
  link: string;
}

/**
 * Envio de emails transacionais via Resend (API key em RESEND_API_KEY).
 * Sem chave configurada (dev), não envia nada — apenas registra o link
 * no log da API para que o fluxo possa ser testado localmente.
 */
@Injectable()
export class MailService {
  private readonly logger = new Logger(MailService.name);
  private readonly resend: Resend | null;

  constructor(private readonly config: ConfigService) {
    const apiKey = this.config.get('resendApiKey');
    this.resend = apiKey ? new Resend(apiKey) : null;
    if (!apiKey) {
      this.logger.warn(
        'RESEND_API_KEY não configurada — emails serão apenas logados (modo dev)',
      );
    }
  }

  async sendPasswordReset(params: SendPasswordResetParams): Promise<{ sent: boolean }> {
    const { to, name, link } = params;
    const safeName = this.escapeHtml(name || 'usuário');
    const subject = 'Redefinição de senha — NutriGuards';
    const html = this.passwordResetHtml(safeName, link);

    if (!this.resend) {
      this.logger.log(`[DEV] Email de recuperação para ${to}: ${link}`);
      return { sent: false };
    }

    try {
      const { error } = await this.resend.emails.send({
        from: `NutriGuards <${this.config.get('mailFrom')}>`,
        to,
        subject,
        html,
      });
      if (error) {
        this.logger.error(`Falha ao enviar email de recuperação para ${to}: ${error.message}`);
        return { sent: false };
      }
      this.logger.log(`Email de recuperação enviado para ${to}`);
      return { sent: true };
    } catch (err: any) {
      this.logger.error(`Falha ao enviar email de recuperação para ${to}: ${err?.message || err}`);
      return { sent: false };
    }
  }

  private passwordResetHtml(safeName: string, link: string): string {
    return `<!DOCTYPE html>
<html lang="pt-BR">
<body style="margin:0;padding:32px 16px;background:#f4f4f5;font-family:Arial,Helvetica,sans-serif">
  <div style="max-width:480px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid #e4e4e7">
    <div style="background:linear-gradient(135deg,#059669,#10b981);padding:24px;text-align:center">
      <span style="color:#ffffff;font-size:20px;font-weight:bold">🌿 NutriGuards</span>
    </div>
    <div style="padding:32px 24px;color:#18181b;font-size:15px;line-height:1.6">
      <p style="margin:0 0 16px">Olá, ${safeName}!</p>
      <p style="margin:0 0 16px">Recebemos uma solicitação para redefinir a senha da sua conta NutriGuards. Clique no botão abaixo para criar uma nova senha:</p>
      <p style="text-align:center;margin:32px 0">
        <a href="${link}" style="background:#059669;color:#ffffff;text-decoration:none;padding:12px 32px;border-radius:8px;font-weight:bold;display:inline-block">Redefinir senha</a>
      </p>
      <p style="margin:0 0 16px;font-size:13px;color:#71717a">O link expira em <strong>1 hora</strong>. Se você não solicitou a redefinição, ignore este email — sua senha atual continua valendo.</p>
      <p style="margin:0;font-size:13px;color:#71717a">Se o botão não funcionar, copie e cole este link no navegador:<br/>
        <a href="${link}" style="color:#059669;word-break:break-all">${link}</a>
      </p>
    </div>
  </div>
</body>
</html>`;
  }

  private escapeHtml(text: string): string {
    return text
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;')
      .replace(/'/g, '&#39;');
  }
}
