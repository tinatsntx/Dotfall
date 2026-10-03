import {sqliteTable,text,integer,primaryKey,index} from 'drizzle-orm/sqlite-core';
export const roomScores=sqliteTable('room_scores',{
 email:text('email').notNull(),roomId:text('room_id').notNull(),rulesVersion:text('rules_version').notNull(),
 displayName:text('display_name').notNull(),score:integer('score').notNull(),shotsLeft:integer('shots_left').notNull(),
 achievedAt:integer('achieved_at').notNull(),shotRecord:text('shot_record').notNull()
},table=>[primaryKey({columns:[table.email,table.roomId,table.rulesVersion]}),index('room_rank').on(table.roomId,table.rulesVersion,table.score,table.shotsLeft,table.achievedAt)]);
