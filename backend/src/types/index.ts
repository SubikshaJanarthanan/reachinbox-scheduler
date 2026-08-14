export interface AuthUser {
  id: string;
  email: string;
  name: string;
  avatarUrl: string | null;
}

export interface ScheduleRequestBody {
  subject: string;
  body: string;
  startTime: string; // ISO date string
  delayBetweenEmailsMs: number;
  hourlyLimit: number;
  senderId: string;
  recipients?: string[]; // used when no CSV file is uploaded
}
