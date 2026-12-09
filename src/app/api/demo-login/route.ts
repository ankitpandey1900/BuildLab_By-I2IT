import { randomBytes, randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { hashPassword } from "better-auth/crypto";
import { auth } from "@/lib/auth";
import { prisma } from "@/lib/prisma";

type DemoRole = "student" | "mentor" | "admin";

const globalForDemo = globalThis as unknown as {
  __buildlabDevDemoSecret?: string;
};

const demoAccountConfig: Record<
  DemoRole,
  {
    prefix: string;
    dbRole: "student" | "faculty" | "admin";
    defaultName: string;
    defaultEmail: string;
    verificationStatus: "UNVERIFIED" | "VERIFIED";
  }
> = {
  student: {
    prefix: "DEMO_STUDENT",
    dbRole: "student",
    defaultName: "Demo Student",
    defaultEmail: "demo.student@buildlab.local",
    verificationStatus: "UNVERIFIED",
  },
  mentor: {
    prefix: "DEMO_MENTOR",
    dbRole: "faculty",
    defaultName: "Demo Mentor",
    defaultEmail: "demo.mentor@buildlab.local",
    verificationStatus: "VERIFIED",
  },
  admin: {
    prefix: "DEMO_ADMIN",
    dbRole: "admin",
    defaultName: "Demo Admin",
    defaultEmail: "demo.admin@buildlab.local",
    verificationStatus: "VERIFIED",
  },
};

function isDemoRole(value: unknown): value is DemoRole {
  return value === "student" || value === "mentor" || value === "admin";
}

function getEphemeralDevPassword(): string {
  if (!globalForDemo.__buildlabDevDemoSecret) {
    globalForDemo.__buildlabDevDemoSecret = randomBytes(24).toString("hex");
  }
  return globalForDemo.__buildlabDevDemoSecret;
}

async function ensureDevDemoAccount(role: DemoRole, email: string, rawPassword: string) {
  const cfg = demoAccountConfig[role];
  const displayName = process.env[`${cfg.prefix}_NAME`]?.trim() || cfg.defaultName;
  const normalizedEmail = email.toLowerCase();
  const hashedPassword = await hashPassword(rawPassword);

  const existingUser = await prisma.user.findUnique({
    where: { email: normalizedEmail },
    select: { id: true, role: true },
  });

  if (existingUser) {
    const credentialAccount = await prisma.account.findUnique({
      where: {
        providerId_accountId: {
          providerId: "credential",
          accountId: existingUser.id,
        },
      },
      select: { id: true },
    });

    await prisma.$transaction(async (tx) => {
      await tx.user.update({
        where: { id: existingUser.id },
        data: {
          name: displayName,
          emailVerified: true,
          role: cfg.dbRole,
          verificationStatus: cfg.verificationStatus,
        },
      });

      if (credentialAccount) {
        await tx.account.update({
          where: { id: credentialAccount.id },
          data: { password: hashedPassword },
        });
      } else {
        await tx.account.create({
          data: {
            id: randomUUID(),
            accountId: existingUser.id,
            providerId: "credential",
            userId: existingUser.id,
            password: hashedPassword,
          },
        });
      }
    });
    return;
  }

  const userId = randomUUID();
  await prisma.$transaction(async (tx) => {
    await tx.user.create({
      data: {
        id: userId,
        name: displayName,
        email: normalizedEmail,
        emailVerified: true,
        role: cfg.dbRole,
        verificationStatus: cfg.verificationStatus,
      },
    });
    await tx.account.create({
      data: {
        id: randomUUID(),
        accountId: userId,
        providerId: "credential",
        userId,
        password: hashedPassword,
      },
    });
  });
}

export async function POST(request: Request) {
  if (process.env.DEMO_LOGIN_ENABLED?.trim().toLowerCase() !== "true") {
  const demoFlag = process.env.DEMO_LOGIN_ENABLED?.trim().toLowerCase();
  if (process.env.NODE_ENV === "production" || demoFlag === "false") {
    return NextResponse.json({ error: "Demo sign-in is unavailable." }, { status: 404 });
  }

  const origin = request.headers.get("origin");
  if (!origin || origin !== new URL(request.url).origin) {
    return NextResponse.json({ error: "Invalid sign-in request." }, { status: 403 });
  }

  let body: { role?: unknown };
  try {
    body = (await request.json()) as { role?: unknown };
  } catch {
    return NextResponse.json({ error: "Invalid sign-in request." }, { status: 400 });
  }

  if (!isDemoRole(body.role)) {
    return NextResponse.json({ error: "Choose a valid demo profile." }, { status: 400 });
  }

  const cfg = demoAccountConfig[body.role];
  const email = process.env[`${cfg.prefix}_EMAIL`]?.trim() || cfg.defaultEmail;
  const password = process.env[`${cfg.prefix}_PASSWORD`] || getEphemeralDevPassword();

  const buildSignInRequest = () =>
    new Request(new URL("/api/auth/sign-in/email", request.url), {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        Origin: origin,
      },
      body: JSON.stringify({ email, password, callbackURL: "/dashboard" }),
    });

  let signInResponse = await auth.handler(buildSignInRequest());

  if (!signInResponse.ok) {
    try {
      await ensureDevDemoAccount(body.role, email, password);
      signInResponse = await auth.handler(buildSignInRequest());
    } catch (seedError) {
      console.error("Failed to auto-provision dev demo account:", seedError);
    }
  }

  if (!signInResponse.ok) {
    return NextResponse.json(
      { error: "Demo account is unavailable. Check database connectivity." },
      { status: signInResponse.status }
    );
  }

  return signInResponse;
}
