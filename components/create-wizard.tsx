"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertTriangle, ArrowLeft, ArrowRight, ChevronDown, CircleDollarSign,
  Film, ImagePlus, LoaderCircle, Mic2, Play, RotateCcw, Save,
  Sparkles, Subtitles, WandSparkles,
} from "lucide-react";
import { useMemo, useState } from "react";
import { useForm, type UseFormRegisterReturn, type UseFormReturn } from "react-hook-form";
import {
  DURATIONS, MOODS, projectBriefSchema, SPOILER_LEVELS, VIDEO_FORMATS,
  type GeneratedScript, type Idea, type ProjectBrief,
} from "@/lib/domain/project";

const steps = ["Тема", "Идеи", "Сценарий", "Озвучка", "Материалы", "Раскадровка", "Субтитры", "Музыка", "Рендер", "Предпросмотр"];

const defaults: ProjectBrief = {
  animeTitle: "", topic: "", characters: "", format: "интересные факты",
  mood: "энергичное", durationSeconds: 60, platform: "TikTok", language: "Русский",
  spoilerLevel: "без спойлеров", ageRating: "12+", instructions: "",
};

export function CreateWizard() {
  const form = useForm<ProjectBrief>({ resolver: zodResolver(projectBriefSchema), defaultValues: defaults });
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [selectedIdea, setSelectedIdea] = useState<Idea | null>(null);
  const [script, setScript] = useState<GeneratedScript | null>(null);

  async function generateIdeas(values: ProjectBrief) {
    setBusy(true); setError(null);
    try {
      const response = await fetch("/api/ai/ideas", { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(values) });
      const result = (await response.json()) as { ideas?: Idea[]; error?: string };
      if (!response.ok || !result.ideas) throw new Error(result.error ?? "Не удалось создать идеи");
      setIdeas(result.ideas); setStep(1);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Неизвестная ошибка"); }
    finally { setBusy(false); }
  }

  async function generateScript(idea: Idea) {
    setBusy(true); setError(null); setSelectedIdea(idea);
    try {
      const response = await fetch("/api/ai/script", {
        method: "POST", headers: { "content-type": "application/json" },
        body: JSON.stringify({ brief: form.getValues(), idea }),
      });
      const result = (await response.json()) as { script?: GeneratedScript; error?: string };
      if (!response.ok || !result.script) throw new Error(result.error ?? "Не удалось создать сценарий");
      setScript(result.script); setStep(2);
    } catch (reason) { setError(reason instanceof Error ? reason.message : "Неизвестная ошибка"); }
    finally { setBusy(false); }
  }

  function next() { setStep((current) => Math.min(steps.length - 1, current + 1)); }
  function previous() { setStep((current) => Math.max(0, current - 1)); }

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div><p className="text-xs font-bold uppercase tracking-[0.16em] text-[#9d8cff]">Новый проект</p><h1 className="mt-1 text-2xl font-black md:text-3xl">{steps[step]}</h1></div>
        <span className="pill px-3 py-1.5 text-xs text-[var(--muted)]">{step + 1} / {steps.length}</span>
      </div>
      <div className="flex gap-1.5 overflow-hidden" aria-label={`Шаг ${step + 1} из ${steps.length}`}>
        {steps.map((label, index) => <div className={`h-1.5 flex-1 rounded-full ${index <= step ? "bg-gradient-to-r from-[#a88cff] to-[#62d9ff]" : "bg-[#242735]"}`} key={label} />)}
      </div>

      {error && <div role="alert" className="flex gap-3 rounded-2xl border border-rose-400/25 bg-rose-400/8 p-4 text-sm text-rose-100"><AlertTriangle className="shrink-0" size={19} /><div><strong>Операция не завершена.</strong><p className="mt-1 text-rose-100/75">{error}. Деньги не списаны.</p></div></div>}

      {step === 0 && <TopicStep form={form} onSubmit={generateIdeas} busy={busy} />}
      {step === 1 && <IdeasStep ideas={ideas} busy={busy} onSelect={generateScript} onRetry={() => void generateIdeas(form.getValues())} />}
      {step === 2 && <ScriptStep script={script} setScript={setScript} onNext={next} />}
      {step === 3 && <VoiceStep onNext={next} />}
      {step === 4 && <MediaStep onNext={next} />}
      {step === 5 && <StoryboardStep script={script} onNext={next} />}
      {step === 6 && <SubtitleStep onNext={next} />}
      {step === 7 && <MusicStep onNext={next} />}
      {step === 8 && <RenderStep onNext={next} />}
      {step === 9 && <PreviewStep title={selectedIdea?.title ?? form.getValues("topic")} />}

      {step > 0 && <button className="inline-flex items-center gap-2 py-2 text-sm font-semibold text-[var(--muted)]" onClick={previous}><ArrowLeft size={17} /> Назад</button>}
    </div>
  );
}

