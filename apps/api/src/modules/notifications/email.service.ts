import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '../../config/config.service';
import * as nodemailer from 'nodemailer';

export interface SendEmailParams {
  to: string;
  subject: string;
  html: string;
  from?: string;
  attachments?: Array<{
    filename: string;
    content?: Buffer | string;
    path?: string;
  }>;
}

@Injectable()
export class EmailService {
  private readonly logger = new Logger(EmailService.name);
  private transporter: nodemailer.Transporter | null = null;

  constructor(private readonly config: ConfigService) {
    this.initTransporter();
  }

  private initTransporter() {
    const apiKey = this.config.get('resendApiKey');

    if (!apiKey || apiKey === '') {
      this.logger.warn('Email service not configured. Emails will be logged only.');
      return;
    }

    // Using Resend via SMTP or direct API
    // For development, use Ethereal or log only
    if (this.config.get('nodeEnv') === 'development') {
      this.logger.log('Email service in development mode - emails will be logged');
      return;
    }

    this.transporter = nodemailer.createTransport({
      host: 'smtp.resend.com',
      port: 587,
      secure: false,
      auth: {
        user: 'resend',
        pass: apiKey,
      },
    });
  }

  async send(params: SendEmailParams): Promise<boolean> {
    const { to, subject, html, from, attachments } = params;
    const mailFrom = from || this.config.get('mailFrom');

    // In development, log the email
    if (this.config.get('nodeEnv') === 'development' || !this.transporter) {
      this.logger.log(`[EMAIL] To: ${to} | Subject: ${subject}`);
      this.logger.debug(`[EMAIL] Body: ${html.substring(0, 200)}...`);
      return true;
    }

    try {
      const info = await this.transporter.sendMail({
        from: mailFrom,
        to,
        subject,
        html,
        attachments,
      });

      this.logger.log(`Email sent: ${info.messageId}`);
      return true;
    } catch (error) {
      this.logger.error(`Failed to send email to ${to}:`, error);
      return false;
    }
  }

  async sendVerificationEmail(to: string, name: string, token: string): Promise<boolean> {
    const appUrl = this.config.get('appUrl');
    const verifyUrl = `${appUrl}/verify-email?token=${token}`;

    const html = `
      <!DOCTYPE html>
      <html>
      <head><meta charset="utf-8"></head>
      <body style="font-family: Arial, sans-serif; background: #f8fafc; padding: 20px;">
        <div style="max-width: 480px; margin: 0 auto; background: white; border-radius: 12px; padding: 32px; box-shadow: 0 2px 8px rgba(0,0,0,0.08);">
          <div style="text-align: center; margin-bottom: 24px;">
            <div style="display: inline-block; width: 48px; height: 48px; background: linear-gradient(135deg, #059669, #10b981); border-radius: 12px; line-height: 48px; font-size: 24px;">🛡️</div>
            <h1 style="color: #0a0a0f; margin: 16px 0 4px; font-size: 20px;">NutriGuards</h1>
          </div>
          <h2 style="color: #0a0a0f; font-size: 18px;">Verifique seu email</h2>
          <p style="color: #64748b; line-height: 1.6;">Olá ${name},<br><br>Obrigado por se cadastrar no NutriGuards! Clique no botão abaixo para verificar seu endereço de email:</p>
          <div style="text-align: center; margin: 28px 0;">
            <a href="${verifyUrl}" style="display: inline-block; background: linear-gradient(135deg, #059669, #10b981); color: white; text-decoration: none; padding: 14px 36px; border-radius: 10px; font-weight: 600;">Verificar Email</a>
          </div>
          <p style="color: #94a3b8; font-size: 13px;">Este link expira em 24 horas. Se você não criou esta conta, ignore este email.</p>
          <hr style="border: none; border-top: 1px solid #e2e8f0; margin: 24px 0;">
          <p style="color: #94a3b8; font-size: 12px; text-align: center;">NutriGuards - Segurança Alimentar Simplificada</p>
        </div>
      </body>
      </html>
    `;

    return this.send({ to, subject: 'Verifique seu email - NutriGuards', html });
  }

