"use client";

import { useEffect, useRef } from "react";
import type { TranscriptEntry } from "@/lib/types";

export default function Transcript({
  entries,
}: {
  entries: TranscriptEntry[];
}) {
  const bottomRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "end" });
  }, [entries]);

  if (entries.length === 0) {
    return (
      <div className="flex h-full items-center justify-center px-6 text-center text-sm text-slate-500">
        התמלול יופיע כאן ברגע שהשיחה תתחיל…
      </div>
    );
  }

  return (
    <div className="scroll-thin flex h-full flex-col gap-3 overflow-y-auto px-1 py-2">
      {entries.map((entry) => {
        const isUser = entry.role === "user";
        return (
          <div
            key={entry.id}
            className={`animate-fade-in-up flex ${
              isUser ? "justify-start" : "justify-end"
            }`}
          >
            <div
              className={`max-w-[85%] rounded-2xl px-4 py-2 text-sm leading-relaxed shadow-sm ${
                isUser
                  ? "rounded-bl-sm bg-slate-700/70 text-slate-100"
                  : "rounded-br-sm bg-sky-500/90 text-white"
              } ${entry.pending ? "opacity-80" : ""}`}
            >
              <div className="mb-0.5 text-[11px] font-medium opacity-70">
                {isUser ? "👤 אורח" : "🤖 קבלה"}
              </div>
              {entry.text}
              {entry.pending && (
                <span className="ml-1 inline-block animate-pulse">▍</span>
              )}
            </div>
          </div>
        );
      })}
      <div ref={bottomRef} />
    </div>
  );
}