type TopicProps = { form: UseFormReturn<ProjectBrief>; onSubmit: (values: ProjectBrief) => Promise<void>; busy: boolean };
function TopicStep({ form, onSubmit, busy }: TopicProps) {
  const { register, handleSubmit, formState: { errors } } = form;
  return (
    <form className="card grid gap-4 p-4 md:grid-cols-2 md:p-6" onSubmit={handleSubmit(onSubmit)}>
      <Field label="Название аниме" error={errors.animeTitle?.message}><input className="field" placeholder="Например, оригинальный мир или произведение" {...register("animeTitle")} /></Field>
      <Field label="Тема ролика" error={errors.topic?.message}><input className="field" placeholder="Что хотите рассказать?" {...register("topic")} /></Field>
      <Field label="Персонажи"><input className="field" placeholder="Через запятую — необязательно" {...register("characters")} /></Field>
      <SelectField label="Формат" options={VIDEO_FORMATS} register={register("format")} />
      <SelectField label="Настроение" options={MOODS} register={register("mood")} />
      <SelectField label="Продолжительность" options={DURATIONS.map((value) => `${value}`)} suffix=" секунд" register={register("durationSeconds", { valueAsNumber: true })} />
      <SelectField label="Платформа" options={["TikTok", "YouTube Shorts", "Instagram Reels"]} register={register("platform")} />
      <SelectField label="Язык" options={["Русский", "Украинский", "Английский"]} register={register("language")} />
      <SelectField label="Спойлеры" options={SPOILER_LEVELS} register={register("spoilerLevel")} />
      <SelectField label="Возрастная категория" options={["0+", "6+", "12+", "16+", "18+"]} register={register("ageRating")} />
      <Field label="Дополнительные инструкции" className="md:col-span-2"><textarea className="field min-h-28 resize-y" placeholder="Тон, структура, факты, которых нужно избегать…" {...register("instructions")} /></Field>
      <div className="md:col-span-2 flex flex-col gap-3 border-t border-[var(--border)] pt-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 text-xs text-[var(--muted)]"><CircleDollarSign size={17} className="text-emerald-300" />Оценка: локальный mock — бесплатно; production покажет цену провайдера</div>
        <button className="primary inline-flex items-center justify-center gap-2 px-5 disabled:opacity-50" disabled={busy} type="submit">{busy ? <LoaderCircle className="animate-spin" size={18} /> : <WandSparkles size={18} />} Предложить 5 идей</button>
      </div>
    </form>
  );
}

function IdeasStep({ ideas, busy, onSelect, onRetry }: { ideas: Idea[]; busy: boolean; onSelect: (idea: Idea) => Promise<void>; onRetry: () => void }) {
  return (
    <div className="space-y-3">
      {ideas.map((idea, index) => (
        <article className="card p-4 md:p-5" key={idea.id}>
          <div className="flex gap-3"><span className="grid size-8 shrink-0 place-items-center rounded-xl bg-[#9c80ff]/15 text-sm font-black text-[#b8a6ff]">{index + 1}</span><div className="min-w-0 flex-1"><h2 className="font-extrabold md:text-lg">{idea.title}</h2><p className="mt-2 text-sm leading-6 text-[#b5bac8]">{idea.description}</p><blockquote className="mt-3 border-l-2 border-[#8e76ff] pl-3 text-sm text-white">«{idea.hook}»</blockquote></div></div>
          <div className="mt-4 flex flex-wrap gap-2 text-xs text-[var(--muted)]"><span className="pill px-2.5 py-1">{idea.format}</span><span className="pill px-2.5 py-1">{idea.durationSeconds} сек</span><Risk label={`Факты: ${idea.factRisk}`} risk={idea.factRisk} /><Risk label={`Права: ${idea.copyrightRisk}`} risk={idea.copyrightRisk} /></div>
          <button className="secondary mt-4 inline-flex w-full items-center justify-center gap-2 px-4 sm:w-auto" disabled={busy} onClick={() => void onSelect(idea)}>{busy ? <LoaderCircle className="animate-spin" size={17} /> : <Sparkles size={17} />} Выбрать и создать сценарий</button>
        </article>
      ))}
      <button className="inline-flex items-center gap-2 py-2 text-sm font-semibold text-[#ae9cff]" onClick={onRetry}><RotateCcw size={16} /> Другие идеи</button>
    </div>
  );
}

