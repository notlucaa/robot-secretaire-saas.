-- Le problème : Supabase a ajouté une colonne "user_id" obligatoire dans ta table "factures".
-- Comme notre code n'envoie pas d'utilisateur connecté (on n'en est pas là), ça bloque.

-- La solution : On rend cette colonne falcultative (nullable).

alter table factures alter column user_id drop not null;

-- On fait pareil pour la table clients au cas où
alter table clients alter column user_id drop not null;

-- Et on vérifie que la colonne client_id existe bien (c'est celle qu'on utilise)
-- Si elle n'existe pas, ce script va planter sur la ligne suivante, mais ça nous donnera une info.
comment on column factures.client_id is 'Lien vers le client';
