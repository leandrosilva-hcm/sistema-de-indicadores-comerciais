"use client";

import { useState, useEffect, useMemo, useTransition } from "react";
import { useRouter } from "next/navigation";
import { DragDropContext, DropResult } from "@hello-pangea/dnd";
import {
  KANBAN_STAGES,
  KanbanProject,
  FilterUser,
  FilterSegment,
  ClientOption,
} from "@/types/kanban";
import { KanbanColumn } from "./kanban-column";
import { KanbanFilters } from "./kanban-filters";
import { ProjectDrawer } from "./project-drawer";
import { NewProjectDialog } from "./new-project-dialog";
import { reorderKanbanProjects } from "@/app/actions/projects";

interface KanbanBoardProps {
  initialProjects: KanbanProject[];
  users: FilterUser[];
  segments: FilterSegment[];
  clients?: ClientOption[];
}

export function KanbanBoard({
  initialProjects,
  users,
  segments,
  clients = [],
}: KanbanBoardProps) {
  const router = useRouter();
  const [projects, setProjects] = useState<KanbanProject[]>(initialProjects);
  const [selectedUser, setSelectedUser] = useState<string>("");
  const [selectedSegment, setSelectedSegment] = useState<string>("");
  const [searchQuery, setSearchQuery] = useState<string>("");
  const [isMounted, setIsMounted] = useState(false);
  const [, startTransition] = useTransition();

  // Drawer lateral interativo (Etapa 4)
  const [selectedProjectId, setSelectedProjectId] = useState<string | null>(null);
  const [isDrawerOpen, setIsDrawerOpen] = useState(false);
  const [isNewProjectOpen, setIsNewProjectOpen] = useState(false);
  const [newProjectClientPrefill, setNewProjectClientPrefill] = useState<{
    clientId: string | null;
    companyName: string;
  } | null>(null);

  // Prevent SSR hydration mismatch for drag-and-drop & suporte a ?projectId=
  useEffect(() => {
    setIsMounted(true);
    const params = new URLSearchParams(window.location.search);
    const pid = params.get("projectId");
    if (pid) {
      setSelectedProjectId(pid);
      setIsDrawerOpen(true);
    }
  }, []);

  // Sync when initialProjects updates
  useEffect(() => {
    setProjects(initialProjects);
  }, [initialProjects]);

  // Filter projects based on user controls
  const filteredProjects = useMemo(() => {
    return projects.filter((project) => {
      if (selectedUser && project.owner.id !== selectedUser) {
        return false;
      }
      if (selectedSegment && project.segment?.id !== selectedSegment) {
        return false;
      }
      if (searchQuery.trim()) {
        const query = searchQuery.toLowerCase();
        const matchesName = project.projectName.toLowerCase().includes(query);
        const matchesCompany = project.companyName.toLowerCase().includes(query);
        const matchesOwner = project.owner.name.toLowerCase().includes(query);
        if (!matchesName && !matchesCompany && !matchesOwner) {
          return false;
        }
      }
      return true;
    });
  }, [projects, selectedUser, selectedSegment, searchQuery]);

  // Total pipeline value of all active projects
  const totalPipelineValue = useMemo(() => {
    return filteredProjects.reduce(
      (acc, p) => acc + (p.estimatedValue || 0),
      0
    );
  }, [filteredProjects]);

  // Group filtered projects by stage, sorted by explicit position
  const projectsByStage = useMemo(() => {
    const map: Record<string, KanbanProject[]> = {};
    for (const stage of KANBAN_STAGES) {
      map[stage.id] = [];
    }
    for (const project of filteredProjects) {
      if (map[project.stage]) {
        map[project.stage].push(project);
      } else {
        // Fallback for unknown stages
        map[KANBAN_STAGES[0].id].push(project);
      }
    }
    for (const stage of KANBAN_STAGES) {
      map[stage.id].sort((a, b) => {
        if (a.position !== b.position) return a.position - b.position;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
    }
    return map;
  }, [filteredProjects]);

  // Handle Drag & Drop (reordering within same column or moving across columns)
  const handleDragEnd = async (result: DropResult) => {
    const { source, destination, draggableId } = result;

    if (!destination) return;
    if (
      source.droppableId === destination.droppableId &&
      source.index === destination.index
    ) {
      return;
    }

    const sourceStage = source.droppableId;
    const destStage = destination.droppableId;

    const movedProject = projects.find((p) => p.id === draggableId);
    if (!movedProject) return;

    const previousProjects = [...projects];

    const sortStage = (list: KanbanProject[]) =>
      [...list].sort((a, b) => {
        if (a.position !== b.position) return a.position - b.position;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });

    // Full lists (across filters) so hidden projects preserve relative order
    const destWithoutMoved = sortStage(
      projects.filter((p) => p.stage === destStage && p.id !== draggableId)
    );
    const sourceWithoutMoved =
      sourceStage === destStage
        ? destWithoutMoved
        : sortStage(
            projects.filter((p) => p.stage === sourceStage && p.id !== draggableId)
          );

    const visibleDestWithoutMoved = (projectsByStage[destStage] || []).filter(
      (p) => p.id !== draggableId
    );

    let insertIndex = destWithoutMoved.length;
    if (visibleDestWithoutMoved.length === 0) {
      insertIndex = 0;
    } else if (destination.index <= 0) {
      const firstIdx = destWithoutMoved.findIndex(
        (p) => p.id === visibleDestWithoutMoved[0].id
      );
      insertIndex = firstIdx !== -1 ? firstIdx : 0;
    } else if (destination.index >= visibleDestWithoutMoved.length) {
      const lastVisible =
        visibleDestWithoutMoved[visibleDestWithoutMoved.length - 1];
      const lastIdx = destWithoutMoved.findIndex((p) => p.id === lastVisible.id);
      insertIndex = lastIdx !== -1 ? lastIdx + 1 : destWithoutMoved.length;
    } else {
      const neighborId = visibleDestWithoutMoved[destination.index].id;
      const neighborIdx = destWithoutMoved.findIndex((p) => p.id === neighborId);
      insertIndex =
        neighborIdx !== -1 ? neighborIdx : destWithoutMoved.length;
    }

    const updatedMoved: KanbanProject = {
      ...movedProject,
      stage: destStage,
      updatedAt: sourceStage !== destStage ? new Date() : movedProject.updatedAt,
    };

    const newDestList = [...destWithoutMoved];
    newDestList.splice(insertIndex, 0, updatedMoved);

    const positionMap = new Map<string, { stage: string; position: number; updatedAt?: string | Date }>();
    newDestList.forEach((p, idx) => {
      positionMap.set(p.id, {
        stage: destStage,
        position: idx,
        ...(p.id === draggableId ? { updatedAt: updatedMoved.updatedAt } : {}),
      });
    });

    if (sourceStage !== destStage) {
      sourceWithoutMoved.forEach((p, idx) => {
        positionMap.set(p.id, { stage: sourceStage, position: idx });
      });
    }

    // Optimistically update projects state
    setProjects((prev) =>
      prev.map((proj) => {
        const update = positionMap.get(proj.id);
        if (!update) return proj;
        return {
          ...proj,
          stage: update.stage,
          position: update.position,
          ...(update.updatedAt ? { updatedAt: update.updatedAt } : {}),
        };
      })
    );

    const destOrderedIds = newDestList.map((p) => p.id);
    const sourceOrderedIds =
      sourceStage !== destStage ? sourceWithoutMoved.map((p) => p.id) : undefined;

    startTransition(async () => {
      const res = await reorderKanbanProjects({
        projectId: draggableId,
        sourceStage,
        destStage,
        destOrderedIds,
        sourceOrderedIds,
      });
      if (!res.success) {
        console.error("Erro ao salvar nova ordem dos cards:", res.error);
        setProjects(previousProjects);
        alert("Não foi possível salvar a nova ordem no servidor. Revertendo...");
      }
    });
  };

  const handleCardClick = (project: KanbanProject) => {
    setSelectedProjectId(project.id);
    setIsDrawerOpen(true);
  };

  const handleProjectUpdated = (deletedProjectId?: string) => {
    if (deletedProjectId) {
      setProjects((prev) => prev.filter((p) => p.id !== deletedProjectId));
    }
    router.refresh();
  };

  const handleResetFilters = () => {
    setSelectedUser("");
    setSelectedSegment("");
    setSearchQuery("");
  };

  return (
    <div className="flex flex-col gap-5 min-h-full">
      {/* Top Controls & Filters */}
      <KanbanFilters
        users={users}
        segments={segments}
        selectedUser={selectedUser}
        selectedSegment={selectedSegment}
        searchQuery={searchQuery}
        onUserChange={setSelectedUser}
        onSegmentChange={setSelectedSegment}
        onSearchChange={setSearchQuery}
        onReset={handleResetFilters}
        onNewProjectClick={() => {
          setNewProjectClientPrefill(null);
          setIsNewProjectOpen(true);
        }}
        totalProjects={projects.length}
        filteredCount={filteredProjects.length}
        totalPipelineValue={totalPipelineValue}
      />

      {/* Drag & Drop Board */}
      {isMounted ? (
        <DragDropContext onDragEnd={handleDragEnd}>
          <div className="flex flex-1 gap-4 overflow-x-auto pb-8 pt-1 select-none items-start">
            {KANBAN_STAGES.map((stage) => (
              <KanbanColumn
                key={stage.id}
                stage={stage}
                projects={projectsByStage[stage.id] || []}
                onCardClick={handleCardClick}
              />
            ))}
          </div>
        </DragDropContext>
      ) : (
        <div className="flex gap-4 overflow-x-auto pb-8 pt-1 items-start">
          {KANBAN_STAGES.map((s) => (
            <div
              key={s.id}
              className="h-[550px] w-80 shrink-0 rounded-xl bg-muted/30 border border-border animate-pulse"
            />
          ))}
        </div>
      )}

      {/* Drawer Lateral Interativo (RF03, RF04, RN01, RN02) */}
      <ProjectDrawer
        projectId={selectedProjectId}
        isOpen={isDrawerOpen}
        onClose={() => setIsDrawerOpen(false)}
        users={users}
        segments={segments}
        onProjectUpdated={handleProjectUpdated}
        onNewProjectForClient={(clientId, companyName) => {
          setIsDrawerOpen(false);
          setNewProjectClientPrefill({ clientId, companyName });
          setIsNewProjectOpen(true);
        }}
      />

      {/* Modal de Criação de Projeto (RF01) */}
      <NewProjectDialog
        isOpen={isNewProjectOpen}
        onClose={() => {
          setIsNewProjectOpen(false);
          setNewProjectClientPrefill(null);
        }}
        users={users}
        segments={segments}
        clients={clients}
        defaultClientId={newProjectClientPrefill?.clientId ?? null}
        defaultCompanyName={newProjectClientPrefill?.companyName ?? ""}
        onProjectCreated={handleProjectUpdated}
      />
    </div>
  );
}