function ScriptStep({ script, setScript, onNext }: { script: GeneratedScript | null; setScript: (value: GeneratedScript) => void; onNext: () => void }) {
  const text = script?.text ?? "";
  const metrics = useMemo(() => ({ words: text.trim() ? text.trim().split(/\s+/u).length : 0, chars: text.length }), [text]);
  if (!script) return <Empty text="Сценарий ещё не создан" />;
  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
      <section className="card p-4 md:p-6">
        <label htmlFor="script" className="font-bold">Текст сценария</label>
        <textarea id="script" className="field mt-3 min-h-[28rem] resize-y leading-7" value={script.text} onChange={(event) => setScript({ ...script, text: event.target.value })} />
        <div className="mt-3 flex flex-wrap gap-2 text-xs text-[var(--muted)]"><span>{metrics.chars} символов</span><span>•</span><span>{metrics.words} слов</span><span>•</span><span>≈ {Math.ceil(script.estimatedSeconds)} сек</span></div>
        <div className="mt-4 flex flex-wrap gap-2">{["Сделать короче", "Динамичнее", "Добавить интригу", "Убрать спойлеры", "Изменить концовку", "Изменить призыв"].map((action) => <button className="secondary px-3 text-xs" key={action}>{action}</button>)}</div>
        <button className="primary mt-5 inline-flex w-full items-center justify-center gap-2 px-5 sm:w-auto" onClick={onNext}><Save size={18} /> Сохранить и перейти к озвучке</button>
      </section>
      <aside className="space-y-4">
        <div className="card p-4"><h3 className="font-bold">Проверка</h3><p className="mt-2 text-sm text-[var(--muted)]">Скорость речи: ≈ {Math.round(metrics.words / Math.max(script.estimatedSeconds / 60, 0.1))} слов/мин</p></div>
        <div className="card p-4"><h3 className="flex items-center gap-2 font-bold"><AlertTriangle className="text-amber-300" size={18} /> Проверить вручную</h3>{script.claimsToVerify.length ? <ul className="mt-3 space-y-2 text-sm text-[#c7cbd6]">{script.claimsToVerify.map((claim) => <li key={claim}>• {claim}</li>)}</ul> : <p className="mt-2 text-sm text-[var(--muted)]">Явных утверждений не найдено.</p>}</div>
      </aside>
    </div>
  );
}

function VoiceStep({ onNext }: { onNext: () => void }) {
  return <StageCard icon={Mic2} title="ИИ-озвучка" description="Выберите голос и стиль. Клонирование голосов реальных людей в MVP не поддерживается.">
    <div className="grid gap-3 sm:grid-cols-2"><Select label="Тип голоса" options={["Мужской", "Женский", "Диктор", "Молодой", "Глубокий"]} /><Select label="Стиль" options={["Спокойный", "Энергичный", "Драматичный", "Юмористический", "Загадочный", "Эпический"]} /></div>
    <label className="mt-4 block text-sm font-semibold">Скорость <input aria-label="Скорость голоса" className="mt-3 w-full accent-[#9a80ff]" type="range" min="0.75" max="1.25" step="0.05" defaultValue="1" /></label>
    <div className="mt-5 flex flex-col gap-2 sm:flex-row"><button className="secondary inline-flex items-center justify-center gap-2 px-4"><Play size={17} /> Предпрослушивание</button><button className="primary inline-flex items-center justify-center gap-2 px-5"><Sparkles size={17} /> Создать озвучку</button></div>
    <CostNotice text="До запуска production-провайдер вернёт оценку. Без ключа используется явно помеченный mock." />
    <Continue onClick={onNext} />
  </StageCard>;
}

