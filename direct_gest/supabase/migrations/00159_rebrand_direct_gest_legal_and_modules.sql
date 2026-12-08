-- 00159_rebrand_direct_gest_legal_and_modules.sql
-- Padronização da marca Direct Gest nos registros públicos de documentos legais e catálogo de módulos.

UPDATE public.legal_documents
SET
  title = REPLACE(title, 'ControleSoft', 'Direct Gest'),
  content_hash = REPLACE(content_hash, 'controlesoft', 'directgest')
WHERE title ILIKE '%ControleSoft%' OR content_hash ILIKE '%controlesoft%';

UPDATE public.modules
SET name = 'Direct Gest'
WHERE code = 'orcafacil' AND name <> 'Direct Gest';
