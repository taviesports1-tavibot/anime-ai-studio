import { Settings2 } from "lucide-react";
import { FeaturePage } from "@/components/feature-page";
export default function SettingsPage() {
  return (
    <FeaturePage
      icon={Settings2}
      eyebrow="Конфигурация"
      title="Настройки"
      description="Секреты задаёт владелец приложения на сервере. Пользователь видит только маску и статус подключения."
      items={[
        "Профиль и язык",
        "AI-провайдеры и голоса",
        "Дневной, месячный и проектный лимиты",
        "Публикации, storage и уведомления",
        "Безопасность и удаление аккаунта",
      ]}
    />
  );
}
