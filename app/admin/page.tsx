import { ShieldCheck } from "lucide-react";
import { FeaturePage } from "@/components/feature-page";
import { requireUser } from "@/lib/auth/require-user";

export default async function AdminPage() {
  let access: "admin" | "denied" | "unconfigured" = "unconfigured";
  try {
    const { client, user } = await requireUser();
    const { data } = await client
      .from("profiles")
      .select("role")
      .eq("id", user.id)
      .single();
    access = data?.role === "admin" ? "admin" : "denied";
  } catch {
    access = "unconfigured";
  }
  if (access === "denied")
    return (
      <FeaturePage
        icon={ShieldCheck}
        eyebrow="Доступ запрещён"
        title="Требуется роль admin"
        description="Роль проверяется на сервере. Обычный пользователь не может открыть системные агрегаты."
        items={["Проверьте аккаунт", "Обратитесь к владельцу приложения"]}
      />
    );
  if (access === "unconfigured")
    return (
      <FeaturePage
        icon={ShieldCheck}
        eyebrow="Сервис не настроен"
        title="Админ-панель недоступна"
        description="Подключите Supabase и войдите под серверно подтверждённой ролью admin."
        items={[
          "Добавьте Supabase environment variables",
          "Выполните миграцию и создайте администратора",
        ]}
      />
    );
  return (
    <FeaturePage
      icon={ShieldCheck}
      eyebrow="Защищённая зона"
      title="Администрирование"
      description="Показаны только системные агрегаты. Приватные материалы пользователей не открываются."
      items={[
        "Пользователи и проекты — только агрегаты",
        "Queue depth, failed jobs и worker health",
        "API usage, storage totals и provider status",
        "Системные ошибки с redacted structured logs",
      ]}
    />
  );
}
