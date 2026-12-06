import type { ExistingProject } from "../shared/projects.ts";

export function resolveProject(input: { projectId?: string; name: string; localRoot: string }, projects: ExistingProject[]): ExistingProject {
  const project = input.projectId ? projects.find((entry) => entry.id === input.projectId) : projects.find((entry) => entry.root === input.localRoot && entry.name === input.name);
  if (!project) throw new Error("Choose an existing Paseo project on this host. Refresh the project list and select again.");
  if (project.root !== input.localRoot || project.name !== input.name) throw new Error("Selected project changed. Refresh the project list and select it again.");
  return project;
}
