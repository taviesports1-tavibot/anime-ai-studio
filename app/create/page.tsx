import type { Metadata } from "next";
import { CreateWizard } from "@/components/create-wizard";

export const metadata: Metadata = { title: "Создать ролик" };

export default function CreatePage() {
  return <CreateWizard />;
}
