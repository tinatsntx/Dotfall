import {sqliteTable,text,integer,primaryKey,index} from 'drizzle-orm/sqlite-core';
export const roomScores=sqliteTable('room_scores',{
 email:text('email').notNull(),roomId:text('room_id').notNull(),rulesVersion:text('rules_version').notNull(),
 displayName:text('display_name').notNull(),score:integer('score').notNull(),shotsLeft:integer('shots_left').notNull(),
 achievedAt:integer('achieved_at').notNull(),shotRecord:text('shot_record').notNull()
},table=>[primaryKey({columns:[table.email,table.roomId,table.rulesVersion]}),index('room_rank').on(table.roomId,table.rulesVersion,table.score,table.shotsLeft,table.achievedAt)]);

export const playerSaves=sqliteTable('player_saves',{email:text('email').primaryKey(),data:text('data').notNull(),revision:integer('revision').notNull()});
export const playerHistory=sqliteTable('player_history',{
 email:text('email').notNull(),runId:text('run_id').notNull(),roomId:text('room_id').notNull(),rulesVersion:text('rules_version').notNull(),
 score:integer('score').notNull(),stars:integer('stars').notNull(),shots:integer('shots').notNull(),endedAt:integer('ended_at').notNull(),elapsedMs:integer('elapsed_ms').notNull(),ranked:integer('ranked').notNull()
},t=>[primaryKey({columns:[t.email,t.runId]}),index('player_history_recent').on(t.email,t.endedAt)]);
export const playClocks=sqliteTable('play_clocks',{
 id:text('id').primaryKey(),email:text('email').notNull(),roomId:text('room_id').notNull(),rulesVersion:text('rules_version').notNull(),shots:text('shots').notNull(),
 elapsedMs:integer('elapsed_ms').notNull(),activeAt:integer('active_at').notNull(),pausedAt:integer('paused_at').notNull(),resumeBy:integer('resume_by').notNull(),createdAt:integer('created_at').notNull(),valid:integer('valid').notNull(),finished:integer('finished').notNull()
},t=>[index('play_clocks_expiry').on(t.createdAt)]);

// Aggregate round activity has no account, email, IP address or visitor identity.
export const roundActivity=sqliteTable('round_activity',{
 roomId:text('room_id').notNull(),rulesVersion:text('rules_version').notNull(),starts:integer('starts').notNull(),completions:integer('completions').notNull(),trackingSince:integer('tracking_since').notNull()
},t=>[primaryKey({columns:[t.roomId,t.rulesVersion]})]);
export const roundReceipts=sqliteTable('round_receipts',{
 idHash:text('id_hash').primaryKey(),roomId:text('room_id').notNull(),rulesVersion:text('rules_version').notNull(),seed:integer('seed').notNull(),firstPower:integer('first_power').notNull(),completed:integer('completed').notNull(),expiresAt:integer('expires_at').notNull()
},t=>[index('round_receipts_expiry').on(t.expiresAt)]);