function MediaStep({ onNext }: { onNext: () => void }) {
  const [confirmed, setConfirmed] = useState(false);
  return <StageCard icon={ImagePlus} title="Визуальные материалы" description="Изображения и короткие видео загружаются напрямую в приватное хранилище. Серии и DRM-контент не скачиваются.">
    <label className="flex items-start gap-3 rounded-2xl border border-[#34384a] bg-black/20 p-4 text-sm leading-6"><input className="mt-1 size-5 accent-[#9b80ff]" type="checkbox" checked={confirmed} onChange={(event) => setConfirmed(event.target.checked)} /><span><strong>Я подтверждаю, что имею необходимые права или разрешение на использование загружаемых материалов.</strong><br /><span className="text-[var(--muted)]">Монтаж, эффекты, субтитры и ИИ-озвучка сами по себе не гарантируют отсутствие нарушения авторских прав.</span></span></label>
    <label className={`mt-4 grid min-h-40 place-items-center rounded-2xl border border-dashed text-center ${confirmed ? "cursor-pointer border-[#6e5ab1] bg-[#7760cd]/5" : "cursor-not-allowed border-[#313440] opacity-45"}`}><input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp,video/mp4,video/webm" multiple disabled={!confirmed} /><div><ImagePlus className="mx-auto" /><p className="mt-2 font-semibold">Выбрать изображения или видео</p><p className="mt-1 text-xs text-[var(--muted)]">MIME и содержимое будут проверены сервером</p></div></label>
    <Continue onClick={onNext} disabled={!confirmed} />
  </StageCard>;
}

