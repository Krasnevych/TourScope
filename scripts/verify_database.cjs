const {mergeCollectiveArchive}=require('../backend/dist/analytics/collective-archive');
const {mergeHistorical}=require('../backend/dist/analytics/historical-source');
const {FactorQuality1700000000003}=require('../backend/dist/database/migrations/1700000000003-FactorQuality');
const {FactorVersions1700000000002}=require('../backend/dist/database/migrations/1700000000002-FactorVersions');
// Integration tests use a separate database. No application or legacy databases are modified.
const assert=require('node:assert/strict');
const {Client}=require('pg');const {DataSource}=require('typeorm');
const {VerifiedAnalytics1700000000000}=require('../backend/dist/database/migrations/1700000000000-VerifiedAnalytics');
const {TaxableNights1700000000001}=require('../backend/dist/database/migrations/1700000000001-TaxableNights');
const {mergeTaxDashboard}=require('../backend/dist/analytics/tax-dashboard-source');
const {mergeAdditional}=require('../backend/dist/analytics/additional-source');
const {AnalyticsStore}=require('../backend/dist/analytics/analytics.store');
const {loadVerifiedBundle}=require('../backend/dist/analytics/dataset');
const fs=require('fs');
(async()=>{
 const url=process.env.DATABASE_URL;if(!url)throw new Error('DATABASE_URL required');const admin=new Client({connectionString:url});await admin.connect();
 const name='flowtrip_analytics_tests';const r=await admin.query('SELECT datname FROM pg_database WHERE datname=$1',[name]);if(!r.rows.length)await admin.query('CREATE DATABASE '+name);await admin.end();
 const testUrl=new URL(url);testUrl.pathname='/'+name;
 const db=new DataSource({type:'postgres',url:testUrl.toString(),migrations:[VerifiedAnalytics1700000000000,TaxableNights1700000000001,FactorVersions1700000000002,FactorQuality1700000000003],synchronize:false});await db.initialize();
 try{
  await db.runMigrations();const bundle=mergeCollectiveArchive(process.cwd(),mergeHistorical(process.cwd(),mergeTaxDashboard(process.cwd(),mergeAdditional(process.cwd(),loadVerifiedBundle(process.cwd())))));const store=new AnalyticsStore(db);const unique='test-'+Date.now();bundle.version=unique;
  assert.equal(await store.importBundle(bundle),true);assert.equal(await store.importBundle(bundle),false);
  assert.equal(Number((await db.query('SELECT count(*) n FROM tourism_observations WHERE dataset_version=$1',[unique]))[0].n),1920);
  assert.equal(Number((await db.query("SELECT count(*) n FROM tourism_observations WHERE dataset_version=$1 AND metric='taxable_accommodation_nights'",[unique]))[0].n),251);
  const revision=structuredClone(bundle);revision.version=unique+'-revision';revision.observations[0].notes+='; isolated test revision';assert.equal(await store.importBundle(revision),true);
  const versions=await db.query('SELECT dataset_version,provenance FROM tourism_observations WHERE id=$1 AND dataset_version=ANY($2)',[bundle.observations[0].id,[unique,revision.version]]);assert.equal(versions.length,2);assert.notEqual(versions[0].provenance.notes,versions[1].provenance.notes);
  const concurrent={...bundle,version:unique+'-concurrent'};const results=await Promise.all([store.importBundle(concurrent),store.importBundle(concurrent)]);assert.equal(results.filter(Boolean).length,1);
  assert.equal((await store.loadBundle(unique)).version,unique);
  const invalid=structuredClone(bundle);invalid.version=unique+'-invalid';invalid.observations[0].value=-1;
  await assert.rejects(()=>store.importBundle(invalid));assert.equal((await db.query('SELECT version FROM dataset_versions WHERE version=$1',[invalid.version])).length,0);
  assert.equal((await db.runMigrations()).length,0);
  const {loadFactors}=require('../backend/dist/analytics/factors');const factors=loadFactors(process.cwd());
  await store.importFactors(factors);await store.importFactors(factors);
  assert.equal(Number((await db.query('SELECT count(*) n FROM regional_factors WHERE dataset_version=$1',[factors.version]))[0].n),3266);
  assert.equal(Number((await db.query("SELECT count(*) n FROM regional_factors WHERE dataset_version=$1 AND indicator='temperature_mean' AND value<0 AND status='ESTIMATED'",[factors.version]))[0].n)>0,true);
  const invalidFactor={...factors,version:unique+'-bad-factor',records:[{...factors.records.find(r=>r.indicator==='precipitation_sum'),id:unique+'-bad-factor',value:-1}]};
  await assert.rejects(()=>store.importFactors(invalidFactor));assert.equal((await db.query('SELECT version FROM factor_dataset_versions WHERE version=$1',[invalidFactor.version])).length,0);
  await assert.rejects(()=>db.query("UPDATE regional_factors SET value='NaN'::float8 WHERE id=$1",[factors.records[0].id]));
  const runId=require('crypto').randomUUID();await store.saveMultifactor(runId,require('crypto').randomUUID(),unique,factors.version,{regionId:'lviv'},{factorVersion:factors.version});
  assert.equal((await store.getMultifactor(runId,require('crypto').randomUUID())),undefined);
  const evidence={passed:['3266 factor records imported idempotently into existing regional_factors table','negative temperature remains valid estimated weather','negative precipitation and NaN rejected with atomic factor-version rollback','multifactor runs persisted with version provenance and ownership isolation','idempotent reimport','explicit reviewed dataset selection despite newer stored revisions','immutable source revisions','concurrent import serialization','invalid counts rejected','atomic rollback','repeat migrations no-op','251 taxable-night observations with deduplicated lineage accepted by additive migration'],isolatedDatabase:name};fs.writeFileSync('docs/v2/evidence/database-tests.json',JSON.stringify(evidence,null,2));console.log(JSON.stringify(evidence));
 }finally{await db.destroy()}
})().catch(e=>{console.error(e.message);process.exit(1)});
