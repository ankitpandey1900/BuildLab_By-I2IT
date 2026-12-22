import { headers } from "next/headers";
import { auth } from "@/lib/auth";
import { getCampusActivitySnapshot } from "@/lib/campus-activity";
import { LandingPage } from "@/components/LandingPage";

export const dynamic = "force-dynamic";

export default async function HomePage() {
  const reqHeaders = await headers();
  const [session, activity] = await Promise.all([
    auth.api.getSession({ headers: reqHeaders }),
    getCampusActivitySnapshot(),
  ]);

  return (
    <LandingPage
      initialProjects={activity.projects}
      initialActivity={activity}
      isAuthenticated={Boolean(session)}
      userEmail={session?.user?.email}
    />
  );
}
