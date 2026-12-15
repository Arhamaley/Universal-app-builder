import { NextResponse } from "next/server";
import { getActiveSession } from "@/lib/auth/request-context";
import { requireProWorkspaceResponse } from "@/lib/billing/gate";
import { buildProjectZip } from "@/lib/export/zip";
import { scanFilesForSecrets } from "@/lib/preview/bundler";
import { getProjectById } from "@/lib/projects/service";

export async function GET(
  _request: Request,
  context: { params: Promise<{ id: string }> },
) {
  const session = await getActiveSession();
  if (!session) {
    return NextResponse.json({ error: "Authentication required." }, { status: 401 });
  }

  const { id } = await context.params;
  try {
    const proGate = await requireProWorkspaceResponse(
      session.workspaceId,
      session.role,
      "ZIP source code export",
    );
    if (proGate) return proGate;

    const { project } = await getProjectById(id, session.workspaceId, session.role);
    const activeVersion =
      project.versions.find((v) => v.versionNumber === project.activeVersionNumber) ??
      project.versions[project.versions.length - 1];

    if (!activeVersion) {
      return NextResponse.json({ error: "No project version available to export." }, { status: 404 });
    }

    const secretFindings = scanFilesForSecrets(activeVersion.files);
    if (secretFindings.length > 0) {
      return NextResponse.json(
        {
          error: `Export blocked: detected ${secretFindings[0]?.secretType} in ${secretFindings[0]?.path}. Remove secrets before exporting.`,
        },
        { status: 400 },
      );
    }

    const hasReadme = activeVersion.files.some(
      (f) => f.path.toLowerCase() === "readme.md",
    );
    const exportFiles = hasReadme
      ? activeVersion.files
      : [
          ...activeVersion.files,
          {
            path: "README.md",
            language: "md" as const,
            content: `# ${project.name}\n\nExported from **Universal App Builder** (Version v${activeVersion.versionNumber}).\n\n## Run Locally\n\nOpen \`index.html\` directly in your browser or serve this folder with any static host (Vercel, Netlify, Cloudflare Pages).\n`,
          },
        ];

    const zipBytes = buildProjectZip(exportFiles);
    const safeSlug = project.slug.replace(/[^a-zA-Z0-9._-]/g, "-") || "project";
    const filename = `${safeSlug}-v${activeVersion.versionNumber}.zip`;

    return new NextResponse(Buffer.from(zipBytes), {
      status: 200,
      headers: {
        "Content-Type": "application/zip",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "X-Content-Type-Options": "nosniff",
        "Cache-Control": "no-store",
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "Failed to export project.";
    const status = message.startsWith("Forbidden") ? 403 : 404;
    return NextResponse.json({ error: message }, { status });
  }
}
