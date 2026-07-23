import Link from "next/link";
import {
  BarChart3,
  Bell,
  BookImage,
  FolderKanban,
  Home,
  Menu,
  Mic2,
  PlusCircle,
  RadioTower,
  Settings2,
  Sparkles,
  WandSparkles,
} from "lucide-react";

const menu = [
  ["Главная", "/", Home],
  ["Создать ролик", "/create", PlusCircle],
  ["Проекты", "/projects", FolderKanban],
  ["Шаблоны", "/templates", WandSparkles],
  ["Медиа", "/media", BookImage],
  ["Голоса", "/voices", Mic2],
  ["Публикации", "/publishing", RadioTower],
  ["Аналитика", "/analytics", BarChart3],
  ["Настройки", "/settings", Settings2],
] as const;

export function AppShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="mx-auto min-h-dvh max-w-[1600px] lg:grid lg:grid-cols-[250px_1fr]">
      <aside className="hidden border-r border-[var(--border)] bg-[#0a0b10]/90 p-5 lg:flex lg:flex-col">
        <Brand />
        <nav className="mt-8 space-y-1" aria-label="Основное меню">
          {menu.map(([label, href, Icon]) => (
            <Link
              className="flex items-center gap-3 rounded-xl px-3 py-3 text-sm text-[#b8bdca] transition hover:bg-white/5 hover:text-white"
              href={href}
              key={href}
            >
              <Icon size={19} aria-hidden />
              {label}
            </Link>
          ))}
        </nav>
        <p className="mt-auto rounded-xl border border-amber-400/20 bg-amber-400/5 p-3 text-xs leading-5 text-amber-100/75">
          Используйте только материалы, на которые у вас есть права.
        </p>
      </aside>
      <div className="min-w-0">
        <header className="safe-top glass sticky top-0 z-30 flex h-[4.5rem] items-center justify-between border-b border-[var(--border)] px-4 md:px-7">
          <div className="lg:hidden">
            <Brand />
          </div>
          <div className="hidden text-sm text-[var(--muted)] lg:block">
            Ваша студия работает на сервере — телефон можно закрыть
          </div>
          <div className="flex items-center gap-2">
            <button
              className="grid size-10 place-items-center rounded-xl border border-[var(--border)] bg-white/5"
              aria-label="Уведомления"
            >
              <Bell size={18} />
            </button>
            <Link
              className="grid size-10 place-items-center rounded-xl bg-gradient-to-br from-[#a98dff] to-[#59d6ff] text-sm font-black text-black"
              href="/settings/profile"
              aria-label="Профиль"
            >
              А
            </Link>
            <button
              className="grid size-10 place-items-center rounded-xl border border-[var(--border)] bg-white/5 lg:hidden"
              aria-label="Открыть меню"
            >
              <Menu size={19} />
            </button>
          </div>
        </header>
        <main className="mx-auto w-full max-w-7xl px-4 pb-28 pt-5 md:px-7 md:pt-8 lg:pb-10">
          {children}
        </main>
      </div>
      <nav
        className="safe-bottom glass fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 border-t border-[var(--border)] px-2 pt-2 lg:hidden"
        aria-label="Мобильная навигация"
      >
        {menu.slice(0, 5).map(([label, href, Icon]) => (
          <Link
            className="flex min-w-0 flex-col items-center gap-1 rounded-xl px-1 py-1.5 text-[10px] text-[#9ca2b1]"
            href={href}
            key={href}
          >
            <Icon size={21} aria-hidden />
            <span className="max-w-full truncate">
              {label === "Создать ролик" ? "Создать" : label}
            </span>
          </Link>
        ))}
      </nav>
    </div>
  );
}

function Brand() {
  return (
    <Link
      href="/"
      className="flex items-center gap-2.5"
      aria-label="Anime AI Studio"
    >
      <span className="grid size-9 place-items-center rounded-xl bg-gradient-to-br from-[#a98dff] to-[#59d6ff] text-black">
        <Sparkles size={19} />
      </span>
      <span className="text-sm font-extrabold tracking-tight">
        Anime AI Studio
      </span>
    </Link>
  );
}
