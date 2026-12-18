"use client";

import { useState, useTransition } from "react";
import { createProject } from "@/app/actions/projects";
import {
  FilterUser,
  FilterSegment,
  ClientOption,
  KANBAN_STAGES,
} from "@/types/kanban";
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
  maskCurrency,
  formatCurrencyOnBlur,
  parseCurrencyToNumber,
  maskPhone,
  isValidEmail,
} from "@/lib/masks";
import {
  Plus,
  Sparkles,
  AlertCircle,
  Building2,
  UserCheck,
  Users,
} from "lucide-react";

interface NewProjectDialogProps {
  isOpen: boolean;
  onClose: () => void;
  users: FilterUser[];
  segments: FilterSegment[];
  clients?: ClientOption[];
  defaultClientId?: string | null;
  defaultCompanyName?: string;
  onProjectCreated?: () => void;
}

export function NewProjectDialog({
  isOpen,
  onClose,
  users,
  segments,
  clients = [],
  defaultClientId = null,
  defaultCompanyName = "",
  onProjectCreated,
}: NewProjectDialogProps) {
  return (
    <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="sm:max-w-xl max-h-[92vh] overflow-y-auto">
        {isOpen && (
          <NewProjectForm
            key={`${defaultClientId || "none"}-${defaultCompanyName}`}
            onClose={onClose}
            users={users}
            segments={segments}
            clients={clients}
            defaultClientId={defaultClientId}
            defaultCompanyName={defaultCompanyName}
            onProjectCreated={onProjectCreated}
          />
        )}
      </DialogContent>
    </Dialog>
  );
}

