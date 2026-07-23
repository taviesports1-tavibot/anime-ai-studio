import Link from "next/link";
import {
  AlertTriangle,
  ArrowRight,
  CheckCircle2,
  CircleDollarSign,
  Film,
  LoaderCircle,
  Plus,
  Server,
} from "lucide-react";
import { ProviderStatus } from "@/components/provider-status";
import { isSupabaseConfigured } from "@/lib/auth/request-user";
import { createClient } from "@/lib/supabase/server";

const processingStatuses = [
  "generating_ideas",
  "generating_script",
  "generating_voice",
  "preparing_timeline",
  "generating_subtitles",
  "queued_for_render",
  "rendering",
  "publishing",
] as const;

export async function Dashboard() {
  const data = await loadDashboard();
  const stats = [
    {
      label: "Всего проектов",
      value: data?.counts.total ?? "—",
      icon: Film,
      tone: "text-[#a98dff]",
    },
    {
      label: "Готовые ролики",
      value: data?.counts.ready ?? "—",
      icon: CheckCircle2,
      tone: "text-emerald-300",
    },
    {
      label: "В обработке",
      value: data?.counts.processing ?? "—",
      icon: LoaderCircle,
      tone: "text-sky-300",
    },
    {
      label: "С ошибками",
      value: data?.counts.failed ?? "—",
      icon: AlertTriangle,
      tone: "text-rose-300",
    },
  ];
  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-[1.7rem] border border-[#342d59] bg-[#151329] p-5 md:p-8">
        <div className="absolute -right-16 -top-24 size-64 rounded-full bg-[#8f72ff]/20 blur-3xl" />
        <div className="relative max-w-2xl">
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-[#a998ff]">
            Мобильная AI-студия
          </p>
          <h1 className="text-3xl font-black tracking-[-0.04em] md:text-5xl">
            Создайте первый ролик
          </h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-[#b9b8c8] md:text-base">
            Сценарий, озвучка, субтитры и вертикальный монтаж — без камеры и
            микрофона. Тяжёлая обработка выполняется на сервере.
          </p>
          <Link
            href="/create"
            className="primary mt-6 inline-flex items-center gap-2 px-5"
          >
            <Plus size={19} /> Создать ролик <ArrowRight size={18} />
          </Link>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(({ label, value, icon: Icon, tone }) => (
          <article className="card p-4 md:p-5" key={label}>
            <Icon className={tone} size={21} aria-hidden />
            <p className="mt-5 text-3xl font-black">{value}</p>
            <p className="mt-1 text-xs text-[var(--muted)] md:text-sm">
              {label}
            </p>
          </article>
        ))}
      </section>

      <section className="grid gap-4 xl:grid-cols-[1.35fr_.65fr]">
        <div className="card min-h-64 p-5">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-lg font-bold">Последние проекты</h2>
              <p className="mt-1 text-sm text-[var(--muted)]">
                Здесь появится реальная история
              </p>
            </div>
            <Link
              className="text-sm font-semibold text-[#ae9cff]"
              href="/projects"
            >
              Все проекты
            </Link>
          </div>
          {data?.projects.length ? (
            <ul className="mt-5 space-y-2">
              {data.projects.map((project) => (
                <li
                  className="rounded-2xl border border-[var(--border)] bg-black/20 p-3"
                  key={project.id}
                >
                  <div className="flex items-center justify-between gap-3">
                    <p className="min-w-0 truncate text-sm font-bold">
                      {project.title}
                    </p>
                    <span className="pill shrink-0 px-2 py-1 text-[11px] text-[var(--muted)]">
                      {project.status}
                    </span>
                  </div>
                  <p className="mt-1 text-xs text-[var(--muted)]">
                    {formatDate(project.updated_at)}
                  </p>
                </li>
              ))}
            </ul>
          ) : (
            <div className="grid min-h-44 place-items-center text-center">
              <div>
                <Film className="mx-auto text-[#575d6e]" size={34} />
                <p className="mt-3 font-semibold">Проектов пока нет</p>
                <p className="mt-1 text-sm text-[var(--muted)]">
                  Создайте первый ролик — никаких демонстрационных данных.
                </p>
              </div>
            </div>
          )}
        </div>
        <div className="space-y-4">
          <article className="card p-5">
            <div className="flex items-center gap-2">
              <CircleDollarSign className="text-emerald-300" size={20} />
              <h2 className="font-bold">Расходы</h2>
            </div>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <div>
                <p className="text-2xl font-black">
                  {formatCost(data?.costs.today ?? null)}
                </p>
                <p className="text-xs text-[var(--muted)]">Сегодня</p>
              </div>
              <div>
                <p className="text-2xl font-black">
                  {formatCost(data?.costs.month ?? null)}
                </p>
                <p className="text-xs text-[var(--muted)]">Этот месяц</p>
              </div>
            </div>
            <p className="mt-4 text-xs leading-5 text-[var(--muted)]">
              Появятся после подключения провайдеров. Оценки всегда помечаются
              отдельно.
            </p>
          </article>
          <article className="card p-5">
            <div className="flex items-center gap-2">
              <Server className="text-sky-300" size={20} />
              <h2 className="font-bold">AI-сервисы</h2>
            </div>
            <ProviderStatus />
          </article>
        </div>
      </section>
    </div>
  );
}

async function loadDashboard() {
  if (!isSupabaseConfigured()) return null;
  const client = await createClient();
  const { data: auth } = await client.auth.getUser();
  if (!auth.user) return null;
  const now = new Date();
  const dayStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()),
  );
  const monthStart = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), 1),
  );
  const [total, ready, processing, failed, projects, usage] = await Promise.all(
    [
      client.from("projects").select("id", { count: "exact", head: true }),
      client
        .from("projects")
        .select("id", { count: "exact", head: true })
        .eq("status", "ready"),
      client
        .from("projects")
        .select("id", { count: "exact", head: true })
        .in("status", [...processingStatuses]),
      client
        .from("projects")
        .select("id", { count: "exact", head: true })
        .eq("status", "failed"),
      client
        .from("projects")
        .select("id,title,status,updated_at")
        .order("updated_at", { ascending: false })
        .limit(5),
      client
        .from("api_usage")
        .select("actual_cost_usd,created_at")
        .gte("created_at", monthStart.toISOString()),
    ],
  );
  const knownUsage = (usage.data ?? []).filter(
    (entry): entry is { actual_cost_usd: number; created_at: string } =>
      entry.actual_cost_usd !== null,
  );
  const sum = (entries: typeof knownUsage) =>
    entries.reduce((value, entry) => value + Number(entry.actual_cost_usd), 0);
  return {
    counts: {
      total: total.count ?? 0,
      ready: ready.count ?? 0,
      processing: processing.count ?? 0,
      failed: failed.count ?? 0,
    },
    projects: projects.data ?? [],
    costs: {
      today: knownUsage.length
        ? sum(
            knownUsage.filter(
              (entry) => new Date(entry.created_at) >= dayStart,
            ),
          )
        : null,
      month: knownUsage.length ? sum(knownUsage) : null,
    },
  };
}

function formatCost(cost: number | null) {
  return cost === null ? "—" : `$${cost.toFixed(4)}`;
}

function formatDate(value: string) {
  return new Intl.DateTimeFormat("ru-RU", {
    dateStyle: "short",
    timeStyle: "short",
  }).format(new Date(value));
}
