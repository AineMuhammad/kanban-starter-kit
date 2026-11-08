-- Separate databases for the unit/integration suite and the end-to-end suite.
-- Test code refuses to run against any database whose name does not end in "_test".
CREATE DATABASE kanban_test;
CREATE DATABASE kanban_e2e_test;
