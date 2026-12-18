"use server";

import { prisma } from "@/lib/prisma";
import { revalidatePath } from "next/cache";

export type CreateClientInput = {
  name: string;
  segmentId?: string | null;
  notes?: string | null;
};

export async function createClient(data: CreateClientInput) {
  try {
    const cleanName = data.name?.trim();
    if (!cleanName) {
      return { success: false, error: "Nome do cliente / empresa é obrigatório." };
    }

    // Verifica duplicidade case-insensitive
    const existing = await prisma.client.findMany({
      select: { id: true, name: true },
    });
    const match = existing.find(
      (c) => c.name.trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (match) {
      return {
        success: false,
        error: `Já existe um cliente cadastrado com o nome "${match.name}".`,
      };
    }

    const client = await prisma.client.create({
      data: {
        name: cleanName,
        segmentId: data.segmentId || null,
        notes: data.notes?.trim() || null,
      },
    });

    try {
      revalidatePath("/clientes");
      revalidatePath("/kanban");
    } catch {
      // guard
    }

    return { success: true, client };
  } catch (error) {
    console.error("Erro ao criar cliente:", error);
    return { success: false, error: "Falha ao cadastrar cliente." };
  }
}

export type UpdateClientInput = {
  id: string;
  name: string;
  segmentId?: string | null;
  notes?: string | null;
};

export async function updateClient(data: UpdateClientInput) {
  try {
    const cleanName = data.name?.trim();
    if (!data.id) {
      return { success: false, error: "ID do cliente é obrigatório." };
    }
    if (!cleanName) {
      return { success: false, error: "Nome do cliente é obrigatório." };
    }

    const existing = await prisma.client.findMany({
      where: { id: { not: data.id } },
      select: { id: true, name: true },
    });
    const duplicate = existing.find(
      (c) => c.name.trim().toLowerCase() === cleanName.toLowerCase()
    );
    if (duplicate) {
      return {
        success: false,
        error: `Já existe outro cliente com o nome "${duplicate.name}".`,
      };
    }

    const updated = await prisma.$transaction(async (tx) => {
      const client = await tx.client.update({
        where: { id: data.id },
        data: {
          name: cleanName,
          segmentId: data.segmentId || null,
          notes: data.notes?.trim() || null,
          updatedAt: new Date(),
        },
      });

      // Mantém companyName sincronizado nos projetos vinculados
      await tx.project.updateMany({
        where: { clientId: data.id },
        data: { companyName: cleanName },
      });

      return client;
    });

    try {
      revalidatePath("/clientes");
      revalidatePath(`/clientes/${data.id}`);
      revalidatePath("/kanban");
      revalidatePath("/dashboard");
      revalidatePath("/agenda");
      revalidatePath("/timeline");
    } catch {
      // guard
    }

    return { success: true, client: updated };
  } catch (error) {
    console.error("Erro ao atualizar cliente:", error);
    return { success: false, error: "Falha ao atualizar cliente." };
  }
}

export async function deleteClient(clientId: string) {
  try {
    const projectCount = await prisma.project.count({
      where: { clientId },
    });

    if (projectCount > 0) {
      return {
        success: false,
        error: `Não é possível excluir este cliente porque ele possui ${projectCount} projeto(s) cadastrado(s). Exclua ou desvincule os projetos antes.`,
      };
    }

    await prisma.client.delete({
      where: { id: clientId },
    });

    try {
      revalidatePath("/clientes");
      revalidatePath("/kanban");
    } catch {
      // guard
    }

    return { success: true };
  } catch (error) {
    console.error("Erro ao excluir cliente:", error);
    return { success: false, error: "Falha ao excluir cliente." };
  }
}

export type CreateContactForClientInput = {
  clientId: string;
  projectId?: string | null;
  name: string;
  email?: string;
  phone?: string;
  department?: string;
  decisionRole?: string;
  isCentralized: boolean;
};

export async function createContactForClient(data: CreateContactForClientInput) {
  try {
    if (!data.clientId) {
      return { success: false, error: "Cliente é obrigatório." };
    }
    if (!data.name?.trim()) {
      return { success: false, error: "Nome do contato é obrigatório." };
    }

    if (data.email?.trim()) {
      const email = data.email.trim();
      if (!email.includes("@") || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
        return {
          success: false,
          error: "O e-mail informado é inválido. Certifique-se de incluir '@' e domínio válido.",
        };
      }
    }

    const contact = await prisma.clientContact.create({
      data: {
        clientId: data.clientId,
        projectId: data.isCentralized ? null : data.projectId || null,
        name: data.name.trim(),
        email: data.email?.trim().toLowerCase() || null,
        phone: data.phone?.trim() || null,
        department: data.department?.trim() || null,
        decisionRole: data.decisionRole?.trim() || null,
        isCentralized: data.isCentralized,
      },
    });

    try {
      revalidatePath("/clientes");
      revalidatePath(`/clientes/${data.clientId}`);
      revalidatePath("/kanban");
    } catch {
      // guard
    }

    return { success: true, contact };
  } catch (error) {
    console.error("Erro ao criar contato do cliente:", error);
    return { success: false, error: "Falha ao cadastrar contato." };
  }
}

export async function toggleContactScope(
  contactId: string,
  isCentralized: boolean,
  projectId?: string | null
) {
  try {
    const contact = await prisma.clientContact.update({
      where: { id: contactId },
      data: {
        isCentralized,
        ...(projectId !== undefined && { projectId }),
      },
    });

    try {
      revalidatePath("/clientes");
      if (contact.clientId) {
        revalidatePath(`/clientes/${contact.clientId}`);
      }
      revalidatePath("/kanban");
    } catch {
      // guard
    }

    return { success: true, contact };
  } catch (error) {
    console.error("Erro ao atualizar abrangência do contato:", error);
    return { success: false, error: "Falha ao atualizar tipo do contato." };
  }
}

export async function deleteClientContact(contactId: string) {
  try {
    const deleted = await prisma.clientContact.delete({
      where: { id: contactId },
    });

    try {
      revalidatePath("/clientes");
      if (deleted.clientId) {
        revalidatePath(`/clientes/${deleted.clientId}`);
      }
      revalidatePath("/kanban");
    } catch {
      // guard
    }

    return { success: true };
  } catch (error) {
    console.error("Erro ao excluir contato:", error);
    return { success: false, error: "Falha ao excluir contato." };
  }
}
