"use client";

import { useState, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import {
  updateClient,
  deleteClient,
  createContactForClient,
  toggleContactScope,
  deleteClientContact,
} from "@/app/actions/clients";
import {
  FilterUser,
  FilterSegment,
  ClientOption,
  KANBAN_STAGES,
} from "@/types/kanban";
import { NewProjectDialog } from "@/components/kanban/new-project-dialog";
import { ProjectDrawer } from "@/components/kanban/project-drawer";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { maskPhone, isValidEmail } from "@/lib/masks";
import {
  ArrowLeft,
  Building2,
  Plus,
  FolderKanban,
  Users,
  History,
  DollarSign,
  Phone,
  Mail,
  Video,
  Clock,
  Edit3,
  Trash2,
  UserCheck,
  Calendar,
  ExternalLink,
  CheckCircle2,
  AlertCircle,
  Globe,
  MapPin,
} from "lucide-react";

export interface ClientDetailData {
  id: string;
  name: string;
  segmentId: string | null;
  segmentName: string | null;
  notes: string | null;
  createdAt: string;
  projects: Array<{
    id: string;
    projectName: string;
    companyName: string;
    stage: string;
    estimatedValue: number | null;
    bidInvitationForecast: string | null;
    createdAt: string;
    updatedAt: string;
    owner: { id: string; name: string; email: string };
    segment: { id: string; name: string } | null;
    lastInteraction: {
      channel: string;
      summary: string;
      interactionDate: string;
    } | null;
    _count: {
      interactions: number;
      tasks: number;
      contacts: number;
    };
  }>;
  contacts: Array<{
    id: string;
    name: string;
    email: string | null;
    phone: string | null;
    department: string | null;
    decisionRole: string | null;
    isCentralized: boolean;
    projectId: string | null;
    projectName: string | null;
  }>;
  unifiedInteractions: Array<{
    id: string;
    projectId: string;
    projectName: string;
    projectStage: string;
    channel: string;
    summary: string;
    interactionDate: string;
    authorName: string;
    contactName: string | null;
    contactRole: string | null;
    nextTask: {
      title: string;
      dueDate: string;
      completed: boolean;
      assignedToName: string;
    } | null;
  }>;
}

interface ClientDetailViewProps {
  client: ClientDetailData;
  users: FilterUser[];
  segments: FilterSegment[];
  clientOptions: ClientOption[];
}

export function ClientDetailView({
  client,
  users,
  segments,
  clientOptions,
}: ClientDetailViewProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<
    "projects" | "contacts" | "history"
  >("projects");
  const [isPending, startTransition] = useTransition();

  // Edição do Cliente
  const [isEditingClient, setIsEditingClient] = useState(false);
  const [editName, setEditName] = useState(client.name);
  const [editSegmentId, setEditSegmentId] = useState(client.segmentId || "");
  const [editNotes, setEditNotes] = useState(client.notes || "");

  // Modal Nova Obra neste Cliente
  const [isNewProjectOpen, setIsNewProjectOpen] = useState(false);

  // Drawer de Detalhes da Obra
  const [drawerProjectId, setDrawerProjectId] = useState<string | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);

  // Formulário Novo Contato
  const [showAddContact, setShowAddContact] = useState(false);
  const [contactName, setContactName] = useState("");
  const [contactRole, setContactRole] = useState("");
  const [contactDept, setContactDept] = useState("");
  const [contactPhone, setContactPhone] = useState("");
  const [contactEmail, setContactEmail] = useState("");
  const [contactIsCentralized, setContactIsCentralized] = useState(true);
  const [contactProjectId, setContactProjectId] = useState(
    client.projects[0]?.id || ""
  );
  const [contactError, setContactError] = useState<string | null>(null);

  const totalNegotiationValue = client.projects.reduce(
    (acc, p) => acc + (p.estimatedValue || 0),
    0
  );
  const centralizedContactsCount = client.contacts.filter(
    (c) => c.isCentralized
  ).length;
  const plantContactsCount = client.contacts.length - centralizedContactsCount;

  const formatMoney = (val: number | null) => {
    if (!val) return "Não informado";
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
      maximumFractionDigits: 0,
    }).format(val);
  };

  const formatDate = (d: string | null) => {
    if (!d) return "";
    return new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).format(new Date(d));
  };

  const formatDateTime = (d: string) => {
    return new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(d));
  };

  const getChannelBadge = (ch: string) => {
    switch (ch) {
      case "reuniao_presencial":
        return (
          <Badge className="bg-[#dc911b] text-black border-[#c47d12] font-semibold gap-1 text-[10px]">
            <Users className="size-3" /> Presencial
          </Badge>
        );
      case "reuniao_online":
        return (
          <Badge className="bg-slate-900 text-white border-slate-700 gap-1 text-[10px]">
            <Video className="size-3" /> Online
          </Badge>
        );
      case "ligacao":
        return (
          <Badge className="bg-[#dc911b]/15 text-[#9a600a] dark:text-[#f3b558] border-[#dc911b]/30 gap-1 text-[10px]">
            <Phone className="size-3" /> Ligação
          </Badge>
        );
      default:
        return <Badge variant="outline">{ch}</Badge>;
    }
  };

  const handleSaveClient = (e: React.FormEvent) => {
    e.preventDefault();
    if (!editName.trim()) return;

    startTransition(async () => {
      const res = await updateClient({
        id: client.id,
        name: editName,
        segmentId: editSegmentId || null,
        notes: editNotes || null,
      });

      if (res.success) {
        setIsEditingClient(false);
        router.refresh();
      } else {
        alert(res.error || "Erro ao atualizar cliente.");
      }
    });
  };

  const handleDeleteClient = () => {
    if (client.projects.length > 0) {
      alert(
        `Este cliente possui ${client.projects.length} projeto(s) cadastrado(s). Exclua os projetos antes de remover o cliente.`
      );
      return;
    }

    if (
      !window.confirm(
        `Deseja realmente excluir o cliente "${client.name}" e todos os seus contatos?`
      )
    ) {
      return;
    }

    startTransition(async () => {
      const res = await deleteClient(client.id);
      if (res.success) {
        router.push("/clientes");
      } else {
        alert(res.error || "Erro ao excluir cliente.");
      }
    });
  };

  const handleCreateContact = (e: React.FormEvent) => {
    e.preventDefault();
    setContactError(null);

    if (!contactName.trim()) {
      setContactError("O nome do contato é obrigatório.");
      return;
    }

    if (contactEmail.trim() && !isValidEmail(contactEmail)) {
      setContactError(
        "O e-mail deve conter '@' e um domínio válido (ex: nome@empresa.com)."
      );
      return;
    }

    if (!contactIsCentralized && client.projects.length > 0 && !contactProjectId) {
      setContactError("Selecione a obra/planta para este contato específico.");
      return;
    }

    startTransition(async () => {
      const res = await createContactForClient({
        clientId: client.id,
        projectId: contactIsCentralized ? null : contactProjectId || null,
        name: contactName,
        decisionRole: contactRole,
        department: contactDept,
        phone: contactPhone,
        email: contactEmail,
        isCentralized: contactIsCentralized,
      });

      if (res.success) {
        setContactName("");
        setContactRole("");
        setContactDept("");
        setContactPhone("");
        setContactEmail("");
        setShowAddContact(false);
        router.refresh();
      } else {
        setContactError(res.error || "Erro ao cadastrar contato.");
      }
    });
  };

  const handleToggleScope = (
    contactId: string,
    nextCentralized: boolean
  ) => {
    startTransition(async () => {
      const res = await toggleContactScope(contactId, nextCentralized);
      if (res.success) {
        router.refresh();
      } else {
        alert(res.error || "Erro ao atualizar abrangência do contato.");
      }
    });
  };

  const handleDeleteContact = (contactId: string, name: string) => {
    if (!window.confirm(`Deseja remover o contato "${name}"?`)) return;

    startTransition(async () => {
      const res = await deleteClientContact(contactId);
      if (res.success) {
        router.refresh();
      } else {
        alert(res.error || "Erro ao excluir contato.");
      }
    });
  };

  const openProjectDrawer = (projectId: string) => {
    setDrawerProjectId(projectId);
    setIsDrawerOpen(true);
  };

  return (
    <div className="space-y-6 max-w-6xl mx-auto w-full pb-10">
      {/* Breadcrumb */}
      <div className="flex items-center justify-between gap-4">
        <Link
          href="/clientes"
          className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground hover:text-foreground transition-colors"
        >
          <ArrowLeft className="size-3.5" />
          Voltar para Carteira de Clientes
        </Link>
      </div>

      {/* Cabeçalho do Cliente */}
      <Card className="border border-border/80 bg-card shadow-xs">
        <CardContent className="p-5">
          {isEditingClient ? (
            <form onSubmit={handleSaveClient} className="space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="text-xs font-semibold block mb-1">
                    Nome da Empresa *
                  </label>
                  <Input
                    required
                    value={editName}
                    onChange={(e) => setEditName(e.target.value)}
                    className="h-8 text-xs"
                  />
                </div>
                <div>
                  <label className="text-xs font-semibold block mb-1">
                    Segmento Principal
                  </label>
                  <select
                    value={editSegmentId}
                    onChange={(e) => setEditSegmentId(e.target.value)}
                    className="w-full h-8 rounded-lg border border-input bg-background px-2.5 text-xs"
                  >
                    <option value="">Sem segmento</option>
                    {segments.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name}
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div>
                <label className="text-xs font-semibold block mb-1">
                  Modelo de Compras / Observações Comerciais
                </label>
                <textarea
                  rows={2}
                  value={editNotes}
                  onChange={(e) => setEditNotes(e.target.value)}
                  placeholder="Ex: Compras centralizada ou por planta; exigências de homologação..."
                  className="w-full rounded-lg border border-input bg-background px-3 py-2 text-xs resize-none"
                />
              </div>
              <div className="flex justify-end gap-2">
                <Button
                  type="button"
                  variant="ghost"
                  size="sm"
                  onClick={() => setIsEditingClient(false)}
                  className="text-xs"
                >
                  Cancelar
                </Button>
                <Button
                  type="submit"
                  size="sm"
                  disabled={isPending}
                  className="text-xs font-semibold"
                >
                  {isPending ? "Salvando..." : "Salvar Alterações"}
                </Button>
              </div>
            </form>
          ) : (
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div className="flex items-start gap-3.5 min-w-0 flex-1">
                <div className="size-12 rounded-xl bg-[#dc911b]/15 border border-[#dc911b]/30 text-[#9a600a] dark:text-[#f3b558] flex items-center justify-center shrink-0">
                  <Building2 className="size-6" />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-xl font-bold text-foreground">
                      {client.name}
                    </h2>
                    {client.segmentName && (
                      <Badge variant="outline" className="text-xs">
                        {client.segmentName}
                      </Badge>
                    )}
                  </div>
                  <p className="text-xs text-muted-foreground">
                    {client.notes ||
                      "Nenhuma observação cadastrada (clique em Editar para registrar se o cliente possui compras centralizada ou por planta)."}
                  </p>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <Button
                  variant="outline"
                  size="sm"
                  onClick={() => setIsEditingClient(true)}
                  className="gap-1.5 text-xs cursor-pointer"
                >
                  <Edit3 className="size-3.5" />
                  Editar
                </Button>

                {client.projects.length === 0 && (
                  <Button
                    variant="outline"
                    size="sm"
                    onClick={handleDeleteClient}
                    className="gap-1.5 text-xs text-red-600 hover:bg-red-50 border-red-200 cursor-pointer"
                  >
                    <Trash2 className="size-3.5" />
                    Excluir
                  </Button>
                )}

                <Button
                  size="sm"
                  onClick={() => setIsNewProjectOpen(true)}
                  className="gap-1.5 text-xs font-semibold cursor-pointer"
                >
                  <Plus className="size-3.5" />
                  Nova Obra neste Cliente
                </Button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>

      {/* 4 KPIs do Cliente */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <Card className="p-4 border-border/80 shadow-xs">
          <div className="flex items-center justify-between text-xs text-muted-foreground font-medium">
            <span>Projetos / Obras</span>
            <FolderKanban className="size-4 text-[#dc911b]" />
          </div>
          <div className="text-2xl font-bold text-foreground mt-1.5 tabular-nums">
            {client.projects.length}
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Oportunidades vinculadas a esta conta
          </p>
        </Card>

        <Card className="p-4 border-border/80 shadow-xs">
          <div className="flex items-center justify-between text-xs text-muted-foreground font-medium">
            <span>Total Em Negociação</span>
            <DollarSign className="size-4 text-[#dc911b]" />
          </div>
          <div className="text-2xl font-bold text-foreground mt-1.5 tabular-nums truncate">
            {formatMoney(totalNegotiationValue)}
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Soma do valor estimado das obras
          </p>
        </Card>

        <Card className="p-4 border-border/80 shadow-xs">
          <div className="flex items-center justify-between text-xs text-muted-foreground font-medium">
            <span>Contatos Mapeados</span>
            <Users className="size-4 text-[#dc911b]" />
          </div>
          <div className="text-2xl font-bold text-foreground mt-1.5 tabular-nums">
            {client.contacts.length}
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            {centralizedContactsCount} corporativo(s) · {plantContactsCount}{" "}
            por obra
          </p>
        </Card>

        <Card className="p-4 border-border/80 shadow-xs">
          <div className="flex items-center justify-between text-xs text-muted-foreground font-medium">
            <span>Histórico de Tratativas</span>
            <History className="size-4 text-[#dc911b]" />
          </div>
          <div className="text-2xl font-bold text-foreground mt-1.5 tabular-nums">
            {client.unifiedInteractions.length}
          </div>
          <p className="text-[11px] text-muted-foreground mt-0.5">
            Interações acumuladas em todas as obras
          </p>
        </Card>
      </div>

      {/* Navegação por Abas */}
      <div className="flex flex-wrap items-center gap-2 border-b border-border pb-2">
        <button
          type="button"
          onClick={() => setActiveTab("projects")}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all duration-200 ease-out hover:-translate-y-0.5 active:translate-y-0 cursor-pointer ${
            activeTab === "projects"
              ? "bg-[#dc911b] text-black shadow-sm hover:bg-[#e89f26]"
              : "text-muted-foreground hover:bg-muted hover:text-foreground hover:shadow-xs"
          }`}
        >
          <FolderKanban className="size-3.5" />
          Projetos / Obras ({client.projects.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("contacts")}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all duration-200 ease-out hover:-translate-y-0.5 active:translate-y-0 cursor-pointer ${
            activeTab === "contacts"
              ? "bg-[#dc911b] text-black shadow-sm hover:bg-[#e89f26]"
              : "text-muted-foreground hover:bg-muted hover:text-foreground hover:shadow-xs"
          }`}
        >
          <UserCheck className="size-3.5" />
          Contatos Corporativos e Por Obra ({client.contacts.length})
        </button>

        <button
          type="button"
          onClick={() => setActiveTab("history")}
          className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg text-xs font-semibold transition-all duration-200 ease-out hover:-translate-y-0.5 active:translate-y-0 cursor-pointer ${
            activeTab === "history"
              ? "bg-[#dc911b] text-black shadow-sm hover:bg-[#e89f26]"
              : "text-muted-foreground hover:bg-muted hover:text-foreground hover:shadow-xs"
          }`}
        >
          <History className="size-3.5" />
          Histórico Unificado ({client.unifiedInteractions.length})
        </button>
      </div>

      {/* ABA 1: PROJETOS / OBRAS */}
      {activeTab === "projects" && (
        <div className="space-y-4">
          {client.projects.length === 0 ? (
            <Card className="p-10 text-center border-dashed">
              <p className="text-sm font-semibold text-foreground">
                Nenhuma obra cadastrada para {client.name}
              </p>
              <p className="text-xs text-muted-foreground mt-1">
                Clique abaixo para cadastrar o primeiro projeto e ele aparecerá
                automaticamente no Quadro Kanban.
              </p>
              <Button
                size="sm"
                onClick={() => setIsNewProjectOpen(true)}
                className="mt-3 gap-1.5 text-xs font-semibold"
              >
                <Plus className="size-3.5" />
                Cadastrar Obra
              </Button>
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {client.projects.map((proj) => {
                const stageObj = KANBAN_STAGES.find((s) => s.id === proj.stage);
                return (
                  <Card
                    key={proj.id}
                    className="border border-border/80 hover:border-[#dc911b]/60 transition-all"
                  >
                    <CardContent className="p-4 space-y-3">
                      <div className="flex items-start justify-between gap-2">
                        <div className="min-w-0">
                          <h3 className="text-sm font-bold text-foreground leading-snug">
                            {proj.projectName}
                          </h3>
                          <p className="text-[11px] text-muted-foreground mt-0.5">
                            Responsável: <strong>{proj.owner.name}</strong>
                            {proj.segment ? ` · ${proj.segment.name}` : ""}
                          </p>
                        </div>

                        {stageObj && (
                          <Badge
                            className={`${stageObj.badgeColor} border text-[10px] shrink-0`}
                          >
                            {stageObj.shortTitle}
                          </Badge>
                        )}
                      </div>

                      <div className="flex flex-wrap items-center gap-4 text-xs pt-2 border-t border-border/50">
                        <span className="font-semibold text-foreground flex items-center gap-1">
                          <DollarSign className="size-3.5 text-[#dc911b]" />
                          {formatMoney(proj.estimatedValue)}
                        </span>

                        {proj.bidInvitationForecast && (
                          <span className="text-muted-foreground flex items-center gap-1 text-[11px]">
                            <Calendar className="size-3" />
                            Edital: {formatDate(proj.bidInvitationForecast)}
                          </span>
                        )}

                        <span className="text-muted-foreground text-[11px] ml-auto">
                          {proj._count.interactions} tratativa(s)
                        </span>
                      </div>

                      {proj.lastInteraction ? (
                        <div className="border-l-2 border-[#dc911b] bg-[#dc911b]/8 pl-2.5 py-1.5 rounded-r text-[11px]">
                          <div className="flex items-center justify-between gap-2 mb-0.5">
                            {getChannelBadge(proj.lastInteraction.channel)}
                            <span className="text-[10px] text-muted-foreground">
                              {formatDateTime(
                                proj.lastInteraction.interactionDate
                              )}
                            </span>
                          </div>
                          <p className="text-foreground/90 line-clamp-2">
                            {proj.lastInteraction.summary}
                          </p>
                        </div>
                      ) : (
                        <p className="text-[11px] text-muted-foreground italic">
                          Nenhuma tratativa registrada nesta obra ainda.
                        </p>
                      )}

                      <div className="flex items-center justify-end gap-2 pt-2 border-t border-border/50">
                        <Link href={`/kanban?projectId=${proj.id}`}>
                          <Button
                            variant="ghost"
                            size="xs"
                            className="text-[11px] gap-1"
                          >
                            <ExternalLink className="size-3" />
                            Ver no Kanban
                          </Button>
                        </Link>
                        <Button
                          size="xs"
                          onClick={() => openProjectDrawer(proj.id)}
                          className="text-[11px] font-semibold cursor-pointer"
                        >
                          Abrir Tratativas e Detalhes
                        </Button>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ABA 2: CONTATOS */}
      {activeTab === "contacts" && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-card p-4 rounded-xl border border-border/80">
            <div>
              <h3 className="text-sm font-bold text-foreground">
                Banco de Decisores e Compradores de {client.name}
              </h3>
              <p className="text-xs text-muted-foreground mt-0.5">
                Contatos marcados como{" "}
                <strong>Corporativo (Compras Centralizada)</strong> aparecem
                automaticamente em todas as obras deste cliente.
              </p>
            </div>
            <Button
              size="sm"
              onClick={() => {
                setContactError(null);
                setShowAddContact(!showAddContact);
              }}
              className="gap-1.5 text-xs font-semibold cursor-pointer"
            >
              <Plus className="size-3.5" />
              {showAddContact ? "Cancelar" : "Novo Contato"}
            </Button>
          </div>

          {showAddContact && (
            <Card className="border-[#dc911b]/40 bg-muted/20">
              <CardContent className="p-4">
                <form onSubmit={handleCreateContact} className="space-y-3">
                  <h4 className="text-xs font-bold text-foreground">
                    Cadastrar Novo Contato no Cliente
                  </h4>

                  {contactError && (
                    <div className="p-2 rounded bg-red-500/10 border border-red-500/20 text-red-600 text-xs flex items-center gap-2">
                      <AlertCircle className="size-3.5 shrink-0" />
                      <span>{contactError}</span>
                    </div>
                  )}

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5 text-xs">
                    <div>
                      <label className="text-[10px] font-semibold text-muted-foreground block mb-1">
                        Nome Completo *
                      </label>
                      <Input
                        required
                        placeholder="Ex: Eng. Roberto Meirelles"
                        value={contactName}
                        onChange={(e) => setContactName(e.target.value)}
                        className="h-8 text-xs bg-background"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-semibold text-muted-foreground block mb-1">
                        Papel na Decisão
                      </label>
                      <Input
                        placeholder="Ex: Comprador / Decisor Técnico"
                        value={contactRole}
                        onChange={(e) => setContactRole(e.target.value)}
                        className="h-8 text-xs bg-background"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-semibold text-muted-foreground block mb-1">
                        Departamento / Área
                      </label>
                      <Input
                        placeholder="Ex: Suprimentos Corporativos"
                        value={contactDept}
                        onChange={(e) => setContactDept(e.target.value)}
                        className="h-8 text-xs bg-background"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-semibold text-muted-foreground block mb-1">
                        Telefone / WhatsApp
                      </label>
                      <Input
                        type="text"
                        inputMode="tel"
                        maxLength={15}
                        placeholder="(xx) xxxxx-xxxx"
                        value={contactPhone}
                        onChange={(e) =>
                          setContactPhone(maskPhone(e.target.value))
                        }
                        className="h-8 text-xs bg-background tabular-nums"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-semibold text-muted-foreground block mb-1">
                        E-mail Corporativo
                      </label>
                      <Input
                        type="email"
                        placeholder="contato@empresa.com.br"
                        value={contactEmail}
                        onChange={(e) => setContactEmail(e.target.value)}
                        className="h-8 text-xs bg-background"
                      />
                    </div>

                    <div>
                      <label className="text-[10px] font-semibold text-muted-foreground block mb-1">
                        Abrangência do Contato
                      </label>
                      <select
                        value={
                          contactIsCentralized ? "centralized" : "plant"
                        }
                        onChange={(e) =>
                          setContactIsCentralized(
                            e.target.value === "centralized"
                          )
                        }
                        className="w-full h-8 rounded-lg border border-input bg-background px-2.5 text-xs"
                      >
                        <option value="centralized">
                          Compras Centralizada (Todas as obras)
                        </option>
                        {client.projects.length > 0 && (
                          <option value="plant">
                            Específico de uma Obra / Planta
                          </option>
                        )}
                      </select>
                    </div>
                  </div>

                  {!contactIsCentralized && client.projects.length > 0 && (
                    <div>
                      <label className="text-[10px] font-semibold text-muted-foreground block mb-1">
                        Vincular à Obra / Planta *
                      </label>
                      <select
                        value={contactProjectId}
                        onChange={(e) => setContactProjectId(e.target.value)}
                        className="w-full sm:w-1/2 h-8 rounded-lg border border-input bg-background px-2.5 text-xs"
                      >
                        {client.projects.map((p) => (
                          <option key={p.id} value={p.id}>
                            {p.projectName}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}

                  <div className="flex justify-end gap-2 pt-2">
                    <Button
                      type="button"
                      variant="ghost"
                      size="xs"
                      onClick={() => setShowAddContact(false)}
                    >
                      Cancelar
                    </Button>
                    <Button
                      type="submit"
                      size="xs"
                      disabled={isPending}
                      className="font-semibold"
                    >
                      {isPending ? "Salvando..." : "Salvar Contato"}
                    </Button>
                  </div>
                </form>
              </CardContent>
            </Card>
          )}

          {client.contacts.length === 0 ? (
            <Card className="p-8 text-center border-dashed text-xs text-muted-foreground">
              Nenhum contato cadastrado para este cliente ainda.
            </Card>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {client.contacts.map((ct) => (
                <Card key={ct.id} className="border border-border/80">
                  <CardContent className="p-4 space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="text-sm font-bold text-foreground">
                            {ct.name}
                          </span>
                          {ct.decisionRole && (
                            <Badge variant="outline" className="text-[10px]">
                              {ct.decisionRole}
                            </Badge>
                          )}
                        </div>
                        {ct.department && (
                          <p className="text-xs text-muted-foreground mt-0.5">
                            {ct.department}
                          </p>
                        )}
                      </div>

                      {ct.isCentralized ? (
                        <Badge className="bg-[#dc911b]/15 text-[#9a600a] dark:text-[#f3b558] border-[#dc911b]/30 text-[10px] gap-1 shrink-0">
                          <Globe className="size-3" />
                          Corporativo
                        </Badge>
                      ) : (
                        <Badge
                          variant="secondary"
                          className="text-[10px] gap-1 shrink-0 max-w-[180px] truncate"
                          title={ct.projectName || "Específico da obra"}
                        >
                          <MapPin className="size-3 shrink-0" />
                          <span className="truncate">
                            {ct.projectName || "Por planta"}
                          </span>
                        </Badge>
                      )}
                    </div>

                    <div className="flex flex-wrap items-center gap-3 text-xs text-muted-foreground pt-1">
                      {ct.phone && (
                        <span className="flex items-center gap-1">
                          <Phone className="size-3" />
                          {ct.phone}
                        </span>
                      )}
                      {ct.email && (
                        <span className="flex items-center gap-1 truncate">
                          <Mail className="size-3" />
                          {ct.email}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center justify-between gap-2 pt-2 border-t border-border/50">
                      <Button
                        variant="ghost"
                        size="xs"
                        disabled={isPending}
                        onClick={() =>
                          handleToggleScope(ct.id, !ct.isCentralized)
                        }
                        className="text-[11px] text-muted-foreground hover:text-foreground cursor-pointer"
                      >
                        {ct.isCentralized
                          ? "Restringir à obra de origem"
                          : "Tornar Corporativo (todas as obras)"}
                      </Button>

                      <Button
                        variant="ghost"
                        size="icon-xs"
                        disabled={isPending}
                        onClick={() => handleDeleteContact(ct.id, ct.name)}
                        className="text-muted-foreground hover:text-red-600 cursor-pointer"
                        title="Remover contato"
                      >
                        <Trash2 className="size-3.5" />
                      </Button>
                    </div>
                  </CardContent>
                </Card>
              ))}
            </div>
          )}
        </div>
      )}

      {/* ABA 3: HISTÓRICO UNIFICADO */}
      {activeTab === "history" && (
        <div className="space-y-3">
          {client.unifiedInteractions.length === 0 ? (
            <Card className="p-8 text-center border-dashed text-xs text-muted-foreground">
              Ainda não há interações registradas em nenhuma obra deste cliente.
            </Card>
          ) : (
            client.unifiedInteractions.map((inter) => (
              <Card
                key={inter.id}
                className="border border-border/80 border-l-4 border-l-[#dc911b]"
              >
                <CardContent className="p-4 space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      {getChannelBadge(inter.channel)}
                      <button
                        type="button"
                        onClick={() => openProjectDrawer(inter.projectId)}
                        className="text-xs font-bold text-foreground hover:text-[#dc911b] underline-offset-2 hover:underline cursor-pointer"
                      >
                        {inter.projectName}
                      </button>
                      {inter.contactName && (
                        <span className="text-[11px] text-muted-foreground">
                          · Com: <strong>{inter.contactName}</strong>
                          {inter.contactRole ? ` (${inter.contactRole})` : ""}
                        </span>
                      )}
                    </div>

                    <div className="flex items-center gap-2 text-[11px] text-muted-foreground">
                      <span>Por: {inter.authorName}</span>
                      <span>·</span>
                      <span className="flex items-center gap-1">
                        <Clock className="size-3" />
                        {formatDateTime(inter.interactionDate)}
                      </span>
                    </div>
                  </div>

                  <p className="text-xs text-foreground/90 whitespace-pre-line leading-relaxed">
                    {inter.summary}
                  </p>

                  {inter.nextTask && (
                    <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-border/50 text-[11px] text-muted-foreground">
                      <span className="flex items-center gap-1.5">
                        {inter.nextTask.completed ? (
                          <CheckCircle2 className="size-3.5 text-emerald-600" />
                        ) : (
                          <Clock className="size-3.5 text-[#dc911b]" />
                        )}
                        <span>
                          <strong>Próxima ação:</strong> {inter.nextTask.title}
                        </span>
                      </span>
                      <span>
                        Prazo: {formatDate(inter.nextTask.dueDate)} ·{" "}
                        {inter.nextTask.assignedToName}
                      </span>
                    </div>
                  )}
                </CardContent>
              </Card>
            ))
          )}
        </div>
      )}

      {/* Modal: Nova Obra neste Cliente */}
      <NewProjectDialog
        isOpen={isNewProjectOpen}
        onClose={() => setIsNewProjectOpen(false)}
        users={users}
        segments={segments}
        clients={clientOptions}
        defaultClientId={client.id}
        defaultCompanyName={client.name}
        onProjectCreated={() => {
          setIsNewProjectOpen(false);
          router.refresh();
        }}
      />

      {/* Drawer de Detalhes / Tratativas da Obra */}
      <ProjectDrawer
        projectId={drawerProjectId}
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        users={users}
        segments={segments}
        onProjectUpdated={(deletedId) => {
          if (deletedId) {
            setIsDrawerOpen(false);
          }
          router.refresh();
        }}
      />
    </div>
  );
}
