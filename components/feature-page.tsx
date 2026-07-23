import Link from "next/link";
import type { LucideIcon } from "lucide-react";
import { ArrowRight } from "lucide-react";

export function FeaturePage({
  icon: Icon,
  eyebrow,
  title,
  description,
  items,
  action,
}: {
  icon: LucideIcon;
  eyebrow: string;
  title: string;
  description: string;
  items: string[];
  action?: { label: string; href: string };
}) {
  return (
    <div className="space-y-5">
      <section className="card p-5 md:p-7">
        <span className="grid size-12 place-items-center rounded-2xl bg-[#9176ef]/12 text-[#aa96ff]">
          <Icon />
        </span>
        <p className="mt-5 text-xs font-bold uppercase tracking-[0.16em] text-[#9f8cff]">
          {eyebrow}
        </p>
        <h1 className="mt-2 text-3xl font-black tracking-tight">{title}</h1>
        <p className="mt-3 max-w-2xl text-sm leading-6 text-[var(--muted)] md:text-base">
          {description}
        </p>
        {action && (
          <Link
            className="primary mt-6 inline-flex items-center gap-2 px-5"
            href={action.href}
          >
            {action.label}
            <ArrowRight size={18} />
          </Link>
        )}
      </section>
      <section className="grid gap-3 md:grid-cols-2">
        {items.map((item, index) => (
          <article className="card flex items-start gap-3 p-4" key={item}>
            <span className="grid size-7 shrink-0 place-items-center rounded-lg bg-white/5 text-xs font-bold text-[#9f8cff]">
              {index + 1}
            </span>
            <p className="text-sm leading-6 text-[#c4c8d3]">{item}</p>
          </article>
        ))}
      </section>
    </div>
  );
}
