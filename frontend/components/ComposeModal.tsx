"use client";

import { useEffect, useState } from "react";
import { Button } from "./Button";
import { Input, Label, Textarea } from "./Input";
import { Sender } from "@/types";

interface ComposeModalProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (formData: FormData) => Promise<void>;
  senders: Sender[];
}

export function ComposeModal({ open, onClose, onSubmit, senders }: ComposeModalProps) {
  const [subject, setSubject] = useState("");
  const [body, setBody] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [detectedCount, setDetectedCount] = useState<number | null>(null);
  const [startTime, setStartTime] = useState("");
  const [delayMs, setDelayMs] = useState(2000);
  const [hourlyLimit, setHourlyLimit] = useState(200);
  const [senderId, setSenderId] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (senders.length && !senderId) setSenderId(senders[0].id);
  }, [senders, senderId]);

  if (!open) return null;

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const f = e.target.files?.[0] || null;
    setFile(f);
    if (!f) {
      setDetectedCount(null);
      return;
    }
    const text = await f.text();
    const matches = text.match(/[^\s@,;]+@[^\s@,;]+\.[^\s@,;]+/g) || [];
    setDetectedCount(new Set(matches.map((m) => m.toLowerCase())).size);
  }

  async function handleSubmit() {
    setError(null);
    if (!subject || !body || !startTime || !file || !senderId) {
      setError("Subject, body, a leads file, start time, and sender are all required.");
      return;
    }
    const fd = new FormData();
    fd.append("subject", subject);
    fd.append("body", body);
    fd.append("startTime", new Date(startTime).toISOString());
    fd.append("delayBetweenEmailsMs", String(delayMs));
    fd.append("hourlyLimit", String(hourlyLimit));
    fd.append("senderId", senderId);
    fd.append("file", file);

    setSubmitting(true);
    try {
      await onSubmit(fd);
      setSubject("");
      setBody("");
      setFile(null);
      setDetectedCount(null);
      setStartTime("");
      onClose();
    } catch (err: any) {
      setError(err.message || "Failed to schedule emails");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
      <div className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-xl bg-white p-6 shadow-xl">
        <div className="mb-4 flex items-center justify-between">
          <h2 className="text-lg font-semibold text-slate-900">Compose New Email</h2>
          <button onClick={onClose} className="text-slate-400 hover:text-slate-700">
            ✕
          </button>
        </div>

        <div className="space-y-4">
          <div>
            <Label htmlFor="subject">Subject</Label>
            <Input id="subject" value={subject} onChange={(e) => setSubject(e.target.value)} />
          </div>

          <div>
            <Label htmlFor="body">Body</Label>
            <Textarea id="body" rows={5} value={body} onChange={(e) => setBody(e.target.value)} />
          </div>

          <div>
            <Label htmlFor="leads">Leads (CSV or text file)</Label>
            <Input id="leads" type="file" accept=".csv,.txt" onChange={handleFileChange} />
            {detectedCount !== null && (
              <p className="mt-1 text-xs text-slate-500">
                {detectedCount} email address{detectedCount === 1 ? "" : "es"} detected
              </p>
            )}
          </div>

          <div>
            <Label htmlFor="sender">Send from</Label>
            <select
              id="sender"
              value={senderId}
              onChange={(e) => setSenderId(e.target.value)}
              className="w-full rounded-md border border-slate-200 px-3 py-2 text-sm"
            >
              {senders.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.name} ({s.fromEmail})
                </option>
              ))}
            </select>
          </div>

          <div>
            <Label htmlFor="startTime">Start time</Label>
            <Input
              id="startTime"
              type="datetime-local"
              value={startTime}
              onChange={(e) => setStartTime(e.target.value)}
            />
          </div>

          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label htmlFor="delay">Delay between emails (ms)</Label>
              <Input
                id="delay"
                type="number"
                min={0}
                value={delayMs}
                onChange={(e) => setDelayMs(Number(e.target.value))}
              />
            </div>
            <div>
              <Label htmlFor="hourlyLimit">Hourly limit</Label>
              <Input
                id="hourlyLimit"
                type="number"
                min={1}
                value={hourlyLimit}
                onChange={(e) => setHourlyLimit(Number(e.target.value))}
              />
            </div>
          </div>

          {error && <p className="text-sm text-red-600">{error}</p>}

          <div className="flex justify-end gap-2 pt-2">
            <Button variant="secondary" onClick={onClose} disabled={submitting}>
              Cancel
            </Button>
            <Button onClick={handleSubmit} disabled={submitting}>
              {submitting ? "Scheduling..." : "Schedule"}
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
