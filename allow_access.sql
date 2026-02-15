-- Désactive temporairement la sécurité RLS pour simplifier le développement
alter table clients disable row level security;
alter table factures disable row level security;
alter table historique disable row level security;