  async sendPasswordResetEmail(to: string, name: string, token: string): Promise<boolean> {
    const appUrl = this.config.get('appUrl');
    const resetUrl = `${appUrl}/reset-password?token=${token}`;

    const html = `
      <!DOCTYPE html>
      <html>
      <head><meta charset="utf-8"></head>
      <body style="font-family: Arial, sans-serif; background: #f8fafc; padding: 20px;">
        <div style="max-width: 480px; margin: 0 auto; background: white; border-radius: 12px; padding: 32px; box-shadow: 0 2px 8px rgba(0,0,0,0.08);">
          <div style="text-align: center; margin-bottom: 24px;">
            <h1 style="color: #0a0a0f; margin: 16px 0 4px; font-size: 20px;">NutriGuards</h1>
          </div>
          <h2 style="color: #0a0a0f; font-size: 18px;">Redefinição de Senha</h2>
          <p style="color: #64748b; line-height: 1.6;">Olá ${name},<br><br>Você solicitou a redefinição de senha. Clique no botão abaixo para criar uma nova senha:</p>
          <div style="text-align: center; margin: 28px 0;">
            <a href="${resetUrl}" style="display: inline-block; background: linear-gradient(135deg, #059669, #10b981); color: white; text-decoration: none; padding: 14px 36px; border-radius: 10px; font-weight: 600;">Redefinir Senha</a>
          </div>
          <p style="color: #94a3b8; font-size: 13px;">Este link expira em 1 hora. Se você não solicitou esta redefinição, ignore este email.</p>
        </div>
      </body>
      </html>
    `;

    return this.send({ to, subject: 'Redefinição de senha - NutriGuards', html });
  }

  async sendWelcomeEmail(to: string, name: string): Promise<boolean> {
    const appUrl = this.config.get('appUrl');

    const html = `
      <!DOCTYPE html>
      <html>
      <head><meta charset="utf-8"></head>
      <body style="font-family: Arial, sans-serif; background: #f8fafc; padding: 20px;">
        <div style="max-width: 480px; margin: 0 auto; background: white; border-radius: 12px; padding: 32px; box-shadow: 0 2px 8px rgba(0,0,0,0.08);">
          <h2 style="color: #0a0a0f;">Bem-vindo ao NutriGuards, ${name}! 🎉</h2>
          <p style="color: #64748b; line-height: 1.6;">Sua conta foi criada com sucesso. Comece agora mesmo a gerenciar suas inspeções, checklists e documentos em um só lugar.</p>
          <div style="text-align: center; margin: 28px 0;">
            <a href="${appUrl}/dashboard" style="display: inline-block; background: linear-gradient(135deg, #059669, #10b981); color: white; text-decoration: none; padding: 14px 36px; border-radius: 10px; font-weight: 600;">Acessar Dashboard</a>
          </div>
        </div>
      </body>
      </html>
    `;

    return this.send({ to, subject: 'Bem-vindo ao NutriGuards! 🎉', html });
  }

  async sendInvoiceEmail(to: string, name: string, invoiceUrl: string, amount: number): Promise<boolean> {
    const html = `
      <!DOCTYPE html>
      <html>
      <head><meta charset="utf-8"></head>
      <body style="font-family: Arial, sans-serif; background: #f8fafc; padding: 20px;">
        <div style="max-width: 480px; margin: 0 auto; background: white; border-radius: 12px; padding: 32px; box-shadow: 0 2px 8px rgba(0,0,0,0.08);">
          <h2 style="color: #0a0a0f;">Nova Fatura</h2>
          <p style="color: #64748b; line-height: 1.6;">Olá ${name},<br><br>Sua fatura no valor de <strong>R$ ${amount.toFixed(2)}</strong> está disponível.</p>
          <div style="text-align: center; margin: 28px 0;">
            <a href="${invoiceUrl}" style="display: inline-block; background: linear-gradient(135deg, #059669, #10b981); color: white; text-decoration: none; padding: 14px 36px; border-radius: 10px; font-weight: 600;">Visualizar Fatura</a>
          </div>
        </div>
      </body>
      </html>
    `;

    return this.send({ to, subject: 'Sua fatura NutriGuards', html });
  }
}
