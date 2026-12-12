import { sql } from 'drizzle-orm';
import { index, integer, sqliteTable, text, uniqueIndex } from 'drizzle-orm/sqlite-core';

export const owners = sqliteTable(
  'owners',
  {
    id: text('id').primaryKey(),
    name: text('name').notNull(),
    mobile: text('mobile').notNull(),
    village: text('village'),
    livestock_count: integer('livestock_count').notNull().default(0),
    created_at: integer('created_at').notNull(),
    updated_at: integer('updated_at').notNull(),
    deleted: integer('deleted').notNull().default(0),
    synced_at: integer('synced_at'),
  },
  (table) => [
    uniqueIndex('owners_mobile_active_idx')
      .on(table.mobile)
      .where(sql`${table.deleted} = 0`),
  ]
);

export const visits = sqliteTable(
  'visits',
  {
    id: text('id').primaryKey(),
    owner_id: text('owner_id')
      .notNull()
      .references(() => owners.id),
    visit_date: text('visit_date').notNull(),
    location: text('location'),
    animal_type: text('animal_type'),
    animal_count: integer('animal_count').notNull().default(1),
    disease: text('disease').notNull(),
    treatment: text('treatment'),
    total_fee: integer('total_fee').notNull(),
    created_at: integer('created_at').notNull(),
    updated_at: integer('updated_at').notNull(),
    deleted: integer('deleted').notNull().default(0),
    synced_at: integer('synced_at'),
  },
  (table) => [
    index('visits_owner_id_idx').on(table.owner_id),
    index('visits_visit_date_idx').on(table.visit_date),
  ]
);

export const payments = sqliteTable(
  'payments',
  {
    id: text('id').primaryKey(),
    visit_id: text('visit_id')
      .notNull()
      .references(() => visits.id),
    payment_date: text('payment_date').notNull(),
    amount: integer('amount').notNull(),
    note: text('note'),
    created_at: integer('created_at').notNull(),
    updated_at: integer('updated_at').notNull(),
    deleted: integer('deleted').notNull().default(0),
    synced_at: integer('synced_at'),
  },
  (table) => [
    index('payments_visit_id_idx').on(table.visit_id),
    index('payments_payment_date_idx').on(table.payment_date),
  ]
);

export type Owner = typeof owners.$inferSelect;
export type NewOwner = typeof owners.$inferInsert;

export type Visit = typeof visits.$inferSelect;
export type NewVisit = typeof visits.$inferInsert;

export type Payment = typeof payments.$inferSelect;
export type NewPayment = typeof payments.$inferInsert;