function StoryboardStep({ script, onNext }: { script: GeneratedScript | null; onNext: () => void }) {
  const scenes = (script?.text ?? "").split(/[.!?]\s+/u).filter(Boolean).slice(0, 5);
  return <StageCard icon={Film} title="Раскадровка" description="Автоматическая черновая разбивка. Порядок и длительность можно изменить.">
    <div className="space-y-3">{(scenes.length ? scenes : ["Хук", "Основная мысль", "Финальный призыв"]).map((scene, index) => <div className="flex gap-3 rounded-2xl border border-[var(--border)] bg-black/20 p-3" key={`${scene}-${index}`}><span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#8c74e8]/15 text-sm font-bold">{index + 1}</span><div><p className="text-sm leading-6">{scene}</p><p className="mt-1 text-xs text-[var(--muted)]">≈ 4.0 сек · материал не выбран · плавный zoom</p></div></div>)}</div>
    <Continue onClick={onNext} />
  </StageCard>;
}

function SubtitleStep({ onNext }: { onNext: () => void }) {
  return <StageCard icon={Subtitles} title="Субтитры" description="Строки, слова и karaoke-подсветка. Текст остаётся в безопасной зоне TikTok/Reels.">
    <div className="grid gap-3 sm:grid-cols-2"><Select label="Режим" options={["Строками", "По словам", "Karaoke"]} /><Select label="Положение" options={["Ниже центра", "По центру", "Сверху"]} /></div>
    <div className="mt-4 rounded-2xl bg-[#090a0e] p-5 text-center"><span className="inline-block rounded-lg bg-black/70 px-3 py-2 text-xl font-black [text-shadow:0_2px_8px_#000]">ЭТО ИЗМЕНИТ ВАШ ВЗГЛЯД</span><p className="mt-4 text-xs text-emerald-300">Безопасная зона: ошибок не найдено</p></div>
    <Continue onClick={onNext} />
  </StageCard>;
}

function MusicStep({ onNext }: { onNext: () => void }) {
  return <StageCard icon={Play} title="Музыка" description="Можно работать без музыки или загрузить собственную/лицензированную дорожку с подтверждением прав.">
    <div className="grid gap-2 sm:grid-cols-3">{["Без музыки", "Загрузить свою", "Лицензированная"].map((label) => <button className="secondary px-3" key={label}>{label}</button>)}</div>
    <p className="mt-4 text-sm text-[var(--muted)]">При добавлении музыки включается автоматическое приглушение под голос и нормализация громкости.</p>
    <Continue onClick={onNext} />
  </StageCard>;
}

function RenderStep({ onNext }: { onNext: () => void }) {
  const [queued, setQueued] = useState(false);
  return <StageCard icon={Film} title="Серверный рендер" description="MP4 · 1080×1920 · 9:16 · 30 FPS · H.264 + AAC. FFmpeg запускается отдельным worker без shell-интерполяции.">
    <div className="rounded-2xl border border-[var(--border)] bg-black/20 p-4">
      <div className="flex items-center justify-between text-sm"><span>Статус</span><span className={queued ? "text-sky-300" : "text-[var(--muted)]"}>{queued ? "ожидает worker" : "не запущен"}</span></div>
      <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#242735]"><div className={`h-full bg-gradient-to-r from-[#9b7cff] to-[#5fdcff] transition-all ${queued ? "w-[8%]" : "w-0"}`} /></div>
    </div>
    <CostNotice text="Перед постановкой в очередь сервер проверит дневной, месячный и проектный лимиты." />
    <button className="primary mt-5 inline-flex w-full items-center justify-center gap-2 px-5 sm:w-auto" onClick={() => setQueued(true)}><Film size={18} /> Запустить рендер</button>
    {queued && <Continue onClick={onNext} label="Открыть предпросмотр" />}
  </StageCard>;
}

function PreviewStep({ title }: { title: string }) {
  return <div className="grid gap-4 xl:grid-cols-[380px_1fr]">
    <div className="mx-auto aspect-[9/16] w-full max-w-[380px] overflow-hidden rounded-[2rem] border border-[#34384b] bg-[radial-gradient(circle_at_50%_30%,#433676,#0b0c12_66%)] shadow-2xl">
      <div className="grid h-full place-items-center p-8 text-center"><div><Film className="mx-auto text-[#a991ff]" size={44} /><p className="mt-4 text-xl font-black">Предпросмотр появится после рендера</p><p className="mt-2 text-sm text-[#b8bdcb]">Файл остаётся приватным и открывается по короткой signed URL.</p></div></div>
    </div>
    <section className="card p-5"><p className="text-xs font-bold uppercase tracking-widest text-[#9f8bff]">Пакет публикации</p><h2 className="mt-2 text-2xl font-black">{title || "Новый ролик"}</h2><div className="mt-5 space-y-3 text-sm text-[#c5c9d4]"><p>video.mp4 · thumbnail.jpg · subtitles.srt/.vtt</p><p>script.txt · voiceover.mp3 · title.txt · description.txt</p><p>hashtags.txt · metadata.json · sources.json · license-report.json</p><p>project-summary.html · ZIP-пакет</p></div><div className="mt-6 grid gap-2 sm:grid-cols-2"><button className="primary px-4">Скачать видео</button><button className="secondary px-4">Скачать ZIP</button></div><button className="secondary mt-2 w-full px-4">Подтвердить готовность</button></section>
  </div>;
}

function StageCard({ icon: Icon, title, description, children }: { icon: typeof Film; title: string; description: string; children: React.ReactNode }) {
  return <section className="card p-4 md:p-6"><div className="flex gap-3"><span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[#967aff]/12 text-[#aa96ff]"><Icon size={22} /></span><div><h2 className="text-lg font-extrabold">{title}</h2><p className="mt-1 max-w-2xl text-sm leading-6 text-[var(--muted)]">{description}</p></div></div><div className="mt-6">{children}</div></section>;
}
function Continue({ onClick, disabled, label = "Продолжить" }: { onClick: () => void; disabled?: boolean; label?: string }) { return <button className="primary mt-6 inline-flex w-full items-center justify-center gap-2 px-5 disabled:opacity-40 sm:w-auto" disabled={disabled} onClick={onClick}>{label} <ArrowRight size={18} /></button>; }
function Empty({ text }: { text: string }) { return <div className="card grid min-h-48 place-items-center text-[var(--muted)]">{text}</div>; }
function CostNotice({ text }: { text: string }) { return <p className="mt-4 flex gap-2 rounded-xl bg-emerald-400/5 p-3 text-xs leading-5 text-emerald-100/70"><CircleDollarSign className="shrink-0 text-emerald-300" size={17} />{text}</p>; }
function Risk({ label, risk }: { label: string; risk: Idea["factRisk"] }) { const color = risk === "низкий" ? "text-emerald-300" : risk === "средний" ? "text-amber-300" : "text-rose-300"; return <span className={`pill px-2.5 py-1 ${color}`}>{label}</span>; }
function Field({ label, error, className = "", children }: { label: string; error?: string; className?: string; children: React.ReactNode }) { return <label className={`block text-sm font-semibold ${className}`}>{label}{<div className="mt-2">{children}</div>}{error && <span className="mt-1 block text-xs text-rose-300">{error}</span>}</label>; }
function Select({ label, options }: { label: string; options: readonly string[] }) { return <label className="block text-sm font-semibold">{label}<span className="relative mt-2 block"><select className="field appearance-none">{options.map((option) => <option key={option}>{option}</option>)}</select><ChevronDown className="pointer-events-none absolute right-3 top-3.5 text-[var(--muted)]" size={18} /></span></label>; }
function SelectField({ label, options, suffix = "", register }: { label: string; options: readonly string[]; suffix?: string; register: UseFormRegisterReturn }) { return <label className="block text-sm font-semibold">{label}<span className="relative mt-2 block"><select className="field appearance-none" {...register}>{options.map((option) => <option key={option} value={option}>{option}{suffix}</option>)}</select><ChevronDown className="pointer-events-none absolute right-3 top-3.5 text-[var(--muted)]" size={18} /></span></label>; }
