import { Metadata } from 'next';
import { Lock, Shield } from 'lucide-react';
import Footer from '@/components/features/footer';

export const metadata: Metadata = {
  title: 'Política de Privacidade — NutriGuards',
  description: 'Política de privacidade da NutriGuards: quais dados coletamos, como tratamos e seus direitos segundo a LGPD.',
};

const sections = [
  {
    title: '1. Quem Somos',
    content: 'A NutriGuards ("nós") é a controladora dos dados pessoais tratados por meio da plataforma NutriGuards e do site nutriguards.com.br. Dados cadastrais: Razão social [em formalização]; CNPJ [em formalização]; Endereço [em formalização]. Esta Política explica quais dados coletamos, para que finalidades, com quem compartilhamos e quais são os seus direitos, em conformidade com a Lei Geral de Proteção de Dados Pessoais (Lei nº 13.709/2018 — LGPD).',
  },
  {
    title: '2. Dados que Coletamos',
    content: 'Coletamos: (a) Dados de cadastro: nome, email, telefone, profissão e dados da empresa (CNPJ, razão social); (b) Dados de uso: registros de acesso, funcionalidades utilizadas, endereço IP, tipo de navegador e dispositivo; (c) Dados inseridos por você na plataforma: clientes, inspeções, checklists, fotos, documentos e demais conteúdos que você cadastra; (d) Dados de pagamento: processados por provedores de pagamento (Stripe), que atuam como operadores — não armazenamos dados completos de cartão de crédito; (e) Dados de newsletter: email, quando você se cadastra para receber novidades.',
  },
  {
    title: '3. Finalidades e Bases Legais',
    content: 'Tratamos seus dados para: prestar o Serviço contratado (base: execução de contrato — art. 7º, V); emitir notas fiscais e cumprir obrigações legais e regulatórias (base: obrigação legal — art. 7º, II); melhorar a plataforma, prevenir fraudes e garantir a segurança (base: legítimo interesse — art. 7º, IX); enviar comunicações sobre novidades e ofertas, somente quando você consentir (base: consentimento — art. 7º, I), podendo cancelar a qualquer momento pelo link de descadastro presente nos emails.',
  },
  {
    title: '4. Compartilhamento de Dados',
    content: 'Compartilhamos dados apenas com: (a) provedores de infraestrutura e serviços essenciais (hospedagem, email, pagamentos, análise de uso), sempre como operadores sujeitos a obrigações contratuais de confidencialidade e segurança; (b) autoridades públicas, quando exigido por lei ou ordem judicial; (c) terceiros, mediante seu consentimento expresso. Não vendemos dados pessoais em hipótese alguma.',
  },
  {
    title: '5. Cookies e Tecnologias',
    content: 'Utilizamos cookies e tecnologias semelhantes para autenticação, preferências, segurança e análises de uso. Cookies estritamente necessários são utilizados com base no legítimo interesse; os demais somente com seu consentimento. Você pode gerenciar cookies nas configurações do navegador, mas isso pode afetar o funcionamento da plataforma.',
  },
  {
    title: '6. Armazenamento e Segurança',
    content: 'Seus dados trafegam sempre por conexão criptografada (HTTPS/TLS) e são armazenados em servidores gerenciados com backup diário, controle de acesso baseado em funções e autenticação de dois fatores (2FA). Adotamos medidas técnicas e organizacionais compatíveis com o estado da técnica, mas nenhum sistema é infalível — em caso de incidente com risco relevante, notificaremos você e a ANPD conforme a LGPD.',
  },
  {
    title: '7. Seus Direitos (LGPD)',
    content: 'Nos termos do art. 18 da LGPD, você pode solicitar a qualquer momento: confirmação da existência de tratamento; acesso aos dados; correção de dados incompletos ou desatualizados; anonimização, bloqueio ou eliminação de dados desnecessários ou tratados em desconformidade; portabilidade; eliminação dos dados tratados com consentimento; informação sobre compartilhamentos; revogação do consentimento; e revisão de decisões automatizadas. Para exercer seus direitos, escreva para privacidade@nutriguards.com.br. Responderemos em até 15 dias.',
  },
  {
    title: '8. Retenção de Dados',
    content: 'Mantemos seus dados pelo tempo necessário às finalidades desta Política e pelo prazo exigido pelas obrigações legais aplicáveis (como fiscais e tributárias). Ao cancelar a assinatura, seus dados ficam disponíveis para leitura e exportação por 30 dias e são excluídos em seguida, salvo obrigações legais de retenção ou exercício regular de direitos em processos judiciais e administrativos. Ao excluir a conta nas configurações, a exclusão é imediata, ressalvadas as mesmas obrigações legais.',
  },
  {
    title: '9. Transferência Internacional',
    content: 'Nossos servidores são operados por provedor de infraestrutura de nuvem europeu (Alemanha), sob salvaguardas contratuais compatíveis com a LGPD, e provedores auxiliares (email, pagamento) podem processar dados em outros países. Em todos os casos, a transferência internacional ocorre com as salvaguardas exigidas pelo art. 33 da LGPD.',
  },
  {
    title: '10. Alterações nesta Política',
    content: 'Podemos atualizar esta Política periodicamente. Alterações relevantes serão comunicadas por email e pelo site com antecedência mínima de 15 dias. A data de atualização no topo desta página indica a versão vigente.',
  },
  {
    title: '11. Contato e Encarregado (DPO)',
    content: 'Para qualquer questão sobre esta Política ou sobre o tratamento de seus dados, fale com nosso Encarregado de Proteção de Dados (DPO) — nome: [em formalização] — pelo email privacidade@nutriguards.com.br. Você também pode peticionar diretamente à Autoridade Nacional de Proteção de Dados (ANPD).',
  },
];

export default function PrivacyPage() {
  return (
    <div className="min-h-screen bg-background">
      {/* Hero */}
      <section className="py-16 md:py-24 border-b border-border bg-gradient-to-b from-primary/5 to-background">
        <div className="max-w-6xl mx-auto px-4 text-center">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-primary/10 mb-6">
            <Lock className="h-7 w-7 text-primary" />
          </div>
          <h1 className="text-4xl md:text-5xl font-extrabold text-foreground">Política de Privacidade</h1>
          <p className="text-lg text-muted-foreground mt-4 max-w-2xl mx-auto">
            Como tratamos seus dados pessoais, com transparência e em conformidade com a LGPD.
          </p>
          <p className="text-sm text-muted-foreground mt-4">Última atualização: 21 de dezembro de 2026</p>
        </div>
      </section>

      {/* Conteúdo */}
      <section className="py-16">
        <div className="max-w-3xl mx-auto px-4">
          <div className="space-y-6">
            {sections.map((s) => (
              <div key={s.title} className="rounded-2xl border border-border bg-card p-6">
                <h2 className="text-lg font-semibold text-foreground mb-3">{s.title}</h2>
                <p className="text-sm text-muted-foreground leading-relaxed">{s.content}</p>
              </div>
            ))}
          </div>

          <div className="mt-10 rounded-2xl border border-primary/20 bg-primary/5 p-6 text-center">
            <div className="inline-flex items-center justify-center w-10 h-10 rounded-xl bg-primary/10 mb-3">
              <Shield className="h-5 w-5 text-primary" />
            </div>
            <p className="text-sm text-muted-foreground">
              Seus dados são protegidos com criptografia em trânsito (TLS), backup diário e tratamento conforme a LGPD.
              Leia também os nossos{' '}
              <a href="/terms" className="text-primary hover:underline font-medium">Termos de Uso</a>.
            </p>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
