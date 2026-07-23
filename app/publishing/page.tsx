import { RadioTower } from "lucide-react";
import { FeaturePage } from "@/components/feature-page";
export default function PublishingPage() {
  return (
    <FeaturePage
      icon={RadioTower}
      eyebrow="Только после подтверждения"
      title="Публикации"
      description="YouTube OAuth включается только с официальными credentials и после отдельной проверки. TikTok и Instagram в MVP публикуются вручную — успешная интеграция не имитируется."
      items={[
        "Скачать video.mp4 и полный ZIP",
        "Проверить title, description, hashtags и spoiler warning",
        "Выбрать privacy перед YouTube upload",
        "Инструкция ручной публикации TikTok/Instagram",
      ]}
    />
  );
}
