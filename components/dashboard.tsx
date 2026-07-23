import Link from "next/link";
import { AlertTriangle, ArrowRight, CheckCircle2, CircleDollarSign, Film, LoaderCircle, Plus, Server } from "lucide-react";

const stats = [
  { label: "Всего проектов", value: "0", icon: Film, tone: "text-[#a98dff]" },
  { label: "Готовые ролики", value: "0", icon: CheckCircle2, tone: "text-emerald-300" },
  { label: "В обработке", value: "0", icon: LoaderCircle, tone: "text-sky-300" },
  { label: "С ошибками", value: "0", icon: AlertTriangle, tone: "text-rose-300" },
];

export function Dashboard() {
  return (
    <div className="space-y-6">
      <section className="relative overflow-hidden rounded-[1.7rem] border border-[#342d59] bg-[#151329] p-5 md:p-8">
        <div className="absolute -right-16 -top-24 size-64 rounded-full bg-[#8f72ff]/20 blur-3xl" />
        <div className="relative max-w-2xl">
          <p className="mb-2 text-xs font-bold uppercase tracking-[0.18em] text-[#a998ff]">Мобильная AI-студия</p>
          <h1 className="text-3xl font-black tracking-[-0.04em] md:text-5xl">Создайте первый ролик</h1>
          <p className="mt-3 max-w-xl text-sm leading-6 text-[#b9b8c8] md:text-base">Сценарий, озвучка, субтитры и вертикальный монтаж — без камеры и микрофона. Тяжёлая обработка выполняется на сервере.</p>
          <Link href="/create" className="primary mt-6 inline-flex items-center gap-2 px-5"><Plus size={19} /> Создать ролик <ArrowRight size={18} /></Link>
        </div>
      </section>

      <section className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stats.map(({ label, value, icon: Icon, tone }) => (
          <article className="card p-4 md:p-5" key={label}>
            <Icon className={tone} size={21} aria-hidden />
            <p className="mt-5 text-3xl font-black">{value}</p>
            <p className="mt-1 text-xs text-[var(--muted)] md:text-sm">{label}</p>
          </article>
        ))}
      </section>

      <section className="grid gap-4 xl:grid-cols-[1.35fr_.65fr]">
        <div className="card min-h-64 p-5">
          <div className="flex items-center justify-between">
            <div><h2 className="text-lg font-bold">Последние проекты</h2><p className="mt-1 text-sm text-[var(--muted)]">Здесь появится реальная история</p></div>
            <Link className="text-sm font-semibold text-[#ae9cff]" href="/projects">Все проекты</Link>
          </div>
          <div className="grid min-h-44 place-items-center text-center">
            <div><Film className="mx-auto text-[#575d6e]" size={34} /><p className="mt-3 font-semibold">Проектов пока нет</p><p className="mt-1 text-sm text-[var(--muted)]">Создайте первый ролик — никаких демонстрационных данных.</p></div>
          </div>
        </div>
        <div className="space-y-4">
          <article className="card p-5">
            <div className="flex items-center gap-2"><CircleDollarSign className="text-emerald-300" size={20} /><h2 className="font-bold">Расходы</h2></div>
            <div className="mt-5 grid grid-cols-2 gap-3">
              <div><p className="text-2xl font-black">—</p><p className="text-xs text-[var(--muted)]">Сегодня</p></div>
              <div><p className="text-2xl font-black">—</p><p className="text-xs text-[var(--muted)]">Этот месяц</p></div>
            </div>
            <p className="mt-4 text-xs leading-5 text-[var(--muted)]">Появятся после подключения провайдеров. Оценки всегда помечаются отдельно.</p>
          </article>
          <article className="card p-5">
            <div className="flex items-center gap-2"><Server className="text-sky-300" size={20} /><h2 className="font-bold">AI-сервисы</h2></div>
            <div className="mt-4 space-y-2 text-sm">
              <Status name="OpenAI" /><Status name="ElevenLabs" /><Status name="Worker / FFmpeg" />
            </div>
          </article>
        </div>
      </section>
    </div>
  );
}

function Status({ name }: { name: string }) {
  return <div className="flex items-center justify-between rounded-xl bg-black/20 px-3 py-2"><span>{name}</span><span className="text-xs text-amber-300">не настроен</span></div>;
}
