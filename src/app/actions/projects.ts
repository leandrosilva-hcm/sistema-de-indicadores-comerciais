"use server";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";

export async function updateProjectStage(projectId: string, newStage: string) {
  try {
    const updated = await prisma.project.update({
      where: { id: projectId },
      data: {
        stage: newStage,
        updatedAt: new Date(),
      },
    });

    try {
      revalidatePath("/kanban");
      revalidatePath("/dashboard");
    } catch {
      // Ignora se invocado fora do contexto de requisição HTTP do Next.js
    }

    return { success: true, project: updated };
  } catch (error) {
    console.error("Erro ao atualizar estágio do projeto:", error);
    return { success: false, error: "Falha ao atualizar o estágio do projeto." };
  }
}

export type ReorderKanbanInput = {
  projectId: string;
  sourceStage: string;
  destStage: string;
  destOrderedIds: string[];
  sourceOrderedIds?: string[];
};

export async function reorderKanbanProjects(data: ReorderKanbanInput) {
  try {
    const { projectId, sourceStage, destStage, destOrderedIds, sourceOrderedIds } = data;
    const stageChanged = sourceStage !== destStage;

    await prisma.$transaction(async (tx) => {
      if (stageChanged) {
        await tx.project.update({
          where: { id: projectId },
          data: {
            stage: destStage,
            updatedAt: new Date(),
          },
        });
      }

      await Promise.all(
        destOrderedIds.map((id, idx) =>
          tx.project.update({
            where: { id },
            data: { position: idx },
          })
        )
      );

      if (stageChanged && sourceOrderedIds && sourceOrderedIds.length > 0) {
        await Promise.all(
          sourceOrderedIds.map((id, idx) =>
            tx.project.update({
              where: { id },
              data: { position: idx },
            })
          )
        );
      }
    });

    try {
      revalidatePath("/kanban");
      if (stageChanged) {
        revalidatePath("/dashboard");
      }
    } catch {
      // Ignora se invocado fora do contexto de requisição HTTP do Next.js
    }

    return { success: true };
  } catch (error) {
    console.error("Erro ao reordenar cards do Kanban:", error);
    return { success: false, error: "Falha ao salvar a nova ordem dos cards." };
  }
}

export async function getProjectDetails(projectId: string) {
  try {
    const project = await prisma.project.findUnique({
      where: { id: projectId },
      include: {
        client: { select: { id: true, name: true, segmentId: true } },
        owner: { select: { id: true, name: true, email: true, role: true } },
        segment: { select: { id: true, name: true } },
        contacts: {
          orderBy: { createdAt: "desc" },
        },
        interactions: {
          orderBy: { interactionDate: "desc" },
          include: {
            author: { select: { id: true, name: true, role: true } },
            contact: { select: { id: true, name: true, decisionRole: true } },
            tasks: {
              select: {
                id: true,
                title: true,
                dueDate: true,
                completed: true,
                completedAt: true,
                assignedUser: { select: { id: true, name: true } },
              },
            },
          },
        },
        tasks: {
          orderBy: { dueDate: "asc" },
          include: {
            assignedUser: { select: { id: true, name: true } },
          },
        },
      },
    });

    if (!project) {
      return { success: false, error: "Projeto não encontrado." };
    }

    let visibleContacts = project.contacts;
    let otherClientContacts: Array<{
      id: string;
      name: string;
      email: string | null;
      phone: string | null;
      department: string | null;
      decisionRole: string | null;
      isCentralized: boolean;
      projectId: string | null;
      project: { id: string; projectName: string } | null;
    }> = [];

    if (project.clientId) {
      const allClientContacts = await prisma.clientContact.findMany({
        where: { clientId: project.clientId },
        orderBy: [{ isCentralized: "desc" }, { createdAt: "desc" }],
        include: {
          project: { select: { id: true, projectName: true } },
        },
      });

      visibleContacts = allClientContacts.filter(
        (c) => c.projectId === project.id || c.isCentralized
      );
      otherClientContacts = allClientContacts.filter(
        (c) => c.projectId !== project.id && !c.isCentralized
      );
    }

    return {
      success: true,
      project: {
        ...project,
        contacts: visibleContacts,
      },
      otherClientContacts,
    };
  } catch (error) {
    console.error("Erro ao carregar detalhes do projeto:", error);
    return { success: false, error: "Erro ao consultar o banco de dados." };
  }
}

