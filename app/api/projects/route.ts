import { NextResponse } from "next/server";
import { z } from "zod";
import { projectBriefSchema } from "@/lib/domain/project";
import { apiError, requestId } from "@/lib/http/api";
import { requireUser } from "@/lib/auth/require-user";

const createProjectSchema = z.object({
  title: z.string().trim().min(1).max(140),
  brief: projectBriefSchema,
});

export async function GET(request: Request) {
  const id = requestId(request);
  try {
    const { client } = await requireUser();
    const { data, error } = await client
      .from("projects")
      .select("id,title,status,created_at,updated_at")
      .order("updated_at", { ascending: false })
      .limit(30);
    if (error) throw error;
    return NextResponse.json({ projects: data, requestId: id });
  } catch (reason) {
    return apiError(reason, id);
  }
}

export async function POST(request: Request) {
  const id = requestId(request);
  try {
    const { client, user } = await requireUser();
    const body = createProjectSchema.parse(await request.json());
    const { data, error } = await client
      .from("projects")
      .insert({ owner_id: user.id, title: body.title, status: "draft" })
      .select("id,title,status")
      .single();
    if (error) throw error;
    const { error: settingsError } = await client
      .from("project_settings")
      .insert({
        project_id: data.id,
        owner_id: user.id,
        anime_title: body.brief.animeTitle,
        topic: body.brief.topic,
        characters: body.brief.characters,
        format: body.brief.format,
        mood: body.brief.mood,
        duration_seconds: body.brief.durationSeconds,
        platform: body.brief.platform,
        language: body.brief.language,
        spoiler_level: body.brief.spoilerLevel,
        age_rating: body.brief.ageRating,
        instructions: body.brief.instructions,
      });
    if (settingsError) throw settingsError;
    return NextResponse.json({ project: data, requestId: id }, { status: 201 });
  } catch (reason) {
    return apiError(reason, id);
  }
}
