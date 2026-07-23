import { NextResponse } from "next/server";
import { requireUser } from "@/lib/auth/require-user";
import { apiError, requestId } from "@/lib/http/api";
import { safeStorageName, uploadRequestSchema } from "@/lib/security/uploads";

export async function POST(request: Request) {
  const id = requestId(request);
  try {
    const { client, user } = await requireUser();
    const body = uploadRequestSchema.parse(await request.json());
    const { data: project } = await client
      .from("projects")
      .select("id")
      .eq("id", body.projectId)
      .single();
    if (!project) throw new Error("Проект не найден или недоступен");
    const fileName = safeStorageName(body.fileName);
    const path = `${user.id}/${body.projectId}/${fileName}`;
    const { data, error } = await client.storage
      .from("user-media")
      .createSignedUploadUrl(path);
    if (error) throw error;
    return NextResponse.json({
      path,
      token: data.token,
      signedUrl: data.signedUrl,
      requestId: id,
    });
  } catch (reason) {
    return apiError(reason, id);
  }
}
