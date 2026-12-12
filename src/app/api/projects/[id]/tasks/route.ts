import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { z } from "zod";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";
import { canManageProject, resolveTaskMentorId } from "@/lib/project-access";

const createTaskSchema = z.object({
  title: z.string().trim().min(3).max(120),
  description: z.string().trim().max(2000).default(""),
  difficulty: z.enum(["beginner", "intermediate", "advanced"]).default("beginner"),
  role: z.string().trim().max(80).optional(),
  suggestedFiles: z.array(z.string().trim().min(1).max(100)).max(10).default([]),
  mentorId: z.union([z.string().trim().min(1), z.literal(""), z.null()]).optional(),
});

async function getProjectWithAuth(projectId: string) {
  const session = await auth.api.getSession({ headers: await headers() });
  if (!session) return { error: NextResponse.json({ message: "Sign in required." }, { status: 401 }) };
  const project = await prisma.project.findUnique({
    where: { id: projectId },
    include: { members: { where: { userId: session.user.id } } },
  });
  if (!project) return { error: NextResponse.json({ message: "Project not found." }, { status: 404 }) };
  const user = { id: session.user.id, role: session.user.role || "student" };
  const isMaintainer = project.members.some((m) => m.role === "maintainer");
  const isAuthorized = canManageProject(user, project) || isMaintainer;
  return { session, user, project, isAuthorized };
}

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const tasks = await prisma.projectTask.findMany({
    where: { projectId: id },
    include: {
      mentor: { select: { id: true, name: true, image: true } },
      assignee: { select: { id: true, name: true, image: true } },
    },
    orderBy: { createdAt: "desc" },
  });
  return NextResponse.json(tasks);
}

export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const authRes = await getProjectWithAuth(id);
  if (authRes.error) return authRes.error;
  if (!authRes.isAuthorized) {
    return NextResponse.json({ message: "Only project maintainers or owners can add tasks." }, { status: 403 });
  }

  let rawBody: unknown;
  try {
    rawBody = await request.json();
  } catch {
    return NextResponse.json({ message: "Invalid task details." }, { status: 400 });
  }

  const parsed = createTaskSchema.safeParse(rawBody);
  if (!parsed.success) {
    return NextResponse.json({ message: "Invalid task details." }, { status: 400 });
  }

  const mentorResolution = await resolveTaskMentorId(id, authRes.project.ownerId, parsed.data.mentorId);
  if ("error" in mentorResolution) {
    return NextResponse.json({ message: mentorResolution.error }, { status: 400 });
  }
  const { mentorId } = mentorResolution;

  const task = await prisma.projectTask.create({
    data: {
      projectId: id,
      title: parsed.data.title,
      description: parsed.data.description,
      difficulty: parsed.data.difficulty,
      role: parsed.data.role || null,
      suggestedFiles: JSON.stringify(parsed.data.suggestedFiles),
      mentorId,
    },
    include: {
      mentor: {
        select: { id: true, name: true, image: true },
      },
    },
  });

  await prisma.auditEvent.create({
    data: {
      actorId: authRes.session.user.id,
      action: "project.task_created",
      target: task.id,
      metadata: { projectId: id, title: task.title, mentorId },
    },
  });

  return NextResponse.json(task, { status: 201 });
}

