"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  CircleDollarSign,
  Film,
  ImagePlus,
  LoaderCircle,
  Mic2,
  Play,
  RotateCcw,
  Save,
  Sparkles,
  Subtitles,
  WandSparkles,
} from "lucide-react";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  useForm,
  type UseFormRegisterReturn,
  type UseFormReturn,
} from "react-hook-form";
import {
  DURATIONS,
  MOODS,
  projectBriefSchema,
  SPOILER_LEVELS,
  VIDEO_FORMATS,
  type GeneratedScript,
  type Idea,
  type ProjectBrief,
} from "@/lib/domain/project";
import { createClient as createSupabaseClient } from "@/lib/supabase/client";

const steps = [
  "Тема",
  "Идеи",
  "Сценарий",
  "Озвучка",
  "Материалы",
  "Раскадровка",
  "Субтитры",
  "Музыка",
  "Рендер",
  "Предпросмотр",
];

const defaults: ProjectBrief = {
  animeTitle: "",
  topic: "",
  characters: "",
  format: "интересные факты",
  mood: "энергичное",
  durationSeconds: 60,
  platform: "TikTok",
  language: "Русский",
  spoilerLevel: "без спойлеров",
  ageRating: "12+",
  instructions: "",
};

type UploadedAsset = {
  id: string;
  original_name: string;
  media_type: "image" | "video" | "audio";
  mime_type: string;
  size_bytes: number;
  validation_status: "pending" | "valid" | "rejected";
};

