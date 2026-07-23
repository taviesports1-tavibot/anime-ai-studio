import { Mic2 } from "lucide-react";
import { FeaturePage } from "@/components/feature-page";
export default function VoicesPage() {
  return (
    <FeaturePage
      icon={Mic2}
      eyebrow="TTS"
      title="Голоса"
      description="Системные голоса подключаются через server-side provider. Полный ключ никогда не показывается. Клонирование голоса реального человека без подтверждения запрещено."
      items={[
        "Мужской, женский, дикторский, молодой и глубокий профили",
        "Стили и параметры скорости/стабильности",
        "Короткое preview перед полной генерацией",
        "Оценка цены до платной операции",
      ]}
    />
  );
}
