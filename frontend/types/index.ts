export type EmailStatus =
  | "SCHEDULED"
  | "SENDING"
  | "SENT"
  | "FAILED"
  | "RESCHEDULED";

export interface ScheduledEmail {
  id: string;
  email: string;
  subject: string;
  scheduledTime: string;
  status: EmailStatus;
  sender: string;
}

export interface SentEmail {
  id: string;
  email: string;
  subject: string;
  sentTime: string | null;
  status: "sent" | "failed";
  sender: string;
  error?: string | null;
}

export interface Sender {
  id: string;
  name: string;
  fromEmail: string;
}
