import { PrismaClient } from "@prisma/client";
import nextEnv from "@next/env";

const { loadEnvConfig } = nextEnv;
loadEnvConfig(process.cwd());

const prisma = new PrismaClient();

const CHAT_TEST_PROJECT_SLUG = "demo-student-chat-hub";
const CHAT_TEST_PROJECT_NAME = "Campus Helpdesk & Chat Sandbox";

async function ensureMember(projectId: string, userId: string, role: string) {
  await prisma.projectMember.upsert({
    where: {
      projectId_userId: { projectId, userId },
    },
    update: { role },
    create: { projectId, userId, role },
  });
}

async function ensureTask(input: {
  id: string;
  projectId: string;
  title: string;
  description: string;
  status: "open" | "in_progress";
  difficulty: string;
  role: string;
  assigneeId: string | null;
  mentorId: string | null;
}) {
  await prisma.projectTask.upsert({
    where: { id: input.id },
    update: {
      title: input.title,
      description: input.description,
      status: input.status,
      difficulty: input.difficulty,
      role: input.role,
      assigneeId: input.assigneeId,
      mentorId: input.mentorId,
    },
    create: {
      id: input.id,
      projectId: input.projectId,
      title: input.title,
      description: input.description,
      status: input.status,
      difficulty: input.difficulty,
      role: input.role,
      assigneeId: input.assigneeId,
      mentorId: input.mentorId,
    },
  });
}

async function ensureConversationWithMessages(input: {
  scope: "PROJECT_OWNER" | "PROJECT_MENTOR" | "MENTEE_MENTOR";
  projectId: string | null;
  mentorId: string;
  menteeId: string;
  messages: Array<{
    senderId: string;
    content: string;
    projectId: string | null;
    taskId: string | null;
    read: boolean;
    minutesAgo: number;
  }>;
}) {
  const normalizedProjectId = input.scope === "MENTEE_MENTOR" ? null : input.projectId;
  const scopeKey = `${input.scope}:${normalizedProjectId ?? "global"}:${input.mentorId}:${input.menteeId}`;

  let conversation = await prisma.conversation.findFirst({
    where: {
      OR: [
        { scopeKey },
        {
          scope: input.scope,
          projectId: normalizedProjectId,
          mentorId: input.mentorId,
          menteeId: input.menteeId,
        },
      ],
    },
    select: { id: true, scopeKey: true },
  });

  if (!conversation) {
    conversation = await prisma.conversation.create({
      data: {
        scope: input.scope,
        projectId: normalizedProjectId,
        mentorId: input.mentorId,
        menteeId: input.menteeId,
        scopeKey,
      },
      select: { id: true, scopeKey: true },
    });
  } else if (!conversation.scopeKey) {
    await prisma.conversation.update({
      where: { id: conversation.id },
      data: { scopeKey },
    });
  }

  const existingCount = await prisma.chatMessage.count({
    where: { conversationId: conversation.id },
  });

  if (existingCount > 0) {
    return { conversationId: conversation.id, inserted: 0 };
  }

  const now = Date.now();
  const rows = input.messages.map((m) => {
    const createdAt = new Date(now - m.minutesAgo * 60_000);
    return {
      conversationId: conversation.id,
      senderId: m.senderId,
      content: m.content,
      type: "TEXT",
      projectId: m.projectId,
      taskId: m.taskId,
      readAt: m.read ? createdAt : null,
      createdAt,
      updatedAt: createdAt,
    };
  });

  await prisma.chatMessage.createMany({ data: rows });
  const latestCreatedAt = rows[rows.length - 1]?.createdAt ?? new Date();
  await prisma.conversation.update({
    where: { id: conversation.id },
    data: { lastMessageAt: latestCreatedAt },
  });

  return { conversationId: conversation.id, inserted: rows.length };
}

