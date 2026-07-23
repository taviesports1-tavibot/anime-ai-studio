import { BookImage } from "lucide-react";
import { FeaturePage } from "@/components/feature-page";
export default function MediaPage() {
  return (
    <FeaturePage
      icon={BookImage}
      eyebrow="Приватное хранилище"
      title="Медиа"
      description="Файлы доступны только владельцу через короткие signed URLs. Для каждой загрузки сохраняются источник, автор, лицензия и подтверждение прав."
      items={[
        "Изображения JPEG, PNG и WebP",
        "Короткие MP4/WebM после server validation",
        "Собственная или лицензированная музыка",
        "Предупреждение для неизвестной лицензии",
      ]}
    />
  );
}
