import { Injectable, Logger } from '@nestjs/common';
import { ConfigService } from '../../config/config.service';
import { Resend } from 'resend';

interface BaseParams {
  to: string;
  name?: string | null;
}

interface SendWelcomeParams extends BaseParams {
  verifyLink: string;
}

interface SendPasswordResetParams extends BaseParams {
  link: string;
}

interface SendPlanActivatedParams extends BaseParams {
  planName: string;
  billingCycle: string;
  companyName?: string | null;
  dashboardUrl: string;
  previousPlan?: string | null;
}

interface SendPromotionParams extends BaseParams {
  subject: string;
  title: string;
  bodyText: string;
  buttonText?: string;
  buttonUrl?: string;
}

// Cores da marca NutriGuards (tema emerald)
const BRAND = {
  primary: '#059669',
  primaryLight: '#10b981',
  gradient: 'linear-gradient(135deg,#059669,#10b981)',
  text: '#18181b',
  muted: '#71717a',
  border: '#e4e4e7',
  background: '#f4f4f5',
};

/**
 * Envio de emails transacionais e de marketing via Resend.
 * Chave lida de KEY_RESEND (fallback RESEND_API_KEY) — ver ConfigService.
 * Sem chave configurada (dev), não envia nada — apenas registra os dados
 * no log da API para que os fluxos possam ser testados localmente.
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
        'KEY_RESEND não configurada — emails serão apenas logados (modo dev)',
      );
    }
  }

  private async send(to: string, subject: string, html: string, devLog?: string): Promise<{ sent: boolean }> {
    if (!this.resend) {
      this.logger.log(`[DEV] ${devLog || `Email "${subject}"`} → ${to}`);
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
        this.logger.error(`Falha ao enviar "${subject}" para ${to}: ${error.message}`);
        return { sent: false };
      }
      this.logger.log(`Email "${subject}" enviado para ${to}`);
      return { sent: true };
    } catch (err: any) {
      this.logger.error(`Falha ao enviar "${subject}" para ${to}: ${err?.message || err}`);
      return { sent: false };
    }
  }

  // ---------------------------------------------------------------
  // Boas-vindas — envio do link único de verificação de email (24h)
  // ---------------------------------------------------------------
  async sendWelcome(params: SendWelcomeParams): Promise<{ sent: boolean }> {
    const { to, name, verifyLink } = params;
    const safeName = this.escapeHtml(name || 'usuário');
    const content = `
      ${this.greeting(safeName)}
      <p style="margin:0 0 16px">Seja bem-vindo(a) à <strong>NutriGuards</strong>! 🎉 Sua conta foi criada com sucesso e já está quase pronta para uso.</p>
      <p style="margin:0 0 16px">Para começar, confirme seu email clicando no botão abaixo. É rápido e garante a segurança da sua conta:</p>
      ${this.button(verifyLink, 'Confirmar meu email')}
      <p style="margin:0 0 16px;font-size:13px;color:${BRAND.muted}">O link expira em <strong>24 horas</strong>.</p>
      <p style="margin:0;font-size:13px;color:${BRAND.muted}">Se o botão não funcionar, copie e cole este link no navegador:<br/>
        <a href="${verifyLink}" style="color:${BRAND.primary};word-break:break-all">${verifyLink}</a>
      </p>`;
    return this.send(
      to,
      'Bem-vindo(a) à NutriGuards! Confirme seu email',
      this.layout('Boas-vindas à NutriGuards', content),
      `Boas-vindas para ${to} — link de verificação: ${verifyLink}`,
    );
  }

  // ---------------------------------------------------------------
  // Portal do cliente (item 5 dos diferenciais)
  // ---------------------------------------------------------------
  async sendPortalAccessCode(params: BaseParams & { clientName: string; code: string; portalUrl: string }): Promise<{ sent: boolean }> {
    const { to, name, clientName, code, portalUrl } = params;
    const safeName = this.escapeHtml(name || 'Cliente');
    const content = `
      ${this.greeting(safeName)}
      <p style="margin:0 0 16px">Sua consultora criou um portal para você acompanhar os relatórios de inspeção de <strong>${this.escapeHtml(clientName)}</strong>.</p>
      <p style="margin:0 0 8px">Acesse: <a href="${portalUrl}" style="color:${BRAND.primary}">${portalUrl}</a></p>
      <p style="margin:0 0 24px">Código de acesso: <strong style="font-size:22px;letter-spacing:4px">${this.escapeHtml(code)}</strong></p>`;
    return this.send(
      to,
      `Portal de acompanhamento — ${clientName}`,
      this.layout('Seu portal de acompanhamento', content),
      `Código de acesso ao portal para ${to}`,
    );
  }

  async sendPortalReportPublished(params: BaseParams & { clientName: string; portalUrl: string }): Promise<{ sent: boolean }> {
    const { to, name, clientName, portalUrl } = params;
    const safeName = this.escapeHtml(name || 'Cliente');
    const content = `
      ${this.greeting(safeName)}
      <p style="margin:0 0 24px">Um novo relatório de inspeção foi publicado no seu portal. Acesse com seu código para ver o relatório, o score de conformidade e as tarefas em aberto.</p>
      ${this.button(portalUrl, 'Abrir meu portal')}
      <p style="margin:0;font-size:13px;color:${BRAND.muted}">${this.escapeHtml(clientName)} — portal de acompanhamento NutriGuards.</p>`;
    return this.send(
      to,
      `Novo relatório publicado no seu portal — ${clientName}`,
      this.layout('Novo relatório publicado', content),
      `Relatório publicado no portal para ${to}`,
    );
  }

  // ---------------------------------------------------------------
  // Alerta de mudança de legislação (item 3 dos diferenciais)
  // ---------------------------------------------------------------
  async sendLawChangeAlert(params: BaseParams & {
    lawNumber: string;
    lawTitle: string;
    changeType: string;
    summary: string;
    effectiveDate: string | null;
    affectedClients: string[];
    lawsUrl: string;
  }): Promise<{ sent: boolean }> {
    const { to, name, lawNumber, lawTitle, changeType, summary, effectiveDate, affectedClients, lawsUrl } = params;
    const safeName = this.escapeHtml(name || 'usuária');
    const clientsList = affectedClients.length
      ? affectedClients.slice(0, 8).map((c) => `<li style="margin-bottom:4px">${this.escapeHtml(c)}</li>`).join('')
      : '<li style="margin-bottom:4px">Nenhum cliente direto — seus checklists citam esta norma.</li>';
    const content = `
      ${this.greeting(safeName)}
      <p style="margin:0 0 16px"><strong>${this.escapeHtml(changeType)}</strong>: ${this.escapeHtml(lawNumber)} — ${this.escapeHtml(lawTitle)}.</p>
      <p style="margin:0 0 16px"><strong>O que mudou:</strong> ${this.escapeHtml(summary)}</p>
      ${effectiveDate ? `<p style="margin:0 0 16px"><strong>Vale a partir de:</strong> ${this.escapeHtml(effectiveDate)}</p>` : ''}
      <p style="margin:0 0 8px"><strong>Seus clientes afetados (${affectedClients.length}):</strong></p>
      <ul style="margin:0 0 16px;padding-left:20px;color:${BRAND.text}">${clientsList}</ul>
      ${this.button(lawsUrl, 'Ver clientes afetados e criar tarefa de adequação')}
      <p style="margin:0;font-size:13px;color:${BRAND.muted}">NutriGuards — alertas automáticos de legislação.</p>`;
    return this.send(
      to,
      `⚠ ${changeType}: ${lawNumber} — ${affectedClients.length} cliente(s) afetado(s)`,
      this.layout('Mudança de legislação', content),
      `Alerta de legislação ${lawNumber} para ${to}`,
    );
  }

  // ---------------------------------------------------------------
  // Lembrete de tarefa de adequação (plano de ação) — item 4
  // ---------------------------------------------------------------
  async sendActionPlanReminder(params: BaseParams & { clientName: string; description: string; deadlineLabel: string; inspectionUrl: string }): Promise<{ sent: boolean }> {
    const { to, name, clientName, description, deadlineLabel, inspectionUrl } = params;
    const safeName = this.escapeHtml(name || 'usuária');
    const content = `
      ${this.greeting(safeName)}
      <p style="margin:0 0 16px">A tarefa de adequação abaixo do cliente <strong>${this.escapeHtml(clientName)}</strong> vence em <strong>${this.escapeHtml(deadlineLabel)}</strong>:</p>
      <p style="margin:0 0 24px;padding:12px;background:#fafafa;border-left:4px solid ${BRAND.primary};border-radius:8px">${this.escapeHtml(description)}</p>
      ${this.button(inspectionUrl, 'Abrir a inspeção')}`;
    return this.send(
      to,
      `Tarefa de adequação vence em breve: ${description.slice(0, 60)}`,
      this.layout('Tarefa de adequação vence em breve', content),
      `Lembrete de tarefa para ${to}`,
    );
  }

  // ---------------------------------------------------------------
  // Trial de 14 dias — dia 7 (metade do teste)
  // ---------------------------------------------------------------
  async sendTrialDay7(params: BaseParams & { dashboardUrl: string; daysLeft: number }): Promise<{ sent: boolean }> {
    const { to, name, dashboardUrl, daysLeft } = params;
    const safeName = this.escapeHtml(name || 'usuária');
    const content = `
      ${this.greeting(safeName)}
      <p style="margin:0 0 16px">Você está na <strong>metade do seu teste grátis de 14 dias</strong> da NutriGuards — faltam ${daysLeft} dias. 🚀</p>
      <p style="margin:0 0 16px"><strong>Já fez sua primeira inspeção?</strong> Em poucos minutos você consegue:</p>
      <ol style="margin:0 0 16px;padding-left:20px;color:${BRAND.text}">
        <li style="margin-bottom:8px">cadastrar um cliente (ou usar o cliente de exemplo);</li>
        <li style="margin-bottom:8px">aplicar o checklist <strong>RDC 216 já pronto</strong> (incluído na sua conta);</li>
        <li style="margin-bottom:8px">baixar o <strong>relatório em PDF com assinatura e QR Code</strong> de validação.</li>
      </ol>
      ${this.button(dashboardUrl, 'Fazer minha primeira inspeção')}
      <p style="margin:0;font-size:13px;color:${BRAND.muted}">Se tiver qualquer dúvida, é só responder este e-mail.</p>`;
    return this.send(
      to,
      'Teste grátis NutriGuards: já fez sua primeira inspeção?',
      this.layout('Sua primeira inspeção', content),
      `Trial dia 7 para ${to}`,
    );
  }

  // ---------------------------------------------------------------
  // Trial de 14 dias — 3 dias antes do fim
  // ---------------------------------------------------------------
  async sendTrialThreeDaysLeft(params: BaseParams & { plansUrl: string; daysLeft: number }): Promise<{ sent: boolean }> {
    const { to, name, plansUrl, daysLeft } = params;
    const safeName = this.escapeHtml(name || 'usuária');
    const content = `
      ${this.greeting(safeName)}
      <p style="margin:0 0 16px">Seu <strong>teste grátis da NutriGuards termina em ${daysLeft} dia${daysLeft === 1 ? '' : 's'}</strong>. 🔔</p>
      <p style="margin:0 0 16px">Você continuará com acesso de leitura aos seus dados, mas para continuar criando inspeções e relatórios, escolha um plano:</p>
      ${this.button(plansUrl, 'Ver planos e assinar')}
      <p style="margin:0 0 16px;font-size:13px;color:${BRAND.muted}">Não haverá cobrança automática — você só paga se assinar.</p>`;
    return this.send(
      to,
      `Seu teste grátis NutriGuards termina em ${daysLeft} dia${daysLeft === 1 ? '' : 's'}`,
      this.layout('Seu teste está acabando', content),
      `Trial ${daysLeft} dias restantes para ${to}`,
    );
  }

  // ---------------------------------------------------------------
  // Trial de 14 dias — último dia ("seu teste termina hoje")
  // ---------------------------------------------------------------
  async sendTrialLastDay(params: BaseParams & { plansUrl: string }): Promise<{ sent: boolean }> {
    const { to, name, plansUrl } = params;
    const safeName = this.escapeHtml(name || 'usuária');
    const content = `
      ${this.greeting(safeName)}
      <p style="margin:0 0 16px">Hoje é o <strong>último dia do seu teste grátis da NutriGuards</strong>. ⏳</p>
      <p style="margin:0 0 16px">Seus dados continuam disponíveis para leitura e exportação. Para continuar criando inspeções e relatórios, escolha um plano:</p>
      ${this.button(plansUrl, 'Assinar agora')}
      <p style="margin:0;font-size:13px;color:${BRAND.muted}">Não haverá cobrança automática — você só paga se assinar.</p>`;
    return this.send(
      to,
      'Último dia do seu teste grátis NutriGuards',
      this.layout('Último dia do teste', content),
      `Último dia de trial para ${to}`,
    );
  }

  // ---------------------------------------------------------------
  // Trial sem cartão — dia 3 ("já fez sua primeira inspeção?") [legado 7 dias]
  // ---------------------------------------------------------------
  async sendTrialDay3(params: BaseParams & { dashboardUrl: string; daysLeft: number }): Promise<{ sent: boolean }> {
    const { to, name, dashboardUrl, daysLeft } = params;
    const safeName = this.escapeHtml(name || 'usuário');
    const content = `
      ${this.greeting(safeName)}
      <p style="margin:0 0 16px">Você está no meio do seu <strong>teste grátis de 7 dias</strong> da NutriGuards — faltam ${daysLeft} dias. 🚀</p>
      <p style="margin:0 0 16px"><strong>Já fez sua primeira inspeção?</strong> Em poucos minutos você consegue:</p>
      <ol style="margin:0 0 16px;padding-left:20px;color:${BRAND.text}">
        <li style="margin-bottom:8px">cadastrar um cliente;</li>
        <li style="margin-bottom:8px">aplicar o checklist <strong>RDC 216 já pronto</strong> (incluído na sua conta);</li>
        <li style="margin-bottom:8px">baixar o <strong>relatório em PDF com assinatura e QR Code</strong> de validação.</li>
      </ol>
      ${this.button(dashboardUrl, 'Fazer minha primeira inspeção')}
      <p style="margin:0;font-size:13px;color:${BRAND.muted}">Se tiver qualquer dúvida, é só responder este e-mail.</p>`;
    return this.send(
      to,
      'Teste grátis NutriGuards: já fez sua primeira inspeção?',
      this.layout('Sua primeira inspeção', content),
      `Trial dia 3 para ${to}`,
    );
  }

  // ---------------------------------------------------------------
  // Trial sem cartão — dia 6 ("seu teste termina amanhã")
  // ---------------------------------------------------------------
  async sendTrialDay6(params: BaseParams & { plansUrl: string }): Promise<{ sent: boolean }> {
    const { to, name, plansUrl } = params;
    const safeName = this.escapeHtml(name || 'usuário');
    const content = `
      ${this.greeting(safeName)}
      <p style="margin:0 0 16px">Seu <strong>teste grátis da NutriGuards termina amanhã</strong>. 🔔</p>
      <p style="margin:0 0 16px">Você continuará com acesso de leitura aos seus dados, mas para continuar criando inspeções e relatórios, escolha um plano:</p>
      ${this.button(plansUrl, 'Ver planos e assinar')}
      <p style="margin:0 0 16px;font-size:13px;color:${BRAND.muted}">Não haverá cobrança automática — você só paga se assinar.</p>
      <p style="margin:0;font-size:13px;color:${BRAND.muted}">Dúvidas? Responda este e-mail.</p>`;
    return this.send(
      to,
      'Seu teste grátis NutriGuards termina amanhã',
      this.layout('Seu teste termina amanhã', content),
      `Trial dia 6 para ${to}`,
    );
  }

  // ---------------------------------------------------------------
  // Fim do trial sem assinatura — convite para assinar
  // ---------------------------------------------------------------
  async sendTrialEnded(params: BaseParams & { plansUrl: string }): Promise<{ sent: boolean }> {
    const { to, name, plansUrl } = params;
    const safeName = this.escapeHtml(name || 'usuário');
    const content = `
      ${this.greeting(safeName)}
      <p style="margin:0 0 16px">Seu <strong>teste grátis da NutriGuards terminou</strong>.</p>
      <p style="margin:0 0 16px">Seus dados continuam disponíveis para leitura e exportação. Para voltar a criar inspeções e gerar relatórios, escolha um plano:</p>
      ${this.button(plansUrl, 'Assinar agora')}
      <p style="margin:0;font-size:13px;color:${BRAND.muted}">Não haverá cobrança automática — você só paga se assinar.</p>`;
    return this.send(
      to,
      'Seu teste grátis NutriGuards terminou — assine para continuar',
      this.layout('Seu teste terminou', content),
      `Fim de trial para ${to}`,
    );
  }

  // ---------------------------------------------------------------
  // Convite de equipe — link único para aceitar o convite (assento extra)
  // ---------------------------------------------------------------
  async sendTeamInvite(params: {
    to: string;
    name?: string | null;
    companyName?: string | null;
    inviteLink: string;
  }): Promise<{ sent: boolean }> {
    const { to, name, companyName, inviteLink } = params;
    const safeName = this.escapeHtml(name || 'usuário');
    const safeCompany = this.escapeHtml(companyName || 'uma empresa');
    const content = `
      ${this.greeting(safeName)}
      <p style="margin:0 0 16px">Você foi convidado(a) para fazer parte da equipe de <strong>${safeCompany}</strong> na <strong>NutriGuards</strong>.</p>
      <p style="margin:0 0 16px">Clique no botão abaixo para criar sua senha e acessar a conta:</p>
      ${this.button(inviteLink, 'Aceitar convite')}
      <p style="margin:0 0 16px;font-size:13px;color:${BRAND.muted}">Este convite é pessoal e intransferível. Se você não esperava este convite, pode ignorar este email com segurança.</p>
      <p style="margin:0;font-size:13px;color:${BRAND.muted}">Se o botão não funcionar, copie e cole este link no navegador:<br/>
        <a href="${inviteLink}" style="color:${BRAND.primary};word-break:break-all">${inviteLink}</a>
      </p>`;
    return this.send(
      to,
      `Convite para a equipe — ${companyName || 'NutriGuards'}`,
      this.layout('Convite de equipe', content),
      `Convite de equipe para ${to}: ${inviteLink}`,
    );
  }

  // ---------------------------------------------------------------
  // Acesso ao portal do paciente — nunca envia senha por email; o
  // paciente define a própria senha pelo fluxo de recuperação
  // ---------------------------------------------------------------
  async sendPortalAccess(params: {
    to: string;
    name?: string | null;
    email: string;
    portalUrl: string;
  }): Promise<{ sent: boolean }> {
    const { to, name, email, portalUrl } = params;
    const safeName = this.escapeHtml(name || 'paciente');
    const content = `
      ${this.greeting(safeName)}
      <p style="margin:0 0 16px">Seu acesso ao <strong>portal do paciente</strong> da NutriGuards foi criado pelo seu nutricionista.</p>
      <p style="margin:0 0 16px">Use o email <strong>${this.escapeHtml(email)}</strong> para entrar. Na primeira vez, defina sua senha pelo botão abaixo:</p>
      ${this.button(portalUrl, 'Acessar o portal')}
      <p style="margin:0 0 16px;font-size:13px;color:${BRAND.muted}">Por segurança, nenhuma senha é enviada por email. Se o botão não funcionar, copie e cole este link no navegador:<br/>
        <a href="${portalUrl}" style="color:${BRAND.primary};word-break:break-all">${portalUrl}</a>
      </p>`;
    return this.send(
      to,
      'Seu acesso ao portal do paciente — NutriGuards',
      this.layout('Portal do paciente', content),
      `Acesso ao portal criado para ${to}`,
    );
  }

  // ---------------------------------------------------------------
  // Convite do portal do paciente — link com token para o paciente
  // criar a própria senha (nunca convite de equipe; validade limitada)
  // ---------------------------------------------------------------
  async sendPortalInvite(params: {
    to: string;
    name?: string | null;
    email: string;
    inviteLink: string;
    validDays: number;
  }): Promise<{ sent: boolean }> {
    const { to, name, email, inviteLink, validDays } = params;
    const safeName = this.escapeHtml(name || 'paciente');
    const content = `
      ${this.greeting(safeName)}
      <p style="margin:0 0 16px">Sua nutricionista convidou você para acompanhar seu progresso pelo <strong>portal do paciente</strong> da NutriGuards.</p>
      <p style="margin:0 0 16px">Clique no botão abaixo para <strong>criar sua própria senha</strong> e entrar no portal:</p>
      ${this.button(inviteLink, 'Criar minha senha e entrar')}
      <p style="margin:0 0 16px;font-size:13px;color:${BRAND.muted}">Este convite é pessoal e vale por <strong>${validDays} dias</strong>. Depois de criar a senha, entre com o email <strong>${this.escapeHtml(email)}</strong> no portal da NutriGuards.</p>
      <p style="margin:0;font-size:13px;color:${BRAND.muted}">Se o botão não funcionar, copie e cole este link no navegador:<br/>
        <a href="${inviteLink}" style="color:${BRAND.primary};word-break:break-all">${inviteLink}</a>
      </p>`;
    return this.send(
      to,
      'Convite para o portal do paciente — NutriGuards',
      this.layout('Portal do paciente', content),
      `Convite do portal enviado para ${to}: ${inviteLink}`,
    );
  }

  // ---------------------------------------------------------------
  // Recuperação de senha — link único válido por 1 hora
  // ---------------------------------------------------------------
  async sendPasswordReset(params: SendPasswordResetParams): Promise<{ sent: boolean }> {
    const { to, name, link } = params;
    const safeName = this.escapeHtml(name || 'usuário');
    const content = `
      ${this.greeting(safeName)}
      <p style="margin:0 0 16px">Recebemos uma solicitação para redefinir a senha da sua conta NutriGuards. Clique no botão abaixo para criar uma nova senha:</p>
      ${this.button(link, 'Redefinir senha')}
      <p style="margin:0 0 16px;font-size:13px;color:${BRAND.muted}">O link é único e expira em <strong>1 hora</strong>. Se você não solicitou a redefinição, ignore este email — sua senha atual continua valendo.</p>
      <p style="margin:0;font-size:13px;color:${BRAND.muted}">Se o botão não funcionar, copie e cole este link no navegador:<br/>
        <a href="${link}" style="color:${BRAND.primary};word-break:break-all">${link}</a>
      </p>`;
    return this.send(
      to,
      'Redefinição de senha — NutriGuards',
      this.layout('Redefinição de senha', content),
      `Recuperação de senha para ${to}: ${link}`,
    );
  }

  // ---------------------------------------------------------------
  // Confirmação de alteração de senha (medida de segurança)
  // ---------------------------------------------------------------
  async sendPasswordChanged(params: BaseParams): Promise<{ sent: boolean }> {
    const { to, name } = params;
    const safeName = this.escapeHtml(name || 'usuário');
    const content = `
      ${this.greeting(safeName)}
      <p style="margin:0 0 16px">A senha da sua conta NutriGuards foi <strong>alterada com sucesso</strong>.</p>
      <p style="margin:0 0 16px">Se você não fez essa alteração, entre em contato com nosso suporte imediatamente ou use a opção &ldquo;Esqueci minha senha&rdquo; para redefini-la.</p>
      ${this.infoBox('Por segurança, todas as suas sessões ativas foram encerradas.')}`;
    return this.send(
      to,
      'Sua senha foi alterada — NutriGuards',
      this.layout('Senha alterada', content),
      `Aviso de alteração de senha para ${to}`,
    );
  }

  // ---------------------------------------------------------------
  // Confirmação de plano (ativação ou upgrade)
  // ---------------------------------------------------------------
  async sendPlanActivated(params: SendPlanActivatedParams): Promise<{ sent: boolean }> {
    const { to, name, planName, billingCycle, companyName, dashboardUrl, previousPlan } = params;
    const safeName = this.escapeHtml(name || 'usuário');
    const isUpgrade = !!previousPlan;
    const cycleLabel = billingCycle === 'MONTHLY' ? 'mensal' : billingCycle === 'YEARLY' ? 'anual' : billingCycle.toLowerCase();

    const content = `
      ${this.greeting(safeName)}
      <p style="margin:0 0 16px">
        ${isUpgrade
          ? `Seu plano foi atualizado de <strong>${this.escapeHtml(previousPlan!)}</strong> para <strong>${this.escapeHtml(planName)}</strong> com sucesso! 🚀`
          : `Parabéns! Seu plano <strong>${this.escapeHtml(planName)}</strong> foi ativado com sucesso! 🎉`}
      </p>
      ${this.summaryBox([
        ['Plano', this.escapeHtml(planName)],
        ['Cobrança', cycleLabel],
        ...(companyName ? ([['Empresa', this.escapeHtml(companyName)]] as [string, string][]) : []),
      ])}
      <p style="margin:0 0 16px">Todos os recursos do seu plano já estão liberados para uso imediato.</p>
      ${this.button(dashboardUrl, 'Ir para o painel')}`;
    return this.send(
      to,
      isUpgrade ? 'Plano atualizado — NutriGuards' : 'Plano ativado — NutriGuards',
      this.layout(isUpgrade ? 'Plano atualizado' : 'Plano ativado', content),
      `Confirmação de plano para ${to} (${planName}${isUpgrade ? `, anterior: ${previousPlan}` : ''})`,
    );
  }

  // ---------------------------------------------------------------
  // Promoções / newsletter — envio em massa para assinantes
  // ---------------------------------------------------------------
  async sendPromotion(params: SendPromotionParams): Promise<{ sent: boolean }> {
    const { to, name, subject, title, bodyText, buttonText, buttonUrl } = params;
    const safeName = this.escapeHtml(name || 'assinante');
    const content = `
      ${this.greeting(safeName)}
      <p style="margin:0 0 16px;font-size:17px;font-weight:bold;color:${BRAND.primary}">${this.escapeHtml(title)}</p>
      <p style="margin:0 0 16px;white-space:pre-line">${this.nl2br(this.escapeHtml(bodyText))}</p>
      ${buttonText && buttonUrl ? this.button(buttonUrl, this.escapeHtml(buttonText)) : ''}`;
    return this.send(
      to,
      subject,
      this.layout('Novidade NutriGuards', content),
      `Promoção para ${to} — "${subject}"`,
    );
  }

  // ---------------------------------------------------------------
  // Notificações transacionais de cobrança (pagamentos, faturas,
  // vencimentos, atrasos). Um único template flexível mantém a
  // identidade da marca para todos os eventos de billing.
  // ---------------------------------------------------------------
  async sendBillingNotification(params: {
    to: string;
    name?: string | null;
    subject: string;
    heroTitle: string;
    paragraphs: string[];
    rows?: [string, string][];
    alertText?: string;
    alertDanger?: string;
    buttonUrl?: string;
    buttonLabel?: string;
  }): Promise<{ sent: boolean }> {
    const { to, name, subject, heroTitle, paragraphs, rows, alertText, alertDanger, buttonUrl, buttonLabel } = params;
    const safeName = this.escapeHtml(name || 'usuário');
    const content = `
      ${this.greeting(safeName)}
      ${alertText ? this.infoBox(alertText) : ''}
      ${alertDanger ? this.dangerBox(alertDanger) : ''}
      ${paragraphs.map((p) => `<p style="margin:0 0 16px">${p}</p>`).join('')}
      ${rows?.length ? this.summaryBox(rows) : ''}
      ${buttonUrl && buttonLabel ? this.button(buttonUrl, this.escapeHtml(buttonLabel)) : ''}`;
    return this.send(
      to,
      subject,
      this.layout(heroTitle, content),
      `Email transacional "${subject}" para ${to}`,
    );
  }

  // ---------------------------------------------------------------
  // Lead do plano ENTERPRISE — aviso interno para quem atende as
  // contratações sob medida (super admins ou ENTERPRISE_LEAD_EMAIL)
  // ---------------------------------------------------------------
  async sendEnterpriseLead(params: {
    to: string;
    lead: {
      name: string;
      email: string;
      companyName?: string | null;
      whatsapp?: string | null;
      message?: string | null;
      source: string;
    };
  }): Promise<{ sent: boolean }> {
    const { to, lead } = params;
    const sourceLabel =
      lead.source === 'checkout'
        ? 'Checkout (acesso direto ao plano)'
        : lead.source === 'settings'
          ? 'Configurações > Assinatura'
          : 'Página de planos';
    const rows: [string, string][] = [
      ['Nome', this.escapeHtml(lead.name)],
      ['Email', this.escapeHtml(lead.email)],
      ...(lead.companyName ? ([['Empresa', this.escapeHtml(lead.companyName)]] as [string, string][]) : []),
      ...(lead.whatsapp ? ([['WhatsApp', this.escapeHtml(lead.whatsapp)]] as [string, string][]) : []),
      ['Origem', sourceLabel],
    ];
    const message = lead.message
      ? `<p style="margin:0 0 16px;white-space:pre-line">${this.nl2br(this.escapeHtml(lead.message))}</p>`
      : '';
    const content = `
      <p style="margin:0 0 16px">Nova solicitação do plano <strong>ENTERPRISE</strong> (contratação sob medida).</p>
      ${this.summaryBox(rows)}
      ${message}`;
    return this.send(
      to,
      `Nova solicitação ENTERPRISE — ${lead.name}`,
      this.layout('Solicitação ENTERPRISE', content),
      `Lead ENTERPRISE de ${lead.email} para ${to}`,
    );
  }

  // ---------------------------------------------------------------
  // Convite de afiliado — email profissional com imagem da marca e
  // detalhes da plataforma (mailto não carrega imagem nem formatação)
  // ---------------------------------------------------------------
  async sendAffiliateInvite(params: {
    to: string;
    inviterName: string;
    link: string;
    message?: string | null;
    imageUrl: string;
  }): Promise<{ sent: boolean }> {
    const { to, inviterName, link, message, imageUrl } = params;
    const safeInviter = this.escapeHtml(inviterName || 'um amigo');
    const safeSubject = inviterName || 'Um amigo';
    const personal = message?.trim()
      ? `<div style="background:#f4f4f5;border-left:4px solid ${BRAND.primary};border-radius:8px;padding:12px 16px;margin:0 0 16px">
          <p style="margin:0 0 4px;font-size:12px;color:${BRAND.muted};font-weight:bold">Mensagem de ${safeInviter}:</p>
          <p style="margin:0;font-size:14px;font-style:italic">${this.nl2br(this.escapeHtml(message.trim()))}</p>
        </div>`
      : '';
    const content = `
      <p style="margin:0 0 16px">Olá! <strong>${safeInviter}</strong> te convidou para conhecer a <strong>NutriGuards</strong> 🌿</p>
      <img src="${imageUrl}" alt="NutriGuards — Gestão de Segurança Alimentar" style="width:100%;height:auto;display:block;border-radius:8px;margin:0 0 20px"/>
      ${personal}
      <p style="margin:0 0 16px">A NutriGuards é a plataforma completa de <strong>gestão de segurança de alimentos</strong>: inspeções sanitárias, checklists, documentos (POP/BPF/HACCP), rotulagem nutricional e muito mais — tudo em um só lugar.</p>
      ${this.summaryBox([
        ['Inspeções', 'Checklists prontos e relatórios em PDF'],
        ['Documentos', 'POP, BPF, HACCP e rotulagem'],
        ['Comece grátis', 'Teste sem custo e sem cartão'],
      ])}
      ${this.button(link, 'Conhecer a NutriGuards')}
      <p style="margin:0;font-size:13px;color:${BRAND.muted}">Se o botão não funcionar, copie e cole este link no navegador:<br/>
        <a href="${link}" style="color:${BRAND.primary};word-break:break-all">${link}</a>
      </p>`;
    return this.send(
      to,
      `${safeSubject} te convidou para a NutriGuards`,
      this.layout('Convite especial', content),
      `Convite de afiliado de ${safeSubject} para ${to}: ${link}`,
    );
  }

  private dangerBox(text: string): string {
    return `<div style="background:#fef2f2;border:1px solid #fecaca;border-left:4px solid #dc2626;border-radius:8px;padding:12px 16px;margin:0 0 16px;font-size:13px;color:${BRAND.text}">${text}</div>`;
  }

  // ---------------------------------------------------------------
  // Layout compartilhado (tema NutriGuards)
  // ---------------------------------------------------------------
  private layout(heroTitle: string, content: string): string {
    return `<!DOCTYPE html>
<html lang="pt-BR">
<body style="margin:0;padding:32px 16px;background:${BRAND.background};font-family:Arial,Helvetica,sans-serif">
  <div style="max-width:520px;margin:0 auto;background:#ffffff;border-radius:12px;overflow:hidden;border:1px solid ${BRAND.border}">
    <div style="background:${BRAND.gradient};padding:28px 24px;text-align:center">
      <span style="color:#ffffff;font-size:22px;font-weight:bold;letter-spacing:0.5px">🌿 NutriGuards</span>
      <div style="color:#d1fae5;font-size:13px;margin-top:6px">${this.escapeHtml(heroTitle)}</div>
    </div>
    <div style="padding:32px 24px;color:${BRAND.text};font-size:15px;line-height:1.6">
      ${content}
    </div>
    <div style="background:#fafafa;border-top:1px solid ${BRAND.border};padding:20px 24px;text-align:center;font-size:12px;color:${BRAND.muted};line-height:1.6">
      <strong style="color:${BRAND.primary}">🌿 NutriGuards</strong> — Gestão de segurança de alimentos<br/>
      Este é um email automático. Para dúvidas, fale com nosso suporte.<br/>
      <span style="font-size:11px">Você recebe este email porque possui uma conta ativa na NutriGuards.</span>
    </div>
  </div>
</body>
</html>`;
  }

  private greeting(safeName: string): string {
    return `<p style="margin:0 0 16px">Olá, ${safeName}!</p>`;
  }

  private button(href: string, label: string): string {
    return `<p style="text-align:center;margin:28px 0">
      <a href="${href}" style="background:${BRAND.primary};color:#ffffff;text-decoration:none;padding:12px 36px;border-radius:8px;font-weight:bold;display:inline-block">${label}</a>
    </p>`;
  }

  private infoBox(text: string): string {
    return `<div style="background:#ecfdf5;border:1px solid #a7f3d0;border-left:4px solid ${BRAND.primary};border-radius:8px;padding:12px 16px;margin:0 0 16px;font-size:13px;color:${BRAND.text}">${text}</div>`;
  }

  private summaryBox(rows: [string, string][]): string {
    const items = rows
      .map(
        ([label, value]) => `
      <tr>
        <td style="padding:8px 12px;border-bottom:1px solid ${BRAND.border};color:${BRAND.muted};font-size:13px">${label}</td>
        <td style="padding:8px 12px;border-bottom:1px solid ${BRAND.border};font-weight:bold;font-size:13px;text-align:right">${value}</td>
      </tr>`,
      )
      .join('');
    return `<table style="width:100%;border-collapse:collapse;background:#fafafa;border:1px solid ${BRAND.border};border-radius:8px;margin:0 0 20px">${items}</table>`;
  }

  private nl2br(text: string): string {
    return text.replace(/\n/g, '<br/>');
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
