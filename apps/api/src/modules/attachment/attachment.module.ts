import { type DynamicModule, Module } from '@nestjs/common';

import { APP_LOGGER_TOKEN, type AppLogger } from '../../platform/logger/logger';
import { NOTE_REPOSITORY_TOKEN, type NoteRepository } from '../note/domain/note.repository';

import {
  ATTACHMENT_REPOSITORY_TOKEN,
  type AttachmentRepository,
  MemoryAttachmentRepository,
} from './domain/attachment.repository';
import { AttachmentService } from './domain/attachment.service';
import {
  MemoryObjectStorage,
  OBJECT_STORAGE_TOKEN,
  type ObjectStoragePort,
} from './domain/object-storage.port';
import { AttachmentController } from './presentation/attachment.controller';

export interface AttachmentModuleOptions {
  readonly noteRepository: NoteRepository;
  readonly attachmentRepository?: AttachmentRepository | undefined;
  readonly objectStorage?: ObjectStoragePort | undefined;
}

@Module({})
export class AttachmentModule {
  static register(options: AttachmentModuleOptions): DynamicModule {
    const attachmentRepository = options.attachmentRepository ?? new MemoryAttachmentRepository();
    const objectStorage = options.objectStorage ?? new MemoryObjectStorage();

    return {
      module: AttachmentModule,
      controllers: [AttachmentController],
      providers: [
        {
          provide: NOTE_REPOSITORY_TOKEN,
          useValue: options.noteRepository,
        },
        {
          provide: ATTACHMENT_REPOSITORY_TOKEN,
          useValue: attachmentRepository,
        },
        {
          provide: OBJECT_STORAGE_TOKEN,
          useValue: objectStorage,
        },
        {
          provide: AttachmentService,
          inject: [
            ATTACHMENT_REPOSITORY_TOKEN,
            NOTE_REPOSITORY_TOKEN,
            OBJECT_STORAGE_TOKEN,
            APP_LOGGER_TOKEN,
          ],
          useFactory: (
            attachmentRepo: AttachmentRepository,
            noteRepo: NoteRepository,
            storage: ObjectStoragePort,
            log: AppLogger,
          ) =>
            new AttachmentService({
              attachmentRepo,
              noteRepo,
              storage,
              log: log.child({ module: 'attachment' }),
            }),
        },
      ],
      exports: [AttachmentService, ATTACHMENT_REPOSITORY_TOKEN, OBJECT_STORAGE_TOKEN],
    };
  }
}
