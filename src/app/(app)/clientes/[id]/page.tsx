import { Suspense } from "react";
import { connection } from "next/server";
import { notFound } from "next/navigation";
import { prisma } from "@/lib/prisma";
import { ensureClientsBackfilled } from "@/lib/clients-sync";
import { ClientDetailView } from "@/components/clients/client-detail-view";

async function ClientDetailLoader({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  await connection();
  const { id } = await params;
  await ensureClientsBackfilled();

  const [client, users, segments, allClientsRaw] = await Promise.all([
    prisma.client.findUnique({
      where: { id },
      include: {
        segment: { select: { id: true, name: true } },
        projects: {
          orderBy: [{ position: "asc" }, { createdAt: "desc" }],
          include: {
            owner: { select: { id: true, name: true, email: true } },
            segment: { select: { id: true, name: true } },
            interactions: {
              orderBy: { interactionDate: "desc" },
              include: {
                author: { select: { id: true, name: true } },
                contact: { select: { id: true, name: true, decisionRole: true } },
                tasks: {
                  select: {
                    id: true,
                    title: true,
                    dueDate: true,
                    completed: true,
                    assignedUser: { select: { id: true, name: true } },
                  },
                },
              },
            },
            _count: {
              select: { interactions: true, tasks: true, contacts: true },
            },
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
    prisma.client.findMany({
      orderBy: { name: "asc" },
      select: {
        id: true,
        name: true,
        segmentId: true,
        contacts: {
          orderBy: [{ isCentralized: "desc" }, { name: "asc" }],
          select: {
            id: true,
            name: true,
            decisionRole: true,
            department: true,
            email: true,
            phone: true,
            isCentralized: true,
            projectId: true,
          },
        },
      },
    }),
  ]);

  if (!client) {
    notFound();
  }

  // Serializa e consolida histórico unificado de todas as obras do cliente
  const unifiedInteractions = client.projects
    .flatMap((proj) =>
      proj.interactions.map((inter) => ({
        id: inter.id,
        projectId: proj.id,
        projectName: proj.projectName,
        projectStage: proj.stage,
        channel: inter.channel,
        summary: inter.summary,
        interactionDate: inter.interactionDate.toISOString(),
        authorName: inter.author.name,
        contactName: inter.contact?.name ?? null,
        contactRole: inter.contact?.decisionRole ?? null,
        nextTask: inter.tasks[0]
          ? {
              title: inter.tasks[0].title,
              dueDate: inter.tasks[0].dueDate.toISOString(),
              completed: inter.tasks[0].completed,
              assignedToName: inter.tasks[0].assignedUser.name,
            }
          : null,
      }))
    )
    .sort(
      (a, b) =>
        new Date(b.interactionDate).getTime() -
        new Date(a.interactionDate).getTime()
    );

  const serializedClient = {
    id: client.id,
    name: client.name,
    segmentId: client.segmentId,
    segmentName: client.segment?.name ?? null,
    notes: client.notes,
    createdAt: client.createdAt.toISOString(),
    projects: client.projects.map((p) => ({
      id: p.id,
      projectName: p.projectName,
      companyName: p.companyName,
      stage: p.stage,
      estimatedValue: p.estimatedValue,
      bidInvitationForecast: p.bidInvitationForecast?.toISOString() ?? null,
      createdAt: p.createdAt.toISOString(),
      updatedAt: p.updatedAt.toISOString(),
      owner: p.owner,
      segment: p.segment,
      lastInteraction: p.interactions[0]
        ? {
            channel: p.interactions[0].channel,
            summary: p.interactions[0].summary,
            interactionDate: p.interactions[0].interactionDate.toISOString(),
          }
        : null,
      _count: p._count,
    })),
    contacts: client.contacts.map((c) => ({
      id: c.id,
      name: c.name,
      email: c.email,
      phone: c.phone,
      department: c.department,
      decisionRole: c.decisionRole,
      isCentralized: c.isCentralized,
      projectId: c.projectId,
      projectName: c.project?.projectName ?? null,
    })),
    unifiedInteractions,
  };

  return (
    <ClientDetailView
      client={serializedClient}
      users={users}
      segments={segments}
      clientOptions={allClientsRaw}
    />
  );
}

function ClientDetailSkeleton() {
  return (
    <div className="space-y-6 animate-pulse">
      <div className="h-32 rounded-xl bg-card border border-border" />
      <div className="grid grid-cols-4 gap-4">
        {[1, 2, 3, 4].map((i) => (
          <div key={i} className="h-24 rounded-xl bg-card border border-border" />
        ))}
      </div>
      <div className="h-80 rounded-xl bg-card border border-border" />
    </div>
  );
}

export default function ClientDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  return (
    <div className="min-h-full flex flex-col space-y-4">
      <Suspense fallback={<ClientDetailSkeleton />}>
        <ClientDetailLoader params={params} />
      </Suspense>
    </div>
  );
}
