"use client";
import { BarChart3 } from "lucide-react";
export default function AnalyticsPage() {
  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-bold uppercase tracking-widest text-[#9f8cff]">
          Без фиктивных данных
        </p>
        <h1 className="mt-2 text-3xl font-black">Аналитика</h1>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Введите показатели опубликованного ролика вручную.
        </p>
      </div>
      <form className="card grid gap-4 p-5 md:grid-cols-2">
        <Select
          label="Платформа"
          options={["YouTube", "TikTok", "Instagram"]}
        />
        {[
          "URL публикации",
          "Дата публикации",
          "Просмотры",
          "Лайки",
          "Комментарии",
          "Сохранения",
          "Репосты",
          "Новые подписчики",
          "Среднее время просмотра",
          "Удержание, %",
          "Досмотры, %",
        ].map((label) => (
          <label className="text-sm font-semibold" key={label}>
            {label}
            <input
              className="field mt-2"
              type={
                label.includes("Дата")
                  ? "date"
                  : label.includes("URL")
                    ? "url"
                    : "number"
              }
              min={
                label.includes("URL") || label.includes("Дата") ? undefined : 0
              }
            />
          </label>
        ))}
        <button className="primary inline-flex items-center justify-center gap-2 px-5 md:col-span-2">
          <BarChart3 size={18} /> Сохранить реальные показатели
        </button>
      </form>
    </div>
  );
}
function Select({ label, options }: { label: string; options: string[] }) {
  return (
    <label className="text-sm font-semibold">
      {label}
      <select className="field mt-2">
        {options.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    </label>
  );
}
