import { Suspense } from "react";
import { connection } from "next/server";
import { prisma } from "@/lib/prisma";
import { ensureClientsBackfilled } from "@/lib/clients-sync";
import { ClientsView } from "@/components/clients/clients-view";

async function ClientsDataLoader() {
  await connection();
  await ensureClientsBackfilled();

  const [rawClients, users, segments] = await Promise.all([
    prisma.client.findMany({
      orderBy: { name: "asc" },
      include: {
        segment: { select: { id: true, name: true } },
        projects: {
          orderBy: { createdAt: "desc" },
          include: {
            owner: { select: { id: true, name: true } },
            interactions: {
              orderBy: { interactionDate: "desc" },
              take: 1,
              select: { id: true, interactionDate: true, channel: true },
            },
            _count: { select: { interactions: true } },
          },
        },
        contacts: {
          orderBy: [{ isCentralized: "desc" }, { name: "asc" }],
          include: {
            project: { select: { id: true, projectName: true } },
          },
        },
      },
    }),
    prisma.user.findMany({
      orderBy: { name: "asc" },
      select: { id: true, name: true, role: true },
    }),
    prisma.marketSegment.findMany({
      where: { active: true },
      orderBy: { name: "asc" },
      select: { id: true, name: true },
    }),
  ]);

  const clients = rawClients.map((c) => ({
    id: c.id,
    name: c.name,
    segmentId: c.segmentId,
    notes: c.notes,
    segment: c.segment,
    createdAt: c.createdAt.toISOString(),
    projects: c.projects.map((p) => ({
      id: p.id,
      projectName: p.projectName,
      stage: p.stage,
      estimatedValue: p.estimatedValue,
      owner: p.owner,
      createdAt: p.createdAt.toISOString(),
      lastInteractionDate:
        p.interactions[0]?.interactionDate.toISOString() ?? null,
      interactionsCount: p._count.interactions,
    })),
    contacts: c.contacts.map((ct) => ({
      id: ct.id,
      name: ct.name,
      decisionRole: ct.decisionRole,
      department: ct.department,
      email: ct.email,
      phone: ct.phone,
      isCentralized: ct.isCentralized,
      projectId: ct.projectId,
      projectName: ct.project?.projectName ?? null,
    })),
  }));

  return (
    <ClientsView
      initialClients={clients}
      users={users}
      segments={segments}
    />
  );
}

function ClientsSkeleton() {
  return (
    <div className="space-y-4 animate-pulse">
      <div className="h-16 rounded-xl bg-card border border-border" />
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {[1, 2, 3, 4, 5, 6].map((i) => (
          <div
            key={i}
            className="h-44 rounded-xl bg-card border border-border"
          />
        ))}
      </div>
    </div>
  );
}

export default function ClientsPage() {
  return (
    <div className="min-h-full flex flex-col space-y-4">
      <Suspense fallback={<ClientsSkeleton />}>
        <ClientsDataLoader />
      </Suspense>
    </div>
  );
}