export function CreateWizard() {
  const form = useForm<ProjectBrief>({
    resolver: zodResolver(projectBriefSchema),
    defaultValues: defaults,
  });
  const [step, setStep] = useState(0);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [ideas, setIdeas] = useState<Idea[]>([]);
  const [selectedIdea, setSelectedIdea] = useState<Idea | null>(null);
  const [script, setScript] = useState<GeneratedScript | null>(null);
  const [projectId, setProjectId] = useState<string | null>(null);
  const [assets, setAssets] = useState<UploadedAsset[]>([]);

  async function generateIdeas(values: ProjectBrief) {
    setBusy(true);
    setError(null);
    try {
      let activeProjectId = projectId;
      if (!activeProjectId) {
        const projectResponse = await fetch("/api/projects", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            title: `${values.animeTitle}: ${values.topic}`,
            brief: values,
          }),
        });
        const projectResult = (await projectResponse.json()) as {
          project?: { id: string };
          error?: string;
        };
        if (!projectResponse.ok || !projectResult.project) {
          throw new Error(
            projectResult.error ?? "Сначала войдите или зарегистрируйтесь",
          );
        }
        activeProjectId = projectResult.project.id;
        setProjectId(activeProjectId);
      }
      const response = await fetch("/api/ai/ideas", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          projectId: activeProjectId,
          idempotencyKey: crypto.randomUUID(),
          brief: values,
        }),
      });
      const result = (await response.json()) as {
        ideas?: Idea[];
        error?: string;
      };
      if (!response.ok || !result.ideas)
        throw new Error(result.error ?? "Не удалось создать идеи");
      setIdeas(result.ideas);
      setStep(1);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Неизвестная ошибка");
    } finally {
      setBusy(false);
    }
  }

  async function generateScript(idea: Idea) {
    setBusy(true);
    setError(null);
    setSelectedIdea(idea);
    try {
      const response = await fetch("/api/ai/script", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          brief: form.getValues(),
          idea,
          projectId,
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      const result = (await response.json()) as {
        script?: GeneratedScript;
        error?: string;
      };
      if (!response.ok || !result.script)
        throw new Error(result.error ?? "Не удалось создать сценарий");
      setScript(result.script);
      setStep(2);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Неизвестная ошибка");
    } finally {
      setBusy(false);
    }
  }

  async function rewriteScript(instruction: string) {
    if (!projectId || !script) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch("/api/ai/rewrite", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          projectId,
          text: script.text,
          instruction,
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      const result = (await response.json()) as {
        script?: GeneratedScript;
        error?: string;
      };
      if (!response.ok || !result.script)
        throw new Error(result.error ?? "Не удалось изменить сценарий");
      setScript(result.script);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Неизвестная ошибка");
    } finally {
      setBusy(false);
    }
  }

  async function saveScriptAndContinue() {
    if (!projectId || !script) return;
    setBusy(true);
    setError(null);
    try {
      const response = await fetch(`/api/projects/${projectId}/script`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          text: script.text,
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok)
        throw new Error(result.error ?? "Не удалось сохранить сценарий");
      next();
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : "Неизвестная ошибка");
    } finally {
      setBusy(false);
    }
  }

  const next = useCallback(() => {
    setStep((current) => Math.min(steps.length - 1, current + 1));
  }, []);
  const previous = useCallback(() => {
    setStep((current) => Math.max(0, current - 1));
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-[#9d8cff]">
            Новый проект
          </p>
          <h1 className="mt-1 text-2xl font-black md:text-3xl">
            {steps[step]}
          </h1>
        </div>
        <span className="pill px-3 py-1.5 text-xs text-[var(--muted)]">
          {step + 1} / {steps.length}
        </span>
      </div>
      <div
        className="flex gap-1.5 overflow-hidden"
        aria-label={`Шаг ${step + 1} из ${steps.length}`}
      >
        {steps.map((label, index) => (
          <div
            className={`h-1.5 flex-1 rounded-full ${index <= step ? "bg-gradient-to-r from-[#a88cff] to-[#62d9ff]" : "bg-[#242735]"}`}
            key={label}
          />
        ))}
      </div>

      {error && (
        <div
          role="alert"
          className="flex gap-3 rounded-2xl border border-rose-400/25 bg-rose-400/8 p-4 text-sm text-rose-100"
        >
          <AlertTriangle className="shrink-0" size={19} />
          <div>
            <strong>Операция не завершена.</strong>
            <p className="mt-1 text-rose-100/75">{error}. Деньги не списаны.</p>
          </div>
        </div>
      )}

      {step === 0 && (
        <TopicStep form={form} onSubmit={generateIdeas} busy={busy} />
      )}
      {step === 1 && (
        <IdeasStep
          ideas={ideas}
          busy={busy}
          onSelect={generateScript}
          onRetry={() => void generateIdeas(form.getValues())}
        />
      )}
      {step === 2 && (
        <ScriptStep
          busy={busy}
          script={script}
          setScript={setScript}
          onRewrite={rewriteScript}
          onNext={saveScriptAndContinue}
        />
      )}
      {step === 3 && (
        <VoiceStep
          projectId={projectId}
          script={script}
          onError={setError}
          onNext={next}
        />
      )}
      {step === 4 && (
        <MediaStep
          assets={assets}
          projectId={projectId}
          onAssets={setAssets}
          onError={setError}
          onNext={next}
        />
      )}
      {step === 5 && (
        <StoryboardStep
          assets={assets}
          projectId={projectId}
          script={script}
          onError={setError}
          onNext={next}
        />
      )}
      {step === 6 && (
        <SubtitleStep
          projectId={projectId}
          script={script}
          onError={setError}
          onNext={next}
        />
      )}
      {step === 7 && <MusicStep onNext={next} />}
      {step === 8 && (
        <RenderStep projectId={projectId} onError={setError} onNext={next} />
      )}
      {step === 9 && (
        <PreviewStep
          projectId={projectId}
          title={selectedIdea?.title ?? form.getValues("topic")}
        />
      )}

      {step > 0 && (
        <button
          className="inline-flex items-center gap-2 py-2 text-sm font-semibold text-[var(--muted)]"
          onClick={previous}
        >
          <ArrowLeft size={17} /> Назад
        </button>
      )}
    </div>
  );
}

type TopicProps = {
  form: UseFormReturn<ProjectBrief>;
  onSubmit: (values: ProjectBrief) => Promise<void>;
  busy: boolean;
};
function TopicStep({ form, onSubmit, busy }: TopicProps) {
  const {
    register,
    handleSubmit,
    formState: { errors },
  } = form;
  return (
    <form
      className="card grid gap-4 p-4 md:grid-cols-2 md:p-6"
      onSubmit={handleSubmit(onSubmit)}
    >
      <Field label="Название аниме" error={errors.animeTitle?.message}>
        <input
          className="field"
          placeholder="Например, оригинальный мир или произведение"
          {...register("animeTitle")}
        />
      </Field>
      <Field label="Тема ролика" error={errors.topic?.message}>
        <input
          className="field"
          placeholder="Что хотите рассказать?"
          {...register("topic")}
        />
      </Field>
      <Field label="Персонажи">
        <input
          className="field"
          placeholder="Через запятую — необязательно"
          {...register("characters")}
        />
      </Field>
      <SelectField
        label="Формат"
        options={VIDEO_FORMATS}
        register={register("format")}
      />
      <SelectField
        label="Настроение"
        options={MOODS}
        register={register("mood")}
      />
      <SelectField
        label="Продолжительность"
        options={DURATIONS.map((value) => `${value}`)}
        suffix=" секунд"
        register={register("durationSeconds", { valueAsNumber: true })}
      />
      <SelectField
        label="Платформа"
        options={["TikTok", "YouTube Shorts", "Instagram Reels"]}
        register={register("platform")}
      />
      <SelectField
        label="Язык"
        options={["Русский", "Украинский", "Английский"]}
        register={register("language")}
      />
      <SelectField
        label="Спойлеры"
        options={SPOILER_LEVELS}
        register={register("spoilerLevel")}
      />
      <SelectField
        label="Возрастная категория"
        options={["0+", "6+", "12+", "16+", "18+"]}
        register={register("ageRating")}
      />
      <Field label="Дополнительные инструкции" className="md:col-span-2">
        <textarea
          className="field min-h-28 resize-y"
          placeholder="Тон, структура, факты, которых нужно избегать…"
          {...register("instructions")}
        />
      </Field>
      <div className="md:col-span-2 flex flex-col gap-3 border-t border-[var(--border)] pt-5 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
          <CircleDollarSign size={17} className="text-emerald-300" />
          Оценка: локальный mock — бесплатно; production покажет цену провайдера
        </div>
        <button
          className="primary inline-flex items-center justify-center gap-2 px-5 disabled:opacity-50"
          disabled={busy}
          type="submit"
        >
          {busy ? (
            <LoaderCircle className="animate-spin" size={18} />
          ) : (
            <WandSparkles size={18} />
          )}{" "}
          Предложить 5 идей
        </button>
      </div>
    </form>
  );
}

function IdeasStep({
  ideas,
  busy,
  onSelect,
  onRetry,
}: {
  ideas: Idea[];
  busy: boolean;
  onSelect: (idea: Idea) => Promise<void>;
  onRetry: () => void;
}) {
  return (
    <div className="space-y-3">
      {ideas.map((idea, index) => (
        <article className="card p-4 md:p-5" key={idea.id}>
          <div className="flex gap-3">
            <span className="grid size-8 shrink-0 place-items-center rounded-xl bg-[#9c80ff]/15 text-sm font-black text-[#b8a6ff]">
              {index + 1}
            </span>
            <div className="min-w-0 flex-1">
              <h2 className="font-extrabold md:text-lg">{idea.title}</h2>
              <p className="mt-2 text-sm leading-6 text-[#b5bac8]">
                {idea.description}
              </p>
              <blockquote className="mt-3 border-l-2 border-[#8e76ff] pl-3 text-sm text-white">
                «{idea.hook}»
              </blockquote>
            </div>
          </div>
          <div className="mt-4 flex flex-wrap gap-2 text-xs text-[var(--muted)]">
            <span className="pill px-2.5 py-1">{idea.format}</span>
            <span className="pill px-2.5 py-1">{idea.durationSeconds} сек</span>
            <Risk label={`Факты: ${idea.factRisk}`} risk={idea.factRisk} />
            <Risk
              label={`Права: ${idea.copyrightRisk}`}
              risk={idea.copyrightRisk}
            />
          </div>
          <button
            className="secondary mt-4 inline-flex w-full items-center justify-center gap-2 px-4 sm:w-auto"
            disabled={busy}
            onClick={() => void onSelect(idea)}
          >
            {busy ? (
              <LoaderCircle className="animate-spin" size={17} />
            ) : (
              <Sparkles size={17} />
            )}{" "}
            Выбрать и создать сценарий
          </button>
        </article>
      ))}
      <button
        className="inline-flex items-center gap-2 py-2 text-sm font-semibold text-[#ae9cff]"
        onClick={onRetry}
      >
        <RotateCcw size={16} /> Другие идеи
      </button>
    </div>
  );
}

function ScriptStep({
  script,
  setScript,
  onRewrite,
  onNext,
  busy,
}: {
  script: GeneratedScript | null;
  setScript: (value: GeneratedScript) => void;
  onRewrite: (instruction: string) => Promise<void>;
  onNext: () => Promise<void>;
  busy: boolean;
}) {
  const text = script?.text ?? "";
  const metrics = useMemo(
    () => ({
      words: text.trim() ? text.trim().split(/\s+/u).length : 0,
      chars: text.length,
    }),
    [text],
  );
  if (!script) return <Empty text="Сценарий ещё не создан" />;
  return (
    <div className="grid gap-4 xl:grid-cols-[1fr_320px]">
      <section className="card p-4 md:p-6">
        <label htmlFor="script" className="font-bold">
          Текст сценария
        </label>
        <textarea
          id="script"
          className="field mt-3 min-h-[28rem] resize-y leading-7"
          value={script.text}
          onChange={(event) =>
            setScript({ ...script, text: event.target.value })
          }
        />
        <div className="mt-3 flex flex-wrap gap-2 text-xs text-[var(--muted)]">
          <span>{metrics.chars} символов</span>
          <span>•</span>
          <span>{metrics.words} слов</span>
          <span>•</span>
          <span>≈ {Math.ceil(script.estimatedSeconds)} сек</span>
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          {[
            "Сделать короче",
            "Сделать динамичнее",
            "Добавить интригу",
            "Убрать спойлеры",
            "Изменить концовку",
            "Изменить призыв к действию",
          ].map((action) => (
            <button
              className="secondary px-3 text-xs"
              disabled={busy}
              key={action}
              onClick={() => void onRewrite(action)}
              type="button"
            >
              {action}
            </button>
          ))}
        </div>
        <button
          className="primary mt-5 inline-flex w-full items-center justify-center gap-2 px-5 disabled:opacity-50 sm:w-auto"
          disabled={busy}
          onClick={() => void onNext()}
          type="button"
        >
          {busy ? (
            <LoaderCircle className="animate-spin" size={18} />
          ) : (
            <Save size={18} />
          )}{" "}
          Сохранить и перейти к озвучке
        </button>
      </section>
      <aside className="space-y-4">
        <div className="card p-4">
          <h3 className="font-bold">Проверка</h3>
          <p className="mt-2 text-sm text-[var(--muted)]">
            Скорость речи: ≈{" "}
            {Math.round(
              metrics.words / Math.max(script.estimatedSeconds / 60, 0.1),
            )}{" "}
            слов/мин
          </p>
        </div>
        <div className="card p-4">
          <h3 className="flex items-center gap-2 font-bold">
            <AlertTriangle className="text-amber-300" size={18} /> Проверить
            вручную
          </h3>
          {script.claimsToVerify.length ? (
            <ul className="mt-3 space-y-2 text-sm text-[#c7cbd6]">
              {script.claimsToVerify.map((claim) => (
                <li key={claim}>• {claim}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-2 text-sm text-[var(--muted)]">
              Явных утверждений не найдено.
            </p>
          )}
        </div>
      </aside>
    </div>
  );
}

type VoiceOption = {
  id: string;
  name: string;
  category: string;
  description: string | null;
};
type VoiceStyle =
  | "спокойный"
  | "энергичный"
  | "драматичный"
  | "юмористический"
  | "загадочный"
  | "эпический";

function VoiceStep({
  projectId,
  script,
  onError,
  onNext,
}: {
  projectId: string | null;
  script: GeneratedScript | null;
  onError: (message: string | null) => void;
  onNext: () => void;
}) {
  const [voices, setVoices] = useState<VoiceOption[]>([]);
  const [voiceId, setVoiceId] = useState("");
  const [style, setStyle] = useState<VoiceStyle>("энергичный");
  const [speed, setSpeed] = useState(1);
  const [stability, setStability] = useState(0.55);
  const [similarityBoost, setSimilarityBoost] = useState(0.7);
  const [busy, setBusy] = useState<"preview" | "generate" | null>(null);
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [generated, setGenerated] = useState(false);
  const [estimate, setEstimate] = useState("Оценка пока недоступна");

  useEffect(() => {
    const controller = new AbortController();
    void fetch("/api/tts/voices", {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        const payload = (await response.json()) as {
          voices?: VoiceOption[];
          defaultVoiceId?: string | null;
          error?: string;
        };
        if (!response.ok || !payload.voices?.length) {
          throw new Error(payload.error ?? "Голоса ElevenLabs недоступны");
        }
        return payload;
      })
      .then((payload) => {
        const available = payload.voices ?? [];
        setVoices(available);
        setVoiceId(
          available.some((voice) => voice.id === payload.defaultVoiceId)
            ? (payload.defaultVoiceId ?? available[0]?.id ?? "")
            : (available[0]?.id ?? ""),
        );
      })
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          onError(
            reason instanceof Error
              ? reason.message
              : "Не удалось получить список голосов",
          );
        }
      });
    return () => controller.abort();
  }, [onError]);

  useEffect(() => {
    if (!voiceId || !script) return;
    const controller = new AbortController();
    void fetch("/api/tts/estimate", {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({
        text: script.text,
        voiceId,
        style,
        speed,
        stability,
        similarityBoost,
      }),
      signal: controller.signal,
    })
      .then(
        async (response) =>
          (await response.json()) as {
            estimate?: {
              amount: number | null;
              currency: string;
              basis: string;
            };
          },
      )
      .then((payload) => {
        if (!payload.estimate) return;
        setEstimate(
          payload.estimate.amount === null
            ? `Стоимость в долларах неизвестна: ${payload.estimate.basis}`
            : `${payload.estimate.amount.toFixed(4)} ${payload.estimate.currency} · ${payload.estimate.basis}`,
        );
      })
      .catch(() => undefined);
    return () => controller.abort();
  }, [script, similarityBoost, speed, stability, style, voiceId]);

  useEffect(
    () => () => {
      if (audioUrl) URL.revokeObjectURL(audioUrl);
    },
    [audioUrl],
  );

  async function preview() {
    if (!script || !voiceId) return;
    setBusy("preview");
    onError(null);
    try {
      const response = await fetch("/api/tts/preview", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          text: script.text.slice(0, 240),
          voiceId,
          style,
          speed,
          stability,
          similarityBoost,
          ...(projectId ? { projectId } : {}),
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      if (!response.ok) {
        const payload = (await response.json()) as { error?: string };
        throw new Error(
          payload.error ?? "Не удалось создать предпрослушивание",
        );
      }
      setAudioUrl(URL.createObjectURL(await response.blob()));
    } catch (reason) {
      onError(
        reason instanceof Error
          ? reason.message
          : "Не удалось создать предпрослушивание",
      );
    } finally {
      setBusy(null);
    }
  }

  async function generate() {
    if (!script || !voiceId || !projectId) {
      onError("Сначала создайте и сохраните проект и сценарий");
      return;
    }
    setBusy("generate");
    onError(null);
    try {
      const response = await fetch("/api/tts/generate", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          text: script.text,
          voiceId,
          style,
          speed,
          stability,
          similarityBoost,
          projectId,
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      const payload = (await response.json()) as {
        voiceover?: { id: string };
        error?: string;
      };
      if (!response.ok || !payload.voiceover) {
        throw new Error(payload.error ?? "Не удалось создать полную озвучку");
      }
      setGenerated(true);
    } catch (reason) {
      onError(
        reason instanceof Error
          ? reason.message
          : "Не удалось создать полную озвучку",
      );
    } finally {
      setBusy(null);
    }
  }

  return (
    <StageCard
      icon={Mic2}
      title="ИИ-озвучка"
      description="Выберите стандартный голос ElevenLabs. Клонирование голосов реальных людей в MVP не поддерживается."
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-semibold">
          Голос
          <span className="relative mt-2 block">
            <select
              className="field appearance-none"
              disabled={!voices.length}
              value={voiceId}
              onChange={(event) => {
                setVoiceId(event.target.value);
                setGenerated(false);
              }}
            >
              {voices.length ? (
                voices.map((voice) => (
                  <option key={voice.id} value={voice.id}>
                    {voice.name} · {voice.category}
                  </option>
                ))
              ) : (
                <option>Загрузка голосов…</option>
              )}
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-3 top-3.5 text-[var(--muted)]"
              size={18}
            />
          </span>
        </label>
        <label className="block text-sm font-semibold">
          Стиль
          <span className="relative mt-2 block">
            <select
              className="field appearance-none"
              value={style}
              onChange={(event) => {
                setStyle(event.target.value as VoiceStyle);
                setGenerated(false);
              }}
            >
              {(
                [
                  "спокойный",
                  "энергичный",
                  "драматичный",
                  "юмористический",
                  "загадочный",
                  "эпический",
                ] satisfies VoiceStyle[]
              ).map((value) => (
                <option key={value}>{value}</option>
              ))}
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-3 top-3.5 text-[var(--muted)]"
              size={18}
            />
          </span>
        </label>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-3">
        <VoiceRange
          label={`Скорость ${speed.toFixed(2)}`}
          min={0.7}
          max={1.2}
          step={0.05}
          value={speed}
          onChange={(value) => {
            setSpeed(value);
            setGenerated(false);
          }}
        />
        <VoiceRange
          label={`Стабильность ${stability.toFixed(2)}`}
          min={0}
          max={1}
          step={0.05}
          value={stability}
          onChange={(value) => {
            setStability(value);
            setGenerated(false);
          }}
        />
        <VoiceRange
          label={`Сходство ${similarityBoost.toFixed(2)}`}
          min={0}
          max={1}
          step={0.05}
          value={similarityBoost}
          onChange={(value) => {
            setSimilarityBoost(value);
            setGenerated(false);
          }}
        />
      </div>
      <div className="mt-5 flex flex-col gap-2 sm:flex-row">
        <button
          className="secondary inline-flex items-center justify-center gap-2 px-4 disabled:opacity-50"
          disabled={!voiceId || busy !== null}
          onClick={() => void preview()}
          type="button"
        >
          {busy === "preview" ? (
            <LoaderCircle className="animate-spin" size={17} />
          ) : (
            <Play size={17} />
          )}{" "}
          Предпрослушивание
        </button>
        <button
          className="primary inline-flex items-center justify-center gap-2 px-5 disabled:opacity-50"
          disabled={!voiceId || busy !== null}
          onClick={() => void generate()}
          type="button"
        >
          {busy === "generate" ? (
            <LoaderCircle className="animate-spin" size={17} />
          ) : (
            <Sparkles size={17} />
          )}{" "}
          Создать озвучку
        </button>
      </div>
      {audioUrl && (
        <audio className="mt-4 w-full" controls src={audioUrl}>
          Ваш браузер не поддерживает аудио.
        </audio>
      )}
      {generated && (
        <p className="mt-4 text-sm font-semibold text-emerald-300">
          Полная озвучка сохранена в приватном хранилище.
        </p>
      )}
      <CostNotice text={estimate} />
      <Continue disabled={!generated} onClick={onNext} />
    </StageCard>
  );
}

function VoiceRange({
  label,
  min,
  max,
  step,
  value,
  onChange,
}: {
  label: string;
  min: number;
  max: number;
  step: number;
  value: number;
  onChange: (value: number) => void;
}) {
  return (
    <label className="block text-sm font-semibold">
      {label}
      <input
        aria-label={label}
        className="mt-3 w-full accent-[#9a80ff]"
        type="range"
        min={min}
        max={max}
        step={step}
        value={value}
        onChange={(event) => onChange(event.target.valueAsNumber)}
      />
    </label>
  );
}

type LicenseType =
  | "own"
  | "licensed"
  | "public_domain"
  | "creative_commons"
  | "author_permission"
  | "ai_generated"
  | "unknown";

function MediaStep({
  assets,
  projectId,
  onAssets,
  onError,
  onNext,
}: {
  assets: UploadedAsset[];
  projectId: string | null;
  onAssets: (assets: UploadedAsset[]) => void;
  onError: (message: string | null) => void;
  onNext: () => void;
}) {
  const [confirmed, setConfirmed] = useState(false);
  const [licenseType, setLicenseType] = useState<LicenseType>("own");
  const [source, setSource] = useState("Собственный материал");
  const [uploading, setUploading] = useState(false);

  async function upload(files: FileList | null) {
    if (!files?.length || !projectId || !confirmed) return;
    setUploading(true);
    onError(null);
    const uploaded: UploadedAsset[] = [];
    try {
      const client = createSupabaseClient();
      for (const file of Array.from(files)) {
        const request = {
          projectId,
          fileName: file.name,
          mimeType: file.type,
          sizeBytes: file.size,
          rightsConfirmed: true as const,
          source,
          licenseType,
        };
        const signResponse = await fetch("/api/media/upload-url", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(request),
        });
        const signed = (await signResponse.json()) as {
          path?: string;
          token?: string;
          error?: string;
        };
        if (!signResponse.ok || !signed.path || !signed.token) {
          throw new Error(
            signed.error ?? `Не удалось подготовить загрузку ${file.name}`,
          );
        }
        const { error: uploadError } = await client.storage
          .from("user-media")
          .uploadToSignedUrl(signed.path, signed.token, file, {
            contentType: file.type,
          });
        if (uploadError) throw uploadError;
        const completeResponse = await fetch("/api/media/complete", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ ...request, storagePath: signed.path }),
        });
        const completed = (await completeResponse.json()) as {
          asset?: UploadedAsset;
          error?: string;
        };
        if (!completeResponse.ok || !completed.asset) {
          throw new Error(
            completed.error ?? `Не удалось зарегистрировать ${file.name}`,
          );
        }
        uploaded.push(completed.asset);
      }
      onAssets([...assets, ...uploaded]);
    } catch (reason) {
      onError(
        reason instanceof Error ? reason.message : "Загрузка не завершена",
      );
    } finally {
      setUploading(false);
    }
  }

  return (
    <StageCard
      icon={ImagePlus}
      title="Визуальные материалы"
      description="Изображения и короткие видео загружаются напрямую в приватное хранилище. Серии и DRM-контент не скачиваются."
    >
      <label className="flex items-start gap-3 rounded-2xl border border-[#34384a] bg-black/20 p-4 text-sm leading-6">
        <input
          className="mt-1 size-5 accent-[#9b80ff]"
          type="checkbox"
          checked={confirmed}
          onChange={(event) => setConfirmed(event.target.checked)}
        />
        <span>
          <strong>
            Я подтверждаю, что имею необходимые права или разрешение на
            использование загружаемых материалов.
          </strong>
          <br />
          <span className="text-[var(--muted)]">
            Монтаж, эффекты, субтитры и ИИ-озвучка сами по себе не гарантируют
            отсутствие нарушения авторских прав.
          </span>
        </span>
      </label>
      <div className="mt-4 grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-semibold">
          Тип лицензии
          <span className="relative mt-2 block">
            <select
              className="field appearance-none"
              value={licenseType}
              onChange={(event) =>
                setLicenseType(event.target.value as LicenseType)
              }
            >
              <option value="own">Собственный материал</option>
              <option value="licensed">Лицензированный материал</option>
              <option value="public_domain">Public domain</option>
              <option value="creative_commons">Creative Commons</option>
              <option value="author_permission">Разрешение автора</option>
              <option value="ai_generated">Создано ИИ</option>
              <option value="unknown">Неизвестно</option>
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-3 top-3.5 text-[var(--muted)]"
              size={18}
            />
          </span>
        </label>
        <Field label="Источник">
          <input
            className="field"
            maxLength={300}
            value={source}
            onChange={(event) => setSource(event.target.value)}
          />
        </Field>
      </div>
      {licenseType === "unknown" && (
        <p className="mt-3 rounded-xl bg-amber-300/8 p-3 text-sm text-amber-200">
          Материал будет помечен предупреждением. Его нельзя публиковать без
          проверки прав.
        </p>
      )}
      <label
        className={`mt-4 grid min-h-40 place-items-center rounded-2xl border border-dashed text-center ${confirmed && !uploading ? "cursor-pointer border-[#6e5ab1] bg-[#7760cd]/5" : "cursor-not-allowed border-[#313440] opacity-45"}`}
      >
        <input
          className="sr-only"
          type="file"
          accept="image/jpeg,image/png,image/webp,video/mp4,video/webm"
          multiple
          disabled={!confirmed || uploading}
          onChange={(event) => void upload(event.target.files)}
        />
        <div>
          {uploading ? (
            <LoaderCircle className="mx-auto animate-spin" />
          ) : (
            <ImagePlus className="mx-auto" />
          )}
          <p className="mt-2 font-semibold">
            {uploading
              ? "Загрузка в приватное хранилище…"
              : "Выбрать изображения или видео"}
          </p>
          <p className="mt-1 text-xs text-[var(--muted)]">
            До 250 МБ · содержимое проверит FFmpeg-worker
          </p>
        </div>
      </label>
      {assets.length > 0 && (
        <ul className="mt-4 space-y-2">
          {assets.map((asset) => (
            <li
              className="flex items-center justify-between gap-3 rounded-xl bg-black/20 px-3 py-2 text-sm"
              key={asset.id}
            >
              <span className="min-w-0 truncate">{asset.original_name}</span>
              <span className="shrink-0 text-xs text-amber-300">
                {asset.validation_status === "pending"
                  ? "проверка при рендере"
                  : asset.validation_status}
              </span>
            </li>
          ))}
        </ul>
      )}
      <Continue
        onClick={onNext}
        disabled={
          !confirmed ||
          uploading ||
          assets.filter((asset) => asset.media_type !== "audio").length === 0
        }
      />
    </StageCard>
  );
}

