import { FolderKanban } from "lucide-react";
import { FeaturePage } from "@/components/feature-page";
export default function ProjectsPage() {
  return (
    <FeaturePage
      icon={FolderKanban}
      eyebrow="История"
      title="Проекты"
      description="Список показывает только ваши реальные проекты. После подключения Supabase здесь появятся статусы, прогресс, ошибки и действия повторного запуска."
      items={[
        "Черновики и проекты на проверке",
        "Рендеры в очереди и в обработке",
        "Готовые ролики и приватные экспорты",
        "Ошибки с понятной причиной и безопасным retry",
      ]}
      action={{ label: "Создать ролик", href: "/create" }}
    />
  );
}
