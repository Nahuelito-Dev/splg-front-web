import { z } from 'zod';
import type { LeadDiscardReason, LeadStatus } from '../../../../services/api/leads';
import { discardIssue, discardNoteIssue } from '../leadRules';

/** Qué pide la nota según el cambio: la explicación de «Otro», la de la reapertura, o nada. */
export const noteKind = (current: LeadStatus, target: string, reason: string) => {
  if (target === 'discarded' && reason === 'other') return 'discard';
  if (target === 'in_review' && current === 'discarded') return 'reopen';
  return null;
};

export const statusChangeSchema = (current: LeadStatus) =>
  z.object({ target: z.string(), reason: z.string(), note: z.string() }).superRefine((values, ctx) => {
    const fail = (path: 'target' | 'reason' | 'note', message?: string) => {
      if (message) ctx.addIssue({ code: z.ZodIssueCode.custom, path: [path], message });
    };
    if (!values.target) return fail('target', 'Elegí el nuevo estado');
    const reason = values.reason as LeadDiscardReason | '';
    if (values.target === 'discarded') fail('reason', discardIssue(reason));
    const kind = noteKind(current, values.target, values.reason);
    const note = values.note.trim();
    if (kind === 'discard') {
      fail('note', discardNoteIssue(reason, note));
      if (note.length > 300) fail('note', 'Hasta 300 caracteres');
    }
    if (kind === 'reopen') {
      if (!note) fail('note', 'Escribí una nota al reabrir');
      if (note.length > 2000) fail('note', 'Hasta 2000 caracteres');
    }
  });

export type StatusChangeValues = z.infer<ReturnType<typeof statusChangeSchema>>;