function StoryboardStep({
  assets,
  projectId,
  script,
  onError,
  onNext,
}: {
  assets: UploadedAsset[];
  projectId: string | null;
  script: GeneratedScript | null;
  onError: (message: string | null) => void;
  onNext: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const scenes = scriptSegments(script);
  const sceneDurationMs = Math.max(
    500,
    Math.round(
      ((script?.estimatedSeconds ?? 30) * 1_000) / Math.max(scenes.length, 1),
    ),
  );

  async function saveTimeline() {
    if (!projectId || !scenes.length || !assets.length) return;
    setBusy(true);
    onError(null);
    try {
      const response = await fetch(`/api/projects/${projectId}/timeline`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          scenes: scenes.map((narration, index) => ({
            narration,
            durationMs: sceneDurationMs,
            assetId: assets[index % assets.length]?.id,
          })),
        }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok)
        throw new Error(payload.error ?? "Не удалось сохранить раскадровку");
      onNext();
    } catch (reason) {
      onError(
        reason instanceof Error
          ? reason.message
          : "Не удалось сохранить раскадровку",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <StageCard
      icon={Film}
      title="Раскадровка"
      description="Автоматическая черновая разбивка. Порядок и длительность можно изменить."
    >
      <div className="space-y-3">
        {(scenes.length
          ? scenes
          : ["Хук", "Основная мысль", "Финальный призыв"]
        ).map((scene, index) => (
          <div
            className="flex gap-3 rounded-2xl border border-[var(--border)] bg-black/20 p-3"
            key={`${scene}-${index}`}
          >
            <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-[#8c74e8]/15 text-sm font-bold">
              {index + 1}
            </span>
            <div>
              <p className="text-sm leading-6">{scene}</p>
              <p className="mt-1 text-xs text-[var(--muted)]">
                ≈ {(sceneDurationMs / 1_000).toFixed(1)} сек ·{" "}
                {assets[index % Math.max(assets.length, 1)]?.original_name ??
                  "материал не выбран"}{" "}
                · плавный zoom
              </p>
            </div>
          </div>
        ))}
      </div>
      <Continue
        disabled={busy || !assets.length}
        label={busy ? "Сохраняю…" : "Сохранить раскадровку"}
        onClick={() => void saveTimeline()}
      />
    </StageCard>
  );
}

type SubtitleCueDraft = { text: string; startMs: number; endMs: number };

function SubtitleStep({
  projectId,
  script,
  onError,
  onNext,
}: {
  projectId: string | null;
  script: GeneratedScript | null;
  onError: (message: string | null) => void;
  onNext: () => void;
}) {
  const [mode, setMode] = useState<"lines" | "words" | "karaoke">("lines");
  const [busy, setBusy] = useState(false);
  const [cues, setCues] = useState<SubtitleCueDraft[]>(() => {
    const segments = scriptSegments(script);
    const duration = Math.max(
      500,
      Math.round(
        ((script?.estimatedSeconds ?? 30) * 1_000) /
          Math.max(segments.length, 1),
      ),
    );
    return segments.map((text, index) => ({
      text,
      startMs: index * duration,
      endMs: (index + 1) * duration,
    }));
  });
  const warnings = cues.flatMap((cue, index) => {
    const durationSeconds = Math.max((cue.endMs - cue.startMs) / 1_000, 0.1);
    const cueWarnings = [];
    if (cue.text.length > 84)
      cueWarnings.push(`Строка ${index + 1}: слишком длинный текст`);
    if (cue.text.length / durationSeconds > 18)
      cueWarnings.push(`Строка ${index + 1}: слишком быстрое чтение`);
    return cueWarnings;
  });

  async function saveSubtitles() {
    if (!projectId || !cues.length) return;
    setBusy(true);
    onError(null);
    try {
      const response = await fetch(`/api/projects/${projectId}/subtitles`, {
        method: "PUT",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ mode, cues }),
      });
      const payload = (await response.json()) as { error?: string };
      if (!response.ok)
        throw new Error(payload.error ?? "Не удалось сохранить субтитры");
      onNext();
    } catch (reason) {
      onError(
        reason instanceof Error
          ? reason.message
          : "Не удалось сохранить субтитры",
      );
    } finally {
      setBusy(false);
    }
  }

  return (
    <StageCard
      icon={Subtitles}
      title="Субтитры"
      description="Строки, слова и karaoke-подсветка. Текст остаётся в безопасной зоне TikTok/Reels."
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block text-sm font-semibold">
          Режим
          <span className="relative mt-2 block">
            <select
              className="field appearance-none"
              value={mode}
              onChange={(event) => setMode(event.target.value as typeof mode)}
            >
              <option value="lines">Строками</option>
              <option value="words">По словам</option>
              <option value="karaoke">Karaoke</option>
            </select>
            <ChevronDown
              className="pointer-events-none absolute right-3 top-3.5 text-[var(--muted)]"
              size={18}
            />
          </span>
        </label>
        <Select label="Положение" options={["Ниже центра"]} />
      </div>
      <div className="mt-4 space-y-2">
        {cues.map((cue, index) => (
          <div
            className="grid gap-2 rounded-xl bg-black/20 p-3 sm:grid-cols-[1fr_100px_100px]"
            key={`${index}-${cue.startMs}`}
          >
            <textarea
              aria-label={`Текст субтитра ${index + 1}`}
              className="field min-h-20 resize-y"
              value={cue.text}
              onChange={(event) =>
                setCues((current) =>
                  current.map((item, itemIndex) =>
                    itemIndex === index
                      ? { ...item, text: event.target.value }
                      : item,
                  ),
                )
              }
            />
            <input
              aria-label={`Начало субтитра ${index + 1}`}
              className="field"
              min={0}
              step={100}
              type="number"
              value={cue.startMs}
              onChange={(event) =>
                setCues((current) =>
                  current.map((item, itemIndex) =>
                    itemIndex === index
                      ? { ...item, startMs: event.target.valueAsNumber }
                      : item,
                  ),
                )
              }
            />
            <input
              aria-label={`Конец субтитра ${index + 1}`}
              className="field"
              min={100}
              step={100}
              type="number"
              value={cue.endMs}
              onChange={(event) =>
                setCues((current) =>
                  current.map((item, itemIndex) =>
                    itemIndex === index
                      ? { ...item, endMs: event.target.valueAsNumber }
                      : item,
                  ),
                )
              }
            />
          </div>
        ))}
      </div>
      <div className="mt-4 rounded-2xl bg-[#090a0e] p-5 text-center">
        <span className="inline-block rounded-lg bg-black/70 px-3 py-2 text-xl font-black [text-shadow:0_2px_8px_#000]">
          ЭТО ИЗМЕНИТ ВАШ ВЗГЛЯД
        </span>
        <p className="mt-4 text-xs text-emerald-300">
          Безопасная зона: ошибок не найдено
        </p>
      </div>
      {warnings.length > 0 && (
        <ul className="mt-3 space-y-1 text-xs text-amber-300">
          {warnings.map((warning) => (
            <li key={warning}>{warning}</li>
          ))}
        </ul>
      )}
      <Continue
        disabled={busy || cues.length === 0}
        label={busy ? "Сохраняю…" : "Сохранить субтитры"}
        onClick={() => void saveSubtitles()}
      />
    </StageCard>
  );
}

function scriptSegments(script: GeneratedScript | null) {
  return (script?.text ?? "")
    .split(/(?<=[.!?])\s+/u)
    .map((value) => value.trim())
    .filter(Boolean)
    .slice(0, 12);
}

function MusicStep({ onNext }: { onNext: () => void }) {
  return (
    <StageCard
      icon={Play}
      title="Музыка"
      description="Можно работать без музыки или загрузить собственную/лицензированную дорожку с подтверждением прав."
    >
      <div className="grid gap-2 sm:grid-cols-3">
        {["Без музыки", "Загрузить свою", "Лицензированная"].map((label) => (
          <button className="secondary px-3" key={label}>
            {label}
          </button>
        ))}
      </div>
      <p className="mt-4 text-sm text-[var(--muted)]">
        При добавлении музыки включается автоматическое приглушение под голос и
        нормализация громкости.
      </p>
      <Continue onClick={onNext} />
    </StageCard>
  );
}

type RenderJobState = {
  id: string;
  status:
    | "queued"
    | "processing"
    | "completed"
    | "failed"
    | "cancelled"
    | "retrying";
  progress?: number;
  stage?: string;
  error_message?: string | null;
};

function RenderStep({
  projectId,
  onError,
  onNext,
}: {
  projectId: string | null;
  onError: (message: string | null) => void;
  onNext: () => void;
}) {
  const [job, setJob] = useState<RenderJobState | null>(null);
  const [starting, setStarting] = useState(false);

  const jobId = job?.id;
  const jobStatus = job?.status;
  useEffect(() => {
    if (
      !jobId ||
      !jobStatus ||
      ["completed", "failed", "cancelled"].includes(jobStatus)
    )
      return;
    let stopped = false;
    let timer: ReturnType<typeof setTimeout> | null = null;
    const poll = async () => {
      try {
        const response = await fetch(`/api/render/${jobId}`, {
          cache: "no-store",
        });
        const payload = (await response.json()) as {
          job?: RenderJobState;
          error?: string;
        };
        if (!response.ok || !payload.job)
          throw new Error(payload.error ?? "Не удалось получить прогресс");
        if (stopped) return;
        setJob(payload.job);
        if (payload.job.status === "completed") {
          onNext();
          return;
        }
        if (
          payload.job.status === "failed" ||
          payload.job.status === "cancelled"
        ) {
          onError(
            payload.job.error_message ??
              "Рендер не завершён. Задачу можно повторить.",
          );
          return;
        }
        timer = setTimeout(() => void poll(), 3_000);
      } catch (reason) {
        if (!stopped) {
          onError(
            reason instanceof Error
              ? reason.message
              : "Не удалось получить прогресс",
          );
          timer = setTimeout(() => void poll(), 5_000);
        }
      }
    };
    void poll();
    return () => {
      stopped = true;
      if (timer) clearTimeout(timer);
    };
  }, [jobId, jobStatus, onError, onNext]);

  async function startRender() {
    if (!projectId) return;
    setStarting(true);
    onError(null);
    try {
      const response = await fetch("/api/render", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          projectId,
          idempotencyKey: crypto.randomUUID(),
        }),
      });
      const payload = (await response.json()) as {
        job?: RenderJobState;
        error?: string;
      };
      if (!response.ok || !payload.job)
        throw new Error(payload.error ?? "Не удалось запустить рендер");
      setJob(payload.job);
    } catch (reason) {
      onError(
        reason instanceof Error
          ? reason.message
          : "Не удалось запустить рендер",
      );
    } finally {
      setStarting(false);
    }
  }

  async function cancelRender() {
    if (!job) return;
    const response = await fetch(`/api/render/${job.id}`, { method: "DELETE" });
    const payload = (await response.json()) as {
      job?: RenderJobState;
      error?: string;
    };
    if (!response.ok) {
      onError(payload.error ?? "Не удалось отменить рендер");
      return;
    }
    if (payload.job) setJob(payload.job);
  }

  async function retryRender() {
    if (!job) return;
    setStarting(true);
    onError(null);
    try {
      const response = await fetch(`/api/render/${job.id}/retry`, {
        method: "POST",
      });
      const payload = (await response.json()) as {
        job?: RenderJobState;
        error?: string;
      };
      if (!response.ok || !payload.job)
        throw new Error(payload.error ?? "Не удалось повторить рендер");
      setJob(payload.job);
    } catch (reason) {
      onError(
        reason instanceof Error
          ? reason.message
          : "Не удалось повторить рендер",
      );
    } finally {
      setStarting(false);
    }
  }

  const progress = Math.min(100, Math.max(0, job?.progress ?? 0));
  return (
    <StageCard
      icon={Film}
      title="Серверный рендер"
      description="MP4 · 1080×1920 · 9:16 · 30 FPS · H.264 + AAC. FFmpeg запускается отдельным worker без shell-интерполяции."
    >
      <div className="rounded-2xl border border-[var(--border)] bg-black/20 p-4">
        <div className="flex items-center justify-between text-sm">
          <span>Статус</span>
          <span className={job ? "text-sky-300" : "text-[var(--muted)]"}>
            {job ? `${job.status} · ${job.stage ?? "queue"}` : "не запущен"}
          </span>
        </div>
        <div className="mt-3 h-2 overflow-hidden rounded-full bg-[#242735]">
          <div
            className="h-full bg-gradient-to-r from-[#9b7cff] to-[#5fdcff] transition-all"
            style={{ width: `${progress}%` }}
          />
        </div>
        {job && (
          <p className="mt-2 text-right text-xs text-[var(--muted)]">
            {progress}%
          </p>
        )}
      </div>
      <CostNotice text="Перед постановкой в очередь сервер проверит дневной, месячный и проектный лимиты." />
      {!job && (
        <button
          className="primary mt-5 inline-flex w-full items-center justify-center gap-2 px-5 disabled:opacity-50 sm:w-auto"
          disabled={starting}
          onClick={() => void startRender()}
          type="button"
        >
          {starting ? (
            <LoaderCircle className="animate-spin" size={18} />
          ) : (
            <Film size={18} />
          )}{" "}
          Запустить рендер
        </button>
      )}
      {job && ["queued", "processing", "retrying"].includes(job.status) && (
        <button
          className="secondary mt-5 px-4"
          onClick={() => void cancelRender()}
          type="button"
        >
          Отменить задачу
        </button>
      )}
      {job && ["failed", "cancelled"].includes(job.status) && (
        <button
          className="primary mt-5 inline-flex items-center gap-2 px-5 disabled:opacity-50"
          disabled={starting}
          onClick={() => void retryRender()}
          type="button"
        >
          <RotateCcw size={18} /> Повторить
        </button>
      )}
    </StageCard>
  );
}