async function main() {
  const existingUsers = await prisma.user.findMany({
    select: { id: true, name: true, email: true, role: true },
    orderBy: { createdAt: "asc" },
  });

  const demoStudent =
    existingUsers.find((u) => u.email.toLowerCase() === "demo.student@buildlab.local") ??
    existingUsers.find((u) => u.name.toLowerCase() === "demo student");

  if (!demoStudent) {
    throw new Error(
      'Existing "Demo Student" user (demo.student@buildlab.local) was not found in the database.'
    );
  }

  const memberCandidates = existingUsers.filter(
    (u) => u.id !== demoStudent.id && u.role !== "admin"
  );

  if (memberCandidates.length === 0) {
    throw new Error("No other existing users found in the database to add as project members.");
  }

  const project = await prisma.project.upsert({
    where: { slug: CHAT_TEST_PROJECT_SLUG },
    update: {
      ownerId: demoStudent.id,
      name: CHAT_TEST_PROJECT_NAME,
      status: "active",
      archivedAt: null,
    },
    create: {
      ownerId: demoStudent.id,
      name: CHAT_TEST_PROJECT_NAME,
      slug: CHAT_TEST_PROJECT_SLUG,
      summary:
        "Chat testing sandbox owned by Demo Student with existing campus users as members, mentors, and task assignees.",
      problemStatement:
        "Provide a ready-to-test project workspace covering Owner, Mentor, and Mentee chat tabs, task context switching, and message pagination.",
      status: "active",
      maturity: "mvp",
      tags: JSON.stringify(["Chat", "Socket.IO", "Testing"]),
      skills: JSON.stringify(["TypeScript", "Next.js", "PostgreSQL", "Socket.IO"]),
      teamNeeds: JSON.stringify(["Maintainer", "Contributor", "Mentor"]),
      visibility: "college",
    },
  });

  // Add Demo Student (lead) + all existing non-admin users as project members
  await ensureMember(project.id, demoStudent.id, "lead");

  const findByEmail = (email: string) =>
    memberCandidates.find((u) => u.email.toLowerCase() === email.toLowerCase());

  const aarav = findByEmail("aarav.sharma@i2it.ac.in") ?? memberCandidates[0];
  const priya = findByEmail("priya.patel@i2it.ac.in") ?? memberCandidates[1 % memberCandidates.length];
  const rohan = findByEmail("rohan.deshmukh@i2it.ac.in") ?? memberCandidates[2 % memberCandidates.length];
  const ananya = findByEmail("ananya.kulkarni@i2it.ac.in") ?? memberCandidates[3 % memberCandidates.length];
  const facultyMentor =
    findByEmail("sanjay.joshi@i2it.ac.in") ??
    memberCandidates.find((u) => u.role === "faculty") ??
    memberCandidates[memberCandidates.length - 1];
  const ayush = findByEmail("aayushmusale05@gmail.com");

  for (const user of memberCandidates) {
    const role =
      user.id === facultyMentor.id
        ? "mentor"
        : user.id === aarav.id || user.id === priya.id
        ? "maintainer"
        : "contributor";
    await ensureMember(project.id, user.id, role);
  }

  // Seed tasks across members, faculty mentor, and Demo Student (both as mentee and mentor)
  const taskIds = {
    aaravRateLimiter: "seed_chat_task_aarav_1",
    aaravPresence: "seed_chat_task_aarav_2",
    priyaSearch: "seed_chat_task_priya_1",
    ananyaSidebar: "seed_chat_task_ananya_1",
    rohanMqtt: "seed_chat_task_rohan_1",
    demoSchema: "seed_chat_task_demo_1",
    demoRealtime: "seed_chat_task_demo_2",
    ayushOnboarding: "seed_chat_task_ayush_1",
  };

  await Promise.all([
    ensureTask({
      id: taskIds.aaravRateLimiter,
      projectId: project.id,
      title: "Build REST API rate limiter",
      description: "Protect chat HTTP fallback routes from burst requests.",
      status: "open",
      difficulty: "medium",
      role: "maintainer",
      assigneeId: aarav.id,
      mentorId: facultyMentor.id,
    }),
    ensureTask({
      id: taskIds.aaravPresence,
      projectId: project.id,
      title: "Add WebSocket presence heartbeats",
      description: "Emit user online/offline transitions only to conversation peers.",
      status: "in_progress",
      difficulty: "medium",
      role: "maintainer",
      assigneeId: aarav.id,
      mentorId: facultyMentor.id,
    }),
    ensureTask({
      id: taskIds.priyaSearch,
      projectId: project.id,
      title: "Implement conversation message search",
      description: "Filter sidebar tasks and highlight matching project threads.",
      status: "open",
      difficulty: "medium",
      role: "maintainer",
      assigneeId: priya.id,
      mentorId: demoStudent.id,
    }),
    ensureTask({
      id: taskIds.ananyaSidebar,
      projectId: project.id,
      title: "Refine fixed-viewport chat layout",
      description: "Keep top tabs and composer pinned while message list scrolls.",
      status: "open",
      difficulty: "easy",
      role: "contributor",
      assigneeId: ananya.id,
      mentorId: demoStudent.id,
    }),
    ensureTask({
      id: taskIds.rohanMqtt,
      projectId: project.id,
      title: "Configure background delivery telemetry",
      description: "Track Socket.IO vs HTTP fallback transport health.",
      status: "open",
      difficulty: "hard",
      role: "contributor",
      assigneeId: rohan.id,
      mentorId: facultyMentor.id,
    }),
    ensureTask({
      id: taskIds.demoSchema,
      projectId: project.id,
      title: "Verify chat history cursor pagination",
      description: "Confirm latest 20 messages load initially and older pages prepend smoothly.",
      status: "open",
      difficulty: "medium",
      role: "lead",
      assigneeId: demoStudent.id,
      mentorId: facultyMentor.id,
    }),
    ensureTask({
      id: taskIds.demoRealtime,
      projectId: project.id,
      title: "Test live typing indicators & read ticks",
      description: "Validate sent, delivered, and seen ticks across connected clients.",
      status: "in_progress",
      difficulty: "easy",
      role: "lead",
      assigneeId: demoStudent.id,
      mentorId: facultyMentor.id,
    }),
    ...(ayush
      ? [
          ensureTask({
            id: taskIds.ayushOnboarding,
            projectId: project.id,
            title: "Audit theme tokens across chat surfaces",
            description: "Check Dark, Light, and Eye Protect contrast ratios on bubbles.",
            status: "open",
            difficulty: "easy",
            role: "contributor",
            assigneeId: ayush.id,
            mentorId: demoStudent.id,
          }),
        ]
      : []),
  ]);

  // Seed 24 chronological messages between Demo Student (Owner) and Aarav to test scroll + "Load older messages"
  const aaravConversationMessages = Array.from({ length: 24 }, (_, idx) => {
    const num = idx + 1;
    const fromDemo = idx % 2 === 0;
    const useTaskContext = idx % 4 === 1;
    return {
      senderId: fromDemo ? demoStudent.id : aarav.id,
      content: fromDemo
        ? `Owner check-in #${num}: how is the API work coming along?`
        : `Update #${num}: rate limiter middleware and socket room checks are in progress.`,
      projectId: project.id,
      taskId: useTaskContext ? taskIds.aaravRateLimiter : null,
      read: idx < 22,
      minutesAgo: (24 - idx) * 6,
    };
  });

  const convResults = await Promise.all([
    ensureConversationWithMessages({
      scope: "PROJECT_OWNER",
      projectId: project.id,
      mentorId: demoStudent.id,
      menteeId: aarav.id,
      messages: aaravConversationMessages,
    }),
    ensureConversationWithMessages({
      scope: "MENTEE_MENTOR",
      projectId: null,
      mentorId: facultyMentor.id,
      menteeId: demoStudent.id,
      messages: [
        {
          senderId: facultyMentor.id,
          content: "Welcome! Let me know when you want to review the cursor pagination query.",
          projectId: project.id,
          taskId: taskIds.demoSchema,
          read: true,
          minutesAgo: 90,
        },
        {
          senderId: demoStudent.id,
          content: "Thanks Dr. Joshi — I loaded the latest 20 messages and I'm checking older pages now.",
          projectId: project.id,
          taskId: taskIds.demoSchema,
          read: true,
          minutesAgo: 75,
        },
        {
          senderId: facultyMentor.id,
          content: "Great, feel free to send general or task-scoped messages here anytime.",
          projectId: null,
          taskId: null,
          read: false,
          minutesAgo: 30,
        },
      ],
    }),
    ensureConversationWithMessages({
      scope: "MENTEE_MENTOR",
      projectId: null,
      mentorId: demoStudent.id,
      menteeId: priya.id,
      messages: [
        {
          senderId: priya.id,
          content: "Hi Demo Student, I started looking at conversation message search.",
          projectId: project.id,
          taskId: taskIds.priyaSearch,
          read: false,
          minutesAgo: 45,
        },
      ],
    }),
    ...(ayush
      ? [
          ensureConversationWithMessages({
            scope: "PROJECT_OWNER",
            projectId: project.id,
            mentorId: demoStudent.id,
            menteeId: ayush.id,
            messages: [
              {
                senderId: ayush.id,
                content: "Checked Light and Eye Protect themes — bubble contrast looks crisp now.",
                projectId: project.id,
                taskId: taskIds.ayushOnboarding,
                read: false,
                minutesAgo: 15,
              },
            ],
          }),
        ]
      : []),
  ]);

  console.info("Chat test seed complete:", {
    projectId: project.id,
    projectName: project.name,
    owner: { id: demoStudent.id, name: demoStudent.name, email: demoStudent.email },
    membersSeeded: memberCandidates.map((m) => ({ id: m.id, name: m.name, email: m.email })),
    conversationsSeeded: convResults,
  });
}

main()
  .catch((error) => {
    console.error("Failed to seed chat test data:", error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
