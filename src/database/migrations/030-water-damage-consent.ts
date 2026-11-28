import type { Document } from 'mongodb';
import type { DatabaseMigration } from './migration';

export const waterDamageConsentMigration: DatabaseMigration = {
  id: '030-water-damage-consent',
  description:
    'Validate versioned water damage policy consent on repair bookings; preserve legacy records',
  async up({ database }): Promise<void> {
    const collection = await database.listCollections({ name: 'repair_bookings' }).next();
    const validator = (
      collection && 'options' in collection ? collection.options?.validator : undefined
    ) as { $and: Array<{ $jsonSchema?: { properties: Record<string, Document> } }> } | undefined;
    const properties = validator?.$and.find((rule) => rule.$jsonSchema?.properties.history)
      ?.$jsonSchema?.properties;
    if (!properties) throw new Error('Repair booking validator is required');
    // Preserve the existing constraints and leave legacy consent absent.
    properties.policyConsent = {
      bsonType: 'object',
      additionalProperties: false,
      required: ['version', 'language', 'acceptedAt', 'recordedBy'],
      properties: {
        version: { bsonType: 'string', minLength: 1, maxLength: 40 },
        language: { enum: ['en', 'mr'] },
        acceptedAt: { bsonType: 'date' },
        recordedBy: { enum: ['CUSTOMER', 'STAFF'] },
        recordedByAdminId: { bsonType: 'objectId' },
      },
    };
    await database.command({
      collMod: 'repair_bookings',
      validator,
      validationLevel: 'strict',
      validationAction: 'error',
    });
  },
};