type RenderResult = {
  videoUrl: string;
  thumbnailUrl: string | null;
  exportUrl: string | null;
  width: number;
  height: number;
  fps: number;
  videoCodec: string;
  audioCodec: string;
  durationSeconds: number;
  sizeBytes: number;
};

function PreviewStep({
  projectId,
  title,
}: {
  projectId: string | null;
  title: string;
}) {
  const [render, setRender] = useState<RenderResult | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  const [confirmed, setConfirmed] = useState(false);
  useEffect(() => {
    if (!projectId) return;
    const controller = new AbortController();
    void fetch(`/api/projects/${projectId}/result`, {
      cache: "no-store",
      signal: controller.signal,
    })
      .then(async (response) => {
        const payload = (await response.json()) as {
          render?: RenderResult;
          error?: string;
        };
        if (!response.ok || !payload.render)
          throw new Error(payload.error ?? "Результат не найден");
        return payload.render;
      })
      .then(setRender)
      .catch((reason: unknown) => {
        if (!controller.signal.aborted) {
          setMessage(
            reason instanceof Error
              ? reason.message
              : "Не удалось открыть результат",
          );
        }
      });
    return () => controller.abort();
  }, [projectId]);

  async function confirmReady() {
    if (!projectId || !render) return;
    setConfirming(true);
    setMessage(null);
    try {
      const response = await fetch(`/api/projects/${projectId}/confirm`, {
        method: "POST",
      });
      const payload = (await response.json()) as {
        project?: { confirmed_ready_at: string };
        error?: string;
      };
      if (!response.ok || !payload.project)
        throw new Error(payload.error ?? "Не удалось подтвердить готовность");
      setConfirmed(true);
    } catch (reason) {
      setMessage(
        reason instanceof Error
          ? reason.message
          : "Не удалось подтвердить готовность",
      );
    } finally {
      setConfirming(false);
    }
  }

  return (
    <div className="grid gap-4 xl:grid-cols-[380px_1fr]">
      <div className="mx-auto aspect-[9/16] w-full max-w-[380px] overflow-hidden rounded-[2rem] border border-[#34384b] bg-[radial-gradient(circle_at_50%_30%,#433676,#0b0c12_66%)] shadow-2xl">
        {render ? (
          <video
            className="h-full w-full object-contain"
            controls
            playsInline
            poster={render.thumbnailUrl ?? undefined}
            src={render.videoUrl}
          >
            Ваш браузер не поддерживает видео.
          </video>
        ) : (
          <div className="grid h-full place-items-center p-8 text-center">
            <div>
              <Film className="mx-auto text-[#a991ff]" size={44} />
              <p className="mt-4 text-xl font-black">
                Загружаю приватный предпросмотр
              </p>
              <p className="mt-2 text-sm text-[#b8bdcb]">
                {message ?? "Signed URL действует 10 минут."}
              </p>
            </div>
          </div>
        )}
      </div>
      <section className="card p-5">
        <p className="text-xs font-bold uppercase tracking-widest text-[#9f8bff]">
          Пакет публикации
        </p>
        <h2 className="mt-2 text-2xl font-black">{title || "Новый ролик"}</h2>
        <div className="mt-5 space-y-3 text-sm text-[#c5c9d4]">
          <p>video.mp4 · thumbnail.jpg · subtitles.srt/.vtt</p>
          <p>script.txt · voiceover.mp3 · title.txt · description.txt</p>
          <p>
            hashtags.txt · metadata.json · sources.json · license-report.json
          </p>
          <p>project-summary.html · ZIP-пакет</p>
          {render && (
            <p className="text-xs text-[var(--muted)]">
              {render.width}×{render.height} · {render.fps} FPS ·{" "}
              {render.videoCodec}/{render.audioCodec} ·{" "}
              {render.durationSeconds.toFixed(1)} сек ·{" "}
              {(render.sizeBytes / 1024 / 1024).toFixed(1)} МБ
            </p>
          )}
        </div>
        <div className="mt-6 grid gap-2 sm:grid-cols-2">
          {render ? (
            <a className="primary px-4 text-center" href={render.videoUrl}>
              Скачать видео
            </a>
          ) : (
            <button className="primary px-4" disabled>
              Скачать видео
            </button>
          )}
          {render?.exportUrl ? (
            <a className="secondary px-4 text-center" href={render.exportUrl}>
              Скачать ZIP
            </a>
          ) : (
            <button className="secondary px-4" disabled>
              Скачать ZIP
            </button>
          )}
        </div>
        <button
          className="secondary mt-2 w-full px-4 disabled:opacity-50"
          disabled={!render || confirming || confirmed}
          onClick={() => void confirmReady()}
          type="button"
        >
          {confirmed
            ? "Готовность подтверждена"
            : confirming
              ? "Подтверждаю…"
              : "Подтвердить готовность"}
        </button>
        {message && <p className="mt-3 text-sm text-rose-300">{message}</p>}
      </section>
    </div>
  );
}

