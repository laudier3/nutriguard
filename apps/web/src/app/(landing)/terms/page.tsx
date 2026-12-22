import { Metadata } from 'next';
import { FileText, Shield } from 'lucide-react';
import Footer from '@/components/features/footer';

export const metadata: Metadata = {
  title: 'Termos de Uso — NutriGuards',
  description: 'Termos de uso da plataforma NutriGuards: planos, pagamento, cancelamento, uso aceitável e responsabilidades.',
};

const sections = [
  {
    title: '1. Identificação do Responsável',
    content: 'A plataforma NutriGuards é operada por: Razão social: [em formalização — CNPJ em processo de constituição]; CNPJ: [em formalização]; Endereço: [em formalização]; Contato: contato@nutriguards.com.br. Os dados cadastrais definitivos serão publicados nesta página tão logo concluída a formalização, sem prejuízo da validade destes Termos.',
  },
  {
    title: '2. Aceitação dos Termos',
    content: 'Ao criar uma conta ou utilizar a plataforma NutriGuards ("Serviço"), você concorda com estes Termos de Uso. Se você estiver usando o Serviço em nome de uma empresa, você declara ter autoridade para vinculá-la a estes Termos. Caso não concorde com qualquer disposição, não utilize o Serviço.',
  },
  {
    title: '3. Descrição do Serviço',
    content: 'O NutriGuards é uma plataforma SaaS de gestão de segurança alimentar que oferece ferramentas de checklists, inspeções sanitárias, relatórios, CRM, rotulagem nutricional e demais funcionalidades descritas no site. O Serviço é disponibilizado "como está", em constante evolução, e funcionalidades podem ser adicionadas, alteradas ou removidas a critério da NutriGuards.',
  },
  {
    title: '4. Cadastro e Conta',
    content: 'Para utilizar o Serviço você deve fornecer informações verdadeiras, precisas e completas no cadastro, e mantê-las atualizadas. Você é responsável por manter a confidencialidade de suas credenciais de acesso e por todas as atividades realizadas em sua conta. Notifique-nos imediatamente sobre qualquer uso não autorizado. A conta é pessoal e intransferível, exceto para contas corporativas administradas por um titular autorizado.',
  },
  {
    title: '5. Planos, Pagamentos e Teste Grátis',
    content: 'Os planos e preços vigentes estão descritos na página de planos e podem ser reajustados mediante aviso prévio. O teste grátis de 14 dias não exige cartão de crédito e dá acesso aos recursos do plano PRO. Ao contratar, o valor é cobrado conforme o ciclo escolhido (mensal ou anual) e renovado automaticamente até o cancelamento. No plano anual vale a regra "pague 10 meses e use por 12". O não pagamento pode resultar em suspensão temporária da conta, sem perda dos dados por até 30 dias.',
  },
  {
    title: '6. Cancelamento',
    content: 'Você pode cancelar sua assinatura a qualquer momento, sem multa, diretamente pelo painel. O acesso permanece ativo até o fim do período já pago. Após o cancelamento da assinatura, seus dados ficam disponíveis para leitura e exportação por 30 dias e são excluídos em seguida, salvo obrigações legais de retenção (fiscais e tributárias) ou exercício regular de direitos em processos judiciais e administrativos. Se você excluir a conta nas configurações, a exclusão dos dados é imediata, ressalvadas as mesmas obrigações legais.',
  },
  {
    title: '7. Uso Aceitável',
    content: 'Você concorda em não: (a) violar leis ou regulamentos aplicáveis, incluindo normas sanitárias e de proteção de dados; (b) copiar, revender, sublicenciar ou criar serviços concorrentes a partir do NutriGuards; (c) tentar obter acesso não autorizado a sistemas, contas de terceiros ou dados alheios; (d) sobrecarregar ou comprometer a disponibilidade e segurança da plataforma; (e) enviar conteúdo ilegal, difamatório, fraudulento ou que viole direitos de terceiros.',
  },
  {
    title: '8. Propriedade Intelectual',
    content: 'O NutriGuards, incluindo software, marca, design, textos, templates e documentação, é de propriedade exclusiva da NutriGuards ou de seus licenciadores. Estes Termos não transferem qualquer direito de propriedade intelectual. Você mantém a propriedade sobre os dados e conteúdos que insere na plataforma, e nos concede licença limitada para hospedá-los e processá-los com a finalidade de fornecer o Serviço.',
  },
  {
    title: '9. Limitação de Responsabilidade',
    content: 'O NutriGuards é uma ferramenta de apoio à gestão e não substitui a responsabilidade técnica do profissional responsável pela segurança alimentar do estabelecimento. Na máxima extensão permitida por lei, a NutriGuards não se responsabiliza por lucros cessantes, perda de dados ou danos indiretos decorrentes do uso ou impossibilidade de uso do Serviço. A responsabilidade total da NutriGuards, em qualquer hipótese, fica limitada ao valor pago por você nos últimos 3 (três) meses de assinatura.',
  },
  {
    title: '10. Privacidade e Proteção de Dados',
    content: 'O tratamento de dados pessoais realizado pelo NutriGuards é regido pela nossa Política de Privacidade, em conformidade com a Lei Geral de Proteção de Dados (Lei nº 13.709/2018 — LGPD). Ao aceitar estes Termos, você declara que leu e concorda com a Política de Privacidade.',
  },
  {
    title: '11. Modificações dos Termos',
    content: 'Podemos atualizar estes Termos periodicamente para refletir mudanças legais ou do Serviço. Alterações relevantes serão comunicadas por email com antecedência mínima de 15 dias. O uso continuado do Serviço após a vigência das alterações configura aceitação dos novos Termos.',
  },
  {
    title: '12. Legislação Aplicável e Foro',
    content: 'Estes Termos são regidos pelas leis da República Federativa do Brasil. Fica eleito o foro da comarca da sede da NutriGuards para dirimir eventuais controvérsias, sem prejuízo do direito do consumidor de ajuizar demanda em seu próprio domicílio, nos termos do Código de Defesa do Consumidor.',
  },
  {
    title: '13. Contato',
    content: 'Dúvidas sobre estes Termos? Fale conosco pelo email contato@nutriguards.com.br ou pela página de Contato.',
  },
];

export default function TermsPage() {
  return (
    <div className="min-h-screen bg-background">
      {/* Hero */}
      <section className="py-16 md:py-24 border-b border-border bg-gradient-to-b from-primary/5 to-background">
        <div className="max-w-6xl mx-auto px-4 text-center">
          <div className="inline-flex items-center justify-center w-14 h-14 rounded-2xl bg-primary/10 mb-6">
            <FileText className="h-7 w-7 text-primary" />
          </div>
          <h1 className="text-4xl md:text-5xl font-extrabold text-foreground">Termos de Uso</h1>
          <p className="text-lg text-muted-foreground mt-4 max-w-2xl mx-auto">
            As regras que regem o uso da plataforma NutriGuards.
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
              Ao usar o NutriGuards você também concorda com a nossa{' '}
              <a href="/privacy" className="text-primary hover:underline font-medium">Política de Privacidade</a>.
            </p>
          </div>
        </div>
      </section>

      <Footer />
    </div>
  );
}
