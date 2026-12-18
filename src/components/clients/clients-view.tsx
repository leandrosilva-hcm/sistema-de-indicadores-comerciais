"use client";

import { useState, useMemo, useTransition } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { createClient } from "@/app/actions/clients";
import {
  FilterUser,
  FilterSegment,
  ClientOption,
  KANBAN_STAGES,
} from "@/types/kanban";
import { NewProjectDialog } from "@/components/kanban/new-project-dialog";
import { Card, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import {
  Dialog,
  DialogContent,
  DialogHeader,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import {
  Building2,
  Plus,
  Search,
  RotateCcw,
  FolderKanban,
  Users,
  DollarSign,
  ArrowRight,
  Clock,
  Layers,
  AlertCircle,
} from "lucide-react";

export interface ClientOverviewItem {
  id: string;
  name: string;
  segmentId: string | null;
  notes: string | null;
  segment: { id: string; name: string } | null;
  createdAt: string;
  projects: Array<{
    id: string;
    projectName: string;
    stage: string;
    estimatedValue: number | null;
    owner: { id: string; name: string };
    createdAt: string;
    lastInteractionDate: string | null;
    interactionsCount: number;
  }>;
  contacts: Array<{
    id: string;
    name: string;
    decisionRole: string | null;
    department: string | null;
    email: string | null;
    phone: string | null;
    isCentralized: boolean;
    projectId: string | null;
    projectName: string | null;
  }>;
}

interface ClientsViewProps {
  initialClients: ClientOverviewItem[];
  users: FilterUser[];
  segments: FilterSegment[];
}

export function ClientsView({
  initialClients,
  users,
  segments,
}: ClientsViewProps) {
  const router = useRouter();
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedSegment, setSelectedSegment] = useState("");

  // Modal Novo Cliente
  const [isNewClientOpen, setIsNewClientOpen] = useState(false);
  const [newClientName, setNewClientName] = useState("");
  const [newClientSegmentId, setNewClientSegmentId] = useState("");
  const [newClientNotes, setNewClientNotes] = useState("");
  const [clientFormError, setClientFormError] = useState<string | null>(null);

  // Modal Nova Obra em um Cliente específico
  const [newProjectClient, setNewProjectClient] = useState<{
    id: string;
    name: string;
  } | null>(null);

  const [isPending, startTransition] = useTransition();

  const clientOptions: ClientOption[] = useMemo(
    () =>
      initialClients.map((c) => ({
        id: c.id,
        name: c.name,
        segmentId: c.segmentId,
        contacts: c.contacts.map((ct) => ({
          id: ct.id,
          name: ct.name,
          decisionRole: ct.decisionRole,
          department: ct.department,
          email: ct.email,
          phone: ct.phone,
          isCentralized: ct.isCentralized,
          projectId: ct.projectId,
        })),
      })),
    [initialClients]
  );

  const filteredClients = useMemo(() => {
    return initialClients.filter((c) => {
      if (selectedSegment && c.segmentId !== selectedSegment) {
        return false;
      }
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        const matchName = c.name.toLowerCase().includes(q);
        const matchProject = c.projects.some((p) =>
          p.projectName.toLowerCase().includes(q)
        );
        const matchContact = c.contacts.some((ct) =>
          ct.name.toLowerCase().includes(q)
        );
        if (!matchName && !matchProject && !matchContact) {
          return false;
        }
      }
      return true;
    });
  }, [initialClients, selectedSegment, searchQuery]);

  const totals = useMemo(() => {
    let totalProjects = 0;
    let totalValue = 0;
    for (const c of filteredClients) {
      totalProjects += c.projects.length;
      for (const p of c.projects) {
        totalValue += p.estimatedValue || 0;
      }
    }
    return { totalProjects, totalValue };
  }, [filteredClients]);

  const formatMoney = (val: number) => {
    if (!val) return "R$ 0";
    if (val >= 1_000_000_000) {
      return `R$ ${(val / 1_000_000_000).toLocaleString("pt-BR", {
        maximumFractionDigits: 2,
      })}B`;
    }
    if (val >= 1_000_000) {
      return `R$ ${(val / 1_000_000).toLocaleString("pt-BR", {
        maximumFractionDigits: 1,
      })}M`;
    }
    return new Intl.NumberFormat("pt-BR", {
      style: "currency",
      currency: "BRL",
      maximumFractionDigits: 0,
    }).format(val);
  };

  const formatDate = (dateStr: string | null) => {
    if (!dateStr) return null;
    return new Intl.DateTimeFormat("pt-BR", {
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
    }).format(new Date(dateStr));
  };

  const handleCreateClient = (e: React.FormEvent) => {
    e.preventDefault();
    setClientFormError(null);

    if (!newClientName.trim()) {
      setClientFormError("O nome da empresa cliente é obrigatório.");
      return;
    }

    startTransition(async () => {
      const res = await createClient({
        name: newClientName,
        segmentId: newClientSegmentId || null,
        notes: newClientNotes || null,
      });

      if (res.success && res.client) {
        setNewClientName("");
        setNewClientSegmentId("");
        setNewClientNotes("");
        setIsNewClientOpen(false);
        router.push(`/clientes/${res.client.id}`);
      } else {
        setClientFormError(res.error || "Erro ao cadastrar cliente.");
      }
    });
  };

  const hasFilters = Boolean(searchQuery) || Boolean(selectedSegment);

  return (
    <div className="space-y-6">
      {/* Barra de Filtros, Indicadores e Ações */}
      <div className="flex flex-col gap-3 rounded-xl border border-border/80 bg-card p-4 shadow-xs">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2.5 flex-1 min-w-[280px]">
            <div className="relative flex-1 max-w-sm min-w-[220px]">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 size-4 text-muted-foreground" />
              <Input
                placeholder="Buscar por cliente, obra ou contato..."
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                className="pl-9 h-9 text-xs bg-background"
              />
            </div>

            <select
              value={selectedSegment}
              onChange={(e) => setSelectedSegment(e.target.value)}
              className="h-9 rounded-lg border border-input bg-background px-3 py-1 text-xs text-foreground shadow-xs focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
            >
              <option value="">Todos os Segmentos</option>
              {segments.map((seg) => (
                <option key={seg.id} value={seg.id}>
                  {seg.name}
                </option>
              ))}
            </select>

            {hasFilters && (
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setSearchQuery("");
                  setSelectedSegment("");
                }}
                className="h-9 px-2.5 text-xs text-muted-foreground hover:text-foreground gap-1.5"
              >
                <RotateCcw className="size-3.5" />
                Limpar filtros
              </Button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <Button
              onClick={() => {
                setClientFormError(null);
                setIsNewClientOpen(true);
              }}
              size="lg"
              className="h-10 px-5 gap-2 font-semibold text-sm cursor-pointer"
            >
              <Plus className="size-4" />
              Novo Cliente
            </Button>

            <div className="flex items-center gap-1.5 bg-muted/50 px-2.5 py-1.5 rounded-lg border border-border/60">
              <Building2 className="size-3.5 text-muted-foreground" />
              <span className="text-xs text-muted-foreground font-medium">
                Clientes:
              </span>
              <span className="text-xs font-bold text-foreground tabular-nums">
                {filteredClients.length}
              </span>
            </div>

            <div className="flex items-center gap-1.5 bg-muted/50 px-2.5 py-1.5 rounded-lg border border-border/60">
              <Layers className="size-3.5 text-muted-foreground" />
              <span className="text-xs text-muted-foreground font-medium">
                Obras:
              </span>
              <span className="text-xs font-bold text-foreground tabular-nums">
                {totals.totalProjects}
              </span>
            </div>

            <div className="flex items-center gap-1.5 bg-[#dc911b]/12 px-2.5 py-1.5 rounded-lg border border-[#dc911b]/30">
              <DollarSign className="size-3.5 text-[#dc911b]" />
              <span className="text-xs text-[#9a600a] dark:text-[#f3b558] font-semibold">
                Em Negociação:
              </span>
              <span className="text-xs font-bold text-foreground tabular-nums">
                {formatMoney(totals.totalValue)}
              </span>
            </div>
          </div>
        </div>
      </div>

      {/* Grid de Clientes */}
      {filteredClients.length === 0 ? (
        <Card className="p-12 text-center border-dashed">
          <div className="flex flex-col items-center justify-center gap-2 text-muted-foreground">
            <Building2 className="size-8 stroke-[1.5]" />
            <p className="text-sm font-semibold text-foreground">
              Nenhum cliente encontrado
            </p>
            <p className="text-xs max-w-md">
              {hasFilters
                ? "Tente limpar os filtros de busca para visualizar toda a carteira."
                : "Cadastre a primeira empresa contratante para gerenciar suas obras, contatos e histórico completo."}
            </p>
            {!hasFilters && (
              <Button
                size="lg"
                onClick={() => setIsNewClientOpen(true)}
                className="mt-2 h-10 px-5 gap-2 text-sm font-semibold cursor-pointer"
              >
                <Plus className="size-4" />
                Cadastrar Primeiro Cliente
              </Button>
            )}
          </div>
        </Card>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
          {filteredClients.map((client) => {
            const clientTotalValue = client.projects.reduce(
              (acc, p) => acc + (p.estimatedValue || 0),
              0
            );
            const centralizedCount = client.contacts.filter(
              (ct) => ct.isCentralized
            ).length;
            const latestDate = client.projects
              .map((p) => p.lastInteractionDate)
              .filter((d): d is string => Boolean(d))
              .sort((a, b) => new Date(b).getTime() - new Date(a).getTime())[0];

            return (
              <Card
                key={client.id}
                className="border border-border/80 bg-card hover:border-[#dc911b]/60 hover:shadow-md transition-all flex flex-col justify-between"
              >
                <CardContent className="p-4 space-y-3.5">
                  {/* Top: Nome & Segmento */}
                  <div className="flex items-start justify-between gap-2">
                    <Link
                      href={`/clientes/${client.id}`}
                      className="group flex items-start gap-2.5 min-w-0 flex-1"
                    >
                      <div className="size-9 rounded-lg bg-[#dc911b]/12 border border-[#dc911b]/30 text-[#9a600a] dark:text-[#f3b558] flex items-center justify-center shrink-0 mt-0.5">
                        <Building2 className="size-4" />
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-foreground group-hover:text-[#dc911b] transition-colors truncate">
                          {client.name}
                        </h3>
                        <p className="text-[11px] text-muted-foreground truncate mt-0.5">
                          {client.notes || "Clique para ver histórico e obras"}
                        </p>
                      </div>
                    </Link>

                    {client.segment && (
                      <Badge
                        variant="outline"
                        className="text-[10px] shrink-0 bg-muted/40"
                      >
                        {client.segment.name}
                      </Badge>
                    )}
                  </div>

                  {/* Métricas do Cliente */}
                  <div className="grid grid-cols-3 gap-2 py-2.5 px-3 rounded-lg bg-muted/30 border border-border/50 text-xs">
                    <div>
                      <span className="text-[10px] text-muted-foreground block">
                        Projetos / Obras
                      </span>
                      <span className="font-bold text-foreground flex items-center gap-1 mt-0.5 tabular-nums">
                        <FolderKanban className="size-3 text-primary" />
                        {client.projects.length}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] text-muted-foreground block">
                        Em Negociação
                      </span>
                      <span className="font-bold text-foreground block mt-0.5 tabular-nums truncate">
                        {formatMoney(clientTotalValue)}
                      </span>
                    </div>

                    <div>
                      <span className="text-[10px] text-muted-foreground block">
                        Contatos
                      </span>
                      <span className="font-bold text-foreground flex items-center gap-1 mt-0.5 tabular-nums">
                        <Users className="size-3 text-muted-foreground" />
                        {client.contacts.length}
                        {centralizedCount > 0 && (
                          <span
                            className="text-[9px] font-semibold text-[#9a600a] dark:text-[#f3b558]"
                            title={`${centralizedCount} contato(s) corporativo(s)`}
                          >
                            ({centralizedCount} corp.)
                          </span>
                        )}
                      </span>
                    </div>
                  </div>

                  {/* Preview das Obras recentes */}
                  {client.projects.length > 0 ? (
                    <div className="space-y-1.5">
                      {client.projects.slice(0, 2).map((proj) => {
                        const stageObj = KANBAN_STAGES.find(
                          (s) => s.id === proj.stage
                        );
                        return (
                          <div
                            key={proj.id}
                            className="flex items-center justify-between gap-2 text-[11px] px-2 py-1 rounded bg-background border border-border/60"
                          >
                            <span className="truncate font-medium text-foreground">
                              {proj.projectName}
                            </span>
                            {stageObj && (
                              <Badge
                                className={`${stageObj.badgeColor} border text-[9px] px-1.5 py-0 shrink-0`}
                              >
                                {stageObj.shortTitle}
                              </Badge>
                            )}
                          </div>
                        );
                      })}
                      {client.projects.length > 2 && (
                        <p className="text-[10px] text-muted-foreground pl-1">
                          + {client.projects.length - 2} outra(s) obra(s)...
                        </p>
                      )}
                    </div>
                  ) : (
                    <div className="text-[11px] text-muted-foreground italic py-1">
                      Nenhuma obra vinculada ainda.
                    </div>
                  )}

                  {/* Footer com Ações */}
                  <div className="pt-2.5 border-t border-border/60 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1 text-[10px] text-muted-foreground">
                      <Clock className="size-3 shrink-0" />
                      <span>
                        {latestDate
                          ? `Última tratativa: ${formatDate(latestDate)}`
                          : "Sem tratativas"}
                      </span>
                    </div>

                    <div className="flex items-center gap-1.5">
                      <Button
                        variant="outline"
                        size="xs"
                        onClick={() =>
                          setNewProjectClient({
                            id: client.id,
                            name: client.name,
                          })
                        }
                        className="text-[11px] gap-1 cursor-pointer"
                        title="Adicionar nova obra para este cliente"
                      >
                        <Plus className="size-3" />
                        Nova Obra
                      </Button>

                      <Link href={`/clientes/${client.id}`}>
                        <Button
                          size="xs"
                          variant="secondary"
                          className="text-[11px] gap-1 cursor-pointer font-semibold"
                        >
                          Histórico
                          <ArrowRight className="size-3" />
                        </Button>
                      </Link>
                    </div>
                  </div>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      {/* Modal: Cadastrar Novo Cliente */}
      <Dialog
        open={isNewClientOpen}
        onOpenChange={(open) => !open && setIsNewClientOpen(false)}
      >
        <DialogContent className="sm:max-w-md">
          <DialogHeader className="border-b border-border pb-3">
            <DialogTitle className="text-base font-bold text-foreground flex items-center gap-2">
              <Building2 className="size-4 text-primary" />
              Novo Cliente / Empresa Contratante
            </DialogTitle>
            <DialogDescription className="text-xs text-muted-foreground">
              Cadastre a empresa para gerenciar todas as suas obras, contatos e
              histórico unificado.
            </DialogDescription>
          </DialogHeader>

          {clientFormError && (
            <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/20 text-red-600 text-xs flex items-start gap-2">
              <AlertCircle className="size-4 shrink-0 mt-0.5" />
              <span>{clientFormError}</span>
            </div>
          )}

          <form onSubmit={handleCreateClient} className="space-y-4 pt-1">
            <div>
              <label className="text-xs font-semibold text-foreground block mb-1">
                Nome da Empresa *
              </label>
              <Input
                required
                placeholder="Ex: Vale S.A., Petrobras, Cargill..."
                value={newClientName}
                onChange={(e) => setNewClientName(e.target.value)}
                className="h-8 text-xs bg-background"
              />
            </div>

            <div>
              <label className="text-xs font-semibold text-foreground block mb-1">
                Segmento Principal
              </label>
              <select
                value={newClientSegmentId}
                onChange={(e) => setNewClientSegmentId(e.target.value)}
                className="w-full h-8 rounded-lg border border-input bg-background px-2.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
              >
                <option value="">Selecione...</option>
                {segments.map((s) => (
                  <option key={s.id} value={s.id}>
                    {s.name}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label className="text-xs font-semibold text-foreground block mb-1">
                Modelo de Compras / Observações (Opcional)
              </label>
              <textarea
                rows={3}
                placeholder="Ex: Compras centralizada na matriz em SP; homologação exige balanço auditado..."
                value={newClientNotes}
                onChange={(e) => setNewClientNotes(e.target.value)}
                className="w-full rounded-lg border border-input bg-background px-3 py-2 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring resize-none"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2 border-t border-border">
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => setIsNewClientOpen(false)}
                className="text-xs"
              >
                Cancelar
              </Button>
              <Button
                type="submit"
                size="sm"
                disabled={isPending}
                className="text-xs font-semibold gap-1.5"
              >
                <Plus className="size-3.5" />
                {isPending ? "Salvando..." : "Cadastrar Cliente"}
              </Button>
            </div>
          </form>
        </DialogContent>
      </Dialog>

      {/* Modal: Nova Obra já pré-vinculada ao Cliente selecionado */}
      <NewProjectDialog
        isOpen={Boolean(newProjectClient)}
        onClose={() => setNewProjectClient(null)}
        users={users}
        segments={segments}
        clients={clientOptions}
        defaultClientId={newProjectClient?.id || null}
        defaultCompanyName={newProjectClient?.name || ""}
        onProjectCreated={() => {
          setNewProjectClient(null);
          router.refresh();
        }}
      />
    </div>
  );
}
