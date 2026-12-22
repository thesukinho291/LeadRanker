alter table public.leads
  drop constraint leads_osm_type_check,
  add constraint leads_osm_type_check check (osm_type in ('node', 'way', 'relation', 'overture'));

comment on column public.leads.osm_type is 'Tipo do elemento no OpenStreetMap (node, way, relation) ou origem overture.';
