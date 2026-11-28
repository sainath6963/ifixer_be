import type { DatabaseMigration } from './migration';
import type { RepairShowcaseService } from '../schemas/repair-showcase.schema';

const defaults = [
  [
    'screen',
    'Screen & display',
    'Cracks, flickering, lines or unresponsive touch.',
    'Start with a display and touch assessment. Discuss the replacement options suited to your exact phone model before choosing a repair.',
  ],
  [
    'battery',
    'Battery replacement',
    'Short battery life, unexpected shutdowns or charging concerns.',
    'An assessment helps distinguish a worn battery from other power issues. Review the compatible battery options and estimate after diagnosis.',
  ],
  [
    'charging',
    'Charging & power',
    'An unreliable connection or a phone that won’t power on.',
    'The cable, charging port and internal power components can each cause trouble. Identify the source before deciding what needs replacing.',
  ],
  [
    'audio',
    'Speaker & microphone',
    'Muffled sound, a quiet speaker or calls that are hard to hear.',
    'Describe whether the issue happens during calls, recordings or playback. That helps narrow down the component and repair options.',
  ],
  [
    'camera',
    'Camera & lens',
    'Blurry images, damaged lens glass or camera errors.',
    'Lens damage and camera-module faults need different attention. Have the front and rear cameras assessed for your model.',
  ],
  [
    'diagnosis',
    'Not sure what’s wrong?',
    'An unfamiliar fault, liquid exposure or more than one problem.',
    'Start with a diagnosis and explain when the issue began. Repair feasibility, parts and final pricing depend on the condition of the device.',
  ],
] as const;

export const repairShowcaseMigration: DatabaseMigration = {
  id: '029-repair-showcase',
  description: 'Admin-managed public repair service cards with optional images',
  async up({ connection, database }): Promise<void> {
    const model = connection.model<RepairShowcaseService>('RepairShowcaseService');
    await model.createCollection();
    await model.createIndexes();
    await database.command({
      collMod: 'repair_showcase_services',
      validator: {
        $jsonSchema: {
          bsonType: 'object',
          required: [
            'title',
            'slug',
            'summary',
            'description',
            'active',
            'sortOrder',
            'version',
            'createdAt',
            'updatedAt',
          ],
          properties: {
            title: { bsonType: 'string', minLength: 1, maxLength: 120 },
            slug: { bsonType: 'string', pattern: '^[a-z0-9]+(-[a-z0-9]+)*$', maxLength: 160 },
            summary: { bsonType: 'string', minLength: 1, maxLength: 240 },
            description: { bsonType: 'string', minLength: 1, maxLength: 1200 },
            imageMediaId: { bsonType: 'objectId' },
            active: { bsonType: 'bool' },
            sortOrder: { bsonType: 'number', minimum: 0, maximum: 9999, multipleOf: 1 },
            version: { bsonType: 'number', minimum: 0, multipleOf: 1 },
            createdAt: { bsonType: 'date' },
            updatedAt: { bsonType: 'date' },
          },
        },
      },
      validationLevel: 'strict',
      validationAction: 'error',
    });
    for (const [index, [slug, title, summary, description]] of defaults.entries()) {
      if (!(await model.exists({ slug })))
        await new model({
          title,
          slug,
          summary,
          description,
          active: true,
          sortOrder: index + 1,
        }).save();
    }
  },
};
