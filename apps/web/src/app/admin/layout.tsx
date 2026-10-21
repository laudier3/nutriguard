"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import Link from "next/link";
import { usePathname } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  Building2,
  CreditCard,
  DollarSign,
  Tag,
  Users2,
  FileText,
  Megaphone,
  Mail,
  BarChart3,
  ScrollText,
  Settings,
  Shield,
  TrendingUp,
  Receipt,
  Bell,
  MessageSquareHeart,
  Menu,
  X,
  type LucideIcon,
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/stores/auth-store";
import { TopLoader } from "@/components/shared/top-loader";
import { PageLoading } from "@/components/shared/page-loading";
import { NavigationProvider } from "@/stores/navigation-store";

interface AdminNavItem {
  label: string;
  href: string;
  icon: LucideIcon;
  /** Cor do ícone quando inativo (classe tailwind text-*) */
  color?: string;
}

const adminNavItems: AdminNavItem[] = [
  { label: "Dashboard", href: "/admin", icon: LayoutDashboard, color: "text-emerald-500" },
  { label: "Usuários", href: "/admin/users", icon: Users, color: "text-blue-500" },
  { label: "Empresas", href: "/admin/companies", icon: Building2, color: "text-violet-500" },
  { label: "Assinaturas", href: "/admin/subscriptions", icon: CreditCard, color: "text-amber-500" },
  { label: "Pagamentos", href: "/admin/payments", icon: DollarSign, color: "text-green-600" },
  { label: "Financeiro", href: "/admin/billing", icon: TrendingUp, color: "text-teal-500" },
  { label: "Faturas", href: "/admin/invoices", icon: Receipt, color: "text-cyan-500" },
  { label: "Feedback", href: "/admin/feedback", icon: MessageSquareHeart, color: "text-fuchsia-500" },
  { label: "Notificações", href: "/admin/notifications", icon: Bell, color: "text-yellow-500" },
  { label: "Planos", href: "/admin/plans", icon: Tag, color: "text-rose-500" },
  { label: "Cupons", href: "/admin/coupons", icon: Tag, color: "text-pink-500" },
  { label: "Afiliados", href: "/admin/affiliates", icon: Users2, color: "text-sky-500" },
  { label: "CMS - Banners", href: "/admin/cms/banners", icon: Megaphone, color: "text-orange-500" },
  { label: "CMS - Páginas", href: "/admin/cms/pages", icon: FileText, color: "text-indigo-500" },
  { label: "Emails", href: "/admin/emails", icon: Mail, color: "text-slate-500" },
  { label: "Analytics", href: "/admin/analytics", icon: BarChart3, color: "text-blue-600" },
  { label: "Auditoria", href: "/admin/audit-logs", icon: ScrollText, color: "text-purple-500" },
  { label: "Configurações", href: "/admin/settings", icon: Settings, color: "text-gray-500" },
];

/** Navegação lateral do painel admin (reusada no desktop e no drawer mobile). */
function AdminSidebarNav({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = usePathname();

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 h-16 border-b border-border px-4">
        <div className="flex items-center justify-center w-8 h-8 rounded-lg gradient-brand shadow-md">
          <Shield className="w-4 h-4 text-white" />
        </div>
        <div>
          <p className="text-sm font-bold text-foreground">NutriGuards</p>
          <p className="text-xs text-muted-foreground">Painel Admin</p>
        </div>
      </div>
      <nav className="flex-1 overflow-y-auto p-3 space-y-0.5">
        {adminNavItems.map((item) => {
          const isActive =
            pathname === item.href || pathname?.startsWith(item.href + "/");
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={onNavigate}
              className={cn(
                "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-200",
                isActive
                  ? "bg-primary text-primary-foreground shadow-sm"
                  : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
              )}
            >
              <item.icon className={cn("h-4 w-4 flex-shrink-0", isActive ? "drop-shadow-sm" : item.color)} />
              <span>{item.label}</span>
            </Link>
          );
        })}
      </nav>
    </div>
  );
}

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { isAuthenticated, isLoading, user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // Fecha o drawer ao navegar (mobile)
  useEffect(() => {
    setSidebarOpen(false);
  }, [pathname]);

  useEffect(() => {
    if (!isLoading && (!isAuthenticated || user?.role !== "SUPER_ADMIN")) {
      router.push("/dashboard");
    }
  }, [isLoading, isAuthenticated, user, router]);

  if (isLoading || !isAuthenticated || user?.role !== "SUPER_ADMIN") {
    return (
      <div className="flex items-center justify-center min-h-screen">
        <p className="text-muted-foreground">Carregando...</p>
      </div>
    );
  }

  return (
    <NavigationProvider>
      <TopLoader />
      <PageLoading />
      <div className="flex min-h-screen">
        {/* Admin sidebar — desktop */}
        <aside className="hidden lg:block w-64 border-r border-border bg-sidebar sticky top-0 h-screen overflow-y-auto flex-shrink-0">
          <AdminSidebarNav />
        </aside>

        {/* Admin sidebar — drawer mobile */}
        {sidebarOpen && (
          <div className="fixed inset-0 z-50 lg:hidden">
            {/* Backdrop */}
            <div
              className="absolute inset-0 bg-black/50 backdrop-blur-sm"
              onClick={() => setSidebarOpen(false)}
            />
            {/* Drawer */}
            <div className="absolute left-0 top-0 bottom-0 w-[280px] animate-slide-in-left border-r border-border bg-sidebar">
              <button
                onClick={() => setSidebarOpen(false)}
                className="absolute right-3 top-4 z-10 flex items-center justify-center w-8 h-8 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent flex-shrink-0"
                aria-label="Fechar menu"
              >
                <X className="h-5 w-5" />
              </button>
              <AdminSidebarNav onNavigate={() => setSidebarOpen(false)} />
            </div>
          </div>
        )}

        {/* Main content */}
        <div className="flex-1 flex flex-col min-w-0">
          <header className="sticky top-0 z-20 flex items-center gap-3 h-16 px-4 md:px-6 border-b border-border bg-background/80 backdrop-blur-xl">
            <button
              onClick={() => setSidebarOpen(true)}
              className="lg:hidden flex items-center justify-center w-9 h-9 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent transition-all duration-200 flex-shrink-0"
              aria-label="Abrir menu"
            >
              <Menu className="h-5 w-5" />
            </button>
            <h1 className="text-lg font-semibold text-foreground">
              Administração
            </h1>
          </header>
          <main className="flex-1 overflow-auto p-4 md:p-6">{children}</main>
        </div>
      </div>
    </NavigationProvider>
  );
}
