import Link from 'next/link';
import { Shield, Instagram, Linkedin, Youtube, Facebook } from 'lucide-react';
import NewsletterForm from './newsletter-form';

// Substitua pelos perfis oficiais quando criados
const socialLinks = [
  { name: 'Instagram', icon: Instagram, href: 'https://www.instagram.com/nutriguards' },
  { name: 'LinkedIn', icon: Linkedin, href: 'https://www.linkedin.com/company/nutriguards' },
  { name: 'YouTube', icon: Youtube, href: 'https://www.youtube.com/@nutriguards' },
  { name: 'Facebook', icon: Facebook, href: 'https://www.facebook.com/nutriguards' },
];

export default function Footer() {
  return (
    <footer className="border-t border-border py-12 bg-background">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
        {/* Newsletter + redes sociais */}
        <div className="flex flex-col md:flex-row items-start md:items-center justify-between gap-6 pb-10 border-b border-border">
          <div>
            <h4 className="text-sm font-semibold text-foreground mb-1">Receba novidades</h4>
            <p className="text-xs text-muted-foreground mb-3">
              Dicas de segurança alimentar, atualizações de legislação e novidades do produto. Sem spam.
            </p>
            <NewsletterForm />
          </div>
          <div className="flex items-center gap-2">
            {socialLinks.map((social) => (
              <a
                key={social.name}
                href={social.href}
                target="_blank"
                rel="noopener noreferrer"
                aria-label={social.name}
                className="flex items-center justify-center w-10 h-10 rounded-lg border border-border text-muted-foreground hover:text-foreground hover:border-primary/40 hover:bg-muted/30 transition-colors"
              >
                <social.icon className="h-4.5 w-4.5" />
              </a>
            ))}
          </div>
        </div>

        {/* Links */}
        <div className="grid grid-cols-2 md:grid-cols-5 gap-8 py-10">
          <div className="col-span-2 md:col-span-1">
            <Link href="/" className="flex items-center gap-2 mb-4">
              <div className="flex items-center justify-center w-8 h-8 rounded-lg gradient-brand">
                <Shield className="w-4 h-4 text-white" />
              </div>
              <span className="text-lg font-bold text-foreground">NutriGuards</span>
            </Link>
            <p className="text-sm text-muted-foreground">
              Segurança alimentar simplificada para profissionais e empresas.
            </p>
          </div>
          <div>
            <h4 className="text-sm font-semibold text-foreground mb-3">Produto</h4>
            <div className="space-y-2">
              <Link href="/#features" className="block text-sm text-muted-foreground hover:text-foreground">Funcionalidades</Link>
              <Link href="/#plans" className="block text-sm text-muted-foreground hover:text-foreground">Planos</Link>
              <Link href="/#segments" className="block text-sm text-muted-foreground hover:text-foreground">Segmentos</Link>
              <Link href="/#faq" className="block text-sm text-muted-foreground hover:text-foreground">FAQ</Link>
            </div>
          </div>
          <div>
            <h4 className="text-sm font-semibold text-foreground mb-3">Recursos</h4>
            <div className="space-y-2">
              <Link href="/legislacao" className="block text-sm text-muted-foreground hover:text-foreground">Legislação</Link>
              <Link href="/blog" className="block text-sm text-muted-foreground hover:text-foreground">Blog</Link>
            </div>
          </div>
          <div>
            <h4 className="text-sm font-semibold text-foreground mb-3">Empresa</h4>
            <div className="space-y-2">
              <Link href="/contact" className="block text-sm text-muted-foreground hover:text-foreground">Contato</Link>
              <Link href="/terms" className="block text-sm text-muted-foreground hover:text-foreground">Termos de Uso</Link>
              <Link href="/privacy" className="block text-sm text-muted-foreground hover:text-foreground">Privacidade</Link>
            </div>
          </div>
          <div>
            <h4 className="text-sm font-semibold text-foreground mb-3">Contato</h4>
            <a href="mailto:contato@nutriguards.com.br" className="block text-sm text-muted-foreground hover:text-foreground">contato@nutriguards.com.br</a>
            <a href="tel:08001234567" className="block text-sm text-muted-foreground hover:text-foreground mt-1">0800-123-4567</a>
            <p className="text-xs text-muted-foreground mt-3">Seg a Sex: 9h às 18h</p>
          </div>
        </div>

        <div className="pt-8 border-t border-border text-center">
          <p className="text-sm text-muted-foreground">
            &copy; {new Date().getFullYear()} NutriGuards. Todos os direitos reservados.
          </p>
        </div>
      </div>
    </footer>
  );
}
