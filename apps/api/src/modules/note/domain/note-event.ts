import { type Note, type NoteId, type NoteJson, type OwnerId, toNoteJson } from './note.model';

export const NOTE_EVENT_TYPES = ['note.created', 'note.updated', 'note.deleted'] as const;

export type NoteEventType = (typeof NOTE_EVENT_TYPES)[number];

export interface NoteCreatedEvent {
  readonly type: 'note.created';
  readonly ownerId: OwnerId;
  readonly note: Note;
}

export interface NoteUpdatedEvent {
  readonly type: 'note.updated';
  readonly ownerId: OwnerId;
  readonly note: Note;
}

export interface NoteDeletedEvent {
  readonly type: 'note.deleted';
  readonly ownerId: OwnerId;
  readonly noteId: NoteId;
}

/**
 * Live Note Event emitted to the authenticated Owner's connected devices (ADR 0009).
 * Designed as a discriminated union so follow-up slices (Attachments, Note Import Jobs)
 * can add variants with exhaustive transport and cache handling.
 */
export type NoteEvent = NoteCreatedEvent | NoteUpdatedEvent | NoteDeletedEvent;

export type NoteEventJson =
  | {
      readonly type: 'note.created';
      readonly note: NoteJson;
    }
  | {
      readonly type: 'note.updated';
      readonly note: NoteJson;
    }
  | {
      readonly type: 'note.deleted';
      readonly note_id: string;
    };

export function toNoteEventJson(event: NoteEvent): NoteEventJson {
  switch (event.type) {
    case 'note.created':
      return {
        type: 'note.created',
        note: toNoteJson(event.note),
      };
    case 'note.updated':
      return {
        type: 'note.updated',
        note: toNoteJson(event.note),
      };
    case 'note.deleted':
      return {
        type: 'note.deleted',
        note_id: event.noteId,
      };
    default: {
      const _exhaustive: never = event;
      throw new Error(`unhandled note event: ${String(_exhaustive)}`);
    }
  }
}
