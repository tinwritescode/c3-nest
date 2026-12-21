import { type DynamicModule, Module } from '@nestjs/common';

import { APP_LOGGER_TOKEN, type AppLogger } from '../../platform/logger/logger';

import {
  InProcessNoteExporter,
  NOTE_CSV_EXPORTER_TOKEN,
  type NoteCsvExporter,
} from './domain/note-export.port';
import {
  MemoryNoteImportRepository,
  NOTE_IMPORT_REPOSITORY_TOKEN,
  NOTE_IMPORT_WAKE_NOTIFIER_TOKEN,
  type NoteImportRepository,
  type NoteImportWakeNotifier,
} from './domain/note-import.repository';
import { NoteImportService } from './domain/note-import.service';
import { NOTE_REPOSITORY_TOKEN, type NoteRepository } from './domain/note.repository';
import { type NoteAttachmentCleanupPort, NoteService } from './domain/note.service';
import { NoteController } from './presentation/note.controller';

export const NOTE_ATTACHMENT_CLEANUP_TOKEN = Symbol('NOTE_ATTACHMENT_CLEANUP');

export interface NoteModuleOptions {
  readonly repository: NoteRepository;
  readonly exporter?: NoteCsvExporter | undefined;
  readonly importRepository?: NoteImportRepository | undefined;
  readonly importWakeNotifier?: NoteImportWakeNotifier | undefined;
  readonly attachmentCleanup?: NoteAttachmentCleanupPort | undefined;
}

@Module({})
export class NoteModule {
  static register(options: NoteModuleOptions): DynamicModule {
    const exporter = options.exporter ?? new InProcessNoteExporter(options.repository);
    const importRepository = options.importRepository ?? new MemoryNoteImportRepository();

    return {
      module: NoteModule,
      controllers: [NoteController],
      providers: [
        {
          provide: NOTE_REPOSITORY_TOKEN,
          useValue: options.repository,
        },
        {
          provide: NOTE_CSV_EXPORTER_TOKEN,
          useValue: exporter,
        },
        {
          provide: NOTE_IMPORT_REPOSITORY_TOKEN,
          useValue: importRepository,
        },
        {
          provide: NOTE_IMPORT_WAKE_NOTIFIER_TOKEN,
          useValue: options.importWakeNotifier,
        },
        {
          provide: NOTE_ATTACHMENT_CLEANUP_TOKEN,
          useValue: options.attachmentCleanup,
        },
        {
          provide: NoteService,
          inject: [NOTE_REPOSITORY_TOKEN, NOTE_ATTACHMENT_CLEANUP_TOKEN, APP_LOGGER_TOKEN],
          useFactory: (
            repo: NoteRepository,
            attachmentCleanup: NoteAttachmentCleanupPort | undefined,
            log: AppLogger,
          ) =>
            new NoteService({
              repo,
              attachmentCleanup,
              log: log.child({ module: 'note' }),
            }),
        },
        {
          provide: NoteImportService,
          inject: [NOTE_IMPORT_REPOSITORY_TOKEN, NOTE_IMPORT_WAKE_NOTIFIER_TOKEN, APP_LOGGER_TOKEN],
          useFactory: (
            repo: NoteImportRepository,
            wakeNotifier: NoteImportWakeNotifier | undefined,
            log: AppLogger,
          ) =>
            new NoteImportService({
              repo,
              wakeNotifier,
              log: log.child({ module: 'note-import' }),
            }),
        },
      ],
      exports: [NoteService, NoteImportService],
    };
  }
}
