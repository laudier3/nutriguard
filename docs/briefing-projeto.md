# NutriGuard — Briefing Completo do Projeto

## Nome do Projeto: **NutriGuard**

SaaS de Gestão para Consultores de Alimentos — Segurança Alimentar e Conformidade Sanitária.

---

## Objetivo

Criar um SaaS para:
- Consultores de alimentos
- Nutricionistas
- Engenheiros de alimentos
- Empresas de consultoria
- Restaurantes
- Padarias
- Açougues
- Supermercados
- Lanchonetes
- Indústrias alimentícias

O sistema deve permitir gerenciar completamente clientes, inspeções, documentos, relatórios e conformidade sanitária.

---

## Tecnologia

### Frontend
- Next.js 15
- React 19
- TypeScript
- TailwindCSS
- Shadcn/UI
- Framer Motion
- Lucide Icons
- TanStack Query
- React Hook Form
- Zod
- Chart.js ou Recharts

### Backend
- NestJS
- TypeScript
- Prisma ORM
- PostgreSQL
- Redis
- JWT
- Refresh Token
- Upload S3 Compatible
- Fila de processamento
- Docker
- NGINX

---

## Módulos do Sistema

### Autenticação
- Login, Cadastro, Recuperar senha
- Confirmar e-mail, 2FA opcional
- Controle de sessão, Dispositivos conectados

### Tipos de Usuário
- Administrador, Supervisor, Consultor, Funcionário, Cliente
- Cada perfil possui permissões independentes

### Multiempresa
- Cada empresa possui: Clientes, Funcionários, Documentos, Checklists, Financeiro, Assinaturas
- Sem compartilhar dados

### Dashboard
- Cards, Clientes, Inspeções, Pendências, Documentos
- Relatórios, Financeiro, Gráficos, Agenda, Notificações

### Módulo Clientes
- Cadastro completo, CNPJ, CPF, Responsável
- Telefone, WhatsApp, Email, Endereço, Segmento
- Histórico, Arquivos, Fotos, Contratos

### Agenda
- Calendário, Visitas, Compromissos
- Notificações, Google Calendar

### Checklists
- Criador visual, Categorias, Perguntas
- Peso, Resposta, Fotos, Vídeos
- Assinatura digital, GPS, Offline

### Inspeções
- Criar inspeções, Registrar fotos, Anexos
- Não conformidades, Plano de ação, Status

### Relatórios
- Gerar PDF, Logo da empresa, Fotos
- Assinaturas, Observações, QR Code de validação

### Documentos
- POP, Manual de Boas Práticas, Registros
- Fichas Técnicas, Treinamentos
- Controle de validade, Versionamento

### Receitas
- Ingredientes, Rendimento, Perdas
- CMV, Custo, Tabela nutricional automática

### Rotulagem
- Gerador automático, ANVISA, RDC 429, IN 75
- Alergênicos, Ingredientes, Tabela nutricional

### Fornecedores
- Cadastro, Avaliação, Certificados, Validade

### Estoque
- Produtos, Lotes, Validades, Alertas

### Financeiro
- Fluxo de caixa, Receitas, Despesas
- Mensalidades, Relatórios

### CRM
- Funil, Leads, Contato, Orçamentos

### Contratos
- Criar contratos, Assinatura eletrônica, Renovação

### Treinamentos
- Cursos, Vídeos, Avaliações, Certificados

### Notificações
- Email, Push, WhatsApp

### Assinaturas
- Plano Gratuito, Plano Starter, Plano Profissional, Plano Enterprise

### Mercado Pago
- Checkout Transparente, PIX, Cartão, Boleto
- Webhook, Renovação automática, Cancelamento
- Upgrade, Downgrade, Trial, Cupons
- Faturas, Histórico, Recibos
- Pagamento recorrente
- Atualização automática do plano após confirmação do webhook

### Admin
- Dashboard administrativo completo
- Usuários, Empresas, Planos, Financeiro, Logs
- Assinaturas, Pagamentos, Cupons, Afiliados
- CMS, Banners, Emails, Configurações

### Programa de Afiliados
- Sistema próprio
- Usuário solicita participação, Administrador aprova
- Gerar link exclusivo, Rastrear cookies
- Registrar conversões, Registrar vendas
- Painel do afiliado, Comissões
- Solicitação de saque, Pagamento via PIX, Relatórios

### Landing Page
- Homepage moderna, Hero, Benefícios
- Funcionalidades, Vídeo, Depoimentos
- Planos, FAQ, Contato, Blog

---

## Design
- Visual Premium
- Dark Mode, Light Mode
- Glassmorphism, Gradientes
- Animações suaves
- Responsivo
- UX impecável

## Segurança
- LGPD, Logs, Backup
- Criptografia, Rate Limit
- Auditoria, Permissões

## SEO
- Metadata, Schema.org, Sitemap, Robots, Blog

## Qualidade
- Código limpo, SOLID, DDD quando fizer sentido
- Arquitetura modular, Componentização
- Responsividade, Performance, Escalabilidade
