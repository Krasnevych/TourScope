// Integration tests use a separate database. No application or legacy databases are modified.
const assert=require('node:assert/strict');
const {Client}=require('pg');const {DataSource}=require('typeorm');
const {VerifiedAnalytics1700000000000}=require('../backend/dist/database/migrations/1700000000000-VerifiedAnalytics');
const {AnalyticsStore}=require('../backend/dist/analytics/analytics.store');
const {loadVerifiedBundle}=require('../backend/dist/analytics/dataset');
const fs=require('fs');
(async()=>{
 const url=process.env.DATABASE_URL;if(!url)throw new Error('DATABASE_URL required');const admin=new Client({connectionString:url});await admin.connect();
 const name='flowtrip_analytics_tests';const r=await admin.query('SELECT datname FROM pg_database WHERE datname=$1',[name]);if(!r.rows.length)await admin.query('CREATE DATABASE '+name);await admin.end();
 const testUrl=new URL(url);testUrl.pathname='/'+name;
 const db=new DataSource({type:'postgres',url:testUrl.toString(),migrations:[VerifiedAnalytics1700000000000],synchronize:false});await db.initialize();
 try{
  await db.runMigrations();const bundle=loadVerifiedBundle(process.cwd());const store=new AnalyticsStore(db);const unique='test-'+Date.now();bundle.version=unique;
  assert.equal(await store.importBundle(bundle),true);assert.equal(await store.importBundle(bundle),false);
  assert.equal(Number((await db.query('SELECT count(*) n FROM tourism_observations WHERE dataset_version=$1',[unique]))[0].n),1585);
  const revision=structuredClone(bundle);revision.version=unique+'-revision';revision.observations[0].notes+='; isolated test revision';assert.equal(await store.importBundle(revision),true);
  const versions=await db.query('SELECT dataset_version,provenance FROM tourism_observations WHERE id=$1 AND dataset_version=ANY($2)',[bundle.observations[0].id,[unique,revision.version]]);assert.equal(versions.length,2);assert.notEqual(versions[0].provenance.notes,versions[1].provenance.notes);
  const concurrent={...bundle,version:unique+'-concurrent'};const results=await Promise.all([store.importBundle(concurrent),store.importBundle(concurrent)]);assert.equal(results.filter(Boolean).length,1);
  const invalid=structuredClone(bundle);invalid.version=unique+'-invalid';invalid.observations[0].value=-1;
  await assert.rejects(()=>store.importBundle(invalid));assert.equal((await db.query('SELECT version FROM dataset_versions WHERE version=$1',[invalid.version])).length,0);
  assert.equal((await db.runMigrations()).length,0);
  const evidence={passed:['idempotent reimport','immutable source revisions','concurrent import serialization','invalid counts rejected','atomic rollback','repeat migrations no-op'],isolatedDatabase:name};fs.writeFileSync('docs/evidence/database-tests.json',JSON.stringify(evidence,null,2));console.log(JSON.stringify(evidence));
 }finally{await db.destroy()}
})().catch(e=>{console.error(e.message);process.exit(1)});
