/**
 * @dsh-teamwork/knowledge-ui: the knowledge editor and the views around it,
 * one copy for the console and the DSH plugin (docs/tech/knowledge.md,
 * "Architecture"). Its words are its own (`KnowledgeUIProvider`), its
 * styles are Tailwind classes and `editor.css`, and every network call is
 * the host's, handed in as callbacks.
 */

export { KnowledgeUIProvider, type KnowledgeLocale } from './words';
export { KnowledgeEditor, type ArtifactResolver, type AttachmentResolver, type KnowledgeEditorHandle, type WikiResolver } from './editor';
export { KnowledgeDiff, KnowledgeInlineDiff } from './diff';
export { configureKnowledgeUI, type MemberResolver, type Mermaid } from './blocks';
export type { Quote } from './comments';
export type { Linkable, Mentionable } from './slash';
export { AvatarArt } from './art';
export { PageIcon, PageTop, coverLook, type CoverLook } from './page-top';
export { PropertiesForm, PropertiesRow, ownerName, type Member } from './properties';
export { headingsOf, Outline, type OutlineHeading } from './outline';
export { SpaceStarter, STARTERS, useStarterDocuments, type Starter, type StarterDocument } from './starter';
export { KnowledgeTable, queryRows, readRows, tableColumns, type CustomColumn, type ReadRow, type TableColumn, type TableQuery, type TableRow } from './table';
// The properties' helpers read YAML, so they are here rather than in `./format`, which a host loads before the editor.
export { NO_PROPERTIES, ownerMention, parseOwner, readProperties, writeProperties, type Properties } from '@dsh-teamwork/shared/knowledge-properties';
export * from './format';