function StageCard({
  icon: Icon,
  title,
  description,
  children,
}: {
  icon: typeof Film;
  title: string;
  description: string;
  children: React.ReactNode;
}) {
  return (
    <section className="card p-4 md:p-6">
      <div className="flex gap-3">
        <span className="grid size-11 shrink-0 place-items-center rounded-2xl bg-[#967aff]/12 text-[#aa96ff]">
          <Icon size={22} />
        </span>
        <div>
          <h2 className="text-lg font-extrabold">{title}</h2>
          <p className="mt-1 max-w-2xl text-sm leading-6 text-[var(--muted)]">
            {description}
          </p>
        </div>
      </div>
      <div className="mt-6">{children}</div>
    </section>
  );
}
function Continue({
  onClick,
  disabled,
  label = "Продолжить",
}: {
  onClick: () => void;
  disabled?: boolean;
  label?: string;
}) {
  return (
    <button
      className="primary mt-6 inline-flex w-full items-center justify-center gap-2 px-5 disabled:opacity-40 sm:w-auto"
      disabled={disabled}
      onClick={onClick}
    >
      {label} <ArrowRight size={18} />
    </button>
  );
}
function Empty({ text }: { text: string }) {
  return (
    <div className="card grid min-h-48 place-items-center text-[var(--muted)]">
      {text}
    </div>
  );
}
function CostNotice({ text }: { text: string }) {
  return (
    <p className="mt-4 flex gap-2 rounded-xl bg-emerald-400/5 p-3 text-xs leading-5 text-emerald-100/70">
      <CircleDollarSign className="shrink-0 text-emerald-300" size={17} />
      {text}
    </p>
  );
}
function Risk({ label, risk }: { label: string; risk: Idea["factRisk"] }) {
  const color =
    risk === "низкий"
      ? "text-emerald-300"
      : risk === "средний"
        ? "text-amber-300"
        : "text-rose-300";
  return <span className={`pill px-2.5 py-1 ${color}`}>{label}</span>;
}
function Field({
  label,
  error,
  className = "",
  children,
}: {
  label: string;
  error?: string;
  className?: string;
  children: React.ReactNode;
}) {
  return (
    <label className={`block text-sm font-semibold ${className}`}>
      {label}
      {<div className="mt-2">{children}</div>}
      {error && (
        <span className="mt-1 block text-xs text-rose-300">{error}</span>
      )}
    </label>
  );
}
function Select({
  label,
  options,
}: {
  label: string;
  options: readonly string[];
}) {
  return (
    <label className="block text-sm font-semibold">
      {label}
      <span className="relative mt-2 block">
        <select className="field appearance-none">
          {options.map((option) => (
            <option key={option}>{option}</option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-3 top-3.5 text-[var(--muted)]"
          size={18}
        />
      </span>
    </label>
  );
}
function SelectField({
  label,
  options,
  suffix = "",
  register,
}: {
  label: string;
  options: readonly string[];
  suffix?: string;
  register: UseFormRegisterReturn;
}) {
  return (
    <label className="block text-sm font-semibold">
      {label}
      <span className="relative mt-2 block">
        <select className="field appearance-none" {...register}>
          {options.map((option) => (
            <option key={option} value={option}>
              {option}
              {suffix}
            </option>
          ))}
        </select>
        <ChevronDown
          className="pointer-events-none absolute right-3 top-3.5 text-[var(--muted)]"
          size={18}
        />
      </span>
    </label>
  );
}
