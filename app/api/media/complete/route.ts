import { NextResponse } from "next/server";
import { z } from "zod";
import { requireUser } from "@/lib/auth/require-user";
import { apiError, requestId } from "@/lib/http/api";
import { uploadRequestSchema } from "@/lib/security/uploads";

const bodySchema = uploadRequestSchema.extend({
  storagePath: z.string().min(1).max(500),
  author: z.string().trim().max(200).optional(),
  sourceUrl: z.string().url().max(1_000).optional(),
  notes: z.string().trim().max(1_000).optional(),
});

export async function POST(request: Request) {
  const id = requestId(request);
  try {
    const { client, user } = await requireUser();
    const body = bodySchema.parse(await request.json());
    const expectedPrefix = `${user.id}/${body.projectId}/`;
    const objectName = body.storagePath.slice(expectedPrefix.length);
    if (
      !body.storagePath.startsWith(expectedPrefix) ||
      !/^[0-9a-f-]{36}\.(jpg|png|webp|mp4|webm|mp3|wav)$/u.test(objectName)
    ) {
      throw new Error("Недопустимый путь загруженного файла");
    }
    const { data: project } = await client
      .from("projects")
      .select("id")
      .eq("id", body.projectId)
      .single();
    if (!project) throw new Error("Проект не найден или недоступен");

    const folder = `${user.id}/${body.projectId}`;
    const { data: objects, error: listError } = await client.storage
      .from("user-media")
      .list(folder, { limit: 2, search: objectName });
    if (listError) throw listError;
    const object = objects?.find((candidate) => candidate.name === objectName);
    const actualSize = Number(object?.metadata?.size);
    const storedMime =
      typeof object?.metadata?.mimetype === "string"
        ? object.metadata.mimetype
        : null;
    if (!object || !Number.isSafeInteger(actualSize) || actualSize <= 0) {
      throw new Error("Загруженный файл не найден в приватном хранилище");
    }
    if (actualSize !== body.sizeBytes) {
      throw new Error("Размер загруженного файла не совпадает с заявленным");
    }
    if (storedMime && storedMime !== body.mimeType) {
      throw new Error("MIME-тип загруженного файла не совпадает с заявленным");
    }

    const assetId = crypto.randomUUID();
    const mediaType = body.mimeType.startsWith("image/")
      ? "image"
      : body.mimeType.startsWith("video/")
        ? "video"
        : "audio";
    const { data: asset, error: assetError } = await client
      .from("media_assets")
      .insert({
        id: assetId,
        owner_id: user.id,
        original_name: body.fileName,
        storage_bucket: "user-media",
        storage_path: body.storagePath,
        media_type: mediaType,
        mime_type: body.mimeType,
        size_bytes: actualSize,
        validation_status: "pending",
      })
      .select(
        "id,original_name,media_type,mime_type,size_bytes,validation_status",
      )
      .single();
    if (assetError || !asset)
      throw assetError ?? new Error("Не удалось зарегистрировать файл");
    const { error: licenseError } = await client.from("asset_licenses").insert({
      owner_id: user.id,
      asset_id: assetId,
      license_type: body.licenseType,
      source: body.source,
      author: body.author || null,
      source_url: body.sourceUrl || null,
      rights_confirmed: body.rightsConfirmed,
      notes: body.notes || null,
    });
    if (licenseError) {
      await client.from("media_assets").delete().eq("id", assetId);
      throw licenseError;
    }
    const { error: projectAssetError } = await client
      .from("project_assets")
      .insert({
        owner_id: user.id,
        project_id: body.projectId,
        asset_id: assetId,
        purpose: mediaType === "audio" ? "music" : "visual",
      });
    if (projectAssetError) {
      await client.from("media_assets").delete().eq("id", assetId);
      throw projectAssetError;
    }
    await client
      .from("projects")
      .update({ status: "awaiting_media", current_step: 5 })
      .eq("id", body.projectId);
    return NextResponse.json(
      {
        asset,
        warning:
          body.licenseType === "unknown"
            ? "Лицензия неизвестна. Проверьте права до публикации."
            : null,
        requestId: id,
      },
      { status: 201 },
    );
  } catch (reason) {
    return apiError(reason, id);
  }
}
