// Baixa do Overture as empresas do Brasil com algum contato. Leva 1 a 3 minutos.
import { DuckDBInstance } from '@duckdb/node-api'
const c = await (await DuckDBInstance.create()).connect(); const t = Date.now()
await c.run("load httpfs; set s3_region='us-west-2'; set threads=16; set preserve_insertion_order=false")
await c.run(`copy (select id, names.primary as nome, addresses[1].locality cidade, replace(addresses[1].region,'BR-','') uf, addresses[1].freeform rua, basic_category cat, taxonomy.primary tax, confidence conf, phones[1:2] tels, websites[1] site, list_filter(socials, lambda x: x ilike '%instagram.com/%')[1] insta, emails[1] email, brand.names.primary marca, round(bbox.ymin,5) lat, round(bbox.xmin,5) lon from read_parquet('s3://overturemaps-us-west-2/release/2026-12-16.0/theme=places/type=place/*') where bbox.xmin between -74 and -34 and bbox.ymin between -34 and 6 and addresses[1].country='BR' and coalesce(operating_status,'open') <> 'permanently_closed' and confidence>=0.6 and (len(phones)>0 or len(emails)>0)) to 'brasil.parquet'`)
console.log('ok', ((Date.now() - t) / 1000).toFixed(0) + 's')
