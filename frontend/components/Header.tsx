"use client";

import { signOut } from "next-auth/react";
import Image from "next/image";

interface HeaderProps {
  name?: string | null;
  email?: string | null;
  avatarUrl?: string | null;
  onCompose: () => void;
}

export function Header({ name, email, avatarUrl, onCompose }: HeaderProps) {
  return (
    <header className="flex items-center justify-between border-b border-slate-200 bg-white px-6 py-4">
      <div>
        <h1 className="text-lg font-semibold text-slate-900">
          ReachInbox Scheduler
        </h1>
      </div>

      <div className="flex items-center gap-4">
        <button
          onClick={onCompose}
          className="rounded-md bg-brand-600 px-4 py-2 text-sm font-medium text-white hover:bg-brand-700"
        >
          + Compose New Email
        </button>

        <div className="flex items-center gap-2 border-l border-slate-200 pl-4">
          {avatarUrl ? (
            <Image
              src={avatarUrl}
              alt={name || "avatar"}
              width={32}
              height={32}
              className="rounded-full"
            />
          ) : (
            <div className="h-8 w-8 rounded-full bg-slate-200" />
          )}
          <div className="text-sm leading-tight">
            <p className="font-medium text-slate-800">{name}</p>
            <p className="text-slate-400">{email}</p>
          </div>
          <button
            onClick={() => signOut({ callbackUrl: "/login" })}
            className="ml-2 text-sm text-slate-400 hover:text-slate-700"
          >
            Logout
          </button>
        </div>
      </div>
    </header>
  );
}
