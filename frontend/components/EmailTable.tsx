"use client";

import { Loader } from "./Loader";
import { EmptyState } from "./EmptyState";
import { ScheduledEmail, SentEmail } from "@/types";

const statusStyles: Record<string, string> = {
  SCHEDULED: "bg-blue-50 text-blue-600",
  SENDING: "bg-amber-50 text-amber-600",
  RESCHEDULED: "bg-purple-50 text-purple-600",
  sent: "bg-emerald-50 text-emerald-600",
  failed: "bg-red-50 text-red-600",
};

function StatusBadge({ status }: { status: string }) {
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-xs font-medium ${
        statusStyles[status] || "bg-slate-100 text-slate-600"
      }`}
    >
      {status.toLowerCase()}
    </span>
  );
}

function fmt(dt: string | null) {
  if (!dt) return "—";
  return new Date(dt).toLocaleString();
}

export function ScheduledEmailTable({
  emails,
  loading,
}: {
  emails: ScheduledEmail[];
  loading: boolean;
}) {
  if (loading) return <Loader label="Loading scheduled emails..." />;
  if (emails.length === 0)
    return (
      <EmptyState
        title="No scheduled emails"
        description="Compose a new email to schedule your first send."
      />
    );

  return (
    <table className="w-full text-left text-sm">
      <thead>
        <tr className="border-b border-slate-200 text-slate-400">
          <th className="py-2 font-medium">Email</th>
          <th className="py-2 font-medium">Subject</th>
          <th className="py-2 font-medium">Scheduled time</th>
          <th className="py-2 font-medium">Status</th>
        </tr>
      </thead>
      <tbody>
        {emails.map((e) => (
          <tr key={e.id} className="border-b border-slate-100">
            <td className="py-3 text-slate-700">{e.email}</td>
            <td className="py-3 text-slate-700">{e.subject}</td>
            <td className="py-3 text-slate-500">{fmt(e.scheduledTime)}</td>
            <td className="py-3">
              <StatusBadge status={e.status} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export function SentEmailTable({
  emails,
  loading,
}: {
  emails: SentEmail[];
  loading: boolean;
}) {
  if (loading) return <Loader label="Loading sent emails..." />;
  if (emails.length === 0)
    return (
      <EmptyState
        title="No sent emails yet"
        description="Sent and failed emails will show up here."
      />
    );

  return (
    <table className="w-full text-left text-sm">
      <thead>
        <tr className="border-b border-slate-200 text-slate-400">
          <th className="py-2 font-medium">Email</th>
          <th className="py-2 font-medium">Subject</th>
          <th className="py-2 font-medium">Sent time</th>
          <th className="py-2 font-medium">Status</th>
        </tr>
      </thead>
      <tbody>
        {emails.map((e) => (
          <tr key={e.id} className="border-b border-slate-100">
            <td className="py-3 text-slate-700">{e.email}</td>
            <td className="py-3 text-slate-700">{e.subject}</td>
            <td className="py-3 text-slate-500">{fmt(e.sentTime)}</td>
            <td className="py-3">
              <StatusBadge status={e.status} />
            </td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}
