"use client";

import { useEffect } from "react";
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
} from "lucide-react";
import { cn } from "@/lib/utils";
import { useAuth } from "@/stores/auth-store";
import { TopLoader } from "@/components/shared/top-loader";
import { PageLoading } from "@/components/shared/page-loading";
import { NavigationProvider } from "@/stores/navigation-store";

const adminNavItems = [
  { label: "Dashboard", href: "/admin", icon: LayoutDashboard },
  { label: "Usuários", href: "/admin/users", icon: Users },
  { label: "Empresas", href: "/admin/companies", icon: Building2 },
  { label: "Assinaturas", href: "/admin/subscriptions", icon: CreditCard },
  { label: "Pagamentos", href: "/admin/payments", icon: DollarSign },
  { label: "Financeiro", href: "/admin/billing", icon: TrendingUp },
  { label: "Faturas", href: "/admin/invoices", icon: Receipt },
  { label: "Feedback", href: "/admin/feedback", icon: MessageSquareHeart },
  { label: "Notificações", href: "/admin/notifications", icon: Bell },
  { label: "Planos", href: "/admin/plans", icon: Tag },
  { label: "Cupons", href: "/admin/coupons", icon: Tag },
  { label: "Afiliados", href: "/admin/affiliates", icon: Users2 },
  { label: "CMS - Banners", href: "/admin/cms/banners", icon: Megaphone },
  { label: "CMS - Páginas", href: "/admin/cms/pages", icon: FileText },
  { label: "Emails", href: "/admin/emails", icon: Mail },
  { label: "Analytics", href: "/admin/analytics", icon: BarChart3 },
  { label: "Auditoria", href: "/admin/audit-logs", icon: ScrollText },
  { label: "Configurações", href: "/admin/settings", icon: Settings },
];

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  const { isAuthenticated, isLoading, user } = useAuth();
  const router = useRouter();
  const pathname = usePathname();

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
        {/* Admin sidebar */}
        <aside className="w-64 border-r border-border bg-sidebar sticky top-0 h-screen overflow-y-auto">
          <div className="flex items-center gap-3 h-16 border-b border-border px-4">
            <div className="flex items-center justify-center w-8 h-8 rounded-lg gradient-brand shadow-md">
              <Shield className="w-4 h-4 text-white" />
            </div>
            <div>
              <p className="text-sm font-bold text-foreground">NutriGuards</p>
              <p className="text-xs text-muted-foreground">Painel Admin</p>
            </div>
          </div>
          <nav className="p-3 space-y-0.5">
            {adminNavItems.map((item) => {
              const isActive =
                pathname === item.href || pathname?.startsWith(item.href + "/");
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-all duration-200",
                    isActive
                      ? "bg-primary text-primary-foreground shadow-sm"
                      : "text-muted-foreground hover:bg-accent hover:text-accent-foreground",
                  )}
                >
                  <item.icon className="h-4 w-4 flex-shrink-0" />
                  <span>{item.label}</span>
                </Link>
              );
            })}
          </nav>
        </aside>

        {/* Main content */}
        <div className="flex-1 flex flex-col min-w-0">
          <header className="sticky top-0 z-20 flex items-center h-16 px-6 border-b border-border bg-background/80 backdrop-blur-xl">
            <h1 className="text-lg font-semibold text-foreground">
              Administração
            </h1>
          </header>
          <main className="flex-1 overflow-auto p-6">{children}</main>
        </div>
      </div>
    </NavigationProvider>
  );
}
