"use client";

import { useEffect, useState } from "react";
import { usePathname, useRouter } from "next/navigation";
import { useTheme } from "next-themes";
import {
  Search,
  Sun,
  Moon,
  Bell,
  LogOut,
  User,
  Settings,
  ChevronDown,
  Command,
  Menu,
} from "lucide-react";
import { useAuth } from "@/stores/auth-store";
import { useMobileSidebar } from "@/stores/mobile-sidebar-store";
import { GlobalSearch } from "@/components/shared/global-search";
import { InstallAppButton } from "@/components/shared/install-app-button";
import { cn, getInitials } from "@/lib/utils";
import { useFileViewUrl } from "@/hooks/use-file-view-url";
import { notificationsApi } from "@/lib/api-services";

const ROLE_LABELS: Record<string, string> = {
  OWNER: "Proprietário",
  ADMIN: "Administrador",
  SUPERVISOR: "Supervisor",
  CONSULTANT: "Consultor",
  EMPLOYEE: "Funcionário",
  CLIENT: "Paciente",
  SUPER_ADMIN: "Super Admin",
};

export function Header() {
  const [searchOpen, setSearchOpen] = useState(false);
  const [userMenuOpen, setUserMenuOpen] = useState(false);
  // Reteste 23/12 (item 3): estado de rede + fila SEMPRE visível.
  // O OfflineSync publica via evento 'ng:offline-state' (Online/Offline/
  // Sincronizando/Tudo sincronizado/Erro com retry).
  const [net, setNet] = useState<{
    online: boolean;
    pending: number;
    flushing: boolean;
    status?: 'synced' | 'error';
  }>({
    online: typeof navigator === "undefined" ? true : navigator.onLine,
    pending: 0,
    flushing: false,
  });
  useEffect(() => {
    const onState = (e: Event) => {
      const detail = (e as CustomEvent).detail;
      if (detail && typeof detail.online === "boolean") {
        setNet({
          online: detail.online,
          pending: detail.pending ?? 0,
          flushing: !!detail.flushing,
          status: detail.status,
        });
      }
    };
    window.addEventListener("ng:offline-state", onState);
    return () => window.removeEventListener("ng:offline-state", onState);
  }, []);
  const { user, logout } = useAuth();
  const avatarUrl = useFileViewUrl(user?.avatar);
  const { theme, setTheme } = useTheme();
  const router = useRouter();
  const pathname = usePathname();
  const [unreadCount, setUnreadCount] = useState(0);

  // Bolinha do sino: só aparece quando há notificações não lidas.
  // Atualiza ao navegar, a cada 30s e quando a janela volta ao foco
  // (progresso do paciente chega rápido para a nutricionista).
  useEffect(() => {
    const refresh = () => {
      notificationsApi
        .getUnreadCount()
        .then(({ data }: any) => setUnreadCount(data?.count ?? 0))
        .catch(() => {});
    };
    refresh();
    const timer = setInterval(refresh, 30000);
    window.addEventListener('focus', refresh);
    return () => {
      clearInterval(timer);
      window.removeEventListener('focus', refresh);
    };
  }, [pathname]);

  const handleLogout = async () => {
    await logout();
    router.push("/login");
  };

  // Atalho global ⌘K / Ctrl+K — abre/fecha a busca
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        setSearchOpen((v) => !v);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);

  const { toggle } = useMobileSidebar();

  return (
    <header className="app-header sticky top-0 z-20 flex items-center justify-between h-16 px-4 md:px-6 border-b border-border bg-background/80 backdrop-blur-xl">
      {/* Left: Hamburger + Search */}
      <div className="flex items-center gap-3 flex-1 max-w-xl min-w-0">
        {/* Hamburger — mobile only */}
        <button
          onClick={toggle}
          className="lg:hidden flex items-center justify-center w-9 h-9 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent transition-all duration-200 flex-shrink-0 touch-target"
          aria-label="Abrir menu"
          data-no-loading
        >
          <Menu className="h-5 w-5" />
        </button>
        <button
          onClick={() => setSearchOpen(true)}
          className={cn(
            "flex items-center gap-2 w-full max-w-md min-w-0 h-9 rounded-lg border border-input bg-muted/50 px-3 text-sm text-muted-foreground transition-all duration-200 hover:bg-muted hover:border-ring/50",
          )}
          data-no-loading
        >
          <Search className="h-4 w-4 flex-shrink-0" />
          <span className="flex-1 min-w-0 truncate text-left">Pesquisar...</span>
          <kbd className="hidden sm:inline-flex items-center gap-0.5 rounded border border-border bg-background px-1.5 py-0.5 text-[10px] font-mono text-muted-foreground">
            <Command className="h-3 w-3" />K
          </kbd>
        </button>
      </div>

      {/* Right: Actions */}
      <div className="flex items-center gap-2">
        {/* Reteste 24/12: no mobile o selo "Instalar/App instalado" estourava
            o header e cobria o menu de 3 barras — fica só em telas ≥sm no
            header (no dashboard e nas configurações continua sempre) */}
        <div className="hidden sm:block">
          <InstallAppButton compact />
        </div>
        {/* Reteste 23/12 (item 3): indicador de estado sempre visível */}
        {!net.online ? (
          <span
            title="Sem conexão — os dados são salvos neste aparelho e sincronizados quando o sinal voltar"
            className="flex items-center gap-1.5 rounded-full bg-amber-100 dark:bg-amber-950/70 border border-amber-300 dark:border-amber-800 px-2.5 py-1 text-xs font-medium text-amber-800 dark:text-amber-300"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-amber-500 animate-pulse" />
            Offline
          </span>
        ) : net.status === 'error' ? (
          <button
            type="button"
            onClick={() => window.dispatchEvent(new Event('ng:retry-sync'))}
            title="A sincronização falhou — clique para tentar de novo (a fila continua salva neste aparelho)"
            className="flex items-center gap-1.5 rounded-full bg-red-100 dark:bg-red-950/70 border border-red-300 dark:border-red-800 px-2.5 py-1 text-xs font-medium text-red-800 dark:text-red-300 hover:bg-red-200 dark:hover:bg-red-900/70 transition-colors"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-red-500 animate-pulse" />
            Erro ao sincronizar · Tentar de novo
          </button>
        ) : net.status === 'synced' ? (
          <span
            title="Todos os itens pendentes foram sincronizados"
            className="flex items-center gap-1.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-800 px-2.5 py-1 text-xs font-medium text-emerald-800 dark:text-emerald-300"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Tudo sincronizado
          </span>
        ) : net.flushing || net.pending > 0 ? (
          <span
            title={`${net.pending} item(ns) aguardando sincronização`}
            className="flex items-center gap-1.5 rounded-full bg-blue-100 dark:bg-blue-950/70 border border-blue-300 dark:border-blue-800 px-2.5 py-1 text-xs font-medium text-blue-800 dark:text-blue-300"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-blue-500 animate-pulse" />
            Sincronizando {net.pending}
          </span>
        ) : (
          <span
            title="Conectado — alterações são sincronizadas na hora"
            className="flex items-center gap-1.5 rounded-full bg-emerald-100 dark:bg-emerald-950/70 border border-emerald-300 dark:border-emerald-800 px-2.5 py-1 text-xs font-medium text-emerald-800 dark:text-emerald-300"
          >
            <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
            Online
          </span>
        )}
        {/* Theme toggle */}
        <button
          onClick={() => setTheme(theme === "dark" ? "light" : "dark")}
          className="flex items-center justify-center w-9 h-9 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent transition-all duration-200 touch-target"
          title={theme === "dark" ? "Modo claro" : "Modo escuro"}
          data-no-loading
        >
          {theme === "dark" ? (
            <Sun className="h-4 w-4" />
          ) : (
            <Moon className="h-4 w-4" />
          )}
        </button>

        {/* Notifications */}
        <button
          onClick={() => router.push("/notifications")}
          className="relative flex items-center justify-center w-9 h-9 rounded-lg text-muted-foreground hover:text-foreground hover:bg-accent transition-all duration-200 touch-target"
        >
          <Bell className="h-4 w-4" />
          {unreadCount > 0 && (
            <span className="absolute top-1.5 right-1.5 w-2 h-2 rounded-full bg-primary ring-2 ring-background" />
          )}
        </button>

        {/* User menu */}
        <div className="relative">
          <button
            onClick={() => setUserMenuOpen(!userMenuOpen)}
            className="flex items-center gap-2 rounded-lg p-1.5 hover:bg-accent transition-all duration-200 touch-target"
            data-no-loading
          >
            <div className="flex items-center justify-center w-8 h-8 rounded-lg gradient-brand text-white text-xs font-bold overflow-hidden">
              {avatarUrl && user ? (
                <img
                  src={avatarUrl}
                  alt={user.name}
                  className="w-full h-full object-cover"
                />
              ) : user ? (
                getInitials(user.name)
              ) : (
                "U"
              )}
            </div>
            <div className="hidden md:block text-left">
              <p className="text-sm font-medium text-foreground leading-tight">
                {user?.name || "Usuário"}
              </p>
              <p className="text-xs text-muted-foreground">
                {user?.role ? ROLE_LABELS[user.role] || user.role : ""}
              </p>
            </div>
            <ChevronDown
              className={cn(
                "hidden md:block h-4 w-4 text-muted-foreground transition-transform duration-200",
                userMenuOpen && "rotate-180",
              )}
            />
          </button>

          {/* Dropdown */}
          {userMenuOpen && (
            <>
              <div
                className="fixed inset-0 z-10"
                onClick={() => setUserMenuOpen(false)}
              />
              <div className="absolute right-0 top-full mt-2 w-56 rounded-xl border border-border bg-card shadow-xl z-20 animate-fade-in overflow-hidden">
                <div className="p-2">
                  <div className="px-3 py-2">
                    <p className="text-sm font-medium text-foreground">
                      {user?.name}
                    </p>
                    <p className="text-xs text-muted-foreground">
                      {user?.email}
                    </p>
                  </div>
                  <div className="my-1 border-t border-border" />
                  <button
                    onClick={() => {
                      router.push("/settings/profile");
                      setUserMenuOpen(false);
                    }}
                    className="flex items-center gap-2 w-full rounded-lg px-3 py-2 text-sm text-foreground hover:bg-accent transition-colors"
                  >
                    <User className="h-4 w-4" /> Perfil
                  </button>
                  <button
                    onClick={() => {
                      router.push("/settings");
                      setUserMenuOpen(false);
                    }}
                    className="flex items-center gap-2 w-full rounded-lg px-3 py-2 text-sm text-foreground hover:bg-accent transition-colors"
                  >
                    <Settings className="h-4 w-4" /> Configurações
                  </button>
                  <div className="my-1 border-t border-border" />
                  <InstallAppButton onAction={() => setUserMenuOpen(false)} />
                  <button
                    onClick={() => {
                      handleLogout();
                      setUserMenuOpen(false);
                    }}
                    className="flex items-center gap-2 w-full rounded-lg px-3 py-2 text-sm text-destructive hover:bg-destructive/10 transition-colors"
                  >
                    <LogOut className="h-4 w-4" /> Sair
                  </button>
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Busca global (paleta ⌘K) */}
      <GlobalSearch open={searchOpen} onClose={() => setSearchOpen(false)} />
    </header>
  );
}
