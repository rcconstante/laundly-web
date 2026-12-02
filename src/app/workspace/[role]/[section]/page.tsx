import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { WorkspaceApp } from "../../../../features/workspace/WorkspaceApp";
import { isWebRole, roleNav, titleFor } from "../../../../features/workspace/navigation";

export function generateStaticParams() {
  return Object.entries(roleNav).flatMap(([role, sections]) => sections.map((section) => ({ role, section })));
}

export async function generateMetadata({ params }: PageProps<"/workspace/[role]/[section]">): Promise<Metadata> {
  const { section } = await params;
  return { title: titleFor(section), robots: { index: false, follow: false } };
}

export default async function WorkspacePage({ params }: PageProps<"/workspace/[role]/[section]">) {
  const { role, section } = await params;
  if (!isWebRole(role) || !roleNav[role].includes(section)) notFound();
  return <WorkspaceApp role={role} section={section} />;
}