export type CreateInteractionInput = {
  projectId: string;
  authorId: string;
  contactId?: string | null;
  channel: string;
  summary: string;
  nextActionTitle: string; // RN01
  nextActionDueDate: string; // RN01 YYYY-MM-DD
  nextActionAssignedTo?: string;
};

export async function createInteractionWithReaction(data: CreateInteractionInput) {
  try {
    // RN01 - Princípio da Ação e Reação: validação estrita
    if (!data.nextActionTitle || !data.nextActionTitle.trim()) {
      return {
        success: false,
        error: "RN01: O agendamento da próxima ação (título/objetivo) é estritamente obrigatório.",
      };
    }

    if (!data.nextActionDueDate || !data.nextActionDueDate.trim()) {
      return {
        success: false,
        error: "RN01: A data de retorno da próxima ação é estritamente obrigatória.",
      };
    }

    // Impede agendamento de data de retorno retroativa (datas passadas)
    const todayStr = new Intl.DateTimeFormat("fr-CA", { timeZone: "America/Sao_Paulo" }).format(new Date());
    if (data.nextActionDueDate.trim() < todayStr) {
      return {
        success: false,
        error: "A data de retorno / follow-up não pode ser retroativa. Selecione a data de hoje ou uma data futura.",
      };
    }

    if (!data.summary || !data.summary.trim()) {
      return {
        success: false,
        error: "O relato descritivo da tratativa é obrigatório.",
      };
    }

    // Transação atômica: cria a interação e agenda a próxima tarefa simultaneamente
    const result = await prisma.$transaction(async (tx) => {
      // 1. Cria a interação cumulativa (imutável - RN02)
      const interaction = await tx.interactionLog.create({
        data: {
          projectId: data.projectId,
          authorId: data.authorId,
          contactId: data.contactId || null,
          channel: data.channel,
          summary: data.summary.trim(),
          interactionDate: new Date(),
        },
      });

      // 2. Cria a próxima ação agendada (RN01)
      const task = await tx.taskSchedule.create({
        data: {
          projectId: data.projectId,
          interactionId: interaction.id,
          assignedTo: data.nextActionAssignedTo || data.authorId,
          title: data.nextActionTitle.trim(),
          dueDate: new Date(data.nextActionDueDate + "T12:00:00Z"),
          completed: false,
        },
      });

      // 3. Atualiza timestamp do projeto
      await tx.project.update({
        where: { id: data.projectId },
        data: { updatedAt: new Date() },
      });

      return { interaction, task };
    });

    try {
      revalidatePath("/kanban");
      revalidatePath("/timeline");
      revalidatePath("/agenda");
      revalidatePath("/dashboard");
    } catch {
      // context guard
    }

    return { success: true, ...result };
  } catch (error) {
    console.error("Erro ao registrar tratativa e próxima ação:", error);
    return {
      success: false,
      error: "Falha ao salvar no banco de dados. Tente novamente.",
    };
  }
}

export type CreateContactInput = {
  projectId: string;
  name: string;
  email?: string;
  phone?: string;
  department?: string;
  decisionRole?: string;
  isCentralized?: boolean;
};

export async function createClientContact(data: CreateContactInput) {
  try {
    if (!data.name || !data.name.trim()) {
      return { success: false, error: "Nome do decisor/contato é obrigatório." };
    }

    if (data.email?.trim()) {
      const email = data.email.trim();
      if (!email.includes("@") || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        return { success: false, error: "O e-mail informado é inválido. Certifique-se de incluir '@' e domínio válido." };
      }
    }

    const project = await prisma.project.findUnique({
      where: { id: data.projectId },
      select: { clientId: true },
    });

    const contact = await prisma.clientContact.create({
      data: {
        clientId: project?.clientId || null,
        projectId: data.projectId,
        name: data.name.trim(),
        email: data.email?.trim() || null,
        phone: data.phone?.trim() || null,
        department: data.department?.trim() || null,
        decisionRole: data.decisionRole?.trim() || null,
        isCentralized: Boolean(data.isCentralized),
      },
    });

    try {
      revalidatePath("/kanban");
      revalidatePath("/clientes");
      if (project?.clientId) {
        revalidatePath(`/clientes/${project.clientId}`);
      }
    } catch {
      // context guard
    }

    return { success: true, contact };
  } catch (error) {
    console.error("Erro ao cadastrar contato:", error);
    return { success: false, error: "Falha ao cadastrar o contato do cliente." };
  }
}