function NewProjectForm({
  onClose,
  users,
  segments,
  clients,
  defaultClientId,
  defaultCompanyName,
  onProjectCreated,
}: Omit<NewProjectDialogProps, "isOpen"> & { clients: ClientOption[] }) {
  const initialClient =
    (defaultClientId
      ? clients.find((c) => c.id === defaultClientId)
      : undefined) ||
    (defaultCompanyName
      ? clients.find(
          (c) =>
            c.name.trim().toLowerCase() ===
            defaultCompanyName.trim().toLowerCase()
        )
      : undefined);

  const [clientMode, setClientMode] = useState<"existing" | "new">(
    initialClient || (clients.length > 0 && !defaultCompanyName)
      ? "existing"
      : "new"
  );
  const [selectedClientId, setSelectedClientId] = useState<string>(
    initialClient?.id || clients[0]?.id || ""
  );
  const [companyName, setCompanyName] = useState(defaultCompanyName || "");
  const [projectName, setProjectName] = useState("");
  const [segmentId, setSegmentId] = useState(
    initialClient?.segmentId ||
      (clientMode === "existing" ? clients[0]?.segmentId || "" : "")
  );
  const [ownerId, setOwnerId] = useState(users[0]?.id || "");
  const [stage, setStage] = useState("mapeamento_inicial");
  const [estimatedValue, setEstimatedValue] = useState("");
  const [bidInvitationForecast, setBidInvitationForecast] = useState("");

  // Decisor Inicial (Opcional)
  const [contactMode, setContactMode] = useState<"new" | "reuse">("new");
  const [existingContactId, setExistingContactId] = useState("");
  const [initialContactName, setInitialContactName] = useState("");
  const [initialContactRole, setInitialContactRole] = useState("");
  const [initialContactPhone, setInitialContactPhone] = useState("");
  const [initialContactEmail, setInitialContactEmail] = useState("");
  const [initialContactIsCentralized, setInitialContactIsCentralized] =
    useState(false);
  const [emailError, setEmailError] = useState<string | null>(null);

  const [isPending, startTransition] = useTransition();

  const activeClient =
    clientMode === "existing"
      ? clients.find((c) => c.id === selectedClientId) ?? null
      : null;

  const availableContacts = activeClient?.contacts ?? [];

  const handleSelectClient = (clientId: string) => {
    setSelectedClientId(clientId);
    const found = clients.find((c) => c.id === clientId);
    if (found?.segmentId) {
      setSegmentId(found.segmentId);
    }
    setExistingContactId("");
    setContactMode("new");
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setEmailError(null);

    if (clientMode === "existing" && !selectedClientId) {
      alert("Por favor, selecione um cliente ou cadastre uma nova empresa.");
      return;
    }

    if (clientMode === "new" && !companyName.trim()) {
      alert("Por favor, preencha o nome da empresa contratante.");
      return;
    }

    if (!projectName.trim()) {
      alert("Por favor, preencha o nome do projeto / obra.");
      return;
    }

    // Validação estrita do formato de e-mail (caso informado)
    if (contactMode === "new" && initialContactEmail.trim()) {
      if (!isValidEmail(initialContactEmail)) {
        setEmailError(
          "O e-mail deve conter '@' e um formato válido (ex: contato@empresa.com.br)."
        );
        return;
      }
    }

    const numericEstimatedValue = parseCurrencyToNumber(estimatedValue);

    startTransition(async () => {
      const res = await createProject({
        clientId: clientMode === "existing" ? selectedClientId : null,
        companyName:
          clientMode === "existing"
            ? activeClient?.name || ""
            : companyName.trim(),
        projectName,
        segmentId: segmentId || null,
        ownerId: ownerId || users[0]?.id,
        stage,
        estimatedValue: numericEstimatedValue,
        bidInvitationForecast: bidInvitationForecast || null,
        existingContactId:
          clientMode === "existing" && contactMode === "reuse"
            ? existingContactId || null
            : null,
        initialContactName:
          contactMode === "new" ? initialContactName || null : null,
        initialContactRole:
          contactMode === "new" ? initialContactRole || null : null,
        initialContactPhone:
          contactMode === "new" ? initialContactPhone || null : null,
        initialContactEmail:
          contactMode === "new" && initialContactEmail
            ? initialContactEmail.trim().toLowerCase()
            : null,
        initialContactIsCentralized:
          contactMode === "new" ? initialContactIsCentralized : false,
      });

      if (res.success) {
        onClose();
        onProjectCreated?.();
      } else {
        alert(res.error || "Erro ao cadastrar projeto.");
      }
    });
  };

  return (
    <>
      <DialogHeader className="border-b border-border/80 pb-3">
        <div className="flex items-center gap-2">
          <Sparkles className="size-5 text-primary" />
          <DialogTitle className="text-base font-bold text-foreground">
            Cadastrar Nova Oportunidade / Obra
          </DialogTitle>
        </div>
        <DialogDescription className="text-xs text-muted-foreground mt-0.5">
          Vincule a obra a um cliente existente (para manter o histórico) ou
          cadastre uma nova empresa.
        </DialogDescription>
      </DialogHeader>

      <form onSubmit={handleSubmit} className="space-y-4 pt-1">
        {/* Cliente / Empresa Contratante + Nome da Obra */}
        <div className="space-y-3">
          <div>
            <div className="flex items-center justify-between gap-2 mb-1.5">
              <label className="text-xs font-semibold text-foreground flex items-center gap-1.5">
                <Building2 className="size-3.5 text-primary" />
                Cliente / Empresa Contratante *
              </label>

              {clients.length > 0 && !defaultClientId && (
                <div className="flex items-center rounded-md border border-border bg-muted/40 p-0.5 text-[11px]">
                  <button
                    type="button"
                    onClick={() => setClientMode("existing")}
                    className={`px-2 py-0.5 rounded font-medium transition-colors cursor-pointer ${
                      clientMode === "existing"
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    Cliente Existente
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setClientMode("new");
                      setContactMode("new");
                      setExistingContactId("");
                    }}
                    className={`px-2 py-0.5 rounded font-medium transition-colors cursor-pointer ${
                      clientMode === "new"
                        ? "bg-background text-foreground shadow-xs"
                        : "text-muted-foreground hover:text-foreground"
                    }`}
                  >
                    + Nova Empresa
                  </button>
                </div>
              )}
            </div>

            {clientMode === "existing" && clients.length > 0 ? (
              <select
                value={selectedClientId}
                onChange={(e) => handleSelectClient(e.target.value)}
                disabled={Boolean(defaultClientId)}
                className="w-full h-9 rounded-lg border border-input bg-background px-2.5 text-xs font-medium text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer disabled:opacity-80"
              >
                {clients.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                    {c.contacts.length > 0
                      ? ` (${c.contacts.length} contato${
                          c.contacts.length > 1 ? "s" : ""
                        })`
                      : ""}
                  </option>
                ))}
              </select>
            ) : (
              <Input
                required
                placeholder="Ex: Cargill Agrícola S.A."
                value={companyName}
                onChange={(e) => setCompanyName(e.target.value)}
                className="h-9 text-xs bg-background"
              />
            )}
          </div>

          <div>
            <label className="text-xs font-semibold text-foreground block mb-1">
              Nome do Projeto / Obra *
            </label>
            <Input
              required
              placeholder="Ex: Expansão Planta Uberlândia"
              value={projectName}
              onChange={(e) => setProjectName(e.target.value)}
              className="h-9 text-xs bg-background"
            />
          </div>
        </div>

        {/* Segmento, Responsável e Estágio */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
          <div>
            <label className="text-xs font-semibold text-foreground block mb-1">
              Segmento de Mercado
            </label>
            <select
              value={segmentId}
              onChange={(e) => setSegmentId(e.target.value)}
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
              Responsável Comercial *
            </label>
            <select
              required
              value={ownerId}
              onChange={(e) => setOwnerId(e.target.value)}
              className="w-full h-8 rounded-lg border border-input bg-background px-2.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
            >
              {users.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="text-xs font-semibold text-foreground block mb-1">
              Estágio Inicial
            </label>
            <select
              value={stage}
              onChange={(e) => setStage(e.target.value)}
              className="w-full h-8 rounded-lg border border-input bg-background px-2.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
            >
              {KANBAN_STAGES.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.shortTitle}
                </option>
              ))}
            </select>
          </div>
        </div>

        {/* Valor Estimado & Previsão de Carta Convite */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs font-semibold text-foreground block">
                Valor Estimado da Obra (R$)
              </label>
              <span className="text-[10px] text-muted-foreground">
                Máx: R$ 99 bilhões
              </span>
            </div>
            <div className="relative">
              <Input
                type="text"
                inputMode="numeric"
                placeholder="Ex: 1.000.000,00"
                value={estimatedValue}
                onChange={(e) => setEstimatedValue(maskCurrency(e.target.value))}
                onBlur={() =>
                  setEstimatedValue(formatCurrencyOnBlur(estimatedValue))
                }
                className="h-8 text-xs bg-background tabular-nums"
              />
            </div>
            <span className="text-[10px] text-muted-foreground mt-0.5 block">
              Apenas números com separação automática de pontos e vírgula.
            </span>
          </div>

          <div>
            <label className="text-xs font-semibold text-foreground block mb-1">
              Previsão de Carta Convite (Edital)
            </label>
            <Input
              type="date"
              value={bidInvitationForecast}
              onChange={(e) => setBidInvitationForecast(e.target.value)}
              className="h-8 text-xs bg-background"
            />
          </div>
        </div>

        {/* Decisor Inicial (Opcional - RF02) */}
        <div className="p-3 bg-muted/30 rounded-lg border border-border/70 space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="text-xs font-semibold text-foreground flex items-center gap-1.5">
              <UserCheck className="size-3.5 text-primary" />
              Decisor / Contato da Obra (Opcional)
            </span>

            {clientMode === "existing" && availableContacts.length > 0 && (
              <div className="flex items-center rounded-md border border-border bg-background p-0.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => {
                    setContactMode("reuse");
                    if (!existingContactId && availableContacts[0]) {
                      setExistingContactId(availableContacts[0].id);
                    }
                  }}
                  className={`px-2 py-0.5 rounded font-medium transition-colors cursor-pointer ${
                    contactMode === "reuse"
                      ? "bg-[#dc911b] text-black font-semibold"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  Reaproveitar do Cliente ({availableContacts.length})
                </button>
                <button
                  type="button"
                  onClick={() => setContactMode("new")}
                  className={`px-2 py-0.5 rounded font-medium transition-colors cursor-pointer ${
                    contactMode === "new"
                      ? "bg-muted text-foreground font-semibold"
                      : "text-muted-foreground hover:text-foreground"
                  }`}
                >
                  + Novo Contato
                </button>
              </div>
            )}
          </div>

          {clientMode === "existing" &&
          contactMode === "reuse" &&
          availableContacts.length > 0 ? (
            <div className="space-y-2">
              <select
                value={existingContactId}
                onChange={(e) => setExistingContactId(e.target.value)}
                className="w-full h-8 rounded-lg border border-input bg-background px-2.5 text-xs text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring cursor-pointer"
              >
                {availableContacts.map((ct) => (
                  <option key={ct.id} value={ct.id}>
                    {ct.name}
                    {ct.decisionRole ? ` — ${ct.decisionRole}` : ""}
                    {ct.isCentralized ? " [Corporativo]" : ""}
                  </option>
                ))}
              </select>
              <div className="flex items-center gap-1.5 text-[11px] text-muted-foreground">
                <Users className="size-3 text-[#dc911b] shrink-0" />
                <span>
                  O contato selecionado será vinculado como contato{" "}
                  <strong className="text-foreground">
                    Corporativo (Compras Centralizada)
                  </strong>{" "}
                  para aparecer nesta e nas próximas obras deste cliente.
                </span>
              </div>
            </div>
          ) : (
            <div className="space-y-2.5">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div>
                  <Input
                    placeholder="Nome do Decisor (ex: Eng. Carlos)"
                    value={initialContactName}
                    onChange={(e) => setInitialContactName(e.target.value)}
                    className="h-8 text-xs bg-background"
                  />
                </div>

                <div>
                  <Input
                    placeholder="Papel (ex: Decisor Técnico)"
                    value={initialContactRole}
                    onChange={(e) => setInitialContactRole(e.target.value)}
                    className="h-8 text-xs bg-background"
                  />
                </div>

                <div>
                  <Input
                    type="text"
                    inputMode="tel"
                    maxLength={15}
                    placeholder="Telefone: (xx) xxxxx-xxxx"
                    value={initialContactPhone}
                    onChange={(e) =>
                      setInitialContactPhone(maskPhone(e.target.value))
                    }
                    className="h-8 text-xs bg-background tabular-nums"
                  />
                </div>

                <div>
                  <Input
                    type="email"
                    placeholder="E-mail: contato@empresa.com.br"
                    value={initialContactEmail}
                    onChange={(e) => {
                      setInitialContactEmail(e.target.value);
                      if (emailError) setEmailError(null);
                    }}
                    className={`h-8 text-xs bg-background ${
                      emailError ? "border-red-500 focus-visible:ring-red-500" : ""
                    }`}
                  />
                  {emailError && (
                    <div className="flex items-center gap-1 text-[10px] text-red-500 font-medium mt-1">
                      <AlertCircle className="size-3 shrink-0" />
                      <span>{emailError}</span>
                    </div>
                  )}
                </div>
              </div>

              <label className="flex items-center gap-2 text-[11px] text-muted-foreground cursor-pointer select-none pt-0.5">
                <input
                  type="checkbox"
                  checked={initialContactIsCentralized}
                  onChange={(e) =>
                    setInitialContactIsCentralized(e.target.checked)
                  }
                  className="rounded border-input size-3.5 text-primary focus:ring-primary cursor-pointer"
                />
                <span>
                  Compras centralizada: tornar este contato{" "}
                  <Badge
                    variant="outline"
                    className="text-[9px] px-1 py-0 bg-[#dc911b]/10 text-[#9a600a] border-[#dc911b]/30"
                  >
                    Corporativo
                  </Badge>{" "}
                  (visível em todas as obras deste cliente)
                </span>
              </label>
            </div>
          )}
        </div>

        {/* Buttons */}
        <div className="flex justify-end gap-2 pt-2 border-t border-border">
          <Button
            type="button"
            variant="ghost"
            size="sm"
            onClick={onClose}
            className="text-xs"
          >
            Cancelar
          </Button>
          <Button
            type="submit"
            size="sm"
            disabled={isPending}
            className="gap-1.5 text-xs font-semibold"
          >
            <Plus className="size-3.5" />
            {isPending ? "Cadastrando..." : "Cadastrar Projeto"}
          </Button>
        </div>
      </form>
    </>
  );
}
