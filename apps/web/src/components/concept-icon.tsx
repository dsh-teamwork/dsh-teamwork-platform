/**
 * The console's icons for Teamwork's own concepts that no icon library has (`@dsh-teamwork/shared`'s
 * `CONCEPT_ICONS`): loops, presets, plugins, skills and MCP servers. Each takes the props of a lucide icon, so it
 * goes wherever one does, and draws its line as heavy as lucide's beside it. Knowledge (`LibraryBig`, `FileText`)
 * and artifacts (`Shapes`) use lucide's own.
 */

import { CONCEPT_ICONS, conceptStroke, type ConceptIconName } from '@dsh-teamwork/shared';
import type { LucideIcon, LucideProps } from 'lucide-react';
import { forwardRef } from 'react';

import { cn } from '@/lib/utils';

function conceptIcon(name: ConceptIconName): LucideIcon {
  const glyph = CONCEPT_ICONS[name];
  const Icon = forwardRef<SVGSVGElement, LucideProps>(
    // `children` and `absoluteStrokeWidth` are lucide's; a constant glyph has no use for either.
    ({ size = 24, strokeWidth = 2, color = 'currentColor', className, children: _children, absoluteStrokeWidth: _absolute, ...rest }, ref) => (
      <svg
        ref={ref}
        xmlns="http://www.w3.org/2000/svg"
        width={size}
        height={size}
        viewBox={glyph.viewBox}
        fill="none"
        strokeWidth={conceptStroke(name, Number(strokeWidth))}
        {...(glyph.lucide ? { stroke: color, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const } : { color })}
        className={cn('lucide', className)}
        {...rest}
        dangerouslySetInnerHTML={{ __html: glyph.body }}
      />
    ),
  );
  Icon.displayName = `ConceptIcon(${name})`;
  return Icon as LucideIcon;
}

export const LoopsIcon = conceptIcon('loops');
export const PresetIcon = conceptIcon('presets');
export const PluginIcon = conceptIcon('plugins');
export const SkillIcon = conceptIcon('skills');
export const McpIcon = conceptIcon('mcp');