export type CreateProjectInput = {
  clientId?: string | null;
  companyName: string;
  projectName: string;
  segmentId?: string | null;
  ownerId: string;
  stage?: string;
  estimatedValue?: number | null;
  bidInvitationForecast?: string | null;
  existingContactId?: string | null;
  initialContactName?: string | null;
  initialContactRole?: string | null;
  initialContactPhone?: string | null;
  initialContactEmail?: string | null;
  initialContactIsCentralized?: boolean;
};

export async function createProject(data: CreateProjectInput) {
  try {
    if (!data.clientId && !data.companyName?.trim()) {
      return { success: false, error: "Nome da empresa contratante é obrigatório." };
    }
    if (!data.projectName?.trim()) {
      return { success: false, error: "Nome do projeto / obra é obrigatório." };
    }
    if (!data.ownerId) {
      return { success: false, error: "Responsável comercial é obrigatório (RN04)." };
    }

    if (data.estimatedValue !== undefined && data.estimatedValue !== null) {
      const val = Number(data.estimatedValue);
      if (isNaN(val) || val < 0) {
        return { success: false, error: "Valor estimado da obra inválido." };
      }
      if (val > 99_999_999_999.99) {
        return { success: false, error: "O valor estimado da obra não pode ultrapassar R$ 99.999.999.999,99." };
      }
    }

    if (data.initialContactEmail?.trim()) {
      const email = data.initialContactEmail.trim();
      if (!email.includes("@") || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        return {
          success: false,
          error: "O e-mail do decisor informado é inválido. Certifique-se de incluir '@' e domínio válido (ex: contato@empresa.com.br).",
        };
      }
    }

    const targetStage = data.stage || "mapeamento_inicial";

    const created = await prisma.$transaction(async (tx) => {
      // Resolve ou cria o Cliente (Empresa)
      let resolvedClient: { id: string; name: string } | null = null;
      if (data.clientId) {
        resolvedClient = await tx.client.findUnique({
          where: { id: data.clientId },
          select: { id: true, name: true },
        });
      }

      if (!resolvedClient) {
        const cleanCompany = data.companyName.trim();
        const allClients = await tx.client.findMany({
          select: { id: true, name: true },
        });
        resolvedClient =
          allClients.find(
            (c) => c.name.trim().toLowerCase() === cleanCompany.toLowerCase()
          ) ?? null;

        if (!resolvedClient) {
          resolvedClient = await tx.client.create({
            data: {
              name: cleanCompany,
              segmentId: data.segmentId || null,
            },
            select: { id: true, name: true },
          });
        }
      }

      const minPos = await tx.project.aggregate({
        where: { stage: targetStage },
        _min: { position: true },
      });
      const initialPosition = minPos._min.position !== null ? minPos._min.position - 1 : 0;

      const project = await tx.project.create({
        data: {
          clientId: resolvedClient.id,
          companyName: resolvedClient.name,
          projectName: data.projectName.trim(),
          segmentId: data.segmentId || null,
          ownerId: data.ownerId,
          stage: targetStage,
          position: initialPosition,
          estimatedValue: data.estimatedValue ? Number(data.estimatedValue) : null,
          bidInvitationForecast: data.bidInvitationForecast
            ? new Date(data.bidInvitationForecast)
            : null,
        },
      });

      if (data.existingContactId) {
        // Marca o contato reaproveitado como centralizado/corporativo para ficar disponível em todas as obras
        await tx.clientContact.updateMany({
          where: { id: data.existingContactId, clientId: resolvedClient.id },
          data: { isCentralized: true },
        });
      } else if (data.initialContactName?.trim()) {
        await tx.clientContact.create({
          data: {
            clientId: resolvedClient.id,
            projectId: project.id,
            name: data.initialContactName.trim(),
            decisionRole: data.initialContactRole?.trim() || "Decisor Principal",
            phone: data.initialContactPhone?.trim() || null,
            email: data.initialContactEmail?.trim() || null,
            isCentralized: Boolean(data.initialContactIsCentralized),
          },
        });
      }

      return project;
    });

    try {
      revalidatePath("/kanban");
      revalidatePath("/dashboard");
      revalidatePath("/clientes");
      if (created.clientId) {
        revalidatePath(`/clientes/${created.clientId}`);
      }
    } catch {
      // guard
    }

    return { success: true, project: created };
  } catch (error) {
    console.error("Erro ao cadastrar projeto:", error);
    return { success: false, error: "Falha ao criar o projeto no banco." };
  }
}

