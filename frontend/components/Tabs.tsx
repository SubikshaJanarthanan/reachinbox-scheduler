"use client";

interface TabsProps {
  active: "scheduled" | "sent";
  onChange: (tab: "scheduled" | "sent") => void;
}

export function Tabs({ active, onChange }: TabsProps) {
  const tabClass = (tab: string) =>
    `border-b-2 px-1 pb-2 text-sm font-medium transition ${
      active === tab
        ? "border-brand-600 text-brand-600"
        : "border-transparent text-slate-400 hover:text-slate-600"
    }`;

  return (
    <div className="flex gap-6 border-b border-slate-200">
      <button className={tabClass("scheduled")} onClick={() => onChange("scheduled")}>
        Scheduled Emails
      </button>
      <button className={tabClass("sent")} onClick={() => onChange("sent")}>
        Sent Emails
      </button>
    </div>
  );
}
