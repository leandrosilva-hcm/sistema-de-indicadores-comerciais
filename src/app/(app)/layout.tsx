import { Suspense } from "react";
import { Sidebar } from "@/components/sidebar";
import { Header } from "@/components/header";

export default function AppLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="flex h-full">
      <Suspense
        fallback={
          <aside className="w-64 shrink-0 border-r border-zinc-850 bg-black" />
        }
      >
        <Sidebar />
      </Suspense>
      <div className="flex flex-1 flex-col overflow-hidden">
        <Suspense
          fallback={
            <header className="h-16 shrink-0 border-b border-border bg-background" />
          }
        >
          <Header />
        </Suspense>
        <main className="flex-1 overflow-y-auto bg-muted/30 p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
