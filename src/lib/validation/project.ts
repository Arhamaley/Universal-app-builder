import { z } from "zod";

export const WorkspaceRoleSchema = z.enum(["owner", "admin", "editor", "viewer"]);
export type WorkspaceRole = z.infer<typeof WorkspaceRoleSchema>;

export const ProjectFrameworkSchema = z.enum(["nextjs", "react_vite", "static_html"]);
export type ProjectFramework = z.infer<typeof ProjectFrameworkSchema>;

export const ProjectFileSchema = z.object({
  path: z
    .string()
    .min(1)
    .max(240)
    .refine(
      (p) => !p.startsWith("/") && !p.includes("..") && !/[\\:\0]/.test(p),
      {
        message: "File paths must be relative and cannot traverse parent directories.",
      },
    ),
  content: z.string().max(200_000),
  language: z.enum(["tsx", "ts", "css", "html", "json", "md"]),
});
export type ProjectFile = z.infer<typeof ProjectFileSchema>;

export const CreateProjectInputSchema = z.object({
  name: z.string().trim().min(2, "Project name must be at least 2 characters.").max(64),
  description: z.string().trim().max(300).optional(),
  framework: ProjectFrameworkSchema.default("react_vite"),
  templateId: z.string().trim().optional(),
  initialPrompt: z.string().trim().max(2000).optional(),
});
export type CreateProjectInput = z.infer<typeof CreateProjectInputSchema>;

export const GeneratePromptInputSchema = z.object({
  projectId: z.string().min(1),
  prompt: z.string().trim().min(3, "Describe what you want to build or change.").max(4000),
});
export type GeneratePromptInput = z.infer<typeof GeneratePromptInputSchema>;
