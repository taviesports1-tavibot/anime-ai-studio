import type { LLMProvider } from "@/lib/providers/contracts";
import type {
  GeneratedMetadata,
  GeneratedScript,
  Idea,
  ProjectBrief,
} from "@/lib/domain/project";
import type { ProviderResult } from "@/lib/providers/contracts";

const angles = [
  [
    "Деталь, которая меняет всё",
    "Начните с незаметной детали и покажите, почему она важна.",
  ],
  [
    "Миф против факта",
    "Разберите популярное мнение, отделяя подтверждённое от предположений.",
  ],
  [
    "Путь героя за минуту",
    "Соберите эмоциональную дугу персонажа без длинных фрагментов.",
  ],
  [
    "Три причины присмотреться",
    "Дайте зрителю три ясные причины обратить внимание на тему.",
  ],
  [
    "Вопрос, который делит фанатов",
    "Сравните две интерпретации и пригласите зрителя к обсуждению.",
  ],
] as const;

export class MockLLMProvider implements LLMProvider {
  readonly name = "LOCAL_MOCK_DO_NOT_USE_IN_PRODUCTION";

  async generateIdeas(brief: ProjectBrief): Promise<ProviderResult<Idea[]>> {
    const data: Idea[] = angles.map(([title, description], index) => ({
      id: `mock-${index + 1}`,
      title: `${title}: ${brief.topic}`,
      description: `${description} Контекст: «${brief.animeTitle}». Это локальная демонстрационная идея, факты нужно проверить.`,
      hook:
        index === 0
          ? "Вы могли смотреть это десятки раз — и всё равно пропустить главное."
          : `А что, если привычный взгляд на ${brief.topic} неверен?`,
      format: brief.format,
      spoilerLevel: brief.spoilerLevel,
      durationSeconds: brief.durationSeconds,
      factRisk: index === 1 ? "средний" : "низкий",
      copyrightRisk: "низкий",
    }));
    return mockResult(data);
  }

  async generateScript(
    brief: ProjectBrief,
    idea: Idea,
  ): Promise<ProviderResult<GeneratedScript>> {
    const text = `${idea.hook}

Сегодня разбираем тему «${brief.topic}» на примере «${brief.animeTitle}». Без длинных чужих сцен — только оригинальный комментарий и материалы, на которые у вас есть права.

Сначала посмотрите на исходную мотивацию героя. Затем — на момент, когда привычная цель перестаёт работать. Именно этот контраст делает историю сильнее: зритель видит не набор событий, а выбор и его последствия.

Важно: это интерпретация, а не официально подтверждённый факт. Проверьте имена, даты и детали по легальным первичным источникам перед публикацией.

Как вы понимаете этот момент? Напишите свою версию в комментариях и подпишитесь на новые разборы.`;
    return mockResult({
      text,
      claimsToVerify: [
        "Имена, даты и детали сюжета по официальным источникам",
        "Статус интерпретации как фанатской теории",
      ],
      spoilerWarning:
        brief.spoilerLevel === "без спойлеров"
          ? null
          : `Уровень: ${brief.spoilerLevel}`,
      estimatedSeconds: brief.durationSeconds,
      repeatedPhrases: [],
      longSentences: [],
      wordsPerMinute: 150,
    });
  }

  async rewriteScript(
    text: string,
    instruction: string,
  ): Promise<ProviderResult<GeneratedScript>> {
    return mockResult({
      text: `${text}\n\n[Локальный mock: примените правку «${instruction}» вручную.]`,
      claimsToVerify: [],
      spoilerWarning: null,
      estimatedSeconds: Math.max(15, text.split(/\s+/u).length / 2.5),
      repeatedPhrases: [],
      longSentences: [],
      wordsPerMinute: 150,
    });
  }

  async generateMetadata(
    brief: ProjectBrief,
  ): Promise<ProviderResult<GeneratedMetadata>> {
    return mockResult({
      titles: Array.from(
        { length: 5 },
        (_, index) => `${brief.topic}: вариант ${index + 1}`,
      ),
      shortDescription: `Короткий оригинальный разбор темы «${brief.topic}».`,
      longDescription: `Оригинальный разбор по теме «${brief.topic}» в контексте «${brief.animeTitle}». Факты необходимо проверить вручную.`,
      hashtags: ["#аниме", "#разбор", "#shorts"],
      pinnedComment: "Как вы понимаете эту тему? Напишите в комментариях.",
      coverText: "ДЕТАЛЬ, КОТОРУЮ ВЫ ПРОПУСТИЛИ",
      spoilerWarning:
        brief.spoilerLevel === "без спойлеров"
          ? null
          : `Уровень: ${brief.spoilerLevel}`,
      clickbaitRisk: "низкий",
    });
  }
}

function mockResult<T>(data: T): ProviderResult<T> {
  return {
    data,
    usage: {
      inputUnits: 0,
      outputUnits: 0,
      actualCostUsd: 0,
      providerRequestId: null,
      model: "local-mock",
    },
  };
}
