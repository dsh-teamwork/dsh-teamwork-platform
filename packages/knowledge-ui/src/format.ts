/**
 * The knowledge format and tree helpers of `@dsh-teamwork/shared`, which is not published, for a host outside the
 * console that reads documents as the console does: front matter, the leading title, `[[…]]` links and where they
 * lead, attachments and callouts, a line of text as a reader reads it, and how a save becomes versions (`planSave`). The console imports them from the shared package itself.
 */

export {
  ARTIFACT_EMBED, ATTACHMENT_EXTENSIONS, MAX_ATTACHMENT, attachmentNameOf, fillTemplate, attachmentNamesIn, isAttachmentName, isImageName, headingSlug, parseWikiTarget, pastedName, planSave, readableLine,
  splitFrontMatter, splitLeadingTitle, suggestAttachmentName,
  type PlannedVersion, type WikiTarget,
} from '@dsh-teamwork/shared/knowledge-format';
export {
  findDocument, folderPaths, nestSpace, resolveWikiLink,
  type FolderNode, type KnowledgeDocumentSummary, type KnowledgeFolder, type KnowledgeSpace, type KnowledgeTree, type ResolvedLink, type SpaceNode,
} from '@dsh-teamwork/shared/knowledge-tree';
