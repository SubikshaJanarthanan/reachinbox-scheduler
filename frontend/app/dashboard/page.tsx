"use client";

import { useSession } from "next-auth/react";
import { useRouter } from "next/navigation";
import { useCallback, useEffect, useState } from "react";
import { Header } from "@/components/Header";
import { Tabs } from "@/components/Tabs";
import { ComposeModal } from "@/components/ComposeModal";
import { ScheduledEmailTable, SentEmailTable } from "@/components/EmailTable";
import { Loader } from "@/components/Loader";
import { getScheduledEmails, getSentEmails, getSenders, scheduleEmails } from "@/lib/api";
import { ScheduledEmail, SentEmail, Sender } from "@/types";

export default function DashboardPage() {
  const { data: session, status } = useSession();
  const router = useRouter();

  const [tab, setTab] = useState<"scheduled" | "sent">("scheduled");
  const [composeOpen, setComposeOpen] = useState(false);

  const [scheduled, setScheduled] = useState<ScheduledEmail[]>([]);
  const [sent, setSent] = useState<SentEmail[]>([]);
  const [senders, setSenders] = useState<Sender[]>([]);
  const [loading, setLoading] = useState(true);

  const token = (session as any)?.backendToken as string | undefined;

  const refresh = useCallback(async () => {
    if (!token) return;
    setLoading(true);
    try {
      const [scheduledRes, sentRes, sendersRes] = await Promise.all([
        getScheduledEmails(token),
        getSentEmails(token),
        getSenders(token),
      ]);
      setScheduled(scheduledRes.emails);
      setSent(sentRes.emails);
      setSenders(sendersRes.senders);
    } finally {
      setLoading(false);
    }
  }, [token]);

  useEffect(() => {
    if (status === "unauthenticated") router.replace("/login");
  }, [status, router]);

  useEffect(() => {
    if (token) refresh();
  }, [token, refresh]);

  // Light polling so the dashboard reflects worker activity (sends,
  // reschedules) without requiring a manual refresh.
  useEffect(() => {
    if (!token) return;
    const interval = setInterval(refresh, 10000);
    return () => clearInterval(interval);
  }, [token, refresh]);

  if (status === "loading" || !token) {
    return (
      <div className="flex h-screen items-center justify-center">
        <Loader label="Loading dashboard..." />
      </div>
    );
  }

  const user = session?.user as any;

  return (
    <div className="min-h-screen bg-slate-50">
      <Header
        name={user?.name}
        email={user?.email}
        avatarUrl={user?.avatarUrl || user?.image}
        onCompose={() => setComposeOpen(true)}
      />

      <main className="mx-auto max-w-5xl px-6 py-8">
        <Tabs active={tab} onChange={setTab} />

        <div className="mt-6 rounded-xl border border-slate-200 bg-white p-6">
          {tab === "scheduled" ? (
            <ScheduledEmailTable emails={scheduled} loading={loading} />
          ) : (
            <SentEmailTable emails={sent} loading={loading} />
          )}
        </div>
      </main>

      <ComposeModal
        open={composeOpen}
        onClose={() => setComposeOpen(false)}
        onSubmit={async (fd) => {
          await scheduleEmails(token, fd);
          await refresh();
        }}
        senders={senders}
      />
    </div>
  );
}
