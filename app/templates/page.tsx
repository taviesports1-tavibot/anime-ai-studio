import { WandSparkles } from "lucide-react";
const templates = [
  "Пять неизвестных фактов",
  "Кто сильнее?",
  "История персонажа за 60 секунд",
  "Почему этот момент важен?",
  "Топ-5 персонажей",
  "Теория фанатов",
  "Аниме, которое стоит посмотреть",
  "Объяснение концовки без спойлеров",
  "Объяснение концовки со спойлерами",
  "Новость аниме-индустрии",
  "Самый недооценённый персонаж",
  "Ошибка, которую все пропустили",
  "Скрытая деталь",
  "Три причины посмотреть это аниме",
  "Краткий обзор сезона",
];
export default function TemplatesPage() {
  return (
    <div className="space-y-5">
      <div>
        <p className="text-xs font-bold uppercase tracking-widest text-[#9f8cff]">
          Редактируемые основы
        </p>
        <h1 className="mt-2 text-3xl font-black">Шаблоны</h1>
        <p className="mt-2 text-sm text-[var(--muted)]">
          Системные шаблоны не подменяют факты и не добавляют чужие материалы.
        </p>
      </div>
      <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        {templates.map((name, index) => (
          <article className="card p-4" key={name}>
            <WandSparkles className="text-[#a58fff]" size={20} />
            <h2 className="mt-4 font-bold">{name}</h2>
            <p className="mt-2 text-xs leading-5 text-[var(--muted)]">
              Шаблон {index + 1} · можно копировать и редактировать
            </p>
            <button className="secondary mt-4 w-full px-3 text-sm">
              Использовать
            </button>
          </article>
        ))}
      </section>
    </div>
  );
}