export type UpdateProjectInput = {
  projectId: string;
  companyName?: string;
  projectName?: string;
  segmentId?: string | null;
  ownerId?: string;
  stage?: string;
  estimatedValue?: number | null;
  bidInvitationForecast?: string | null;
};

export async function updateProjectDetails(data: UpdateProjectInput) {
  try {
    if (!data.projectId) {
      return { success: false, error: "ID do projeto é obrigatório." };
    }

    if (data.estimatedValue !== undefined && data.estimatedValue !== null) {
      const val = Number(data.estimatedValue);
      if (isNaN(val) || val < 0) {
        return { success: false, error: "Valor estimado da obra inválido." };
      }
      if (val > 99_999_999_999.99) {
        return { success: false, error: "O valor estimado da obra não pode ultrapassar R$ 99.999.999.999,99." };
      }
    }

    let resolvedClientData: { clientId?: string; companyName?: string } = {};
    if (data.companyName?.trim()) {
      const cleanCompany = data.companyName.trim();
      const allClients = await prisma.client.findMany({
        select: { id: true, name: true },
      });
      let client = allClients.find(
        (c) => c.name.trim().toLowerCase() === cleanCompany.toLowerCase()
      );
      if (!client) {
        client = await prisma.client.create({
          data: {
            name: cleanCompany,
            segmentId: data.segmentId || null,
          },
          select: { id: true, name: true },
        });
      }
      resolvedClientData = {
        clientId: client.id,
        companyName: client.name,
      };
    }

    const updated = await prisma.project.update({
      where: { id: data.projectId },
      data: {
        ...resolvedClientData,
        ...(data.projectName?.trim() && { projectName: data.projectName.trim() }),
        ...(data.segmentId !== undefined && { segmentId: data.segmentId }),
        ...(data.ownerId && { ownerId: data.ownerId }),
        ...(data.stage && { stage: data.stage }),
        ...(data.estimatedValue !== undefined && {
          estimatedValue: data.estimatedValue !== null ? Number(data.estimatedValue) : null,
        }),
        ...(data.bidInvitationForecast !== undefined && {
          bidInvitationForecast: data.bidInvitationForecast
            ? new Date(data.bidInvitationForecast)
            : null,
        }),
        updatedAt: new Date(),
      },
    });

    try {
      revalidatePath("/kanban");
      revalidatePath("/dashboard");
      revalidatePath("/agenda");
      revalidatePath("/timeline");
      revalidatePath("/clientes");
    } catch {
      // guard
    }

    return { success: true, project: updated };
  } catch (error) {
    console.error("Erro ao atualizar dados do projeto:", error);
    return { success: false, error: "Falha ao atualizar dados do projeto." };
  }
}

export async function deleteProject(projectId: string) {
  try {
    if (!projectId) {
      return { success: false, error: "ID do projeto é obrigatório." };
    }

    await prisma.$transaction(async (tx) => {
      // Exclui tarefas vinculadas ao projeto
      await tx.taskSchedule.deleteMany({ where: { projectId } });
      // Exclui interações registradas no projeto
      await tx.interactionLog.deleteMany({ where: { projectId } });
      // Preserva contatos corporativos/centralizados do cliente desvinculando-os do projeto
      await tx.clientContact.updateMany({
        where: { projectId, isCentralized: true },
        data: { projectId: null },
      });
      // Exclui contatos exclusivos deste projeto
      await tx.clientContact.deleteMany({
        where: { projectId, isCentralized: false },
      });
      // Exclui o projeto
      await tx.project.delete({ where: { id: projectId } });
    });

    try {
      revalidatePath("/kanban");
      revalidatePath("/dashboard");
      revalidatePath("/agenda");
      revalidatePath("/timeline");
      revalidatePath("/clientes");
    } catch {
      // guard
    }

    return { success: true };
  } catch (error) {
    console.error("Erro ao excluir projeto:", error);
    return { success: false, error: "Falha ao excluir o projeto." };
  }
}
