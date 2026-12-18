import { prisma } from "@/lib/prisma";

/**
 * Garante de forma idempotente que todos os projetos e contatos legados
 * (criados antes da tabela Client) estejam vinculados a um registro Client.
 */
export async function ensureClientsBackfilled() {
  const orphanProjects = await prisma.project.findMany({
    where: { clientId: null },
    select: {
      id: true,
      companyName: true,
      segmentId: true,
    },
  });

  const orphanContacts = await prisma.clientContact.findMany({
    where: {
      clientId: null,
      projectId: { not: null },
    },
    select: {
      id: true,
      projectId: true,
    },
  });

  if (orphanProjects.length === 0 && orphanContacts.length === 0) {
    return;
  }

  const existingClients = await prisma.client.findMany({
    select: { id: true, name: true },
  });

  const clientByNormalizedName = new Map<string, { id: string; name: string }>();
  for (const c of existingClients) {
    clientByNormalizedName.set(c.name.trim().toLowerCase(), c);
  }

  for (const proj of orphanProjects) {
    const cleanName = proj.companyName.trim() || "Cliente Sem Nome";
    const key = cleanName.toLowerCase();

    let client = clientByNormalizedName.get(key);
    if (!client) {
      client = await prisma.client.create({
        data: {
          name: cleanName,
          segmentId: proj.segmentId,
        },
        select: { id: true, name: true },
      });
      clientByNormalizedName.set(key, client);
    }

    await prisma.project.update({
      where: { id: proj.id },
      data: { clientId: client.id },
    });

    await prisma.clientContact.updateMany({
      where: { projectId: proj.id, clientId: null },
      data: { clientId: client.id },
    });
  }

  // Caso algum contato órfão pertença a um projeto já vinculado
  if (orphanContacts.length > 0) {
    const projectsWithClient = await prisma.project.findMany({
      where: {
        id: {
          in: orphanContacts
            .map((c) => c.projectId)
            .filter((id): id is string => Boolean(id)),
        },
        clientId: { not: null },
      },
      select: { id: true, clientId: true },
    });

    const projectClientMap = new Map(
      projectsWithClient.map((p) => [p.id, p.clientId!])
    );

    for (const contact of orphanContacts) {
      if (!contact.projectId) continue;
      const clientId = projectClientMap.get(contact.projectId);
      if (clientId) {
        await prisma.clientContact.update({
          where: { id: contact.id },
          data: { clientId },
        });
      }
    }
  }
}
