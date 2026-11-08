-- Two siblings can never share a position. The constraints are deferred to commit
-- time so a column can be rebalanced (every key rewritten) in one transaction.
ALTER TABLE "columns" ADD CONSTRAINT "columns_board_position_unique" UNIQUE ("board_id", "position") DEFERRABLE INITIALLY DEFERRED;--> statement-breakpoint
ALTER TABLE "cards" ADD CONSTRAINT "cards_column_position_unique" UNIQUE ("column_id", "position") DEFERRABLE INITIALLY DEFERRED;
